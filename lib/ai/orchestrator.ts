import type { SupabaseClient } from "@supabase/supabase-js";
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
import { hasArabic } from "./prompts/image";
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

type SceneSummaryRow = Pick<
  SceneRow,
  "id" | "order_index" | "title" | "beat" | "status" | "summary"
>;

function compactScript(scene: Scene): string {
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

  return clipTail(lines.join("\n"), MAX_SCRIPT_CHARS);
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
  });
}

/**
 * One concurrent read of everything a model needs about this world: the
 * project, the Bible (world rules + characters), the active scene and the
 * timeline it sits in. The caller gets both the domain objects it needs for
 * prompts and the compressed packet the lanes pass to the model, so a request
 * never pays for the same rows twice.
 */
export async function buildCompactStoryContext(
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
    // Only the timeline columns: never the blocks of another scene.
    supabase
      .from("scenes")
      .select("id, order_index, title, beat, status, summary")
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
  const timeline = ((scenesRes.data ?? []) as SceneSummaryRow[]).map((row) => ({
    id: row.id,
    order: row.order_index ?? 0,
    title: clip(row.title ?? "", 80),
    status: asStatus(row.status),
    beat: clip(row.beat ?? "", MAX_BEAT_CHARS),
    summary: clip(row.summary ?? "", MAX_SUMMARY_CHARS),
  }));

  return {
    project,
    scene,
    characters,
    packet: compactPacket({ project, scene, characters, timeline }),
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
  /** Built once by `buildCompactStoryContext`. Sent with the single call. */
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
  "- English, 90 to 140 words, one cinematic comic/manga illustration prompt for this scene only.",
  "- Open with the shot: name the camera angle and the composition (low-angle hero shot, over-the-shoulder, Dutch tilt, tight close-up on the eyes, wide establishing shot). Never a flat eye-level portrait.",
  "- Describe the location, time of day, weather, and one or two concrete background details that put the reader in the place.",
  "- Describe dramatic cinematic lighting: the direction and colour of the key light, a rim light, deep shadows, dust or rain in the air, and the mood it creates.",
  "- Describe each listed character with the outfit, colours and hair exactly as given, plus the pose, gesture and expression for this beat.",
  "- Follow the art style and palette exactly: full colour for a colour style, black-and-white screentone for an ink style. Never add colour the style does not name.",
  "- Choose the pose and the energy the beat needs: a still, tense frame or a moving one, whichever tells this moment best.",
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

/** One Groq pass: Arabic brief in, English prompt and Arabic balloon lines out. */
async function groqImageBrief(
  content: string,
  signal: AbortSignal,
): Promise<{ visualPrompt: string; bubbles: SceneImageBubble[] } | null> {
  const provider = buildTextProvider("groq");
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
  const styleLine = [
    style.descriptor ? `Art style: ${style.descriptor.slice(0, 220)}` : "",
    style.palette.length ? `Palette: ${style.palette.slice(0, 6).join(" ")}` : "",
  ]
    .filter(Boolean)
    .join("\n");

  const content = [
    `ACTIVE SCENE (the only scene you may use)\nTitle: ${scene.title || "(untitled)"}\nStatus: ${scene.status}\nBeat: ${clip(scene.beat, 300)}\nText:\n${sceneText.slice(0, MAX_SCENE_TEXT)}`,
    cast.length > 0
      ? `CHARACTERS IN THIS SCENE (looks only)\n${cast
          .map(
            (character) =>
              `- ${character.name}: ${clip(character.appearance_prompt, 260) || "no look recorded"}`,
          )
          .join("\n")}`
      : "CHARACTERS IN THIS SCENE: none recorded. Draw the setting only.",
    styleLine,
    "SHOT DIRECTION: pick the single strongest camera angle for this beat, place the characters inside it, and light it like a film frame. Draw the beat that is happening now, not a poster.",
    `Return one JSON object now. The visualPrompt must end with: ${NO_TEXT_CLAUSE}`,
  ]
    .filter(Boolean)
    .join("\n\n");

  /** English brief from Groq, used when Gemini times out, fails or leaks Arabic. */
  const groqBrief = async (): Promise<SceneImageBrief> => {
    try {
      const timeout = AbortSignal.timeout(IMAGE_BRIEF_GROQ_TIMEOUT_MS);
      const composedSignal = options.signal
        ? AbortSignal.any([options.signal, timeout])
        : timeout;
      const translated = await groqImageBrief(content, composedSignal);
      if (!translated || hasArabic(translated.visualPrompt)) return empty;
      return {
        available: true,
        model: `groq/${providerModels().groq}`,
        ...translated,
      };
    } catch (error) {
      console.warn(`[origin] image brief groq fallback failed: ${String(error)}`);
      return empty;
    }
  };

  // No Gemini key is not a dead end: Groq still writes the English prompt.
  if (!apiKey) return await groqBrief();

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
      return await groqBrief();
    }

    const payload = (await response.json()) as GeminiGenerateReply;
    if (payload.promptFeedback?.blockReason) return await groqBrief();

    const text = (payload.candidates?.[0]?.content?.parts ?? [])
      .map((part) => part.text ?? "")
      .join("")
      .trim();
    const parsed = parseSceneImageBrief(text);
    // A director that echoes the Arabic rows is not usable by an image model.
    if (!parsed || hasArabic(parsed.visualPrompt)) return await groqBrief();

    return { available: true, model, ...parsed };
  } catch (error) {
    // The local prompt builder stays the last resort, after the Groq pass.
    console.warn(`[origin] image brief failed: ${String(error)}`);
    return await groqBrief();
  }
}
