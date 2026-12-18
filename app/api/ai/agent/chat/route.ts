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
import { allowRequest } from "@/lib/ai/rateLimit";
import { agentErrorMessage } from "@/lib/ai/agent/messages";
import { buildAgentProviders, runAgentStream } from "@/lib/ai/agent/router";
import { executeAgentReadTool } from "@/lib/ai/agent/readTools";
import { executeAgentWriteProposal } from "@/lib/ai/agent/writeTools";
import {
  AGENT_LAYOUT_GUIDANCE,
  AGENT_MODE_DIRECTIVES,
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
const UUID_RE =
  /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

const MODE_TEMPERATURE: Record<AgentMode, number> = {
  free: 0.7,
  gap_detector: 0.2,
  opponent_move: 0.75,
  what_if: 0.85,
  reader_lens: 0.35,
  manga_director: 0.55,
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
  "STRICT ARABIC OUTPUT LANGUAGE: When the writer writes in Arabic or their language setting is Arabic, ALL user-facing text MUST be written in Arabic: answer text, approval card titles, card summaries, character names (keep writer-given names), character bios, voice cards, world rules, scene titles, scene beats, scene blocks, secrets, canon and loglines. Never switch to English because a world title, a character name, a place or a quoted term contains English or Latin letters. Keep that proper name as written, and write every surrounding word in Arabic. The same Arabic rule applies to the reason field on every card.",
  "Answer in the language of the writer's last message. Be clear, specific and concise.",
  "Never reveal internal tool JSON or hidden reasoning.",
].join("\n");

interface AgentChatBody {
  message?: string;
  conversationId?: string;
  projectId?: string | null;
  mode?: string;
  requestId?: string;
  /** Writer's language setting; Arabic (fusha/simple) locks every card to Arabic. */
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
      if (!content.trim() && toolCalls.length === 0) return [];
      return [
        {
          role: "assistant",
          content,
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

  const auth = await authenticate();
  if (!auth) return jsonError("unauthenticated", 401);
  const { supabase, user } = auth;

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
      markFailed(requestId);
      if (!freeRetry) await refundQuota(supabase, "text");
      return jsonError("server", 503);
    }
    conversation = data as ConversationRow;
  }

  const agentConversation = conversation;
  const history = await loadHistory(supabase, agentConversation.id);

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
    markFailed(requestId);
    if (!freeRetry) await refundQuota(supabase, "text");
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
  }): Promise<string | null> => {
    const { data, error } = await supabase
      .from("agent_messages")
      .insert({
        conversation_id: agentConversation.id,
        role: row.role,
        content: row.content,
        tool_calls: row.tool_calls ?? [],
        tool_call_id: row.tool_call_id ?? null,
        tool_name: row.tool_name ?? null,
      })
      .select("id")
      .maybeSingle();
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

  const arabicLock =
    /[\u0600-\u06FF]/.test(message) ||
    body?.aiLanguage === "fusha" ||
    body?.aiLanguage === "simple" ||
    body?.aiLanguage === "ar";
  const languageDirective = arabicLock
    ? "MANDATORY LANGUAGE LOCK (ARABIC): The writer is writing in Arabic. Your entire answer and EVERY field you pass to a write tool, including approval card titles and summaries, character bios, world rules, scene titles, scene beats, scene blocks, secrets, canon and loglines, MUST be 100% Arabic. Do not write English sentences or English card labels. Latin letters are allowed only inside a proper name the writer supplied, and even then the text around it stays Arabic."
    : "Answer in the language of the writer's last message. If that language is Arabic, every approval card title, summary, character bio, world rule, scene title/beat/block and secret MUST also be written in Arabic, even when a name or world title contains English.";
  const noProjectGapAudit =
    mode === "gap_detector" && !agentConversation.project_id;
  const requestTools = noProjectGapAudit ? [] : AGENT_TOOLS;
  const maxSteps = noProjectGapAudit ? 1 : MAX_STEPS;

  const systemPrompt = [
    SYSTEM_PROMPT,
    agentConversation.project_id
      ? "This conversation already has a linked projectId. Do not call create_world unless the writer explicitly asks for a separate second world; populate the linked world with upsert_character, upsert_world_rule, create_scene and upsert_secret."
      : "This conversation has no active project (global brainstorm). Read tools have no project; use create_world when the writer wants to create a new universe.",
    languageDirective,
    AGENT_LAYOUT_GUIDANCE,
    modeDirective,
    noProjectGapAudit
      ? "NO ACTIVE WORLD (gap audit): No project is linked to this conversation. Do not call any tool. Audit the premise in the writer's message directly and answer with the exact three headings only."
      : "",
  ]
    .filter(Boolean)
    .join("\n\n");

  return ndjsonResponse(async (send) => {
    let streamedChars = 0;
    let finalMessageId: string | null = null;
    let lastProvider = "none";
    let lastUsage: AgentUsage | undefined;
    let totalToolCalls = 0;
    let pendingCards = 0;
    let pendingTurnText = "";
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

        startKeepalive();
        const result = await runAgentStream({
          providers,
          request: {
            system: systemPrompt,
            messages,
            tools: requestTools,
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
            if (!writeStepStarted) {
              writeStepStarted = true;
              sendStep(send, {
                id: writeStepId,
                kind: "writing",
                label: "Writing the answer",
                status: "active",
              });
            }
            pendingTurnText += event.text;
            streamedChars += event.text.length;
            const frame: AgentStreamFrame = { type: "delta", text: event.text };
            send(frame as unknown as Record<string, unknown>);
          },
        }).finally(stopKeepalive);

        lastProvider = result.provider;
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
          } else {
            totalToolCalls += 1;
            try {
              if (isAgentReadTool(call.name)) {
                toolResult = await executeAgentReadTool(
                  { supabase, projectId: agentConversation.project_id },
                  call,
                );
              } else if (pendingCards >= MAX_PENDING_CARDS_PER_TURN) {
                toolResult = {
                  ok: false,
                  error: "Pending approval card limit reached for this turn.",
                };
              } else {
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
              }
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

          if (createdCard) {
            const cardFrame: AgentStreamFrame = { type: "card", card: createdCard };
            send(cardFrame as unknown as Record<string, unknown>);
          }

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
        ...(lastUsage ? { usage: lastUsage } : {}),
      };
      send(doneFrame as unknown as Record<string, unknown>);
    } catch (error) {
      stopKeepalive();
      // Keep a partial reply in the transcript when a provider failed mid-stream.
      if (pendingTurnText.trim()) {
        await insertMessage({ role: "assistant", content: pendingTurnText });
        pendingTurnText = "";
      }

      if (abort.aborted) {
        markDone(requestId);
        const doneFrame: AgentStreamFrame = {
          type: "done",
          conversationId: agentConversation.id,
          messageId: finalMessageId,
          provider: lastProvider || "aborted",
        };
        send(doneFrame as unknown as Record<string, unknown>);
        return;
      }

      const providerError = error instanceof ProviderError ? error : null;
      if (streamedChars === 0) {
        markFailed(requestId);
        if (!freeRetry) await refundQuota(supabase, "text");
      } else {
        markDone(requestId);
      }

      const code = agentErrorCode(providerError);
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
