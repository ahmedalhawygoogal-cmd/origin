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
  | "rewrite_scene"
  | "create_character"
  | "update_character"
  | "add_world_rule"
  | "update_world_rule"
  | "create_world";

export type AgentToolName = AgentReadToolName | AgentWriteToolName;

export const AGENT_READ_TOOLS: readonly AgentReadToolName[] = [
  "read_bible",
  "list_characters",
  "read_scene",
  "timeline_secrets",
];

export const AGENT_WRITE_TOOLS: readonly AgentWriteToolName[] = [
  "create_scene",
  "rewrite_scene",
  "create_character",
  "update_character",
  "add_world_rule",
  "update_world_rule",
  "create_world",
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
  beat: string;
  /** 1-based position in the scene list. Appended when omitted. */
  scene_number?: number;
  summary?: string;
}

export interface RewriteSceneArgs {
  scene_number: number;
  title?: string;
  beat?: string;
  summary?: string;
  /** Full replacement block list. The approval card shows before/after. */
  blocks?: JsonObject[];
  /** Replacement prose when the tool rewrites the scene as one text unit. */
  text?: string;
  reason?: string;
}

export interface CreateCharacterArgs {
  name: string;
  role?: "protagonist" | "antagonist" | "ally" | "mentor" | "other";
  bio?: string;
  appearance_prompt?: string;
  voice_card?: {
    style?: string;
    vocabulary?: string;
    tics?: string;
  };
}

export interface UpdateCharacterArgs extends CreateCharacterArgs {
  character_id: string;
}

export interface AddWorldRuleArgs {
  key: string;
  value: string;
  reason?: string;
}

export interface UpdateWorldRuleArgs {
  key: string;
  value: string;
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
  characters?: CreateCharacterArgs[];
  opening_scene?: {
    title: string;
    beat: string;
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
      "Propose a new scene. The user must approve the card before the scene is written.",
    parameters: {
      type: OBJECT_SCHEMA,
      properties: {
        title: { type: STRING_SCHEMA },
        beat: { type: STRING_SCHEMA },
        scene_number: { type: NUMBER_SCHEMA },
        summary: { type: STRING_SCHEMA },
      },
      required: ["title", "beat"],
      additionalProperties: false,
    },
  },
  {
    name: "rewrite_scene",
    kind: "write",
    description:
      "Propose a rewrite of one scene by number. The approval card shows the before/after diff. The user must approve before the scene changes.",
    parameters: {
      type: OBJECT_SCHEMA,
      properties: {
        scene_number: { type: NUMBER_SCHEMA },
        title: { type: STRING_SCHEMA },
        beat: { type: STRING_SCHEMA },
        summary: { type: STRING_SCHEMA },
        blocks: { type: ARRAY_SCHEMA, items: { type: OBJECT_SCHEMA } },
        text: { type: STRING_SCHEMA },
        reason: { type: STRING_SCHEMA },
      },
      required: ["scene_number"],
      additionalProperties: false,
    },
  },
  {
    name: "create_character",
    kind: "write",
    description:
      "Propose a new character with role, bio, voice card and appearance prompt. The user must approve the card before the character is added.",
    parameters: {
      type: OBJECT_SCHEMA,
      properties: {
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
      },
      required: ["name"],
      additionalProperties: false,
    },
  },
  {
    name: "update_character",
    kind: "write",
    description:
      "Propose edits to an existing character. The approval card shows the changed fields. The user must approve before the character changes.",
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
      },
      required: ["character_id"],
      additionalProperties: false,
    },
  },
  {
    name: "add_world_rule",
    kind: "write",
    description:
      "Propose a new story-bible rule. The user must approve the card before the rule is added.",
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
    name: "update_world_rule",
    kind: "write",
    description:
      "Propose a change to an existing story-bible rule. The user must approve the card before the rule changes.",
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
    name: "create_world",
    kind: "write",
    description:
      "Propose a whole new world (project) with bible, cast and opening scene. The user must approve the card before the project is created.",
    parameters: {
      type: OBJECT_SCHEMA,
      properties: {
        title: { type: STRING_SCHEMA },
        logline: { type: STRING_SCHEMA },
        summary: { type: STRING_SCHEMA },
        genre: { type: STRING_SCHEMA },
        tone: { type: STRING_SCHEMA },
        language_mode: { type: STRING_SCHEMA },
        canon: { type: ARRAY_SCHEMA, items: { type: OBJECT_SCHEMA } },
        characters: { type: ARRAY_SCHEMA, items: { type: OBJECT_SCHEMA } },
        opening_scene: { type: OBJECT_SCHEMA },
        style_lock: { type: OBJECT_SCHEMA },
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
  createdAt: string;
}

/* ------------------------------------------------------------------ */
/* Approval cards                                                      */
/* ------------------------------------------------------------------ */

export type AgentCardStatus = "pending" | "applied" | "rejected" | "failed";

export type AgentCardDecision = "approve" | "reject";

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
  decision: AgentCardDecision;
}

/* ------------------------------------------------------------------ */
/* NDJSON stream frames                                                */
/* ------------------------------------------------------------------ */

export type AgentStepKind = "thinking" | "tool" | "writing" | "done";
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
  | "server";

/** One JSON object per NDJSON line on the agent chat stream. */
export type AgentStreamFrame =
  | { type: "step"; step: AgentStep }
  | { type: "delta"; text: string }
  | { type: "card"; card: AgentCard }
  | {
      type: "done";
      conversationId: string;
      messageId: string | null;
      provider: string;
      usage?: AgentUsage;
    }
  | {
      type: "error";
      code: AgentErrorCode;
      message?: string;
      conversationId?: string;
    };

export type AgentStreamFrameType = AgentStreamFrame["type"];
