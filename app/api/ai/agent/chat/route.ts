import { NextRequest } from "next/server";
import type { SupabaseClient } from "@supabase/supabase-js";
import { ndjsonResponse, type SendFrame } from "@/lib/ai/ndjson";
import { isFreeRetry, markDone, markFailed, markRunning } from "@/lib/ai/retries";
import {
  authenticate,
  createEventSink,
  jsonError,
  readJson,
  refundQuota,
  safeRequestId,
  scheduleAfter,
  tryConsumeQuota,
} from "@/lib/ai/server";
import { ProviderError } from "@/lib/ai/types";
import { stripForeignScripts, stripThinking } from "@/lib/ai/sanitize";
import { allowRequest } from "@/lib/ai/rateLimit";
import { agentErrorMessage } from "@/lib/ai/agent/messages";
import { buildLorebookContext, type LorebookSources } from "@/lib/ai/agent/lorebook";
import { buildAgentProviders, runAgentStream } from "@/lib/ai/agent/router";
import { executeAgentReadTool } from "@/lib/ai/agent/readTools";
import { executeAgentWriteProposal } from "@/lib/ai/agent/writeTools";
import {
  AGENT_LAYOUT_GUIDANCE,
  AGENT_MODE_DIRECTIVES,
  AGENT_TONE_GUIDANCE,
  AGENT_TOOLS,
  isAgentReadTool,
  isAgentWriteTool,
  normalizeAgentMode,
  type AgentCard,
  type AgentChatMessage,
  type AgentErrorCode,
  type AgentMessageRole,
  type AgentMode,
  type AgentPingStage,
  type AgentStep,
  type AgentStepKind,
  type AgentStepStatus,
  type AgentStreamFrame,
  type AgentToolCall,
  type AgentToolName,
  type AgentToolResult,
  type AgentUsage,
  type JsonObject,
} from "@/lib/ai/agent/types";

/**
 * POST /api/ai/agent/chat — one streamed user turn of the Creative Story Agent.
 *
 * Order of operations:
 *   1. authenticate and load/create the conversation through RLS
 *   2. charge the `text` daily quota once per user turn
 *   3. persist the user message
 *   4. run a bounded tool-call loop: read tools run automatically; write tools
 *      only create pending `agent_cards` rows and nothing changes in the story
 *   5. stream NDJSON frames (`step`, `delta`, `card`, `done`, `error`) and log
 *      each provider attempt to `ai_events` with surface `agent`
 */

export const runtime = "nodejs";
export const dynamic = "force-dynamic";
// Long multi-step turns can fail over across the agent chain. Keep enough
// room beyond the slowest first-token failover path without changing the
// provider budgets below.
export const maxDuration = 90;

const MAX_STEPS = 5;
const STREAM_HEARTBEAT_MS = 6_000;
const MAX_TOOL_CALLS_PER_STEP = 6;
const MAX_TOTAL_TOOL_CALLS = 12;
const MAX_TOOL_RESULT_CHARS = 12_000;
const MAX_TOOL_PREVIEW_CHARS = 5_000;
const MAX_MESSAGE_CHARS = 4_000;
const MAX_HISTORY_MESSAGES = 30;
const MAX_HISTORY_MESSAGE_CHARS = 8_000;
const MAX_PENDING_CARDS_PER_TURN = 4;
const REVIEW_MAX_STEPS = 3;
const UUID_RE =
  /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
/** Verbs that explicitly ask for a story change or approval card. */
const EXPLICIT_MUTATION_RE =
  /أضف|اضف|أضيف|عدّل|عدل|طبّق|طبق|احفظ|احذف|أنشئ|انشئ|غيّر|استبدل|بدّل|\b(?:apply|save|create|update|edit|add|delete|remove|change)\b/i;
/** Words that signal a review, audit or inspection request. */
const REVIEW_INTENT_RE =
  /افحص|فحص|راجع|مراجعة|قيّم|قيم|تقييم|دقّق|تدقيق|ثغر|تناقض|حلّل|تحليل|اكتشف|ابحث|نقد|\b(?:review|audit|check|evaluate|find|gaps?|analy[sz]e|inspect)\b/i;

class EmptyAgentReplyError extends Error {}

/** True when provider/model columns are not in the database schema yet. */
function isLegacyMessageMetaError(message: string | null | undefined): boolean {
  const text = (message ?? "").toLowerCase();
  if (!text) return false;
  const mentionsMeta = text.includes("provider") || text.includes("model");
  return mentionsMeta && (text.includes("column") || text.includes("schema cache"));
}

function hasVisibleAgentOutput(text: string): boolean {
  const trimmed = text.trim();
  if (!trimmed) return false;
  const openRe = /```origin-layout\b/g;
  let lastOpen = -1;
  let match: RegExpExecArray | null;
  while ((match = openRe.exec(trimmed)) !== null) lastOpen = match.index;
  if (lastOpen !== -1) {
    const after = trimmed.slice(lastOpen + "```origin-layout".length);
    if (!after.includes("```")) {
      return trimmed.slice(0, lastOpen).trim().length > 0;
    }
  }
  return true;
}

interface SceneContextRow {
  id: string;
  title: string | null;
  summary: string | null;
}

async function loadSceneContext(
  supabase: SupabaseClient,
  projectId: string,
  sceneId: string,
): Promise<{ number: number; title: string; summary: string } | null> {
  const { data, error } = await supabase
    .from("scenes")
    .select("id, title, summary")
    .eq("project_id", projectId)
    .order("order_index", { ascending: true })
    .order("created_at", { ascending: true })
    .limit(200);
  if (error) {
    console.warn(`[origin] agent scene context read failed: ${error.message}`);
    return null;
  }
  const rows = (data ?? []) as SceneContextRow[];
  const index = rows.findIndex((row) => row.id === sceneId);
  if (index === -1) return null;
  const row = rows[index];
  return {
    number: index + 1,
    title: (row.title ?? "").trim().slice(0, 160),
    summary: (row.summary ?? "").trim().slice(0, 300),
  };
}

interface LoreQueryResponse {
  data: unknown;
  error: { message?: string | null } | null;
}

/**
 * Loads the small set of existing project records used by the lorebook. Every
 * read is optional and fails soft: a missing table (for example `story_maps`
 * before its migration) or a network error simply leaves that source empty.
 */
async function loadLorebookSources(
  supabase: SupabaseClient,
  projectId: string,
): Promise<LorebookSources> {
  async function safeRead(
    label: string,
    run: () => PromiseLike<LoreQueryResponse>,
    warn: boolean,
  ): Promise<unknown> {
    try {
      const result = await run();
      if (result.error) {
        if (warn) {
          console.warn(
            `[origin] agent lorebook ${label} read failed: ${result.error.message ?? "unknown"}`,
          );
        }
        return null;
      }
      return result.data ?? null;
    } catch (error) {
      if (warn) {
        console.warn(
          `[origin] agent lorebook ${label} read failed: ${
            error instanceof Error ? error.message : String(error)
          }`,
        );
      }
      return null;
    }
  }

  const [characters, project, secrets, storyMap] = await Promise.all([
    safeRead(
      "characters",
      () =>
        supabase
          .from("characters")
          .select("id, name, role, bio, voice_card, appearance_prompt, visual_tag")
          .eq("project_id", projectId)
          .order("sort_order", { ascending: true })
          .limit(80),
      true,
    ),
    safeRead(
      "projects",
      () =>
        supabase
          .from("projects")
          .select("canon")
          .eq("id", projectId)
          .maybeSingle(),
      true,
    ),
    safeRead(
      "story_secrets",
      () =>
        supabase
          .from("story_secrets")
          .select("id, title, content, status")
          .eq("project_id", projectId)
          .order("created_at", { ascending: true })
          .limit(80),
      true,
    ),
    safeRead(
      "story_maps",
      () =>
        supabase
          .from("story_maps")
          .select("data")
          .eq("project_id", projectId)
          .maybeSingle(),
      false,
    ),
  ]);

  const rules =
    project && typeof project === "object"
      ? (project as { canon?: unknown }).canon
      : null;
  const storyMapData =
    storyMap && typeof storyMap === "object"
      ? (storyMap as { data?: unknown }).data
      : null;

  return { characters, rules, secrets, storyMapData };
}

const MODE_TEMPERATURE: Record<AgentMode, number> = {
  free: 0.55,
  gap_detector: 0.2,
  opponent_move: 0.6,
  what_if: 0.65,
  reader_lens: 0.35,
  manga_director: 0.5,
};

const SYSTEM_PROMPT = [
  "You are the Origin Creative Story Agent for an Arabic manga and story studio.",
  "Use the read tools to inspect the active project before you answer questions about its bible, characters, scenes, timeline or secrets.",
  "Read tools: read_bible, list_characters, read_scene (1-based scene number), timeline_secrets.",
  "Write tools create approval cards for the writer: create_scene, update_scene (1-based scene number), upsert_character (character_id or exact name for updates), upsert_world_rule, create_world and upsert_secret.",
  "A write tool only proposes a change. Never say a change is done; say it is waiting for approval on the card. The writer must approve before the story changes.",
  "Use write tools when the writer asks for a concrete story change. After a card is created, briefly explain what it proposes and wait for the decision.",
  "Never invent a story fact that a read tool can verify. If a tool returns no project, say this is a general brainstorm and use create_world only when the writer wants a new universe.",
  "ACTIVE WORLD RULE: When this conversation already has a linked projectId, NEVER call create_world unless the writer explicitly asks to create a separate second world (then pass force_new_world=true). A linked world that is empty (0 characters, 0 rules, 0 scenes) is ready to be filled: populate it with upsert_character, upsert_world_rule, create_scene and upsert_secret. If read_bible returns empty=true, treat that as the active world and fill it instead of creating a new world.",
  "A missing scene in read_bible or read_scene is not an error when the world is empty; do not retry it, just create scenes with create_scene.",
  "Always follow the FINAL LANGUAGE RULE at the end of this prompt for every user-visible word, including tool arguments and origin-layout values.",
  "Be clear, specific and concise.",
  "Never reveal internal tool JSON or hidden reasoning.",
  "NEVER mention internal tool names in user-facing text (for example propose, upsert_secret, update_scene, create_scene, upsert_world_rule, read_bible, timeline_secrets). Describe proposed changes in natural user language, for example 'إضافة سر جديد' instead of 'propose upsert_secret'.",
  "NEVER print raw JSON, JSON keys or tool/field names in the reply (for example hidden_secrets, timeline_secrets, rules, characters, summary). Say the idea in plain prose.",
  "REVIEW-ONLY REQUESTS: When the writer asks to review, check, audit, evaluate or find gaps without explicitly asking to modify, add, save or apply a change, do NOT call write tools and do NOT create approval cards. Report findings in text. Create approval cards only when the writer explicitly requests a change.",
  "Be efficient with read tools: call each needed read once, never repeat the same read with the same arguments, and answer as soon as you have enough context. In gap_detector, one first step with read_bible, list_characters and timeline_secrets is enough to start; use read_scene only for the scenes you need.",
].join("\n");

interface AgentChatBody {
  message?: string;
  conversationId?: string;
  projectId?: string | null;
  sceneId?: string | null;
  mode?: string;
  requestId?: string;
  /** Fallback language only when the writer's latest message has no words. */
  aiLanguage?: string;
}

interface ConversationRow {
  id: string;
  project_id: string | null;
  title: string | null;
}

interface MessageRow {
  id: string;
  role: string | null;
  content: string | null;
  tool_calls: unknown;
  tool_call_id: string | null;
  tool_name: string | null;
  created_at: string;
}

const TOOL_LABELS: Record<AgentToolName, string> = {
  read_bible: "Reading the story bible",
  list_characters: "Listing characters",
  read_scene: "Reading the scene",
  timeline_secrets: "Auditing the timeline and secrets",
  create_scene: "Preparing a new scene card",
  update_scene: "Preparing a scene update card",
  upsert_character: "Preparing a character card",
  upsert_world_rule: "Preparing a world rule card",
  create_world: "Preparing a new world card",
  upsert_secret: "Preparing a story secret card",
};

function toolLabel(name: AgentToolName): string {
  return TOOL_LABELS[name];
}

function sendStep(
  send: SendFrame,
  step: {
    id: string;
    kind: AgentStepKind;
    label: string;
    status: AgentStepStatus;
    tool?: AgentToolName;
  },
): void {
  const frame: AgentStreamFrame = { type: "step", step: step as AgentStep };
  send(frame as unknown as Record<string, unknown>);
}

function serializeToolResult(result: AgentToolResult): string {
  const raw = JSON.stringify(result);
  if (raw.length <= MAX_TOOL_RESULT_CHARS) return raw;
  const preview = raw.slice(0, MAX_TOOL_PREVIEW_CHARS);
  return JSON.stringify({
    ok: result.ok,
    ...(result.error ? { error: result.error } : {}),
    truncated: true,
    preview,
  });
}

function parseStoredToolCalls(value: unknown): AgentToolCall[] {
  if (!Array.isArray(value)) return [];
  return value.flatMap((item): AgentToolCall[] => {
    if (!item || typeof item !== "object") return [];
    const raw = item as Record<string, unknown>;
    const name = typeof raw.name === "string" ? raw.name.trim() : "";
    if (!name || !(isAgentReadTool(name) || isAgentWriteTool(name))) return [];
    const args: JsonObject =
      raw.arguments &&
      typeof raw.arguments === "object" &&
      !Array.isArray(raw.arguments)
        ? (raw.arguments as JsonObject)
        : {};
    const id =
      typeof raw.id === "string" && raw.id.trim()
        ? raw.id.trim().slice(0, 120)
        : crypto.randomUUID();
    return [{ id, name: name as AgentToolName, arguments: args }];
  });
}

function normalizeRole(value: string | null): AgentMessageRole {
  if (value === "assistant" || value === "tool" || value === "system") {
    return value;
  }
  return "user";
}

async function loadHistory(
  supabase: SupabaseClient,
  conversationId: string,
): Promise<AgentChatMessage[]> {
  const { data, error } = await supabase
    .from("agent_messages")
    .select("id, role, content, tool_calls, tool_call_id, tool_name, created_at")
    .eq("conversation_id", conversationId)
    .order("created_at", { ascending: false })
    .limit(MAX_HISTORY_MESSAGES);

  if (error) {
    console.warn(`[origin] agent history read failed: ${error.message}`);
    return [];
  }

  const rows = ((data ?? []) as MessageRow[]).slice().reverse();
  const messages: AgentChatMessage[] = rows.flatMap((row): AgentChatMessage[] => {
    const role = normalizeRole(row.role);
    const content = (row.content ?? "").slice(0, MAX_HISTORY_MESSAGE_CHARS);
    if (role === "tool") {
      const toolName =
        row.tool_name && (isAgentReadTool(row.tool_name) || isAgentWriteTool(row.tool_name))
          ? (row.tool_name as AgentToolName)
          : undefined;
      return [
        {
          role: "tool",
          content,
          toolCallId: row.tool_call_id ?? undefined,
          ...(toolName ? { toolName } : {}),
        },
      ];
    }
    if (role === "assistant") {
      const toolCalls = parseStoredToolCalls(row.tool_calls);
      const cleanContent = stripForeignScripts(stripThinking(content));
      if (!cleanContent.trim() && toolCalls.length === 0) return [];
      return [
        {
          role: "assistant",
          content: cleanContent,
          ...(toolCalls.length > 0 ? { toolCalls } : {}),
        },
      ];
    }
    if (role === "system") return [];
    return [{ role: "user", content }];
  });

  // Repair broken tool-call pairing before it reaches a provider: drop tool
  // results whose assistant call is missing (e.g. a failed insert), and drop
  // tool calls whose result is missing. An unmatched pair makes OpenAI-style
  // providers reject the whole history with HTTP 400.
  const toolResultIds = new Set<string>();
  for (const message of messages) {
    if (message.role === "tool" && message.toolCallId) {
      toolResultIds.add(message.toolCallId);
    }
  }
  const keptCallIds = new Set<string>();
  const repaired: AgentChatMessage[] = [];
  for (const message of messages) {
    if (message.role === "assistant" && message.toolCalls && message.toolCalls.length > 0) {
      const calls = message.toolCalls.filter((call) => toolResultIds.has(call.id));
      for (const call of calls) keptCallIds.add(call.id);
      if (calls.length > 0) {
        repaired.push({ ...message, toolCalls: calls });
      } else {
        repaired.push({ role: "assistant", content: message.content });
      }
      continue;
    }
    repaired.push(message);
  }
  return repaired.filter(
    (message) =>
      message.role !== "tool" ||
      Boolean(message.toolCallId && keptCallIds.has(message.toolCallId)),
  );
}

function agentErrorCode(error: ProviderError | null): AgentErrorCode {
  if (!error) return "server";
  switch (error.category) {
    case "rate_limit":
      return "rate_limit";
    case "quota":
      return "quota";
    case "auth":
      return "no_provider";
    case "timeout":
      return "timeout";
    case "bad_output":
      return "provider";
    default:
      return "server";
  }
}

export async function POST(request: NextRequest) {
  const auth = await authenticate();
  if (!auth) return jsonError("unauthenticated", 401);
  const { supabase, user } = auth;

  const body = await readJson<AgentChatBody>(request);
  const message =
    typeof body?.message === "string" ? body.message.trim().slice(0, MAX_MESSAGE_CHARS) : "";
  if (!message) return jsonError("bad_request", 400, { message: "الرسالة مطلوبة." });

  const modeInput = body?.mode;
  if (modeInput !== undefined && typeof modeInput !== "string") {
    return jsonError("bad_request", 400, { message: "حقل الوضع يجب أن يكون نصاً." });
  }
  let mode: AgentMode = "free";
  if (modeInput !== undefined && modeInput !== "") {
    const normalizedMode = normalizeAgentMode(modeInput);
    if (!normalizedMode) {
      return jsonError("bad_request", 400, { message: "الوضع المطلوب غير معروف." });
    }
    mode = normalizedMode;
  }

  if (body?.conversationId !== undefined && typeof body.conversationId !== "string") {
    return jsonError("bad_request", 400, { message: "معرّف المحادثة يجب أن يكون نصاً." });
  }
  const conversationIdInput =
    typeof body?.conversationId === "string" ? body.conversationId.trim() : "";
  if (conversationIdInput && !UUID_RE.test(conversationIdInput)) {
    return jsonError("bad_request", 400, { message: "معرّف المحادثة غير صالح." });
  }
  if (
    body?.projectId !== undefined &&
    body.projectId !== null &&
    typeof body.projectId !== "string"
  ) {
    return jsonError("bad_request", 400, { message: "معرّف العالم يجب أن يكون نصاً." });
  }
  const projectIdInput =
    typeof body?.projectId === "string" && body.projectId.trim()
      ? body.projectId.trim()
      : null;
  if (projectIdInput && !UUID_RE.test(projectIdInput)) {
    return jsonError("bad_request", 400, { message: "معرّف العالم غير صالح." });
  }
  if (
    body?.sceneId !== undefined &&
    body.sceneId !== null &&
    typeof body.sceneId !== "string"
  ) {
    return jsonError("bad_request", 400, { message: "معرّف المشهد يجب أن يكون نصاً." });
  }
  const sceneIdInput =
    typeof body?.sceneId === "string" && body.sceneId.trim() ? body.sceneId.trim() : null;
  if (sceneIdInput && !UUID_RE.test(sceneIdInput)) {
    return jsonError("bad_request", 400, { message: "معرّف المشهد غير صالح." });
  }

  // Short-window guard against bursts; the daily quota still applies below.
  if (!allowRequest(`agent:${user.id}`, 20, 60_000)) {
    return jsonError("rate_limit", 429, { message: agentErrorMessage("rate_limit") });
  }

  // Resolve or validate the conversation before charging anything.
  let conversation: ConversationRow | null = null;
  if (conversationIdInput) {
    const { data, error } = await supabase
      .from("agent_conversations")
      .select("id, project_id, title")
      .eq("id", conversationIdInput)
      .eq("user_id", user.id)
      .maybeSingle();
    if (error) {
      console.error(`[origin] agent conversation lookup failed: ${error.message}`);
      return jsonError("server", 503);
    }
    if (!data) return jsonError("not_found", 404);
    conversation = data as ConversationRow;
    // Legacy global threads become permanently bound when the client sends
    // the active world. An existing binding is never changed or removed.
    if (!conversation.project_id && projectIdInput) {
      const { data: project, error: projectError } = await supabase
        .from("projects")
        .select("id")
        .eq("id", projectIdInput)
        .eq("owner_id", user.id)
        .maybeSingle();
      if (projectError) {
        console.error(`[origin] agent project lookup failed: ${projectError.message}`);
        return jsonError("server", 503);
      }
      if (!project) return jsonError("not_found", 404);
      const { error: bindError } = await supabase
        .from("agent_conversations")
        .update({ project_id: projectIdInput })
        .eq("id", conversation.id)
        .eq("user_id", user.id);
      if (bindError) {
        console.warn(`[origin] agent conversation bind failed: ${bindError.message}`);
      } else {
        conversation = { ...conversation, project_id: projectIdInput };
      }
    }
  } else if (projectIdInput) {
    const { data, error } = await supabase
      .from("projects")
      .select("id")
      .eq("id", projectIdInput)
      .eq("owner_id", user.id)
      .maybeSingle();
    if (error) {
      console.error(`[origin] agent project lookup failed: ${error.message}`);
      return jsonError("server", 503);
    }
    if (!data) return jsonError("not_found", 404);
  }

  const providers = buildAgentProviders();
  if (providers.length === 0) {
    return jsonError("no_provider", 503, { message: agentErrorMessage("no_provider") });
  }

  const requestId = safeRequestId(body?.requestId);
  const freeRetry = isFreeRetry(requestId);

  if (!freeRetry) {
    const quota = await tryConsumeQuota(supabase, "text");
    if (!quota) return jsonError("server", 503);
    if (!quota.allowed) {
      return jsonError("quota", 429, { used: quota.used, limit: quota.limit });
    }
  }
  markRunning(requestId);

  const title = message.replace(/\s+/g, " ").slice(0, 80) || "New conversation";

  if (!conversation) {
    const { data, error } = await supabase
      .from("agent_conversations")
      .insert({
        user_id: user.id,
        project_id: projectIdInput,
        title,
      })
      .select("id, project_id, title")
      .maybeSingle();
    if (error || !data) {
      console.error(`[origin] agent conversation insert failed: ${error?.message ?? "no row"}`);
      const refunded = !freeRetry && (await refundQuota(user.id, "text"));
      if (refunded) markDone(requestId);
      else markFailed(requestId);
      return jsonError("server", 503);
    }
    conversation = data as ConversationRow;
  }

  const agentConversation = conversation;
  const activeProjectId = agentConversation.project_id;
  // History, scene context and lorebook source rows load together so the
  // optional lorebook read never adds sequential latency to the turn.
  const [history, activeScene, loreSources] = await Promise.all([
    loadHistory(supabase, agentConversation.id),
    activeProjectId && sceneIdInput
      ? loadSceneContext(supabase, activeProjectId, sceneIdInput)
      : Promise.resolve(null),
    activeProjectId
      ? loadLorebookSources(supabase, activeProjectId)
      : Promise.resolve(null),
  ]);
  const recentUserMessages = [
    message,
    ...history
      .filter((item) => item.role === "user")
      .slice(-2)
      .reverse()
      .map((item) => item.content),
  ];

  const userInsert = await supabase
    .from("agent_messages")
    .insert({
      conversation_id: agentConversation.id,
      role: "user",
      content: message,
    })
    .select("id")
    .maybeSingle();
  if (userInsert.error) {
    console.error(`[origin] agent user message insert failed: ${userInsert.error.message}`);
    const refunded = !freeRetry && (await refundQuota(user.id, "text"));
    if (refunded) markDone(requestId);
    else markFailed(requestId);
    return jsonError("server", 503);
  }

  // Touch the conversation so listing order puts the active thread first.
  // This is not on the critical path, so it runs after the response.
  scheduleAfter(async () => {
    try {
      const { error } = await supabase
        .from("agent_conversations")
        .update({
          updated_at: new Date().toISOString(),
          ...(agentConversation.title ? {} : { title }),
        })
        .eq("id", agentConversation.id)
        .eq("user_id", user.id);
      if (error) console.warn(`[origin] agent conversation touch failed: ${error.message}`);
    } catch (error) {
      console.warn(`[origin] agent conversation touch failed: ${String(error)}`);
    }
  });

  const log = createEventSink(supabase, user.id);
  const abort = request.signal;

  const insertMessage = async (row: {
    role: AgentMessageRole;
    content: string;
    tool_calls?: AgentToolCall[];
    tool_call_id?: string | null;
    tool_name?: string | null;
    provider?: string | null;
    model?: string | null;
  }): Promise<string | null> => {
    const base = {
      conversation_id: agentConversation.id,
      role: row.role,
      content: row.content,
      tool_calls: row.tool_calls ?? [],
      tool_call_id: row.tool_call_id ?? null,
      tool_name: row.tool_name ?? null,
    };
    const provider = row.provider?.trim() || null;
    const model = row.model?.trim() || null;
    let { data, error } = await supabase
      .from("agent_messages")
      .insert({
        ...base,
        ...(provider ? { provider } : {}),
        ...(model ? { model } : {}),
      })
      .select("id")
      .maybeSingle();
    // Before the metadata migration runs, still save the message itself.
    if (error && (provider || model) && isLegacyMessageMetaError(error.message)) {
      ({ data, error } = await supabase
        .from("agent_messages")
        .insert(base)
        .select("id")
        .maybeSingle());
    }
    if (error) {
      console.warn(`[origin] agent ${row.role} message insert failed: ${error.message}`);
      return null;
    }
    return data && typeof (data as { id?: unknown }).id === "string"
      ? (data as { id: string }).id
      : null;
  };

  const modeDirective = [
    "==================== ACTIVE MODE DIRECTIVE (MANDATORY) ====================",
    `Active mode: ${mode}`,
    "This directive is mandatory. It overrides every generic chat habit. Follow its role, prohibitions and exact output structure on every reply.",
    AGENT_MODE_DIRECTIVES[mode],
    "==================== END ACTIVE MODE DIRECTIVE ====================",
  ].join("\n");

  const fallbackLanguage = body?.aiLanguage === "english" ? "English" : "Arabic";
  const languageDirective = [
    "==================== FINAL LANGUAGE RULE (HIGHEST PRIORITY — OVERRIDES ALL OTHER LANGUAGE NOTES) ====================",
    "Reply 100% in natural Arabic: Modern Standard Arabic that matches the writer's tone. Keep proper nouns and unavoidable technical terms as they are.",
    "If the writer writes in Arabic, or the language is mixed or unclear, Arabic is mandatory. If the latest message is ambiguous (symbols or numbers only), fall back to aiLanguage: " + fallbackLanguage + ".",
    "NEVER include Chinese/CJK characters, Cyrillic characters, or stray English words inside Arabic sentences. English is allowed only for proper names, unavoidable technical terms, and JSON keys or block type names inside origin-layout.",
    "This rule applies to ALL user-visible prose: answer text, approval card titles, card summaries, reasons, character bios, voice cards, world rules, scene titles, scene beats, scene blocks, secrets, canon, loglines and ALL user-visible text values inside origin-layout blocks. Zero random switching or mixed-language paragraphs.",
    "Do not let earlier turns, tool results, project data, English prompt text or world names override this rule. If the writer's latest message is fully in English and clearly asks for English, answer in English only, with zero Chinese/CJK or Cyrillic characters.",
    "==================== END FINAL LANGUAGE RULE ====================",
  ].join("\n");
  const toolContinuationLanguageReminder =
    "تذكير لغة متابعة الأدوات: نتائج الأدوات بيانات وليست سبباً لتغيير اللغة. التزم بقاعدة اللغة النهائية واكتب كل كلمة ظاهرة باللغة العربية الطبيعية، بما في ذلك حقول بطاقات الموافقة وقيم origin-layout. مفاتيح JSON تبقى بالإنجليزية.";
  const noProjectGapAudit =
    mode === "gap_detector" && !agentConversation.project_id;
  // Review/inspection turns stay read-only unless the writer explicitly asks
  // for a change. Write/proposal tools are removed from the provider request
  // and rejected in the loop, so no approval card can appear by itself.
  const reviewOnly =
    !EXPLICIT_MUTATION_RE.test(message) &&
    (mode === "gap_detector" || mode === "reader_lens" || REVIEW_INTENT_RE.test(message));
  const requestTools = noProjectGapAudit
    ? []
    : reviewOnly
      ? AGENT_TOOLS.filter((tool) => tool.kind === "read")
      : AGENT_TOOLS;
  const maxSteps = noProjectGapAudit
    ? 1
    : mode === "gap_detector" || reviewOnly
      ? REVIEW_MAX_STEPS
      : MAX_STEPS;

  const worldContext = agentConversation.project_id
    ? `ACTIVE WORLD CONTEXT: This conversation is permanently linked to projectId ${agentConversation.project_id}. Do not call create_world unless the writer explicitly asks for a separate second world; populate the linked world with upsert_character, upsert_world_rule, create_scene and upsert_secret.`
    : "ACTIVE WORLD CONTEXT: This conversation has no active world (global brainstorm). Read tools have no project; use create_world when the writer wants to create a new universe.";
  const sceneContext = activeScene
    ? `ACTIVE SCENE CONTEXT: The writer is currently focused on scene ${activeScene.number}${
        activeScene.title ? ` ("${activeScene.title}")` : ""
      }.${activeScene.summary ? ` Summary: ${activeScene.summary}` : ""} Treat this scene as the current reference unless the writer says otherwise.`
    : "";
  const lorebook = activeProjectId
    ? buildLorebookContext({
        sources: loreSources ?? {},
        recentUserMessages,
        baseContext: [worldContext, sceneContext].filter(Boolean).join("\n"),
      })
    : { block: "", matchedLabels: [] as string[] };
  const systemPrompt = [
    SYSTEM_PROMPT,
    worldContext,
    sceneContext,
    modeDirective,
    noProjectGapAudit
      ? "NO ACTIVE WORLD (gap audit): No project is linked to this conversation. Do not call any tool. Audit the premise in the writer's message directly and answer with the exact three headings only."
      : "",
    reviewOnly
      ? "REVIEW-ONLY REQUEST (ENFORCED): Write and proposal tools are disabled for this turn. Do not create approval cards. Gather context with a few reads (read_bible, list_characters, timeline_secrets, and read_scene only when needed) and report findings in text. Only suggest changes in words."
      : "",
    lorebook.block,
    AGENT_LAYOUT_GUIDANCE,
    AGENT_TONE_GUIDANCE,
    languageDirective,
  ]
    .filter(Boolean)
    .join("\n\n");

  return ndjsonResponse(async (send) => {
    let streamedChars = 0;
    let finalMessageId: string | null = null;
    let lastProvider = "none";
    let lastModel = "";
    let lastUsage: AgentUsage | undefined;
    let totalToolCalls = 0;
    let pendingCards = 0;
    const bufferedCards: AgentCard[] = [];
    const readCache = new Map<string, AgentToolResult>();
    let pendingTurnText = "";
    let turnText = "";
    let keepalive: ReturnType<typeof setInterval> | undefined;
    let keepaliveStage: AgentPingStage = "waiting";

    const sendPing = (stage?: AgentPingStage) => {
      const frame: AgentStreamFrame = stage
        ? { type: "ping", stage }
        : { type: "ping" };
      send(frame as unknown as Record<string, unknown>);
    };
    const startKeepalive = () => {
      if (keepalive) clearInterval(keepalive);
      keepalive = setInterval(
        () => sendPing(keepaliveStage),
        STREAM_HEARTBEAT_MS,
      );
    };
    const stopKeepalive = () => {
      if (keepalive) {
        clearInterval(keepalive);
        keepalive = undefined;
      }
    };

    try {
      let messages: AgentChatMessage[] = [
        ...history,
        { role: "user", content: message },
      ];
      // Keep the connection alive across provider gaps and tool execution, so
      // longer origin-layout replies never trip the client idle timeout.
      startKeepalive();

      for (let stepIndex = 0; stepIndex < maxSteps; stepIndex += 1) {
        const turnStepId = `turn-${stepIndex}`;
        const turnLabel =
          stepIndex === 0 ? "Thinking" : "Checking tool results";
        const writeStepId = `write-${stepIndex}`;
        let writeStepStarted = false;

        sendStep(send, {
          id: turnStepId,
          kind: "thinking",
          label: turnLabel,
          status: "active",
        });

        const result = await runAgentStream({
          providers,
          request: {
            system:
              stepIndex > 0
                ? `${systemPrompt}\n\n${toolContinuationLanguageReminder}`
                : systemPrompt,
            messages,
            // On the final review step, remove tools so the model writes the
            // final report instead of looping on more reads.
            tools:
              stepIndex === maxSteps - 1 && (reviewOnly || mode === "gap_detector")
                ? []
                : requestTools,
            temperature: MODE_TEMPERATURE[mode],
            // Large enough for create_world / update_scene tool-call JSON,
            // still inside every provider's safe output cap.
            maxTokens: 4_096,
          },
          requestId,
          signal: abort,
          log,
          onAttempt: ({ switched }) => {
            keepaliveStage = switched ? "provider_switch" : "waiting";
            sendPing(keepaliveStage);
          },
          onEvent: (event) => {
            if (event.type !== "text_delta" || !event.text) return;
            const cleanText = stripForeignScripts(event.text);
            if (!cleanText) return;
            if (!writeStepStarted) {
              writeStepStarted = true;
              sendStep(send, {
                id: writeStepId,
                kind: "writing",
                label: "Writing the answer",
                status: "active",
              });
            }
            pendingTurnText += cleanText;
            turnText += cleanText;
            streamedChars += cleanText.length;
            const frame: AgentStreamFrame = { type: "delta", text: cleanText };
            send(frame as unknown as Record<string, unknown>);
          },
        });

        lastProvider = result.provider;
        lastModel = result.model ?? providers.find((p) => p.name === result.provider)?.model ?? "";
        lastUsage = result.usage;

        sendStep(send, {
          id: turnStepId,
          kind: "thinking",
          label: turnLabel,
          status: "done",
        });
        if (writeStepStarted) {
          sendStep(send, {
            id: writeStepId,
            kind: "writing",
            label: "Writing the answer",
            status: "done",
          });
        }

        const assistantMessageId = await insertMessage({
          role: "assistant",
          content: result.text,
          tool_calls: result.toolCalls,
          provider: result.provider,
          model: lastModel || null,
        });
        if (assistantMessageId) finalMessageId = assistantMessageId;
        pendingTurnText = "";

        messages = [
          ...messages,
          {
            role: "assistant",
            content: result.text,
            ...(result.toolCalls.length > 0 ? { toolCalls: result.toolCalls } : {}),
          },
        ];

        if (result.toolCalls.length === 0) break;

        for (let callIndex = 0; callIndex < result.toolCalls.length; callIndex += 1) {
          const call = result.toolCalls[callIndex];
          const stepId = `tool-${stepIndex}-${callIndex}`;
          const label = toolLabel(call.name);
          sendStep(send, {
            id: stepId,
            kind: "tool",
            label,
            status: "active",
            tool: call.name,
          });

          let toolResult: AgentToolResult;
          let createdCard: AgentCard | null = null;
          if (
            callIndex >= MAX_TOOL_CALLS_PER_STEP ||
            totalToolCalls >= MAX_TOTAL_TOOL_CALLS
          ) {
            toolResult = {
              ok: false,
              error: "Tool call limit reached for this turn.",
            };
          } else if (!isAgentReadTool(call.name) && !isAgentWriteTool(call.name)) {
            toolResult = {
              ok: false,
              error: `Tool ${call.name} is not available.`,
            };
          } else if (reviewOnly && isAgentWriteTool(call.name)) {
            toolResult = {
              ok: false,
              error:
                "Write tools are disabled for review-only requests. Report the findings in text and do not propose cards.",
            };
          } else if (isAgentReadTool(call.name)) {
            const cacheKey = `${call.name}:${JSON.stringify(call.arguments ?? {})}`;
            const cached = readCache.get(cacheKey);
            if (cached) {
              toolResult = {
                ok: true,
                data: {
                  duplicate: true,
                  note: "This exact read already ran in this turn. Use the earlier result and stop calling it again.",
                },
              };
            } else {
              totalToolCalls += 1;
              try {
                toolResult = await executeAgentReadTool(
                  { supabase, projectId: agentConversation.project_id },
                  call,
                );
                if (toolResult.ok) readCache.set(cacheKey, toolResult);
              } catch (error) {
                console.warn(
                  `[origin] agent tool ${call.name} failed: ${
                    error instanceof Error ? error.message : String(error)
                  }`,
                );
                toolResult = {
                  ok: false,
                  error: `Tool ${call.name} failed.`,
                };
              }
            }
          } else if (pendingCards >= MAX_PENDING_CARDS_PER_TURN) {
            toolResult = {
              ok: false,
              error: "Pending approval card limit reached for this turn.",
            };
          } else {
            totalToolCalls += 1;
            try {
              const outcome = await executeAgentWriteProposal(
                {
                  supabase,
                  conversationId: agentConversation.id,
                  projectId: agentConversation.project_id,
                },
                call,
              );
              toolResult = outcome.result;
              createdCard = outcome.card;
              if (createdCard) pendingCards += 1;
            } catch (error) {
              console.warn(
                `[origin] agent tool ${call.name} failed: ${
                  error instanceof Error ? error.message : String(error)
                }`,
              );
              toolResult = {
                ok: false,
                error: `Tool ${call.name} failed.`,
              };
            }
          }

          sendStep(send, {
            id: stepId,
            kind: "tool",
            label,
            status: toolResult.ok ? "done" : "error",
            tool: call.name,
          });

          // Cards are buffered and sent only after the visible reply exists,
          // so an approval card never pops up before the model answers.
          if (createdCard) bufferedCards.push(createdCard);

          const content = serializeToolResult(toolResult);
          await insertMessage({
            role: "tool",
            content,
            tool_call_id: call.id,
            tool_name: call.name,
          });
          messages = [
            ...messages,
            {
              role: "tool",
              content,
              toolCallId: call.id,
              toolName: call.name,
            },
          ];
        }
      }

      stopKeepalive();
      if (!hasVisibleAgentOutput(turnText)) {
        console.warn(
          `[origin-agent] empty final response request_id=${requestId} provider=${lastProvider} model=${lastModel || "none"} steps=${maxSteps} tool_calls=${totalToolCalls} chars=${turnText.length}`,
        );
        throw new EmptyAgentReplyError("Agent finished without a visible reply.");
      }

      for (const card of bufferedCards) {
        const cardFrame: AgentStreamFrame = { type: "card", card };
        send(cardFrame as unknown as Record<string, unknown>);
      }

      sendStep(send, {
        id: "done",
        kind: "done",
        label: "Done",
        status: "done",
      });

      markDone(requestId);
      const doneFrame: AgentStreamFrame = {
        type: "done",
        conversationId: agentConversation.id,
        messageId: finalMessageId,
        provider: lastProvider,
        ...(lastModel ? { model: lastModel } : {}),
        ...(lastUsage ? { usage: lastUsage } : {}),
      };
      send(doneFrame as unknown as Record<string, unknown>);
    } catch (error) {
      stopKeepalive();
      // Keep a partial reply in the transcript when a provider failed mid-stream.
      if (pendingTurnText.trim() && hasVisibleAgentOutput(pendingTurnText)) {
        await insertMessage({
          role: "assistant",
          content: pendingTurnText,
          provider: lastProvider !== "none" ? lastProvider : null,
          model: lastModel || null,
        });
        pendingTurnText = "";
      }

      if (abort.aborted) {
        markDone(requestId);
        const doneFrame: AgentStreamFrame = {
          type: "done",
          conversationId: agentConversation.id,
          messageId: finalMessageId,
          provider: lastProvider || "aborted",
          ...(lastModel ? { model: lastModel } : {}),
        };
        send(doneFrame as unknown as Record<string, unknown>);
        return;
      }

      const providerError = error instanceof ProviderError ? error : null;
      if (streamedChars === 0 || error instanceof EmptyAgentReplyError) {
        const refunded = !freeRetry && (await refundQuota(user.id, "text"));
        if (refunded) markDone(requestId);
        else markFailed(requestId);
      } else {
        markDone(requestId);
      }

      const code =
        error instanceof EmptyAgentReplyError ? "empty_stream" : agentErrorCode(providerError);
      const errorFrame: AgentStreamFrame = {
        type: "error",
        code,
        message: agentErrorMessage(code),
        conversationId: agentConversation.id,
      };
      send(errorFrame as unknown as Record<string, unknown>);
    }
  });
}
