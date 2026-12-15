import type { SupabaseClient } from "@supabase/supabase-js";
import { after } from "next/server";
import {
  toCharacter,
  toProject,
  toScene,
  type CharacterRow,
  type ProjectRow,
  type SceneRow,
} from "@/lib/data/supabase/rows";
import type {
  Character,
  CharacterRole,
  Project,
  Scene,
  SceneStatus,
} from "@/lib/data/types";
import { streamText, type StreamTextResult } from "./router";
import { buildTextProvider, providerModels } from "./providers";
import { buildMangaImagePrompt, englishOnly, hasArabic } from "./prompts/image";
import type {
  AiEvent,
  AiSurface,
  TextProvider,
  TextRequest,
} from "./types";

/**
 * The Hybrid Central Orchestrator («الرئيس»).
 *
 * Two patterns, one goal: keep the fast paths fast and push the deep thinking
 * off the critical path.
 *
 *   1. Fast-Path  — `buildCompactStoryContext` reads the world once, in one
 *                   concurrent round of queries, and compresses it into a small
 *                   packet. `runFastOrchestratedLane` then makes exactly one
 *                   model call with that packet: no planning turn, no extra
 *                   pre-call latency. Each provider attempt gets a hard
 *                   timeout, and a timeout, a 429 or a 5xx fails over at once.
 *
 *   2. Director   — `runDirectorWithGemini` is a separate, heavier pass on
 *                   Gemini for cross-scene continuity and Bible contradictions.
 *                   It never blocks writing; it reports findings the writer can
 *                   act on. The same packet carries the style lock and the
 *                   appearance lines, so the next step can reuse the director
 *                   as the scene-visual designer.
 *
 * Nothing here reads a key it does not need, and nothing logs a key.
 */

/* ------------------------------------------------------------------ */
/* Story context packet                                                */
/* ------------------------------------------------------------------ */

export interface StoryContextRule {
  key: string;
  value: string;
}

export interface StoryContextCharacter {
  id: string;
  name: string;
  role: CharacterRole;
  bio: string;
  /** Voice card compressed to one line: style · vocabulary · tics. */
  voice: string;
  /** Kept for the visual director; short on purpose. */
  appearance: string;
}

export interface StoryContextScene {
  id: string;
  order: number;
  title: string;
  status: SceneStatus;
  beat: string;
  summary: string;
  /** Compact script lines. Only the active scene carries them. */
  lines?: string;
}

export interface StoryContextProject {
  id: string;
  title: string;
  logline: string;
  genre: string;
  tone: string;
  languageMode: string;
  summary: string;
}

export interface StoryContextPacket {
  project: StoryContextProject;
  rules: StoryContextRule[];
  characters: StoryContextCharacter[];
  styleLock: { descriptor: string; palette: string[]; negative: string };
  activeScene: StoryContextScene | null;
  /** The nearest scenes around the active one, for continuity only. */
  recentScenes: StoryContextScene[];
  /** Layer 2: cached rolling summary of earlier scenes. */
  rollingSummary?: string;
  /** Layer 3: the last two scenes before the active one, full text capped. */
  fullScenes?: StoryContextScene[];
  /** Prompt-ready Arabic block. Tight on purpose: one line per fact. */
  text: string;
  /** Rough size, for the ai_events meta only. Never a billing figure. */
  approxTokens: number;
}

export interface StoryContextBundle {
  project: Project;
  scene: Scene;
  characters: Character[];
  packet: StoryContextPacket;
}

const MAX_RULES = 12;
const MAX_CHARACTERS = 8;
const MAX_SCRIPT_CHARS = 1200;
const MAX_BEAT_CHARS = 240;
const MAX_SUMMARY_CHARS = 200;
const MAX_NEIGHBOURS = 2;

const ROLE_AR: Record<CharacterRole, string> = {
  protagonist: "بطل",
  antagonist: "خصم",
  ally: "حليف",
  mentor: "مرشد",
  other: "ثانوي",
};

function clip(value: string, max: number): string {
  const text = value.trim().replace(/\s+/g, " ");
  return text.length > max ? `${text.slice(0, max - 1)}…` : text;
}

/** A script is read from its end: the seam matters, the opening does not. */
function clipTail(value: string, max: number): string {
  const text = value.trim();
  return text.length <= max ? text : `…${text.slice(-max)}`;
}

function asStatus(value: string | null): SceneStatus {
  return value === "draft" || value === "script" || value === "locked" ? value : "beats";
}

function compactScript(scene: Scene, max: number = MAX_SCRIPT_CHARS): string {
  const lines = scene.blocks
    .map((block) => {
      if (block.type === "dialogue") {
        return `${block.speaker_name ?? "؟"}: ${block.text}`;
      }
      if (block.type === "parenthetical") return `(${block.text})`;
      if (block.type === "transition") return `[انتقال] ${block.text}`;
      return block.text;
    })
    .map((line) => line.trim())
    .filter(Boolean);

  return clipTail(lines.join("\n"), max);
}

function toContextScene(scene: Scene): StoryContextScene {
  return {
    id: scene.id,
    order: scene.order_index,
    title: clip(scene.title || "(بلا عنوان)", 80),
    status: scene.status,
    beat: clip(scene.beat, MAX_BEAT_CHARS),
    summary: clip(scene.summary, MAX_SUMMARY_CHARS),
  };
}

/**
 * The two scenes that touch the active one: the ones just before it, or the
 * ones just after it when the writer is on the opening scene. Cross-scene
 * continuity needs the seam, not the whole timeline.
 */
function pickNeighbours(
  active: Scene,
  timeline: StoryContextScene[],
): StoryContextScene[] {
  const others = timeline.filter((item) => item.id !== active.id);
  const before = others
    .filter((item) => item.order < active.order_index)
    .sort((a, b) => b.order - a.order)
    .slice(0, MAX_NEIGHBOURS);
  const after =
    before.length >= MAX_NEIGHBOURS
      ? []
      : others
          .filter((item) => item.order > active.order_index)
          .sort((a, b) => a.order - b.order)
          .slice(0, MAX_NEIGHBOURS - before.length);
  return [...before, ...after].sort((a, b) => a.order - b.order);
}

type PacketBody = Omit<StoryContextPacket, "text" | "approxTokens">;

function renderPacket(body: PacketBody): string {
  const { project: world, rules, characters, styleLock, activeScene, recentScenes } =
    body;
  const parts: string[] = [];

  parts.push(
    `العالم: ${world.title} · ${world.genre} · ${world.tone} · اللغة: ${world.languageMode}`,
  );
  if (world.logline) parts.push(`اللوغلاين: ${world.logline}`);
  if (world.summary) parts.push(`ملخص العالم: ${world.summary}`);

  if (rules.length > 0) {
    parts.push(
      `قوانين العالم:\n${rules.map((rule) => `- ${rule.key}: ${rule.value}`).join("\n")}`,
    );
  }

  if (characters.length > 0) {
    parts.push(
      `الشخصيات:\n${characters
        .map((character) => {
          const voice = character.voice ? ` · الصوت: ${character.voice}` : "";
          return `- ${character.name} (${ROLE_AR[character.role]}): ${character.bio}${voice}`;
        })
        .join("\n")}`,
    );
  }

  const style = [
    styleLock.descriptor,
    styleLock.palette.length > 0 ? styleLock.palette.join(" ") : "",
    styleLock.negative ? `تجنّب: ${styleLock.negative}` : "",
  ]
    .filter(Boolean)
    .join(" · ");
  if (style) parts.push(`الستايل البصري: ${style}`);

  if (body.rollingSummary) {
    parts.push(`الذاكرة الجارية (ملخص ما جرى قبل المشهد الحالي):\n${body.rollingSummary}`);
  }

  if (body.fullScenes && body.fullScenes.length > 0) {
    parts.push(
      `آخر ${body.fullScenes.length} مشهد كامل قبل المشهد الحالي:\n${body.fullScenes
        .map(
          (scene) =>
            `### المشهد ${scene.order + 1}: ${scene.title} (${scene.status})\n${scene.lines ?? ""}`,
        )
        .join("\n\n")}`,
    );
  }

  if (activeScene) {
    parts.push(
      [
        `المشهد الحالي (${activeScene.order + 1}): ${activeScene.title} — ${activeScene.status}`,
        activeScene.beat ? `الفكرة: ${activeScene.beat}` : "",
        activeScene.summary ? `الملخص: ${activeScene.summary}` : "",
        activeScene.lines ? `النص حتى آخر سطر:\n${activeScene.lines}` : "",
      ]
        .filter(Boolean)
        .join("\n"),
    );
  }

  if (recentScenes.length > 0) {
    parts.push(
      `مشاهد مجاورة (للاستمرارية فقط):\n${recentScenes
        .map(
          (scene) =>
            `- ${scene.order + 1}. ${scene.title} (${scene.status}): ${scene.summary || scene.beat || "بلا ملخص"}`,
        )
        .join("\n")}`,
    );
  }

  return parts.filter(Boolean).join("\n\n");
}

function buildPacket(body: PacketBody): StoryContextPacket {
  const text = renderPacket(body);
  return { ...body, text, approxTokens: Math.ceil(text.length / 3) };
}

function compactPacket(input: {
  project: Project;
  scene: Scene;
  characters: Character[];
  timeline: StoryContextScene[];
  rollingSummary?: string;
  fullScenes?: StoryContextScene[];
}): StoryContextPacket {
  const rules = input.project.canon
    .slice(0, MAX_RULES)
    .map((fact) => ({ key: clip(fact.key, 60), value: clip(fact.value, 180) }));

  const characters = input.characters.slice(0, MAX_CHARACTERS).map((character) => ({
    id: character.id,
    name: character.name,
    role: character.role,
    bio: clip(character.bio, 160),
    voice: clip(
      [
        character.voice_card.style,
        character.voice_card.vocabulary,
        character.voice_card.tics,
      ]
        .filter(Boolean)
        .join(" · "),
      120,
    ),
    appearance: clip(character.appearance_prompt, 120),
  }));

  return buildPacket({
    project: {
      id: input.project.id,
      title: input.project.title,
      logline: clip(input.project.logline, 200),
      genre: input.project.genre,
      tone: input.project.tone,
      languageMode: input.project.language_mode,
      summary: clip(input.project.summary, MAX_SUMMARY_CHARS),
    },
    rules,
    characters,
    styleLock: {
      descriptor: clip(input.project.style_lock.descriptor, 200),
      palette: input.project.style_lock.palette.slice(0, 6),
      negative: clip(input.project.style_lock.negative, 160),
    },
    activeScene: { ...toContextScene(input.scene), lines: compactScript(input.scene) },
    recentScenes: pickNeighbours(input.scene, input.timeline),
    ...(input.rollingSummary ? { rollingSummary: input.rollingSummary } : {}),
    ...(input.fullScenes && input.fullScenes.length > 0
      ? { fullScenes: input.fullScenes }
      : {}),
  });
}

/* ------------------------------------------------------------------ */
/* Unified 3-layer story memory                                        */
/* ------------------------------------------------------------------ */

/**
 * Layer 1: project constants (world, rules, cast, style).
 * Layer 2: cached rolling summary of earlier scenes, refreshed after the
 *          response by a bounded 6s `after()` call with optimistic locking.
 * Layer 3: the last two scenes before the active one, full text capped at
 *          ~1500 characters each.
 */
const ROLLING_TIMEOUT_MS = 6_000;
const ROLLING_SUMMARY_MAX_CHARS = 4000;
const FULL_SCENE_MAX_CHARS = 1500;

const ROLLING_SYSTEM = [
  "You keep the rolling story memory of an Arabic manga studio.",
  "You receive the previous rolling summary and the ordered abstract of every scene before the active scene.",
  "Write one updated Arabic summary of everything that happened up to the last scene given.",
  "Rules:",
  "- Cover only events, decisions, reveals and facts that actually appear in the given scenes or the previous summary. Never invent anything.",
  "- Keep names, places, objects and world rules exactly as written.",
  "- Preserve unresolved threads, promises and open questions. Drop repeated filler and adjectives.",
  "- Use clear modern Arabic, 120 to 250 words, in one or two short paragraphs.",
  "- Never address the writer, never give advice, and never mention that this is a summary.",
  'Return JSON only: {"rollingSummary":"..."}',
].join("\n");

interface TimelineRawRow {
  id: string;
  order_index: number | null;
  title: string | null;
  beat: string | null;
  status: string | null;
  summary: string | null;
  updated_at?: string | null;
}

/** Stable content token for the scenes covered by the rolling summary. */
function timelineFingerprint(rows: TimelineRawRow[]): string {
  const payload = rows
    .map(
      (row) =>
        `${row.id}|${row.order_index ?? 0}|${row.updated_at ?? ""}|${row.title ?? ""}|${row.beat ?? ""}|${row.summary ?? ""}`,
    )
    .join("\n");
  let hash = 0x811c9dc5;
  for (let index = 0; index < payload.length; index += 1) {
    hash ^= payload.charCodeAt(index);
    hash = Math.imul(hash, 0x01000193) >>> 0;
  }
  return `${hash.toString(16)}-${payload.length}`;
}

/** Runs a non-critical write after the response, never on the critical path. */
function runAfterResponse(task: () => Promise<void>): void {
  try {
    after(task);
  } catch (error) {
    console.warn(`[origin] after() task ran inline: ${String(error)}`);
    void task().catch(() => {});
  }
}

async function refreshRollingSummary(input: {
  supabase: SupabaseClient;
  projectId: string;
  priorRows: TimelineRawRow[];
  targetThrough: number;
  targetFingerprint: string;
  previousFingerprint: string | null;
  previousSummary: string;
}): Promise<void> {
  try {
    const scenesText = input.priorRows
      .slice(-40)
      .map((row) => {
        const order = (row.order_index ?? 0) + 1;
        const beat = clip(row.beat ?? "", 180);
        const summary = clip(row.summary ?? "", 300);
        return `- المشهد ${order}: ${row.title || "(بلا عنوان)"} [${row.status ?? "beats"}]${beat ? ` — الفكرة: ${beat}` : ""}${summary ? ` — الملخص: ${summary}` : ""}`;
      })
      .join("\n");

    const content = [
      input.previousSummary
        ? `PREVIOUS ROLLING SUMMARY:\n${clip(input.previousSummary, 2400)}`
        : "PREVIOUS ROLLING SUMMARY: (none yet)",
      `SCENES BEFORE THE ACTIVE SCENE (in order, up to scene ${input.targetThrough + 1}):\n${clip(scenesText, 6000)}`,
      'Return one JSON object {"rollingSummary":"..."} now.',
    ].join("\n\n");

    const budget = AbortSignal.timeout(ROLLING_TIMEOUT_MS);
    const text = await callJsonModel({
      system: ROLLING_SYSTEM,
      content,
      maxTokens: 900,
      temperature: 0.2,
      timeoutMs: ROLLING_TIMEOUT_MS,
      signal: budget,
    });
    const parsed = parseJsonObject(text);
    const summary =
      typeof parsed?.rollingSummary === "string"
        ? parsed.rollingSummary.replace(/\s+/g, " ").trim().slice(0, ROLLING_SUMMARY_MAX_CHARS)
        : "";
    if (!summary) return;

    let query = input.supabase
      .from("projects")
      .update({
        rolling_summary: summary,
        rolling_through: input.targetThrough,
        rolling_fingerprint: input.targetFingerprint,
      })
      .eq("id", input.projectId);
    // Optimistic lock: only the writer that saw the old fingerprint updates.
    query =
      input.previousFingerprint === null
        ? query.is("rolling_fingerprint", null)
        : query.eq("rolling_fingerprint", input.previousFingerprint);
    const { error } = await query;
    if (error) console.warn(`[origin] rolling summary save failed: ${error.message}`);
  } catch (error) {
    console.warn(`[origin] rolling summary refresh failed: ${String(error)}`);
  }
}

/**
 * Builds the 3-layer story context and returns the same bundle shape as the
 * compact builder, so the fast lane and the director read one packet.
 */
export async function buildUnifiedStoryContext(
  projectId: string,
  sceneId: string,
  supabase: SupabaseClient,
): Promise<StoryContextBundle | null> {
  const [projectRes, sceneRes, charactersRes, scenesRes] = await Promise.all([
    supabase.from("projects").select("*").eq("id", projectId).maybeSingle(),
    supabase.from("scenes").select("*").eq("id", sceneId).maybeSingle(),
    supabase
      .from("characters")
      .select("*")
      .eq("project_id", projectId)
      .order("sort_order")
      .limit(MAX_CHARACTERS),
    supabase
      .from("scenes")
      .select("id, order_index, title, beat, status, summary, updated_at")
      .eq("project_id", projectId)
      .order("order_index")
      .limit(200),
  ]);

  if (projectRes.error || sceneRes.error || charactersRes.error || scenesRes.error) {
    return null;
  }
  if (!projectRes.data || !sceneRes.data) return null;

  const scene = toScene(sceneRes.data as SceneRow);
  if (scene.project_id !== projectId) return null;

  const project = toProject(projectRes.data as ProjectRow);
  const characters = ((charactersRes.data ?? []) as CharacterRow[]).map(toCharacter);
  const rawTimeline = (scenesRes.data ?? []) as TimelineRawRow[];

  const timeline: StoryContextScene[] = rawTimeline.map((row) => ({
    id: row.id,
    order: row.order_index ?? 0,
    title: clip(row.title ?? "", 80),
    status: asStatus(row.status),
    beat: clip(row.beat ?? "", MAX_BEAT_CHARS),
    summary: clip(row.summary ?? "", MAX_SUMMARY_CHARS),
  }));

  const priorRows = rawTimeline
    .filter((row) => (row.order_index ?? 0) < scene.order_index)
    .sort((a, b) => (a.order_index ?? 0) - (b.order_index ?? 0));

  // Layer 3: the last two full scenes before the active one.
  const lastTwo = priorRows.slice(-2);
  let fullScenes: StoryContextScene[] = [];
  if (lastTwo.length > 0) {
    const fullRes = await supabase
      .from("scenes")
      .select("*")
      .in(
        "id",
        lastTwo.map((row) => row.id),
      );
    if (!fullRes.error && fullRes.data) {
      const byId = new Map(
        (fullRes.data as SceneRow[]).map((row) => [row.id, toScene(row)]),
      );
      fullScenes = lastTwo.flatMap((row) => {
        const full = byId.get(row.id);
        if (!full) return [];
        return [
          {
            ...toContextScene(full),
            lines: compactScript(full, FULL_SCENE_MAX_CHARS),
          },
        ];
      });
    }
  }

  // Layer 2: the cached rolling summary, plus an after() refresh when stale.
  const lastPriorOrder =
    priorRows.length > 0 ? (priorRows[priorRows.length - 1].order_index ?? 0) : null;
  const priorFingerprint = timelineFingerprint(priorRows);
  const cachedSummary = project.rolling_summary?.trim() ?? "";
  const rollingThrough =
    typeof project.rolling_through === "number" ? project.rolling_through : null;
  const cachedFingerprint = project.rolling_fingerprint ?? null;

  // Never show memory that includes the active scene, a later scene, or stale
  // coverage beyond the last scene that comes before the active one.
  const coversBeforeActive =
    lastPriorOrder !== null &&
    (rollingThrough === null || rollingThrough <= lastPriorOrder);
  const rollingSummary = cachedSummary && coversBeforeActive ? cachedSummary : "";

  if (lastPriorOrder !== null) {
    const needsRefresh =
      cachedFingerprint !== priorFingerprint ||
      rollingThrough !== lastPriorOrder ||
      !cachedSummary;
    if (needsRefresh) {
      const usableBase =
        rollingThrough !== null && rollingThrough <= lastPriorOrder ? cachedSummary : "";
      runAfterResponse(() =>
        refreshRollingSummary({
          supabase,
          projectId: project.id,
          priorRows,
          targetThrough: lastPriorOrder,
          targetFingerprint: priorFingerprint,
          previousFingerprint: cachedFingerprint,
          previousSummary: usableBase,
        }),
      );
    }
  }

  return {
    project,
    scene,
    characters,
    packet: compactPacket({
      project,
      scene,
      characters,
      timeline,
      rollingSummary: rollingSummary || undefined,
      fullScenes,
    }),
  };
}

/* ------------------------------------------------------------------ */
/* Fast path                                                           */
/* ------------------------------------------------------------------ */

/**
 * A provider attempt is killed at this point. Fast enough that a stalled free
 * tier cannot hold the writer, and long enough for a real Arabic answer to
 * start streaming.
 */
export const FAST_LANE_TIMEOUT_MS = 12_000;

export interface FastLaneRun {
  surface: Extract<AiSurface, "text" | "roleplay">;
  providers: TextProvider[];
  request: TextRequest;
  /** Built once by `buildUnifiedStoryContext`. Sent with the single call. */
  packet: StoryContextPacket;
  requestId: string;
  signal?: AbortSignal;
  /** Override for the rare call that needs a longer budget. */
  timeoutMs?: number;
  onDelta: (delta: string) => void;
  log: (event: AiEvent) => void;
}

/**
 * One model call, packet included, with a per-provider timeout. Failover on a
 * timeout, a 429 (rate limit or quota) or a 5xx is immediate: the router owns
 * the order, the cooldown and the mid-stream continuation, so this stays a
 * thin wrapper and there is no planning turn before the first token.
 */
export async function runFastOrchestratedLane(
  run: FastLaneRun,
): Promise<StreamTextResult> {
  const timeoutMs = run.timeoutMs ?? FAST_LANE_TIMEOUT_MS;

  return streamText({
    surface: run.surface,
    providers: run.providers.map((provider) => withProviderTimeout(provider, timeoutMs)),
    request: withStoryContext(run.request, run.packet),
    requestId: run.requestId,
    signal: run.signal,
    onDelta: run.onDelta,
    log: run.log,
  });
}

/** Appends the packet to the system prompt: one extra block, no extra call. */
function withStoryContext(request: TextRequest, packet: StoryContextPacket): TextRequest {
  const block = packet.text.trim();
  if (!block) return request;
  return {
    ...request,
    system: [
      request.system,
      "",
      "## حزمة السياق المضغوطة (مرجع سريع)",
      "هذه خلاصة العالم والمشهد. لا تناقضها، ولا تعيد سردها للكاتب، واستخدمها لتبقى الشخصيات والقواعد ثابتة.",
      block,
    ].join("\n"),
  };
}

function withProviderTimeout(provider: TextProvider, timeoutMs: number): TextProvider {
  return {
    name: provider.name,
    async *stream(request, signal) {
      const timeout = AbortSignal.timeout(timeoutMs);
      const composed = signal ? AbortSignal.any([signal, timeout]) : timeout;
      // The adapters map an aborted fetch to `ProviderError("timeout")`, which
      // is exactly the category the router fails over on.
      yield* provider.stream(request, composed);
    },
  };
}

/* ------------------------------------------------------------------ */
/* Director                                                            */
/* ------------------------------------------------------------------ */

export const DIRECTOR_MODEL = "gemini-3.5-flash-lite";
const DIRECTOR_ENDPOINT = "https://generativelanguage.googleapis.com/v1beta/models";

/** Deep checks are an enhancement, so they are budgeted, never unbounded. */
export const DIRECTOR_TIMEOUT_MS = 6_000;

/** True when the orchestrator key exists, so a route can skip the pass. */
export function isDirectorEnabled(): boolean {
  return Boolean(process.env.GEMINI_ORCHESTRATOR_API_KEY);
}

export type DirectorSeverity = "info" | "warning" | "contradiction";

export interface DirectorFinding {
  severity: DirectorSeverity;
  /** The scene the finding points at, when it is not the active one. */
  sceneId?: string;
  message: string;
}

export interface DirectorResult {
  available: boolean;
  model: string;
  findings: DirectorFinding[];
  summary: string;
}

export interface DirectorRun {
  packet: StoryContextPacket;
  /** What the writer is asking for right now, so the check stays relevant. */
  focus?: string;
  signal?: AbortSignal;
  timeoutMs?: number;
}

const DIRECTOR_SYSTEM = [
  "أنت مدير استمرارية (Director) في استوديو سيناريو عربي.",
  "مهمتك فحص التناقض بين المشهد الحالي والكتاب المقدس والمشاهد المجاورة.",
  "قواعد:",
  "- لا تكتب نصًا سينمائيًا ولا حوارًا ولا اقتراحات أسلوب.",
  "- أبلغ فقط عن تناقض حقيقي أو كسر في الاستمرارية: اسم، أو قانون عالم، أو مكان، أو زمن، أو معرفة شخصية بما لا تعرفه بعد.",
  "- كل ملاحظة جملة واحدة محددة، مع اسم الشخصية أو القانون الذي تناقض.",
  "- إن لم تجد تناقضًا، أعد مصفوفة فارغة وملخصًا قصيرًا.",
  'قاعدة الشكل: JSON صحيح فقط بالشكل {"summary":"...","findings":[{"severity":"contradiction|warning|info","scene_id":"...","message":"..."}]}',
].join("\n");

interface GeminiGenerateReply {
  candidates?: { content?: { parts?: { text?: string }[] } }[];
  promptFeedback?: { blockReason?: string };
  error?: { message?: string };
}

/**
 * The deep pass. It reads the same packet the fast lane used plus the
 * neighbouring scenes, and reports contradictions. It is best-effort by
 * design: a missing key, a timeout or a bad answer returns
 * `available: false` and the route keeps the writer's text.
 */
export async function runDirectorWithGemini(run: DirectorRun): Promise<DirectorResult> {
  const apiKey = process.env.GEMINI_ORCHESTRATOR_API_KEY;
  const model = process.env.GEMINI_ORCHESTRATOR_MODEL || DIRECTOR_MODEL;
  const empty: DirectorResult = { available: false, model, findings: [], summary: "" };
  if (!apiKey) return empty;

  const timeout = AbortSignal.timeout(run.timeoutMs ?? DIRECTOR_TIMEOUT_MS);
  const composed = run.signal ? AbortSignal.any([run.signal, timeout]) : timeout;

  const content = [
    run.packet.text,
    run.focus ? `\nما يطلبه الكاتب الآن: ${run.focus}` : "",
    "\nافحص المشهد الحالي مقابل القوانين والشخصيات والمشاهد المجاورة. أعد JSON فقط.",
  ]
    .filter(Boolean)
    .join("\n");

  try {
    const response = await fetch(
      `${DIRECTOR_ENDPOINT}/${encodeURIComponent(model)}:generateContent`,
      {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
          // Native endpoint: AI Studio keys ("AQ.") authenticate here only.
          "x-goog-api-key": apiKey,
        },
        body: JSON.stringify({
          systemInstruction: { parts: [{ text: DIRECTOR_SYSTEM }] },
          contents: [{ role: "user", parts: [{ text: content }] }],
          generationConfig: {
            temperature: 0.15,
            maxOutputTokens: 1200,
            responseMimeType: "application/json",
          },
        }),
        signal: composed,
      },
    );

    if (!response.ok) {
      const detail = await response.text().catch(() => "");
      console.warn(`[origin] director ${response.status}: ${detail.slice(0, 160)}`);
      return empty;
    }

    const payload = (await response.json()) as GeminiGenerateReply;
    if (payload.promptFeedback?.blockReason) return empty;

    const text = (payload.candidates?.[0]?.content?.parts ?? [])
      .map((part) => part.text ?? "")
      .join("")
      .trim();
    const parsed = parseDirector(text);
    if (!parsed) return empty;

    return { available: true, model, findings: parsed.findings, summary: parsed.summary };
  } catch (error) {
    console.warn(`[origin] director failed: ${String(error)}`);
    return empty;
  }
}

function parseDirector(
  text: string,
): { findings: DirectorFinding[]; summary: string } | null {
  const json = text.replace(/^```(?:json)?/i, "").replace(/```$/, "").trim();
  let raw: unknown;
  try {
    raw = JSON.parse(json);
  } catch {
    return null;
  }
  if (!raw || typeof raw !== "object") return null;

  const record = raw as { summary?: unknown; findings?: unknown };
  const summary =
    typeof record.summary === "string" ? clip(record.summary, 600) : "";

  const findings = Array.isArray(record.findings)
    ? record.findings.flatMap((item): DirectorFinding[] => {
        if (!item || typeof item !== "object") return [];
        const candidate = item as Record<string, unknown>;
        if (typeof candidate.message !== "string" || !candidate.message.trim()) {
          return [];
        }
        const severity: DirectorSeverity =
          candidate.severity === "contradiction"
            ? "contradiction"
            : candidate.severity === "info"
              ? "info"
              : "warning";
        const sceneId =
          typeof candidate.scene_id === "string" && candidate.scene_id.trim()
            ? candidate.scene_id.trim().slice(0, 80)
            : undefined;
        return [
          {
            severity,
            message: clip(candidate.message, 400),
            ...(sceneId ? { sceneId } : {}),
          },
        ];
      })
    : [];

  return { findings: findings.slice(0, 8), summary };
}

/* ------------------------------------------------------------------ */
/* Scene image brief                                                   */
/* ------------------------------------------------------------------ */

/** One balloon the director placed in the upper corners of the frame. */
export interface SceneImageBubble {
  speaker: string;
  text: string;
  /** Center of the balloon, in percent of the frame. */
  x: number;
  y: number;
}

export interface SceneImageBrief {
  available: boolean;
  model: string;
  /** Focused English image prompt. Empty when the director is unavailable. */
  visualPrompt: string;
  bubbles: SceneImageBubble[];
}

export interface SceneImageBriefOptions {
  signal?: AbortSignal;
  timeoutMs?: number;
  /**
   * Rows the caller already read. The image route loads the project, scene and
   * cast for its own checks, so passing them here saves three extra queries
   * on every drawn panel.
   */
  context?: { project: Project; scene: Scene; characters: Character[] };
}

/** The model must leave the art free of lettering; the overlay adds Arabic. */
export const NO_TEXT_CLAUSE =
  "no speech bubbles, no dialogue boxes, no text, no captions, no letters, clean borderless illustration only";

/**
 * The brief is an enhancement, not a gate: the image route always has the
 * local English prompt builder to fall back on, so this budget stays short.
 */
const IMAGE_BRIEF_TIMEOUT_MS = 12_000;
/** Groq converts the Arabic brief to English when Gemini is slow or down. */
const IMAGE_BRIEF_GROQ_TIMEOUT_MS = 8_000;
const MAX_SCENE_TEXT = 4000;

const IMAGE_DIRECTOR_SYSTEM = [
  "You are the visual director for an Arabic manga studio.",
  "You receive ONE active scene and the looks of the characters who appear in it. Nothing else exists for you.",
  "Never use another scene, never add a character who is not listed, and never invent plot.",
  'Return JSON only: {"visualPrompt": "...", "bubbles": [{"speaker": "...", "text": "...", "x": 24, "y": 18}]}',
  "",
  "visualPrompt rules:",
  "- English, 100 to 160 words, one cinematic comic/manga illustration prompt that draws the EXACT scene text given.",
  "- Read the scene text line by line first, then pick the single key visual moment that is actually written there. Draw that written moment, never a poster, a metaphor, a backstory or an event that is not in the text.",
  "- Use only the characters listed under CHARACTERS IN THIS SCENE. Never add a person, a crowd, a creature, a vehicle or a companion that the scene text does not name.",
  "- Include the concrete props the scene text names (weapon, door, cup, letter, device, furniture...) in the position and condition the text gives them. Never invent props that are not written.",
  "- State the exact setting and background: the location, time of day, weather and one or two background details the text supports. If the text gives no location, keep the background minimal and neutral.",
  "- Describe each listed character with the exact appearance, clothing, hair and colours given under CHARACTERS IN THIS SCENE, never a different outfit. Add only the pose, gesture and expression this written moment needs.",
  "- Describe lighting that matches the written scene and time of day: the direction and colour of the key light, a rim light, deep shadows, dust, rain or haze, and the mood it creates.",
  "- Open with the shot: name the camera angle and the composition (low-angle hero shot, over-the-shoulder, Dutch tilt, tight close-up on the eyes, wide establishing shot). Never a flat eye-level portrait.",
  "- Follow the art style and palette exactly: full colour for a colour style, black-and-white screentone for an ink style. Never add colour the style does not name.",
  "- Ask for detailed expressive faces, clean linework in the style's own colours and a print-ready comic finish.",
  "- Keep the upper corners clear: leave headroom and sky or empty space there for speech balloons, and never cover a face.",
  `- End with exactly: ${NO_TEXT_CLAUSE}`,
  "- No readable text of any language inside the picture, no empty balloons, no captions. English words only in your answer: never copy Arabic letters into visualPrompt.",
  "",
  "bubbles rules:",
  "- 1 to 3 spoken Arabic lines, taken from this scene's own dialogue: 2 to 6 words each, 30 characters maximum.",
  "- speech bubbles only. Never a narration box, never a scene description, never a summary of the panel.",
  "- speaker is the character name exactly as written in the scene, and that name never appears inside the line text.",
  "- Place them in the upper corners so faces stay uncovered: x is 24 (left) or 76 (right), y is between 12 and 24.",
  "- If the scene has no usable spoken line, return one inner thought of 2 to 4 words, or an empty bubbles array.",
].join("\n");

/** Characters who actually appear in this scene, by id or by written name. */
function presentCharacters(scene: Scene, characters: Character[]): Character[] {
  const ids = new Set<string>();
  const names = new Set<string>();
  for (const block of scene.blocks) {
    if (block.character_id) ids.add(block.character_id);
    if (block.speaker_name) names.add(block.speaker_name.trim());
  }

  const present = characters.filter(
    (character) => ids.has(character.id) || names.has(character.name.trim()),
  );
  if (present.length > 0) return present.slice(0, 4);

  // A scene with no dialogue yet still needs its lead in the frame.
  const lead = characters.find((character) => character.role === "protagonist");
  return lead ? [lead] : [];
}

/* ------------------------------------------------------------------ */
/* Visual tags (English, batch-generated)                              */
/* ------------------------------------------------------------------ */

/**
 * The image prompt builder filters Arabic out, so an Arabic appearance_prompt
 * used to reach the image model as an empty line. These tags are the short
 * English bridge: one tag per present character (<= 20 words) and one world
 * style tag per project, generated in one call and saved for every later draw.
 */
const VISUAL_TAG_MAX_WORDS = 20;
const VISUAL_TAG_TIMEOUT_MS = 6_000;

const VISUAL_TAG_SYSTEM = [
  "You write short English visual tags for an Arabic manga studio image model.",
  "The rows arrive in Arabic. Translate their meaning into concise English; never copy an Arabic letter into your answer.",
  'Return JSON only: {"worldStyleTag":"...","characters":[{"name":"...","visualTag":"..."}]}',
  "worldStyleTag: at most 20 English words that describe the art style, linework, colour palette and mood of the project's style lock.",
  "visualTag: at most 20 English words per character that describe visible appearance only: age range and gender, hair, face, build, clothing and colours, using what the appearance and bio rows say.",
  "Never invent plot, actions, props or clothing that the rows do not mention. When a row is vague, keep the tag short and neutral.",
  "Answer for exactly the characters requested, with each name copied exactly as given.",
].join("\n");

export interface VisualTagContext {
  project: Project;
  characters: Character[];
}

function parseJsonObject(text: string): Record<string, unknown> | null {
  const cleaned = text.replace(/^```(?:json)?/i, "").replace(/```$/, "").trim();
  const start = cleaned.indexOf("{");
  const end = cleaned.lastIndexOf("}");
  if (start < 0 || end <= start) return null;
  try {
    const raw = JSON.parse(cleaned.slice(start, end + 1));
    return raw && typeof raw === "object" && !Array.isArray(raw)
      ? (raw as Record<string, unknown>)
      : null;
  } catch {
    return null;
  }
}

function cleanEnglishTag(value: unknown): string {
  if (typeof value !== "string") return "";
  const ascii = hasArabic(value) ? englishOnly(value) : value;
  const clean = ascii.replace(/\s+/g, " ").trim();
  if (!clean) return "";
  const words = clean.split(" ");
  return words.length > VISUAL_TAG_MAX_WORDS
    ? words.slice(0, VISUAL_TAG_MAX_WORDS).join(" ").replace(/[,;:.]+$/, "")
    : clean;
}

/** One JSON model call: Gemini orchestrator first, Groq as the English fallback. */
async function callJsonModel(input: {
  system: string;
  content: string;
  maxTokens: number;
  temperature: number;
  timeoutMs: number;
  signal?: AbortSignal;
}): Promise<string> {
  const apiKey = process.env.GEMINI_ORCHESTRATOR_API_KEY;
  if (apiKey) {
    const timeout = AbortSignal.timeout(input.timeoutMs);
    const composed = input.signal ? AbortSignal.any([input.signal, timeout]) : timeout;
    try {
      const model = process.env.GEMINI_ORCHESTRATOR_MODEL || DIRECTOR_MODEL;
      const response = await fetch(
        `${DIRECTOR_ENDPOINT}/${encodeURIComponent(model)}:generateContent`,
        {
          method: "POST",
          headers: { "Content-Type": "application/json", "x-goog-api-key": apiKey },
          body: JSON.stringify({
            systemInstruction: { parts: [{ text: input.system }] },
            contents: [{ role: "user", parts: [{ text: input.content }] }],
            generationConfig: {
              temperature: input.temperature,
              maxOutputTokens: input.maxTokens,
              responseMimeType: "application/json",
            },
          }),
          signal: composed,
        },
      );
      if (response.ok) {
        const payload = (await response.json()) as GeminiGenerateReply;
        if (!payload.promptFeedback?.blockReason) {
          const text = (payload.candidates?.[0]?.content?.parts ?? [])
            .map((part) => part.text ?? "")
            .join("")
            .trim();
          if (text) return text;
        }
      }
    } catch (error) {
      console.warn(`[origin] orchestrator json call failed: ${String(error)}`);
    }
  }

  const provider = buildTextProvider("groq");
  if (!provider) return "";
  const timeout = AbortSignal.timeout(input.timeoutMs);
  const composed = input.signal ? AbortSignal.any([input.signal, timeout]) : timeout;
  let text = "";
  try {
    for await (const delta of provider.stream(
      {
        system: input.system,
        messages: [{ role: "user", content: input.content }],
        temperature: input.temperature,
        maxTokens: input.maxTokens,
        json: true,
      },
      composed,
    )) {
      text += delta;
    }
  } catch (error) {
    console.warn(`[origin] orchestrator json fallback failed: ${String(error)}`);
  }
  return text.trim();
}

/**
 * Fills the missing English visual tags for the present characters and the
 * project style lock, then saves them. Best-effort: a missing key, a bad
 * answer or an un-migrated column still returns usable in-memory tags when the
 * model answered, and returns the input untouched when it did not.
 */
export async function ensureVisualTags(
  supabase: SupabaseClient,
  project: Project,
  scene: Scene,
  characters: Character[],
  options: { signal?: AbortSignal } = {},
): Promise<VisualTagContext> {
  try {
    const present = presentCharacters(scene, characters);
    const needWorld = !project.world_style_tag?.trim();
    const missing = present.filter((character) => !character.visual_tag?.trim());
    if (!needWorld && missing.length === 0) return { project, characters };

    const content = [
      `PROJECT STYLE LOCK\nDescriptor: ${project.style_lock.descriptor || "(none)"}\nPalette: ${project.style_lock.palette.join(" ") || "(none)"}\nAvoid: ${project.style_lock.negative || "(none)"}\nGenre: ${project.genre} · Tone: ${project.tone}`,
      missing.length > 0
        ? `CHARACTERS TO TAG\n${missing
            .map(
              (character) =>
                `- ${character.name} (${character.role}): appearance: ${clip(character.appearance_prompt, 400) || "(none)"} | bio: ${clip(character.bio, 240) || "(none)"}`,
            )
            .join("\n")}`
        : "CHARACTERS TO TAG: none",
      "Return one JSON object now.",
    ].join("\n\n");

    // One overall 6s budget: the Gemini attempt and the Groq fallback share it.
    const budget = AbortSignal.timeout(VISUAL_TAG_TIMEOUT_MS);
    const composed = options.signal ? AbortSignal.any([options.signal, budget]) : budget;
    const text = await callJsonModel({
      system: VISUAL_TAG_SYSTEM,
      content,
      maxTokens: 600,
      temperature: 0.2,
      timeoutMs: VISUAL_TAG_TIMEOUT_MS,
      signal: composed,
    });
    const parsed = parseJsonObject(text);
    if (!parsed) return { project, characters };

    const worldTag = needWorld ? cleanEnglishTag(parsed.worldStyleTag) : "";

    const entries = Array.isArray(parsed.characters) ? parsed.characters : [];
    const byName = new Map<string, string>();
    const orderedTags: string[] = [];
    for (const item of entries) {
      if (!item || typeof item !== "object") continue;
      const row = item as Record<string, unknown>;
      const tag = cleanEnglishTag(row.visualTag);
      if (!tag) continue;
      orderedTags.push(tag);
      if (typeof row.name === "string" && row.name.trim()) {
        byName.set(row.name.trim(), tag);
      }
    }

    const generated = new Map<string, string>();
    for (const character of missing) {
      const tag = byName.get(character.name.trim()) || "";
      if (tag) generated.set(character.id, tag);
    }
    // Some models answer without the name fields: fall back to list order.
    if (generated.size === 0 && orderedTags.length === missing.length) {
      missing.forEach((character, index) => {
        generated.set(character.id, orderedTags[index]);
      });
    }

    // The tags are returned in memory now; saving them is not critical to this
    // draw, so all updates run after the response and in parallel.
    if (worldTag || generated.size > 0) {
      runAfterResponse(async () => {
        const writes: Promise<void>[] = [];
        if (worldTag) {
          writes.push(
            (async () => {
              const { error } = await supabase
                .from("projects")
                .update({ world_style_tag: worldTag })
                .eq("id", project.id);
              if (error) console.warn(`[origin] world_style_tag save failed: ${error.message}`);
            })(),
          );
        }
        for (const [id, tag] of generated) {
          writes.push(
            (async () => {
              const { error } = await supabase
                .from("characters")
                .update({ visual_tag: tag })
                .eq("id", id);
              if (error) console.warn(`[origin] visual_tag save failed: ${error.message}`);
            })(),
          );
        }
        await Promise.all(writes);
      });
    }

    return {
      project: worldTag ? { ...project, world_style_tag: worldTag } : project,
      characters: characters.map((character) => {
        const tag = generated.get(character.id);
        return tag ? { ...character, visual_tag: tag } : character;
      }),
    };
  } catch (error) {
    console.warn(`[origin] visual tag generation failed: ${String(error)}`);
    return { project, characters };
  }
}

/** Keeps the last good English brief on the scene, after the response. */
function saveVisualBrief(
  supabase: SupabaseClient,
  sceneId: string,
  visualBrief: string,
): void {
  runAfterResponse(async () => {
    try {
      const { error } = await supabase
        .from("scenes")
        .update({ visual_brief: visualBrief })
        .eq("id", sceneId);
      if (error) console.warn(`[origin] visual_brief save failed: ${error.message}`);
    } catch (error) {
      console.warn(`[origin] visual_brief save failed: ${String(error)}`);
    }
  });
}

function clamp(value: number, min: number, max: number): number {
  return Math.min(max, Math.max(min, value));
}

function parseSceneImageBrief(
  text: string,
): { visualPrompt: string; bubbles: SceneImageBubble[] } | null {
  const json = text.replace(/^```(?:json)?/i, "").replace(/```$/, "").trim();
  let raw: unknown;
  try {
    raw = JSON.parse(json);
  } catch {
    return null;
  }
  if (!raw || typeof raw !== "object") return null;

  const record = raw as { visualPrompt?: unknown; bubbles?: unknown };
  if (typeof record.visualPrompt !== "string" || !record.visualPrompt.trim()) {
    return null;
  }

  let visualPrompt = record.visualPrompt.trim().replace(/\s+/g, " ");
  if (!/no speech bubbles/i.test(visualPrompt)) {
    visualPrompt = `${visualPrompt.replace(/[.\s]+$/, "")}. ${NO_TEXT_CLAUSE}.`;
  }

  const bubbles = Array.isArray(record.bubbles)
    ? record.bubbles.flatMap((item): SceneImageBubble[] => {
        if (!item || typeof item !== "object") return [];
        const candidate = item as Record<string, unknown>;
        const line = typeof candidate.text === "string" ? candidate.text.trim() : "";
        if (!line) return [];
        return [
          {
            speaker:
              typeof candidate.speaker === "string"
                ? candidate.speaker.trim().slice(0, 80)
                : "",
            text: line.slice(0, 90),
            x: clamp(typeof candidate.x === "number" ? candidate.x : 24, 16, 84),
            y: clamp(typeof candidate.y === "number" ? candidate.y : 18, 10, 30),
          },
        ];
      })
    : [];

  return { visualPrompt: visualPrompt.slice(0, 1600), bubbles: bubbles.slice(0, 3) };
}

/**
 * Groq speaks the same JSON contract as the Gemini director.
 *
 * The brief is written in Arabic, so a provider that only sees the raw rows
 * would copy Arabic into the prompt. Groq reads the Arabic and answers in
 * English, which is the language the image models must receive.
 */
const GROQ_BRIEF_SYSTEM = [
  "You convert an Arabic manga scene brief into one English image prompt.",
  "The scene text, the character looks and the art style arrive in Arabic. Translate their meaning into English; never copy an Arabic letter into your answer.",
  "Answer with JSON only, in the shape described below.",
  "",
  IMAGE_DIRECTOR_SYSTEM,
].join("\n");

/** Fallback lanes when Gemini fails or returns unusable output. */
const IMAGE_BRIEF_FALLBACK_PROVIDERS = ["groq", "nvidia", "openrouter"] as const;

/** One provider pass: Arabic brief in, English prompt and Arabic balloons out. */
async function providerImageBrief(
  providerName: string,
  content: string,
  signal: AbortSignal,
): Promise<{ visualPrompt: string; bubbles: SceneImageBubble[] } | null> {
  const provider = buildTextProvider(providerName);
  if (!provider) return null;

  let text = "";
  for await (const delta of provider.stream(
    {
      system: GROQ_BRIEF_SYSTEM,
      messages: [{ role: "user", content }],
      temperature: 0.3,
      maxTokens: 900,
      json: true,
    },
    signal,
  )) {
    text += delta;
  }

  return parseSceneImageBrief(text);
}

/** A prompt with an empty STORY/BEAT/SCRIPT BEATS/CAST label is not usable. */
function hasEmptyLabel(prompt: string): boolean {
  return /(?:STORY|BEAT|SCRIPT BEATS|CAST|SUMMARY)[^\S\n]*:[^\S\n]*(?:\n|$)/i.test(prompt);
}

/**
 * The scene-focused visual director.
 *
 * The strict focus rule is the point of this function: it sends the model the
 * active scene and the appearance of the characters standing in it — never the
 * world summary, never another scene, never the rest of the cast. The answer is
 * the image prompt plus the Arabic lines for the balloons the overlay draws.
 */
export async function buildSceneImageBrief(
  projectId: string,
  sceneId: string,
  sceneText: string,
  supabase: SupabaseClient,
  options: SceneImageBriefOptions = {},
): Promise<SceneImageBrief> {
  const apiKey = process.env.GEMINI_ORCHESTRATOR_API_KEY;
  const model = process.env.GEMINI_ORCHESTRATOR_MODEL || DIRECTOR_MODEL;
  const empty: SceneImageBrief = { available: false, model, visualPrompt: "", bubbles: [] };

  let project: Project;
  let scene: Scene;
  let characters: Character[];

  if (options.context) {
    ({ project, scene, characters } = options.context);
    if (scene.id !== sceneId || scene.project_id !== projectId) return empty;
  } else {
    const [projectRes, sceneRes, charactersRes] = await Promise.all([
      supabase.from("projects").select("*").eq("id", projectId).maybeSingle(),
      supabase.from("scenes").select("*").eq("id", sceneId).maybeSingle(),
      supabase
        .from("characters")
        .select("*")
        .eq("project_id", projectId)
        .order("sort_order"),
    ]);

    if (projectRes.error || sceneRes.error || charactersRes.error) return empty;
    if (!projectRes.data || !sceneRes.data) return empty;

    scene = toScene(sceneRes.data as SceneRow);
    if (scene.project_id !== projectId) return empty;

    project = toProject(projectRes.data as ProjectRow);
    characters = ((charactersRes.data ?? []) as CharacterRow[]).map(toCharacter);
  }

  const cast = presentCharacters(scene, characters);

  const style = project.style_lock;
  const styleText = project.world_style_tag?.trim() || clip(style.descriptor, 220);
  const styleLine = [
    styleText ? `Art style: ${styleText}` : "",
    style.palette.length ? `Palette: ${style.palette.slice(0, 6).join(" ")}` : "",
    style.negative ? `Avoid: ${clip(style.negative, 160)}` : "",
  ]
    .filter(Boolean)
    .join("\n");

  const content = [
    `ACTIVE SCENE (the only scene you may use)\nTitle: ${scene.title || "(untitled)"}\nStatus: ${scene.status}\nBeat: ${clip(scene.beat, 300)}\nText:\n${sceneText.slice(0, MAX_SCENE_TEXT)}`,
    cast.length > 0
      ? `CHARACTERS IN THIS SCENE (looks only)\n${cast
          .map(
            (character) =>
              `- ${character.name}: ${clip((character.visual_tag || character.appearance_prompt || "").trim(), 260) || "no look recorded"}`,
          )
          .join("\n")}`
      : "CHARACTERS IN THIS SCENE: none recorded. Draw the setting only.",
    styleLine,
    "SHOT DIRECTION: choose the single key visual moment that is actually written in the scene text above, place only the listed characters in it, and light it like a film frame. Do not invent events, characters or props that are not written.",
    `Return one JSON object now. The visualPrompt must end with: ${NO_TEXT_CLAUSE}`,
  ]
    .filter(Boolean)
    .join("\n\n");

  /**
   * Plain-text English fallback built from the English visual tags and style
   * lock only. It never runs englishOnly() on Arabic scene prose, and every
   * STORY/BEAT/SCRIPT BEATS/CAST label stays non-empty.
   */
  const localFallback = (): SceneImageBrief => ({
    available: true,
    model: "local-fallback",
    visualPrompt: buildMangaImagePrompt({ project, scene, characters }),
    bubbles: [],
  });

  /**
   * Fallback chain when Gemini times out, fails, or leaks Arabic/useless text:
   * Groq, then NVIDIA, then OpenRouter, then the local plain-text brief.
   */
  const providerBrief = async (): Promise<SceneImageBrief> => {
    for (const name of IMAGE_BRIEF_FALLBACK_PROVIDERS) {
      try {
        const timeout = AbortSignal.timeout(IMAGE_BRIEF_GROQ_TIMEOUT_MS);
        const composedSignal = options.signal
          ? AbortSignal.any([options.signal, timeout])
          : timeout;
        const translated = await providerImageBrief(name, content, composedSignal);
        if (
          !translated ||
          hasArabic(translated.visualPrompt) ||
          hasEmptyLabel(translated.visualPrompt)
        ) {
          continue;
        }
        saveVisualBrief(supabase, scene.id, translated.visualPrompt);
        return {
          available: true,
          model: `${name}/${providerModels()[name] ?? "default"}`,
          ...translated,
        };
      } catch (error) {
        console.warn(`[origin] image brief ${name} fallback failed: ${String(error)}`);
      }
    }
    return localFallback();
  };

  // No Gemini key is not a dead end: the fallback lanes still write the prompt.
  if (!apiKey) return await providerBrief();

  const timeout = AbortSignal.timeout(options.timeoutMs ?? IMAGE_BRIEF_TIMEOUT_MS);
  const composed = options.signal
    ? AbortSignal.any([options.signal, timeout])
    : timeout;

  try {
    const response = await fetch(
      `${DIRECTOR_ENDPOINT}/${encodeURIComponent(model)}:generateContent`,
      {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
          "x-goog-api-key": apiKey,
        },
        body: JSON.stringify({
          systemInstruction: { parts: [{ text: IMAGE_DIRECTOR_SYSTEM }] },
          contents: [{ role: "user", parts: [{ text: content }] }],
          generationConfig: {
            temperature: 0.45,
            maxOutputTokens: 1000,
            responseMimeType: "application/json",
          },
        }),
        signal: composed,
      },
    );

    if (!response.ok) {
      const detail = await response.text().catch(() => "");
      console.warn(`[origin] image brief ${response.status}: ${detail.slice(0, 160)}`);
      return await providerBrief();
    }

    const payload = (await response.json()) as GeminiGenerateReply;
    if (payload.promptFeedback?.blockReason) return await providerBrief();

    const text = (payload.candidates?.[0]?.content?.parts ?? [])
      .map((part) => part.text ?? "")
      .join("")
      .trim();
    const parsed = parseSceneImageBrief(text);
    // A director that echoes the Arabic rows or leaves a label empty is not usable.
    if (
      !parsed ||
      hasArabic(parsed.visualPrompt) ||
      hasEmptyLabel(parsed.visualPrompt)
    ) {
      return await providerBrief();
    }

    saveVisualBrief(supabase, scene.id, parsed.visualPrompt);
    return { available: true, model, ...parsed };
  } catch (error) {
    // The local prompt builder stays the last resort, after the provider lanes.
    console.warn(`[origin] image brief failed: ${String(error)}`);
    return await providerBrief();
  }
}
