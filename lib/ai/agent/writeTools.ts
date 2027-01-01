import type { SupabaseClient } from "@supabase/supabase-js";
import {
  toCanon,
  toCharacter,
  toScene,
  type CharacterRow,
  type SceneRow,
} from "@/lib/data/supabase/rows";
import { AGENT_CARD_APPLY_ERROR_MESSAGE } from "./messages";
import {
  isAgentWriteTool,
  type AgentCard,
  type AgentCardDiff,
  type AgentToolCall,
  type AgentToolResult,
  type AgentWriteToolName,
  type JsonObject,
  type JsonValue,
} from "./types";

/**
 * Write proposal tools for the story agent.
 *
 * A write tool never mutates story tables during chat. It validates the
 * request under the caller's RLS, builds a normalized payload, computes the
 * before/after diff where useful, and inserts one `pending` row into
 * `agent_cards`. The story changes only later, when the writer approves the
 * card through the decision route's atomic RPC.
 */

export interface WriteToolContext {
  supabase: SupabaseClient;
  conversationId: string;
  projectId: string | null;
}

export interface WriteToolOutcome {
  result: AgentToolResult;
  card: AgentCard | null;
}

export interface AgentCardRow {
  id: string;
  conversation_id: string;
  project_id: string | null;
  tool_name: string;
  title: string | null;
  summary: string | null;
  payload: unknown;
  diff: unknown;
  status: string;
  result: unknown;
  error: string | null;
  created_at: string;
  decided_at: string | null;
}

const UUID_RE =
  /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
const ROLES = new Set(["protagonist", "antagonist", "ally", "mentor", "other"]);
const BLOCK_TYPES = new Set(["action", "dialogue", "parenthetical", "transition"]);
const SCENE_STATUSES = new Set(["beats", "draft", "script", "locked"]);
const ROLE_LABELS: Record<string, string> = {
  protagonist: "البطل",
  antagonist: "الخصم",
  ally: "حليف",
  mentor: "مرشد",
  other: "أخرى",
};
const SCENE_STATUS_LABELS: Record<string, string> = {
  beats: "أفكار",
  draft: "مسودة",
  script: "نص",
  locked: "مقفل",
};
const SECRET_STATUS_LABELS: Record<string, string> = {
  hidden: "مخفي",
  revealed: "مكشوف",
};

function roleLabel(role: string): string {
  return ROLE_LABELS[role] ?? role;
}

function sceneStatusLabel(status: string): string {
  return SCENE_STATUS_LABELS[status] ?? status;
}

function secretStatusLabel(status: string): string {
  return SECRET_STATUS_LABELS[status] ?? status;
}

function asObject(value: unknown): JsonObject {
  if (!value || typeof value !== "object" || Array.isArray(value)) return {};
  return value as JsonObject;
}

function isRecord(value: unknown): value is Record<string, JsonValue> {
  return Boolean(value) && typeof value === "object" && !Array.isArray(value);
}

function clip(value: string, max: number): string {
  const text = value.trim();
  return text.length > max ? `${text.slice(0, max - 1)}…` : text;
}

function text(value: JsonValue | undefined, max: number): string {
  return typeof value === "string" ? clip(value, max) : "";
}

function rawText(value: JsonValue | undefined, max: number): string {
  return typeof value === "string" ? value.trim().slice(0, max) : "";
}

function positiveInt(value: JsonValue | undefined): number | null | undefined {
  if (value === undefined || value === null) return undefined;
  if (typeof value !== "number" || !Number.isFinite(value)) return null;
  const rounded = Math.floor(value);
  return rounded >= 1 && rounded === value ? rounded : null;
}

function fail(error: string): WriteToolOutcome {
  return { result: { ok: false, error }, card: null };
}

export function mapAgentCardRow(row: AgentCardRow): AgentCard | null {
  const tool = typeof row.tool_name === "string" ? row.tool_name.trim() : "";
  if (!row.id || !row.conversation_id || !isAgentWriteTool(tool)) return null;

  const payload = asObject(row.payload);
  const diffRaw = isRecord(row.diff) ? row.diff : null;
  const diff: AgentCardDiff | null =
    diffRaw &&
    typeof diffRaw.before === "string" &&
    typeof diffRaw.after === "string"
      ? {
          before: diffRaw.before,
          after: diffRaw.after,
          ...(typeof diffRaw.label === "string" && diffRaw.label
            ? { label: diffRaw.label }
            : {}),
        }
      : null;

  const base = {
    id: row.id,
    conversationId: row.conversation_id,
    projectId: row.project_id,
    tool: tool as AgentWriteToolName,
    title: row.title ?? "",
    summary: row.summary ?? "",
    payload,
    diff,
    createdAt: row.created_at,
  };

  switch (row.status) {
    case "pending":
      return {
        ...base,
        status: "pending",
        result: null,
        error: null,
        decidedAt: null,
      };
    case "applied":
      return {
        ...base,
        status: "applied",
        result: asObject(row.result),
        error: null,
        decidedAt: row.decided_at ?? row.created_at,
      };
    case "rejected":
      return {
        ...base,
        status: "rejected",
        result: null,
        error: null,
        decidedAt: row.decided_at ?? row.created_at,
      };
    case "failed":
      return {
        ...base,
        status: "failed",
        result: null,
        error: AGENT_CARD_APPLY_ERROR_MESSAGE,
        decidedAt: row.decided_at ?? null,
      };
    default:
      return null;
  }
}

interface CardDraft {
  tool: AgentWriteToolName;
  /** undefined uses the conversation project; null makes a global card. */
  projectId?: string | null;
  title: string;
  summary: string;
  payload: JsonObject;
  diff?: AgentCardDiff | null;
}

async function createPendingCard(
  ctx: WriteToolContext,
  draft: CardDraft,
): Promise<WriteToolOutcome> {
  const { data, error } = await ctx.supabase
    .from("agent_cards")
    .insert({
      conversation_id: ctx.conversationId,
      project_id: draft.projectId === undefined ? ctx.projectId : draft.projectId,
      tool_name: draft.tool,
      title: clip(draft.title, 160),
      summary: clip(draft.summary, 600),
      payload: draft.payload,
      diff: draft.diff ?? null,
      status: "pending",
    })
    .select("*")
    .maybeSingle();

  if (error || !data) {
    if (error) console.warn(`[origin] agent card insert failed: ${error.message}`);
    return fail("Could not create the approval card.");
  }
  const card = mapAgentCardRow(data as AgentCardRow);
  if (!card) return fail("Could not read the created approval card.");

  return {
    result: {
      ok: true,
      data: {
        card_id: card.id,
        status: "pending",
        tool: card.tool,
        title: card.title,
        message:
          "Pending user approval. No story data has changed yet. Tell the writer what the card proposes.",
      },
    },
    card,
  };
}

async function loadSceneByNumber(
  supabase: SupabaseClient,
  projectId: string,
  sceneNumber: number,
): Promise<{ ok: true; scene: ReturnType<typeof toScene> } | { ok: false; error: string }> {
  const { data, error } = await supabase
    .from("scenes")
    .select("*")
    .eq("project_id", projectId)
    .order("order_index", { ascending: true })
    .order("created_at", { ascending: true })
    .range(sceneNumber - 1, sceneNumber - 1);
  if (error) {
    console.warn(`[origin] agent write-tool scene read failed: ${error.message}`);
    return { ok: false, error: `Could not read scene ${sceneNumber}.` };
  }
  const row = Array.isArray(data) ? data[0] : data;
  if (!row) return { ok: false, error: `Scene ${sceneNumber} was not found.` };
  return { ok: true, scene: toScene(row as SceneRow) };
}

interface SecretRow {
  id: string;
  title: string | null;
  content: string | null;
  status: string | null;
  reveal_scene_id: string | null;
}

interface RenderableBlock {
  type: string;
  text: string;
  speaker_name?: string | null;
}

function renderBlocks(blocks: RenderableBlock[]): string {
  return blocks
    .map((block) => {
      if (block.type === "dialogue") {
        return `${block.speaker_name ?? "?"}: ${block.text}`;
      }
      if (block.type === "parenthetical") return `(${block.text})`;
      if (block.type === "transition") return `[انتقال] ${block.text}`;
      return block.text;
    })
    .join("\n");
}

function renderScene(input: {
  title: string;
  beat: string;
  summary: string;
  status: string;
  blocks: RenderableBlock[];
}): string {
  return [
    `العنوان: ${input.title}`,
    `الفكرة: ${input.beat}`,
    `الملخص: ${input.summary}`,
    `الحالة: ${sceneStatusLabel(input.status)}`,
    "",
    renderBlocks(input.blocks),
  ]
    .join("\n")
    .trim();
}

function renderCharacter(input: {
  name: string;
  role: string;
  bio: string;
  appearance_prompt: string;
  voice_card: { style: string; vocabulary: string; tics: string };
}): string {
  return [
    `الاسم: ${input.name}`,
    `الدور: ${roleLabel(input.role)}`,
    `النبذة: ${input.bio}`,
    `الوصف البصري: ${input.appearance_prompt}`,
    `بطاقة الصوت: ${[input.voice_card.style, input.voice_card.vocabulary, input.voice_card.tics]
      .filter(Boolean)
      .join(" · ")}`,
  ].join("\n");
}

function renderSecret(input: {
  title: string;
  content: string;
  status: string;
  reveal_scene_id: string | null;
}): string {
  return [
    `العنوان: ${input.title}`,
    `الحالة: ${secretStatusLabel(input.status)}`,
    `معرّف مشهد الكشف: ${input.reveal_scene_id ?? "(لا يوجد)"}`,
    `المحتوى: ${input.content}`,
  ].join("\n");
}

function normalizeBlocks(value: JsonValue | undefined): JsonObject[] | null {
  if (!Array.isArray(value)) return null;
  const blocks: JsonObject[] = [];
  for (const item of value) {
    if (!isRecord(item)) continue;
    const blockText = rawText(item.text, 4000);
    if (!blockText) continue;
    const blockType =
      typeof item.type === "string" && BLOCK_TYPES.has(item.type) ? item.type : "action";
    const id =
      typeof item.id === "string" && item.id.trim()
        ? item.id.trim().slice(0, 120)
        : crypto.randomUUID();
    const speakerName =
      typeof item.speaker_name === "string" && item.speaker_name.trim()
        ? item.speaker_name.trim().slice(0, 80)
        : typeof item.speaker === "string" && item.speaker.trim()
          ? item.speaker.trim().slice(0, 80)
          : "";
    const characterId =
      typeof item.character_id === "string" && item.character_id.trim()
        ? item.character_id.trim().slice(0, 120)
        : "";
    blocks.push({
      id,
      type: blockType,
      text: blockText,
      ...(speakerName ? { speaker_name: speakerName } : {}),
      ...(characterId ? { character_id: characterId } : {}),
    });
    if (blocks.length >= 100) break;
  }
  return blocks;
}

function normalizedBlocksToRenderable(blocks: JsonObject[]): RenderableBlock[] {
  return blocks.flatMap((block): RenderableBlock[] => {
    const type = typeof block.type === "string" ? block.type : "action";
    const blockText = typeof block.text === "string" ? block.text : "";
    if (!blockText) return [];
    return [
      {
        type,
        text: blockText,
        speaker_name:
          typeof block.speaker_name === "string" ? block.speaker_name : null,
      },
    ];
  });
}

const MAX_BLOCK_TEXT_CHARS = 4000;

/** Splits whole prose into clean action blocks so no text is dropped. */
function proseToBlocks(value: string): JsonObject[] {
  const trimmed = value.trim();
  if (!trimmed) return [];
  const blocks: JsonObject[] = [];
  let rest = trimmed;
  while (rest.length > 0 && blocks.length < 100) {
    let chunk = rest.slice(0, MAX_BLOCK_TEXT_CHARS);
    if (rest.length > MAX_BLOCK_TEXT_CHARS) {
      const cut = Math.max(chunk.lastIndexOf("\n"), chunk.lastIndexOf(" "));
      if (cut > MAX_BLOCK_TEXT_CHARS / 2) chunk = chunk.slice(0, cut);
    }
    const clean = chunk.trim();
    if (clean) {
      blocks.push({ id: crypto.randomUUID(), type: "action", text: clean });
    }
    rest = rest.slice(chunk.length).trimStart();
    if (!chunk.trim()) break;
  }
  return blocks;
}

/**
 * Resolves the prose blocks for a scene. Uses explicit blocks first, then
 * whole-prose aliases (text, content, prose), then a short fallback so a new
 * scene is never saved with zero words.
 */
function resolveSceneBlocks(
  rawBlocks: JsonValue | undefined,
  proseValues: Array<JsonValue | undefined>,
  fallbackText: string,
): JsonObject[] {
  let blocks = rawBlocks !== undefined ? normalizeBlocks(rawBlocks) ?? [] : [];
  if (blocks.length === 0) {
    for (const value of proseValues) {
      if (typeof value !== "string" || !value.trim()) continue;
      blocks = proseToBlocks(value);
      if (blocks.length > 0) break;
    }
  }
  if (blocks.length === 0 && fallbackText.trim()) {
    blocks = proseToBlocks(fallbackText);
  }
  return blocks;
}

/** Counts words across normalized blocks for the approval card summary. */
function countBlockWords(blocks: JsonObject[]): number {
  const joined = blocks
    .map((block) => (typeof block.text === "string" ? block.text : ""))
    .join(" ")
    .trim();
  if (!joined) return 0;
  return joined.split(/\s+/).filter(Boolean).length;
}

/** Arabic-tolerant name key: unifies alef/taa marbuta/alef maksura and spaces. */
function normalizeArabicName(value: string): string {
  return value
    .trim()
    .replace(/\s+/g, " ")
    .replace(/[أإآ]/g, "ا")
    .replace(/ة/g, "ه")
    .replace(/ى/g, "ي");
}

async function proposeCreateScene(
  ctx: WriteToolContext,
  args: JsonObject,
): Promise<WriteToolOutcome> {
  if (!ctx.projectId) return fail("create_scene needs an active project conversation.");
  const title = text(args.title, 160);
  const beat = text(args.beat, 1000);
  if (!title || !beat) return fail("title and beat are required.");
  const sceneNumber = positiveInt(args.scene_number);
  if (sceneNumber === null) return fail("scene_number must be a positive integer.");
  const summary = text(args.summary, 600);

  let status = "beats";
  if (args.status !== undefined && args.status !== null) {
    if (typeof args.status !== "string" || !SCENE_STATUSES.has(args.status)) {
      return fail("status must be beats, draft, script or locked.");
    }
    status = args.status;
  }

  // Accept safe aliases in case the model sends content or prose instead of
  // text. If all prose fields are missing, fall back to summary (when longer
  // than beat) or beat so the approved scene is never silently empty.
  const fallbackProse = summary.length > beat.length ? summary : beat;
  const blocks = resolveSceneBlocks(
    args.blocks,
    [args.text, args.content, args.prose],
    fallbackProse,
  );
  if (blocks.length > 0 && status === "beats") status = "draft";

  const wordCount = countBlockWords(blocks);
  const payload: JsonObject = {
    title,
    beat,
    ...(summary ? { summary } : {}),
    ...(sceneNumber !== undefined ? { scene_number: sceneNumber } : {}),
    status,
    blocks,
  };
  return createPendingCard(ctx, {
    tool: "create_scene",
    title: `إنشاء مشهد: ${title}`,
    summary: `مشهد جديد ${sceneNumber ? `#${sceneNumber}` : "في النهاية"}: ${clip(beat, 180)} (${blocks.length} مقطع، ${wordCount} كلمة)`,
    payload,
    diff: null,
  });
}

async function proposeUpdateScene(
  ctx: WriteToolContext,
  args: JsonObject,
): Promise<WriteToolOutcome> {
  if (!ctx.projectId) return fail("update_scene needs an active project conversation.");
  const sceneNumber = positiveInt(args.scene_number);
  if (sceneNumber === undefined || sceneNumber === null) {
    return fail("scene_number must be a positive integer.");
  }
  const lookup = await loadSceneByNumber(ctx.supabase, ctx.projectId, sceneNumber);
  if (!lookup.ok) return fail(lookup.error);
  const scene = lookup.scene;

  const patch: JsonObject = {};
  if (typeof args.title === "string" && args.title.trim()) {
    patch.title = clip(args.title, 160);
  }
  if (typeof args.beat === "string" && args.beat.trim()) {
    patch.beat = clip(args.beat, 2000);
  }
  if (typeof args.summary === "string") {
    patch.summary = clip(args.summary, 2000);
  }
  if (args.status !== undefined && args.status !== null) {
    if (typeof args.status !== "string" || !SCENE_STATUSES.has(args.status)) {
      return fail("status must be beats, draft, script or locked.");
    }
    patch.status = args.status;
  }

  let afterBlocks: JsonObject[] | null = null;
  if (args.blocks !== undefined) {
    const blocks = normalizeBlocks(args.blocks);
    if (!blocks || blocks.length === 0) {
      return fail("blocks must include at least one text block.");
    }
    patch.blocks = blocks;
    afterBlocks = blocks;
  } else {
    const proseSource = [args.text, args.content, args.prose].find(
      (value): value is string => typeof value === "string" && value.trim().length > 0,
    );
    if (proseSource) {
      const blocks = proseToBlocks(proseSource);
      patch.blocks = blocks;
      afterBlocks = blocks;
    }
  }

  const effectiveStatus =
    typeof patch.status === "string" ? patch.status : scene.status;
  if (afterBlocks !== null && effectiveStatus === "beats") {
    patch.status = "draft";
  }
  // The stored visual brief described the old text/look; drop it so the image
  // pipeline writes a fresh one for the updated scene.
  if (
    afterBlocks !== null ||
    patch.title !== undefined ||
    patch.beat !== undefined
  ) {
    patch.visual_brief = null;
  }

  if (Object.keys(patch).length === 0) {
    return fail("No scene changes were provided. Give title, beat, summary, status, blocks or text.");
  }

  const merged = {
    title: typeof patch.title === "string" ? patch.title : scene.title,
    beat: typeof patch.beat === "string" ? patch.beat : scene.beat,
    summary: typeof patch.summary === "string" ? patch.summary : scene.summary,
    status: typeof patch.status === "string" ? patch.status : scene.status,
    blocks:
      afterBlocks !== null
        ? normalizedBlocksToRenderable(afterBlocks)
        : scene.blocks.map((block) => ({
            type: block.type,
            text: block.text,
            speaker_name: block.speaker_name ?? null,
          })),
  };

  const diff: AgentCardDiff = {
    label: `المشهد ${sceneNumber}`,
    before: clip(
      renderScene({
        title: scene.title,
        beat: scene.beat,
        summary: scene.summary,
        status: scene.status,
        blocks: scene.blocks.map((block) => ({
          type: block.type,
          text: block.text,
          speaker_name: block.speaker_name ?? null,
        })),
      }),
      12_000,
    ),
    after: clip(
      renderScene({
        ...merged,
      }),
      12_000,
    ),
  };

  const reason = text(args.reason, 400);
  return createPendingCard(ctx, {
    tool: "update_scene",
    title: `تحديث المشهد #${sceneNumber}: ${merged.title || "(بدون عنوان)"}`,
    summary: reason || `اقتراح تعديلات على المشهد #${sceneNumber}.`,
    payload: {
      scene_id: scene.id,
      scene_number: sceneNumber,
      patch,
    },
    diff,
  });
}

async function proposeUpsertCharacter(
  ctx: WriteToolContext,
  args: JsonObject,
): Promise<WriteToolOutcome> {
  if (!ctx.projectId) return fail("upsert_character needs an active project conversation.");

  const characterId = rawText(args.character_id, 120).trim();
  const nameArg = text(args.name, 120);

  if (characterId && !UUID_RE.test(characterId)) {
    return fail("character_id must be a valid id.");
  }
  let existingRow: CharacterRow | null = null;
  if (characterId) {
    const { data, error } = await ctx.supabase
      .from("characters")
      .select("*")
      .eq("id", characterId)
      .eq("project_id", ctx.projectId)
      .maybeSingle();
    if (error) {
      console.warn(`[origin] agent character read failed: ${error.message}`);
      return fail("Could not read the character.");
    }
    if (!data) return fail("Character not found.");
    existingRow = data as CharacterRow;
  } else if (nameArg) {
    const { data, error } = await ctx.supabase
      .from("characters")
      .select("*")
      .eq("project_id", ctx.projectId)
      .order("sort_order", { ascending: true });
    if (error) {
      console.warn(`[origin] agent character lookup failed: ${error.message}`);
      return fail("Could not read the character.");
    }
    const target = normalizeArabicName(nameArg);
    existingRow =
      ((data ?? []) as CharacterRow[]).find(
        (row) => normalizeArabicName(row.name ?? "") === target,
      ) ?? null;
  }

  if (!existingRow && !nameArg) {
    return fail("character_id or name is required.");
  }

  const existing = existingRow ? toCharacter(existingRow) : null;
  const name = nameArg || existing?.name || "";
  if (!name) return fail("character name is required.");

  if (args.role !== undefined && args.role !== null) {
    if (typeof args.role !== "string" || !ROLES.has(args.role)) {
      return fail("role must be protagonist, antagonist, ally, mentor or other.");
    }
  }
  const role =
    typeof args.role === "string" && ROLES.has(args.role)
      ? args.role
      : existing?.role ?? "other";
  const bio =
    typeof args.bio === "string" ? clip(args.bio, 2000) : existing?.bio ?? "";
  const appearance =
    typeof args.appearance_prompt === "string"
      ? clip(args.appearance_prompt, 1000)
      : existing?.appearance_prompt ?? "";
  const appearanceChanged =
    typeof args.appearance_prompt === "string" &&
    appearance !== (existing?.appearance_prompt ?? "");

  const voiceInput = isRecord(args.voice_card) ? args.voice_card : {};
  const previousVoice = existing?.voice_card ?? { style: "", vocabulary: "", tics: "" };
  const voice = {
    style:
      typeof voiceInput.style === "string"
        ? clip(voiceInput.style, 300)
        : previousVoice.style,
    vocabulary:
      typeof voiceInput.vocabulary === "string"
        ? clip(voiceInput.vocabulary, 300)
        : previousVoice.vocabulary,
    tics:
      typeof voiceInput.tics === "string"
        ? clip(voiceInput.tics, 240)
        : previousVoice.tics,
  };

  const values: JsonObject = {
    name,
    role,
    bio,
    appearance_prompt: appearance,
    voice_card: voice,
    ...(appearanceChanged ? { visual_tag: null } : {}),
  };

  const before = existing
    ? renderCharacter({
        name: existing.name,
        role: existing.role,
        bio: existing.bio,
        appearance_prompt: existing.appearance_prompt,
        voice_card: existing.voice_card,
      })
    : "شخصية جديدة";
  const after = renderCharacter({
    name,
    role,
    bio,
    appearance_prompt: appearance,
    voice_card: voice,
  });
  const reason = text(args.reason, 400);

  return createPendingCard(ctx, {
    tool: "upsert_character",
    title: `${existing ? "تحديث" : "إنشاء"} شخصية: ${name}`,
    summary: reason || `${existing ? "تحديث" : "إضافة"} الشخصية ${name} في دليل القصة.`,
    payload: {
      character_id: existing?.id ?? null,
      values,
    },
    diff: {
      label: name,
      before: clip(before, 6000),
      after: clip(after, 6000),
    },
  });
}

async function proposeUpsertWorldRule(
  ctx: WriteToolContext,
  args: JsonObject,
): Promise<WriteToolOutcome> {
  if (!ctx.projectId) return fail("upsert_world_rule needs an active project conversation.");
  const key = text(args.key, 120);
  const value = text(args.value, 2000);
  if (!key || !value) return fail("key and value are required.");

  const { data, error } = await ctx.supabase
    .from("projects")
    .select("canon")
    .eq("id", ctx.projectId)
    .maybeSingle();
  if (error) {
    console.warn(`[origin] agent world-rule bible read failed: ${error.message}`);
    return fail("Could not read the story bible.");
  }
  if (!data) return fail("Project not found.");

  const canon = toCanon((data as { canon: unknown }).canon);
  const existing =
    canon.find((rule) => rule.key.trim().toLowerCase() === key.toLowerCase()) ?? null;
  const ruleKey = existing?.key ?? key;
  const reason = text(args.reason, 400);

  const diff: AgentCardDiff = {
    label: ruleKey,
    before: existing ? existing.value : "قاعدة جديدة",
    after: value,
  };

  return createPendingCard(ctx, {
    tool: "upsert_world_rule",
    title: `${existing ? "تحديث" : "إضافة"} قانون عالم: ${ruleKey}`,
    summary: reason || `${existing ? "تعديل" : "إضافة"} قانون العالم "${ruleKey}".`,
    payload: {
      rule_id: existing?.id ?? null,
      key: ruleKey,
      value,
    },
    diff,
  });
}

async function proposeCreateWorld(
  ctx: WriteToolContext,
  args: JsonObject,
): Promise<WriteToolOutcome> {
  // A conversation with a linked world must fill that world, not replace it.
  // Only an explicit request for a separate second world may bypass this.
  if (ctx.projectId && args.force_new_world !== true) {
    return fail(
      "This conversation already has a linked world. Do not call create_world. Populate the linked world with upsert_character, upsert_world_rule, create_scene and upsert_secret instead. Only set force_new_world=true when the writer explicitly asks for a separate second world.",
    );
  }
  const title = text(args.title, 160);
  const logline = text(args.logline, 500);
  if (!title || !logline) return fail("title and logline are required.");

  const summary = text(args.summary, 4000);
  const genre = text(args.genre, 40) || "scifi";
  const tone = text(args.tone, 40) || "dark";
  const languageMode =
    args.language_mode === "ar" || args.language_mode === "en" || args.language_mode === "mixed"
      ? args.language_mode
      : "mixed";

  const canon: JsonObject[] = [];
  if (Array.isArray(args.canon)) {
    for (const item of args.canon) {
      if (!isRecord(item)) continue;
      const ruleKey = text(item.key, 120);
      const ruleValue = text(item.value, 800);
      if (!ruleKey || !ruleValue) continue;
      canon.push({
        id: `fact-${crypto.randomUUID()}`,
        key: ruleKey,
        value: ruleValue,
      });
      if (canon.length >= 30) break;
    }
  }

  const characters: JsonObject[] = [];
  if (Array.isArray(args.characters)) {
    for (const item of args.characters) {
      if (!isRecord(item)) continue;
      const name = text(item.name, 120);
      if (!name) continue;
      const role =
        typeof item.role === "string" && ROLES.has(item.role) ? item.role : "other";
      const voiceInput = isRecord(item.voice_card) ? item.voice_card : {};
      characters.push({
        name,
        role,
        bio: text(item.bio, 2000),
        appearance_prompt: text(item.appearance_prompt, 1000),
        voice_card: {
          style: text(voiceInput.style, 300),
          vocabulary: text(voiceInput.vocabulary, 300),
          tics: text(voiceInput.tics, 240),
        },
      });
      if (characters.length >= 20) break;
    }
  }

  let openingScene: JsonObject | null = null;
  if (isRecord(args.opening_scene)) {
    const sceneArgs = args.opening_scene;
    const sceneBeat = text(sceneArgs.beat, 1000);
    const sceneSummary = text(sceneArgs.summary, 600);
    const blocks = resolveSceneBlocks(
      sceneArgs.blocks,
      [sceneArgs.text, sceneArgs.content, sceneArgs.prose],
      sceneSummary.length > sceneBeat.length ? sceneSummary : sceneBeat,
    );
    openingScene = {
      title: text(sceneArgs.title, 160) || "المشهد الأول",
      beat: sceneBeat,
      blocks,
    };
  }

  const styleInput = isRecord(args.style_lock) ? args.style_lock : {};
  const palette = Array.isArray(styleInput.palette)
    ? styleInput.palette
        .filter((color): color is string => typeof color === "string" && color.trim().length > 0)
        .map((color) => color.trim().slice(0, 32))
        .slice(0, 8)
    : [];
  const styleLock: JsonObject = {
    palette,
    descriptor: text(styleInput.descriptor, 1000),
    negative: text(styleInput.negative, 1000),
  };

  const payload: JsonObject = {
    title,
    logline,
    summary,
    genre,
    tone,
    language_mode: languageMode,
    canon,
    characters,
    ...(openingScene ? { opening_scene: openingScene } : {}),
    style_lock: styleLock,
  };

  return createPendingCard(ctx, {
    tool: "create_world",
    projectId: null,
    title: `إنشاء عالم جديد: ${title}`,
    summary: `اقتراح مشروع جديد: ${clip(logline, 240)}`,
    payload,
    diff: null,
  });
}

async function proposeUpsertSecret(
  ctx: WriteToolContext,
  args: JsonObject,
): Promise<WriteToolOutcome> {
  if (!ctx.projectId) return fail("upsert_secret needs an active project conversation.");
  const secretId = rawText(args.secret_id, 120).trim();
  const titleArg = text(args.title, 160);
  const content = text(args.content, 4000);
  if (!content) return fail("content is required.");

  if (secretId && !UUID_RE.test(secretId)) {
    return fail("secret_id must be a valid id.");
  }
  let existing: SecretRow | null = null;

  if (secretId) {
    const { data, error } = await ctx.supabase
      .from("story_secrets")
      .select("id, title, content, status, reveal_scene_id")
      .eq("id", secretId)
      .eq("project_id", ctx.projectId)
      .maybeSingle();
    if (error) {
      console.warn(`[origin] agent secret read failed: ${error.message}`);
      return fail("Could not read the story secret.");
    }
    if (!data) return fail("Story secret not found.");
    existing = data as SecretRow;
  } else if (titleArg) {
    const { data, error } = await ctx.supabase
      .from("story_secrets")
      .select("id, title, content, status, reveal_scene_id")
      .eq("project_id", ctx.projectId)
      .eq("title", titleArg)
      .limit(1);
    if (error) {
      console.warn(`[origin] agent secret lookup failed: ${error.message}`);
      return fail("Could not read the story secret.");
    }
    existing = (data?.[0] as SecretRow | undefined) ?? null;
  }

  const title = titleArg || existing?.title || "";
  if (!title) return fail("title is required for a new story secret.");

  if (args.status !== undefined && args.status !== null) {
    if (args.status !== "hidden" && args.status !== "revealed") {
      return fail("status must be hidden or revealed.");
    }
  }
  const status =
    args.status === "hidden" || args.status === "revealed"
      ? args.status
      : existing?.status === "revealed"
        ? "revealed"
        : "hidden";

  let revealSceneId: string | null = existing?.reveal_scene_id ?? null;
  if (args.reveal_scene_number !== undefined && args.reveal_scene_number !== null) {
    const sceneNumber = positiveInt(args.reveal_scene_number);
    if (sceneNumber === undefined || sceneNumber === null) {
      return fail("reveal_scene_number must be a positive integer.");
    }
    const lookup = await loadSceneByNumber(ctx.supabase, ctx.projectId, sceneNumber);
    if (!lookup.ok) return fail(lookup.error);
    revealSceneId = lookup.scene.id;
  }

  const values: JsonObject = {
    title,
    content,
    status,
    reveal_scene_id: revealSceneId,
  };
  const before = existing
    ? renderSecret({
        title: existing.title ?? "",
        content: existing.content ?? "",
        status: existing.status ?? "hidden",
        reveal_scene_id: existing.reveal_scene_id,
      })
    : "سر جديد";
  const after = renderSecret({
    title,
    content,
    status,
    reveal_scene_id: revealSceneId,
  });
  const reason = text(args.reason, 400);

  return createPendingCard(ctx, {
    tool: "upsert_secret",
    title: `${existing ? "تحديث" : "إضافة"} سر: ${title}`,
    summary: reason || clip(content, 200),
    payload: {
      secret_id: existing?.id ?? null,
      values,
    },
    diff: {
      label: title,
      before: clip(before, 8000),
      after: clip(after, 8000),
    },
  });
}

export async function executeAgentWriteProposal(
  ctx: WriteToolContext,
  call: AgentToolCall,
): Promise<WriteToolOutcome> {
  if (!isAgentWriteTool(call.name)) {
    return fail(`Unknown write tool: ${call.name}`);
  }
  if (call.name !== "create_world" && !ctx.projectId) {
    return fail(
      "No active project. This is a global brainstorm; only create_world is available without a project.",
    );
  }

  const args = call.arguments ?? {};
  try {
    switch (call.name) {
      case "create_scene":
        return await proposeCreateScene(ctx, args);
      case "update_scene":
        return await proposeUpdateScene(ctx, args);
      case "upsert_character":
        return await proposeUpsertCharacter(ctx, args);
      case "upsert_world_rule":
        return await proposeUpsertWorldRule(ctx, args);
      case "create_world":
        return await proposeCreateWorld(ctx, args);
      case "upsert_secret":
        return await proposeUpsertSecret(ctx, args);
    }
  } catch (error) {
    console.warn(
      `[origin] agent write tool ${call.name} failed: ${
        error instanceof Error ? error.message : String(error)
      }`,
    );
    return fail(`Write tool ${call.name} failed.`);
  }
}
