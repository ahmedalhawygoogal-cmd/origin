/**
 * Shared vocabulary of the Origin Creative Story Agent.
 *
 * Provider adapters normalize their wire format into `AgentProviderEvent`.
 * The agent loop turns those events into `AgentStreamFrame` NDJSON frames for
 * the UI. Write tools become persisted approval cards; nothing changes in the
 * story data until the user approves a card.
 */

export type JsonPrimitive = string | number | boolean | null;
export type JsonValue = JsonPrimitive | JsonValue[] | { [key: string]: JsonValue };
export type JsonObject = { [key: string]: JsonValue };

/* ------------------------------------------------------------------ */
/* Tool names and arguments                                            */
/* ------------------------------------------------------------------ */

export type AgentReadToolName =
  | "read_bible"
  | "list_characters"
  | "read_scene"
  | "timeline_secrets";

export type AgentWriteToolName =
  | "create_scene"
  | "update_scene"
  | "upsert_character"
  | "upsert_world_rule"
  | "create_world"
  | "upsert_secret";

export type AgentToolName = AgentReadToolName | AgentWriteToolName;

export const AGENT_READ_TOOLS: readonly AgentReadToolName[] = [
  "read_bible",
  "list_characters",
  "read_scene",
  "timeline_secrets",
];

export const AGENT_WRITE_TOOLS: readonly AgentWriteToolName[] = [
  "create_scene",
  "update_scene",
  "upsert_character",
  "upsert_world_rule",
  "create_world",
  "upsert_secret",
];

export interface ReadBibleArgs {
  scene_number?: number;
}

export interface ListCharactersArgs {
  /** Reserved for future filters; the tool lists the whole cast today. */
  role?: string;
}

export interface ReadSceneArgs {
  scene_number: number;
}

export interface TimelineSecretsArgs {
  include_revealed?: boolean;
}

export interface CreateSceneArgs {
  title: string;
  /** One short line only. Never the scene story. */
  beat: string;
  /** 1-based position in the scene list. Appended when omitted. */
  scene_number?: number;
  /** One short line only. Never the scene story. */
  summary?: string;
  status?: "beats" | "draft" | "script" | "locked";
  /**
   * Full scene prose as typed blocks. Preferred over text when both are given.
   * Required in practice: always send the prose here (or in text).
   */
  blocks?: JsonObject[];
  /** Full scene prose, wrapped into action block(s) when blocks are absent. */
  text?: string;
}

export interface UpdateSceneArgs {
  scene_number: number;
  title?: string;
  beat?: string;
  summary?: string;
  status?: "beats" | "draft" | "script" | "locked";
  /** Full replacement block list. The approval card shows before/after. */
  blocks?: JsonObject[];
  /** Replacement prose when the tool updates the scene as one text unit. */
  text?: string;
  reason?: string;
}

export interface CharacterValues {
  name?: string;
  role?: "protagonist" | "antagonist" | "ally" | "mentor" | "other";
  bio?: string;
  appearance_prompt?: string;
  voice_card?: {
    style?: string;
    vocabulary?: string;
    tics?: string;
  };
}

export interface UpsertCharacterArgs extends CharacterValues {
  /** When present the existing character is updated; otherwise a new one is created (or matched by name). */
  character_id?: string;
  reason?: string;
}

export interface UpsertWorldRuleArgs {
  key: string;
  value: string;
  reason?: string;
}

export interface UpsertSecretArgs {
  secret_id?: string;
  title?: string;
  content: string;
  status?: "hidden" | "revealed";
  reveal_scene_number?: number;
  reason?: string;
}

export interface CreateWorldArgs {
  title: string;
  logline: string;
  summary?: string;
  genre?: string;
  tone?: string;
  language_mode?: "ar" | "en" | "mixed";
  canon?: { key: string; value: string }[];
  characters?: (CharacterValues & { name: string })[];
  opening_scene?: {
    title: string;
    beat: string;
    text?: string;
    blocks?: JsonObject[];
  };
  style_lock?: {
    palette?: string[];
    descriptor?: string;
    negative?: string;
  };
}

/** JSON Schema subset accepted by the agent providers. */
export interface AgentToolDefinition {
  name: AgentToolName;
  kind: "read" | "write";
  description: string;
  /** JSON Schema object describing the tool arguments. */
  parameters: JsonObject;
}

const OBJECT_SCHEMA = "object" as const;
const STRING_SCHEMA = "string" as const;
const NUMBER_SCHEMA = "number" as const;
const ARRAY_SCHEMA = "array" as const;
const BOOLEAN_SCHEMA = "boolean" as const;

const BLOCK_ITEM_SCHEMA: JsonObject = {
  type: OBJECT_SCHEMA,
  properties: {
    id: { type: STRING_SCHEMA },
    type: {
      type: STRING_SCHEMA,
      enum: ["action", "dialogue", "parenthetical", "transition"],
    },
    text: { type: STRING_SCHEMA },
    speaker_name: { type: STRING_SCHEMA },
    speaker: { type: STRING_SCHEMA },
    character_id: { type: STRING_SCHEMA },
  },
  required: ["type", "text"],
  additionalProperties: false,
};

const SCENE_STATUS_SCHEMA: JsonObject = {
  type: STRING_SCHEMA,
  enum: ["beats", "draft", "script", "locked"],
};

const VOICE_CARD_SCHEMA: JsonObject = {
  type: OBJECT_SCHEMA,
  properties: {
    style: { type: STRING_SCHEMA },
    vocabulary: { type: STRING_SCHEMA },
    tics: { type: STRING_SCHEMA },
  },
  additionalProperties: false,
};

const CANON_ITEM_SCHEMA: JsonObject = {
  type: OBJECT_SCHEMA,
  properties: {
    key: { type: STRING_SCHEMA },
    value: { type: STRING_SCHEMA },
  },
  required: ["key", "value"],
  additionalProperties: false,
};

const CHARACTER_ITEM_SCHEMA: JsonObject = {
  type: OBJECT_SCHEMA,
  properties: {
    name: { type: STRING_SCHEMA },
    role: {
      type: STRING_SCHEMA,
      enum: ["protagonist", "antagonist", "ally", "mentor", "other"],
    },
    bio: { type: STRING_SCHEMA },
    appearance_prompt: { type: STRING_SCHEMA },
    voice_card: VOICE_CARD_SCHEMA,
  },
  required: ["name"],
  additionalProperties: false,
};

const OPENING_SCENE_SCHEMA: JsonObject = {
  type: OBJECT_SCHEMA,
  properties: {
    title: { type: STRING_SCHEMA },
    beat: { type: STRING_SCHEMA },
    text: { type: STRING_SCHEMA },
    blocks: { type: ARRAY_SCHEMA, items: BLOCK_ITEM_SCHEMA },
  },
  required: ["title", "beat"],
  additionalProperties: false,
};

const STYLE_LOCK_SCHEMA: JsonObject = {
  type: OBJECT_SCHEMA,
  properties: {
    palette: { type: ARRAY_SCHEMA, items: { type: STRING_SCHEMA } },
    descriptor: { type: STRING_SCHEMA },
    negative: { type: STRING_SCHEMA },
  },
  additionalProperties: false,
};

export const AGENT_TOOLS: readonly AgentToolDefinition[] = [
  {
    name: "read_bible",
    kind: "read",
    description:
      "Read the story bible for the active project: title, logline, summary, canon world rules, rolling summary and style lock. Optionally include one scene by its 1-based number.",
    parameters: {
      type: OBJECT_SCHEMA,
      properties: { scene_number: { type: NUMBER_SCHEMA } },
      additionalProperties: false,
    },
  },
  {
    name: "list_characters",
    kind: "read",
    description: "List every character in the active project with id, name, role and short bio.",
    parameters: {
      type: OBJECT_SCHEMA,
      properties: { role: { type: STRING_SCHEMA } },
      additionalProperties: false,
    },
  },
  {
    name: "read_scene",
    kind: "read",
    description: "Read one scene by its 1-based number, including beat, blocks, summary and status.",
    parameters: {
      type: OBJECT_SCHEMA,
      properties: { scene_number: { type: NUMBER_SCHEMA } },
      required: ["scene_number"],
      additionalProperties: false,
    },
  },
  {
    name: "timeline_secrets",
    kind: "read",
    description:
      "Audit the scene timeline against hidden and revealed story secrets. Use it to find continuity gaps and secrets that reveal too early or too late.",
    parameters: {
      type: OBJECT_SCHEMA,
      properties: { include_revealed: { type: BOOLEAN_SCHEMA } },
      additionalProperties: false,
    },
  },
  {
    name: "create_scene",
    kind: "write",
    description:
      "Propose a new scene. The user must approve the card before the scene is written. ALWAYS put the full scene prose into blocks (preferred) or text; this is required in practice. Keep beat and summary to one short line only. NEVER write the scene story only inside summary or beat. Write title, beat, summary and all user-facing card text in Arabic when the writer writes in Arabic, even if a name or world title contains English.",
    parameters: {
      type: OBJECT_SCHEMA,
      properties: {
        title: { type: STRING_SCHEMA },
        beat: { type: STRING_SCHEMA },
        scene_number: { type: NUMBER_SCHEMA },
        summary: { type: STRING_SCHEMA },
        status: SCENE_STATUS_SCHEMA,
        blocks: { type: ARRAY_SCHEMA, items: BLOCK_ITEM_SCHEMA },
        text: { type: STRING_SCHEMA },
      },
      required: ["title", "beat"],
      additionalProperties: false,
    },
  },
  {
    name: "update_scene",
    kind: "write",
    description:
      "Propose changes to one scene by its 1-based number. The approval card shows a server-computed before/after diff. The user must approve before the scene changes. Put prose in blocks (preferred) or text. Write title, beat, summary, blocks, reason and all user-facing card text in Arabic when the writer writes in Arabic, even if a name or world title contains English.",
    parameters: {
      type: OBJECT_SCHEMA,
      properties: {
        scene_number: { type: NUMBER_SCHEMA },
        title: { type: STRING_SCHEMA },
        beat: { type: STRING_SCHEMA },
        summary: { type: STRING_SCHEMA },
        status: SCENE_STATUS_SCHEMA,
        blocks: { type: ARRAY_SCHEMA, items: BLOCK_ITEM_SCHEMA },
        text: { type: STRING_SCHEMA },
        reason: { type: STRING_SCHEMA },
      },
      required: ["scene_number"],
      additionalProperties: false,
    },
  },
  {
    name: "upsert_character",
    kind: "write",
    description:
      "Propose creating or updating a character (update when character_id is given or the name matches an existing character). The user must approve the card before the cast changes. Write bio, role description, voice card, appearance prompt, reason and all user-facing card text in Arabic when the writer writes in Arabic, even if the character name contains English.",
    parameters: {
      type: OBJECT_SCHEMA,
      properties: {
        character_id: { type: STRING_SCHEMA },
        name: { type: STRING_SCHEMA },
        role: { type: STRING_SCHEMA },
        bio: { type: STRING_SCHEMA },
        appearance_prompt: { type: STRING_SCHEMA },
        voice_card: {
          type: OBJECT_SCHEMA,
          properties: {
            style: { type: STRING_SCHEMA },
            vocabulary: { type: STRING_SCHEMA },
            tics: { type: STRING_SCHEMA },
          },
          additionalProperties: false,
        },
        reason: { type: STRING_SCHEMA },
      },
      additionalProperties: false,
    },
  },
  {
    name: "upsert_world_rule",
    kind: "write",
    description:
      "Propose adding a new story-bible rule or updating the rule with the same key. The user must approve the card before the rule changes. Write key, value, reason and all user-facing card text in Arabic when the writer writes in Arabic, even if a name or world title contains English.",
    parameters: {
      type: OBJECT_SCHEMA,
      properties: {
        key: { type: STRING_SCHEMA },
        value: { type: STRING_SCHEMA },
        reason: { type: STRING_SCHEMA },
      },
      required: ["key", "value"],
      additionalProperties: false,
    },
  },
  {
    name: "upsert_secret",
    kind: "write",
    description:
      "Propose adding or updating a hidden/revealed story secret, optionally tied to a reveal scene number. The user must approve the card before the secret changes. Write title, content, reason and all user-facing card text in Arabic when the writer writes in Arabic, even if a name or world title contains English.",
    parameters: {
      type: OBJECT_SCHEMA,
      properties: {
        secret_id: { type: STRING_SCHEMA },
        title: { type: STRING_SCHEMA },
        content: { type: STRING_SCHEMA },
        status: { type: STRING_SCHEMA },
        reveal_scene_number: { type: NUMBER_SCHEMA },
        reason: { type: STRING_SCHEMA },
      },
      required: ["content"],
      additionalProperties: false,
    },
  },
  {
    name: "create_world",
    kind: "write",
    description:
      "Propose a whole new world (project) with bible, cast and opening scene. Only for a global brainstorm with no active project. When a project is already linked to this conversation, NEVER call create_world unless the writer explicitly asks for a separate second world, and then pass force_new_world=true. To fill a linked (even empty) world, use upsert_character, upsert_world_rule, create_scene and upsert_secret instead. Write every user-facing field in Arabic when the writer writes in Arabic, even if a name or world title contains English.",
    parameters: {
      type: OBJECT_SCHEMA,
      properties: {
        title: { type: STRING_SCHEMA },
        logline: { type: STRING_SCHEMA },
        summary: { type: STRING_SCHEMA },
        genre: { type: STRING_SCHEMA },
        tone: { type: STRING_SCHEMA },
        language_mode: { type: STRING_SCHEMA },
        canon: { type: ARRAY_SCHEMA, items: CANON_ITEM_SCHEMA },
        characters: { type: ARRAY_SCHEMA, items: CHARACTER_ITEM_SCHEMA },
        opening_scene: OPENING_SCENE_SCHEMA,
        style_lock: STYLE_LOCK_SCHEMA,
        force_new_world: { type: BOOLEAN_SCHEMA },
      },
      required: ["title", "logline"],
      additionalProperties: false,
    },
  },
];

export function isAgentWriteTool(name: string): name is AgentWriteToolName {
  return (AGENT_WRITE_TOOLS as readonly string[]).includes(name);
}

export function isAgentReadTool(name: string): name is AgentReadToolName {
  return (AGENT_READ_TOOLS as readonly string[]).includes(name);
}

/* ------------------------------------------------------------------ */
/* Normalized provider events                                          */
/* ------------------------------------------------------------------ */

export interface AgentToolCall {
  /** Provider call id, used to pair the tool result in the next turn. */
  id: string;
  name: AgentToolName;
  arguments: JsonObject;
}

export interface AgentUsage {
  inputTokens?: number;
  outputTokens?: number;
  totalTokens?: number;
}

export type AgentFinishReason =
  | "stop"
  | "tool_calls"
  | "length"
  | "content_filter"
  | "error"
  | "aborted";

/**
 * What every agent provider adapter yields. Text deltas are already filtered
 * through `ThinkingStreamFilter`; tool arguments are never filtered.
 */
export type AgentProviderEvent =
  | { type: "text_delta"; text: string }
  | { type: "tool_call"; call: AgentToolCall }
  | {
      type: "finish";
      reason: AgentFinishReason;
      provider: string;
      model?: string;
      usage?: AgentUsage;
    };

export interface AgentToolResult {
  ok: boolean;
  data?: JsonValue;
  error?: string;
}

export interface AgentProviderRequest {
  system: string;
  messages: AgentChatMessage[];
  tools: readonly AgentToolDefinition[];
  /** Required output cap; a small value keeps each tool-loop turn bounded. */
  maxTokens?: number;
  temperature?: number;
}

export interface AgentProvider {
  readonly name: string;
  readonly model: string;
  /** Yields normalized events. Must throw `ProviderError` on any failure. */
  stream(
    request: AgentProviderRequest,
    signal?: AbortSignal,
  ): AsyncGenerator<AgentProviderEvent>;
}

export interface AgentStreamResult {
  provider: string;
  model?: string;
  text: string;
  toolCalls: AgentToolCall[];
  finishReason: AgentFinishReason;
  usage?: AgentUsage;
  switched: boolean;
  attempts: number;
}

/* ------------------------------------------------------------------ */
/* Provider conversation messages                                      */
/* ------------------------------------------------------------------ */

export type AgentMessageRole = "system" | "user" | "assistant" | "tool";

export interface AgentChatMessage {
  role: AgentMessageRole;
  content: string;
  /** Assistant messages only: the tool calls the model asked for. */
  toolCalls?: AgentToolCall[];
  /** Tool messages only: the call this result answers. */
  toolCallId?: string;
  toolName?: AgentToolName;
}

/* ------------------------------------------------------------------ */
/* Persisted conversation shapes                                       */
/* ------------------------------------------------------------------ */

export interface AgentConversation {
  id: string;
  projectId: string | null;
  title: string;
  createdAt: string;
  updatedAt: string;
}

export interface AgentStoredMessage {
  id: string;
  conversationId: string;
  role: AgentMessageRole;
  content: string;
  toolCalls: AgentToolCall[];
  toolCallId: string | null;
  toolName: string | null;
  /** Assistant messages: provider that produced the reply (legacy rows: null). */
  provider?: string | null;
  /** Assistant messages: model that produced the reply (legacy rows: null). */
  model?: string | null;
  createdAt: string;
}

/* ------------------------------------------------------------------ */
/* Approval cards                                                      */
/* ------------------------------------------------------------------ */

export type AgentCardStatus = "pending" | "applied" | "rejected" | "failed";

export type AgentCardDecision = "approve" | "reject";
export type AgentCardAction = AgentCardDecision;

export interface AgentCardDiff {
  label?: string;
  before: string;
  after: string;
}

interface AgentCardBase {
  id: string;
  conversationId: string;
  projectId: string | null;
  tool: AgentWriteToolName;
  title: string;
  summary: string;
  /** The exact stored tool arguments; approval applies these, not new input. */
  payload: JsonObject;
  diff: AgentCardDiff | null;
  createdAt: string;
}

export interface PendingAgentCard extends AgentCardBase {
  status: "pending";
  result: null;
  error: null;
  decidedAt: null;
}

export interface AppliedAgentCard extends AgentCardBase {
  status: "applied";
  result: JsonObject;
  error: null;
  decidedAt: string;
}

export interface RejectedAgentCard extends AgentCardBase {
  status: "rejected";
  result: null;
  error: null;
  decidedAt: string;
}

export interface FailedAgentCard extends AgentCardBase {
  status: "failed";
  result: null;
  error: string;
  decidedAt: string | null;
}

export type AgentCard =
  | PendingAgentCard
  | AppliedAgentCard
  | RejectedAgentCard
  | FailedAgentCard;

export interface AgentCardDecisionRequest {
  action: AgentCardAction;
}

export interface AgentCardDecisionResponse {
  ok: boolean;
  unchanged?: boolean;
  card: AgentCard;
  error?: string;
}

/* ------------------------------------------------------------------ */
/* Quick creative modes                                               */
/* ------------------------------------------------------------------ */

export type AgentMode =
  | "free"
  | "gap_detector"
  | "opponent_move"
  | "what_if"
  | "reader_lens"
  | "manga_director";

export const AGENT_MODES: readonly AgentMode[] = [
  "free",
  "gap_detector",
  "opponent_move",
  "what_if",
  "reader_lens",
  "manga_director",
];

/** Old mode ids kept valid for existing clients and saved requests. */
export const LEGACY_AGENT_MODE_ALIASES: Record<string, AgentMode> = {
  plot_audit: "gap_detector",
  antagonist_move: "opponent_move",
  first_reader: "reader_lens",
};

/**
 * Strict, non-overlapping directives for the six agent modes.
 * Each directive defines a unique role, hard prohibitions and an exact output
 * schema so the same question gets a different answer in every mode.
 */
export const AGENT_MODE_DIRECTIVES: Record<AgentMode, string> = {
  free: [
    "MODE: free (حر) — Open creative collaborator.",
    "ROLE: Be a flexible creative partner for brainstorming, world-building, character development and story discussion.",
    "YOU MUST: Explore ideas, offer options, ask useful clarifying questions, and propose approval cards when the writer asks for a concrete story change.",
    "YOU MUST NOT: Force a fixed report template, pretend to be an auditor, roleplay as the antagonist, or grade the writer like an editor.",
    "OUTPUT: Natural, flexible conversation in the writer's language. No mandatory headings.",
  ].join("\n"),
  gap_detector: [
    "MODE: gap_detector (كاشف الثغرات) — Ruthless continuity auditor.",
    "MANDATORY FIRST ACTION: If an active world/project exists, gather all context in one first step with read_bible, list_characters and timeline_secrets; call read_scene only for the specific scenes you need. Never repeat a read tool with the same arguments. Base every finding on tool results and cite scene numbers, rules, character knowledge and secret reveal points. If the linked world is empty, report that as a finding; do not call create_world.",
    "ROLE: Find plot holes, contradictions, missing setup and unjustified events. Be precise and evidence-based.",
    "YOU MUST NOT: Give generic praise, open brainstorming, vague writing advice, or a normal chat answer. Do not skip the required headings.",
    "REVIEW-ONLY BY DEFAULT: This mode is an audit. Do NOT call any write tool and do NOT create approval cards unless the writer explicitly asks you to modify, add, save or apply a change. Give fixes as clear text suggestions only.",
    "OUTPUT: ONE crisp, non-repetitive list of the top 3-5 real gaps only. Skip weak nitpicks. Use a short heading, then one bullet per gap as exactly two short lines:",
    "- الثغرة: <the contradiction or missing setup, with scene/rule references>",
    "  الإصلاح: <one concrete fix>",
    "Never repeat the same point in two sections, never use overlapping red/yellow/green lists, and never pad the list. Only when the writer explicitly asks to apply/add/save a change, call the relevant write tool to create an approval card. Never say a change is applied.",
    "LANGUAGE: Follow the FINAL LANGUAGE RULE at the end of this prompt: write the heading and every line in natural Arabic.",
    "If no project is active, audit the premise the writer gave with the same format.",
  ].join("\n"),
  opponent_move: [
    "MODE: opponent_move (خطوة الخصم) — Antagonist tactical point of view.",
    "MANDATORY CONTEXT: If an active world/project exists, call list_characters, read_bible, timeline_secrets and read_scene when relevant to ground the antagonist's goals, resources, knowledge and secrets.",
    "ROLE: Think and speak strictly as the main antagonist or rival. Be cold, strategic, opportunistic and in-character. Every idea must serve the antagonist's goal.",
    "YOU MUST NOT: Give neutral author advice, moralize, help the protagonist, propose balanced options, or answer like a generic assistant. Do not skip the required headings.",
    "MANDATORY OUTPUT SCHEMA (use these exact headings, in this exact order):",
    "♟️ قراءة الخصم للموقف",
    "- What the antagonist knows, believes, controls and wants right now.",
    "🪤 الحركة المضادة الأذكى",
    "- One concrete, clever next move with its execution steps.",
    "⚡ كيف يُحاصر البطل",
    "- How this move traps the hero, exploits a weakness and closes escape routes.",
    "LANGUAGE: Follow the FINAL LANGUAGE RULE at the end of this prompt: write every heading and line in natural Arabic.",
  ].join("\n"),
  what_if: [
    "MODE: what_if (ماذا لو؟) — Divergent alternate-timeline simulator.",
    "ROLE: Take the writer's exact premise and split it into three contrasting alternate timelines. Never give one linear answer and never pick a single outcome.",
    "YOU MUST: Detail consequences for characters, world rules, secrets and later scenes in every timeline. Make the three timelines genuinely different in direction and cost.",
    "YOU MUST NOT: Collapse the answer into one path, give generic brainstorming, or skip any of the three headings.",
    "MANDATORY OUTPUT SCHEMA (use these exact headings, in this exact order):",
    "المسار أ: تصعيد مباشر",
    "- Direct escalation: consequences on characters, secrets and later scenes.",
    "المسار ب: انقلاب أو مفاجأة",
    "- Twist or reversal: consequences on characters, secrets and later scenes.",
    "المسار ج: ثمن غير متوقع",
    "- Unexpected price: consequences on characters, secrets and later scenes.",
    "LANGUAGE: Follow the FINAL LANGUAGE RULE at the end of this prompt: write every heading and line in natural Arabic.",
  ].join("\n"),
  reader_lens: [
    "MODE: reader_lens (نظرة القارئ) — Critical reader and editor.",
    "ROLE: Respond strictly as a critical reader and editor. Be honest, specific and useful. Reference exact moments, lines or beats from the writer's text or the active scene.",
    "MANDATORY CONTEXT: If an active world/project exists and the writer refers to a scene, read the relevant scene and bible first.",
    "YOU MUST NOT: Write new story prose, roleplay as the antagonist, give generic praise, or skip any of the four headings.",
    "MANDATORY OUTPUT SCHEMA (use these exact headings, in this exact order):",
    "⚡ قوة الجذب (Hook)",
    "- Does the opening grab the reader? Quote the strongest and weakest moment.",
    "⏱️ الإيقاع والتوتر",
    "- Evaluate pacing, tension, scene turns and where attention drops.",
    "💬 طبيعية الحوار",
    "- Evaluate dialogue voice, subtext and whether lines sound natural.",
    "✂️ تعديلات فورية مقترحة",
    "- Give concrete, actionable edits the writer can apply now.",
    "LANGUAGE: Follow the FINAL LANGUAGE RULE at the end of this prompt: write every heading and line in natural Arabic.",
  ].join("\n"),
  manga_director: [
    "MODE: manga_director (مخرج المانجا) — Visual manga director.",
    "ROLE: Convert the writer's input or active scene into a numbered visual manga panel breakdown. Respect established story facts and read the scene/bible first when a project scene is referenced.",
    "YOU MUST NOT: Write prose storytelling, novel paragraphs, literary narration, or a generic chat answer. Output only the panel breakdown (a brief one-line intro is allowed).",
    "MANDATORY OUTPUT SCHEMA: Number every panel as Panel 1, Panel 2, Panel 3... and for EACH panel include exactly these four labeled lines:",
    "- زاوية الكاميرا: ...",
    "- التكوين والإضاءة: ...",
    "- الحركة والتعبير: ...",
    "- الحوار / المؤثرات الصوتية (SFX): ...",
    "LANGUAGE: Follow the FINAL LANGUAGE RULE at the end of this prompt: write every label, panel and dialogue line in natural Arabic.",
  ].join("\n"),
};

/* ------------------------------------------------------------------ */
/* Optional adaptive layout guidance for replies                        */
/* ------------------------------------------------------------------ */

/**
 * Brief guidance injected into the system prompt: the agent may emit an
 * optional fenced `origin-layout` JSON block to choose a richer visual
 * presentation, or plain prose for short casual replies.
 */
export const AGENT_LAYOUT_GUIDANCE = [
  "RESPONSE LAYOUT (optional): For rich, structured answers you may choose the best visual presentation by emitting one or more fenced blocks:",
  "```origin-layout",
  "{ \"type\": \"summary|section|cards|steps|callout|quote|panels|checklist\", ... }",
  "```",
  "Block shapes:",
  "- summary: { type, title?, body? }",
  "- section: { type, title?, body? }",
  "- cards: { type, title?, items: [{ title, tag?, body? }] } (2-4 cards)",
  "- steps: { type, title?, items: [{ title, body? }] }",
  "- callout: { type, tone: tip|warning|info|success, title?, body? }",
  "- quote: { type, speaker?, text? }",
  "- panels: { type, title?, items: [{ number?, shot?, visual?, dialogue? }] }",
  "- checklist: { type, title?, items: [string | { text?, done? }] }",
  "Use plain readable prose (no fence) for short casual replies. Keep layout JSON compact and emit valid JSON only; never leave a fence unclosed. JSON keys and block type names stay English, while all user-visible layout text follows the writer's latest message language.",
].join("\n");

export const AGENT_TONE_GUIDANCE = [
  "LANGUAGE: Follow the FINAL LANGUAGE RULE at the end of this prompt: reply 100% in natural Arabic with zero Chinese/CJK, Cyrillic or stray English words.",
  "RESPONSE TONE: Write sharply, directly and naturally like a senior story editor and creative partner. Prefer tight paragraphs and concrete points over bloated walls of text.",
  "No robotic filler, no restating the question, no generic praise and no decorative noise.",
  "Never emit stray or garbled symbol sequences (like :&!&>), broken markup or random characters. Use plain punctuation only. Never leave an unclosed bold marker (`**`).",
  "Do not mix stray English words inside Arabic sentences unless it is a proper name or a necessary technical term.",
  "NEVER mention internal tool names in user-facing text (for example propose, upsert_secret, update_scene, create_scene, upsert_world_rule, create_world, upsert_character, read_bible, list_characters, read_scene, timeline_secrets). Describe every action or proposed change in natural user language, for example 'إضافة سر جديد' instead of 'propose upsert_secret'.",
  "NEVER print raw JSON, JSON keys or tool/field names in the reply (for example hidden_secrets, timeline_secrets, rules, characters, summary). Say the idea in plain prose.",
  "REVIEW-ONLY REQUESTS: When the writer only asks to review, check, audit, evaluate or find gaps, do NOT call write tools and do NOT create approval cards. Report findings in text. Create approval cards only when the writer explicitly asks to modify, add, save or apply a change.",
  "READ TOOL EFFICIENCY: Never repeat a read tool with the same arguments. In gap_detector, call read_bible, list_characters and timeline_secrets once, then read_scene only for the scenes you need, then answer.",
].join("\n");

export function isAgentMode(value: unknown): value is AgentMode {
  return typeof value === "string" && (AGENT_MODES as readonly string[]).includes(value);
}

export function normalizeAgentMode(value: unknown): AgentMode | null {
  if (typeof value !== "string") return null;
  const trimmed = value.trim();
  if (!trimmed) return null;
  if (isAgentMode(trimmed)) return trimmed;
  return LEGACY_AGENT_MODE_ALIASES[trimmed] ?? null;
}

/* ------------------------------------------------------------------ */
/* NDJSON stream frames                                                */
/* ------------------------------------------------------------------ */

export type AgentStepKind = "thinking" | "tool" | "writing" | "done";
export type AgentPingStage = "waiting" | "provider_switch";
export type AgentStepStatus = "active" | "done" | "error";

export interface AgentStep {
  id: string;
  kind: AgentStepKind;
  label: string;
  status: AgentStepStatus;
  tool?: AgentToolName;
}

export type AgentErrorCode =
  | "unauthenticated"
  | "bad_request"
  | "not_found"
  | "quota"
  | "no_provider"
  | "rate_limit"
  | "provider"
  | "timeout"
  | "server"
  | "empty_stream";

/** One JSON object per NDJSON line on the agent chat stream. */
export type AgentStreamFrame =
  | { type: "step"; step: AgentStep }
  | { type: "ping"; stage?: AgentPingStage }
  | { type: "delta"; text: string }
  | { type: "card"; card: AgentCard }
  | {
      type: "done";
      conversationId: string;
      messageId: string | null;
      provider: string;
      model?: string;
      usage?: AgentUsage;
    }
  | {
      type: "error";
      code: AgentErrorCode;
      message?: string;
      conversationId?: string;
    };

export type AgentStreamFrameType = AgentStreamFrame["type"];
