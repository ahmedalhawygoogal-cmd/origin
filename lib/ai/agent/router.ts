import {
  ProviderError,
  type AiEvent,
  type AiSurface,
} from "../types";
import { coolDown, isCooling, orderForAttempt } from "../router";
import {
  ThinkingStreamFilter,
  stripForeignScripts,
  stripThinking,
} from "../sanitize";
import {
  DEFAULT_OPENROUTER_MODEL,
  openRouterReasoningBody,
} from "../providers/openrouter";
import {
  DEFAULT_NVIDIA_CHAT_1_MODEL,
  DEFAULT_NVIDIA_CHAT_2_MODEL,
} from "../providers/nvidia";
import { createChatToolsProvider } from "../providers/chatTools";
import {
  createJarvisProvider,
  DEFAULT_JARVIS_BASE_URL,
  DEFAULT_JARVIS_MODEL,
  JARVIS_FIRST_TOKEN_TIMEOUT_MS,
  JARVIS_IDLE_TIMEOUT_MS,
} from "../providers/jarvis";
import {
  AGENT_READ_TOOLS,
  AGENT_WRITE_TOOLS,
  type AgentFinishReason,
  type AgentProvider,
  type AgentProviderEvent,
  type AgentProviderRequest,
  type AgentStreamResult,
  type AgentToolCall,
  type AgentToolName,
  type AgentUsage,
  type JsonObject,
} from "./types";

/**
 * Dedicated agent router.
 *
 * The agent lane never borrows the text provider order: it has its own names
 * (`jarvis`, `nvidia_chat_1`, `nvidia_chat_2`, `openrouter`) so cooldowns
 * stay independent from the writing, roleplay and spark lanes. Groq is left
 * out on purpose: its Qwen model leaks Chinese/Spanish tokens into Arabic
 * replies.
 *
 * `ThinkingStreamFilter` runs on `text_delta` only. Tool-call arguments are
 * passed through verbatim so valid JSON is never altered.
 */

export const DEFAULT_AGENT_ORDER = [
  "jarvis",
  "nvidia_chat_1",
  "nvidia_chat_2",
  "openrouter",
] as const;

export const AGENT_PROVIDER_TIMEOUT_MS = 45_000;
const AGENT_FIRST_TOKEN_TIMEOUT_MS = 9_000;
/**
 * Qwen on lane 1 keeps the best Arabic prose but often needs 10-12s before its
 * first useful token, so it gets a wider first-token window. Both live chat
 * and `/api/ai/diag` build this lane here, and the diag probe aborts at 25s.
 * A full `create_world` tool-call JSON can stream past 45s, so lane 1 gets a
 * longer whole-attempt cap than the default; the chat route allows 90s.
 */
const AGENT_QWEN_FIRST_TOKEN_TIMEOUT_MS = 18_000;
const AGENT_QWEN_TIMEOUT_MS = 60_000;
/**
 * GLM 5.3 forces a short reasoning pass before content or tool calls, and the
 * free pool can queue the connection, so this lane gets a wider first-token
 * window and the same 60s attempt cap as the OpenRouter text lane.
 */
const AGENT_OPENROUTER_FIRST_TOKEN_TIMEOUT_MS = 15_000;
const AGENT_OPENROUTER_TIMEOUT_MS = 60_000;
const AGENT_IDLE_TIMEOUT_MS = 15_000;

const NVIDIA_ENDPOINT = "https://integrate.api.nvidia.com/v1/chat/completions";
const OPENROUTER_ENDPOINT = "https://openrouter.ai/api/v1/chat/completions";

/** Conservative sampling for multilingual stability on the NVIDIA agent lanes. */
const NVIDIA_AGENT_SAMPLING = {
  topP: 0.9,
  frequencyPenalty: 0.08,
  presencePenalty: 0.05,
};

export function agentProviderModels(): Record<string, string> {
  return {
    jarvis: process.env.JARVIS_MODEL || DEFAULT_JARVIS_MODEL,
    nvidia_chat_1: DEFAULT_NVIDIA_CHAT_1_MODEL,
    nvidia_chat_2: DEFAULT_NVIDIA_CHAT_2_MODEL,
    openrouter: process.env.OPENROUTER_MODEL || DEFAULT_OPENROUTER_MODEL,
  };
}

/** One agent provider by name, for the diagnostic route and the registry. */
export function buildAgentProvider(name: string): AgentProvider | null {
  switch (name) {
    case "jarvis": {
      const key = process.env.JARVIS_API_KEY;
      if (!key) return null;
      return createJarvisProvider(key, {
        name: "jarvis",
        baseUrl: process.env.JARVIS_BASE_URL || DEFAULT_JARVIS_BASE_URL,
        model: process.env.JARVIS_MODEL || DEFAULT_JARVIS_MODEL,
        firstTokenTimeoutMs: JARVIS_FIRST_TOKEN_TIMEOUT_MS,
        idleTimeoutMs: JARVIS_IDLE_TIMEOUT_MS,
      });
    }
    case "nvidia_chat_1": {
      const key = process.env.NVIDIA_CHAT_API_KEY;
      if (!key) return null;
      return createChatToolsProvider({
        name: "nvidia_chat_1",
        endpoint: NVIDIA_ENDPOINT,
        apiKey: key,
        model: DEFAULT_NVIDIA_CHAT_1_MODEL,
        timeoutMs: AGENT_QWEN_TIMEOUT_MS,
        firstTokenTimeoutMs: AGENT_QWEN_FIRST_TOKEN_TIMEOUT_MS,
        idleTimeoutMs: AGENT_IDLE_TIMEOUT_MS,
        ...NVIDIA_AGENT_SAMPLING,
      });
    }
    case "nvidia_chat_2": {
      const key = process.env.NVIDIA_CHAT_API_KEY_2;
      if (!key) return null;
      return createChatToolsProvider({
        name: "nvidia_chat_2",
        endpoint: NVIDIA_ENDPOINT,
        apiKey: key,
        model: DEFAULT_NVIDIA_CHAT_2_MODEL,
        timeoutMs: AGENT_PROVIDER_TIMEOUT_MS,
        firstTokenTimeoutMs: AGENT_FIRST_TOKEN_TIMEOUT_MS,
        idleTimeoutMs: AGENT_IDLE_TIMEOUT_MS,
        ...NVIDIA_AGENT_SAMPLING,
      });
    }
    case "openrouter": {
      const key = process.env.OPENROUTER_API_KEY;
      if (!key) return null;
      const model = process.env.OPENROUTER_MODEL || DEFAULT_OPENROUTER_MODEL;
      return createChatToolsProvider({
        name: "openrouter",
        endpoint: OPENROUTER_ENDPOINT,
        apiKey: key,
        model,
        timeoutMs: AGENT_OPENROUTER_TIMEOUT_MS,
        firstTokenTimeoutMs: AGENT_OPENROUTER_FIRST_TOKEN_TIMEOUT_MS,
        idleTimeoutMs: AGENT_IDLE_TIMEOUT_MS,
        extraBody: openRouterReasoningBody(model),
        headers: {
          "HTTP-Referer": "https://origin.studio",
          "X-Title": "Origin",
        },
      });
    }
    default:
      console.warn(`[origin] unknown agent provider: ${name}`);
      return null;
  }
}

/** Agent lane in fixed order: Jarvis first, then the independent fallbacks. */
export function buildAgentProviders(): AgentProvider[] {
  const providers: AgentProvider[] = [];
  for (const name of DEFAULT_AGENT_ORDER) {
    const provider = buildAgentProvider(name);
    if (provider) providers.push(provider);
  }
  return providers;
}

const KNOWN_TOOLS = new Set<string>([...AGENT_READ_TOOLS, ...AGENT_WRITE_TOOLS]);

/** Strips token-like strings from a provider error before it is logged. */
function redactErrorText(value: string): string {
  return value
    .replace(/Bearer\s+\S+/gi, "Bearer [redacted]")
    .replace(/\b(?:sk|gsk|nvapi|xai|AIza)[-_A-Za-z0-9]{8,}\b/g, "[redacted]")
    .replace(/\bAQ\.[A-Za-z0-9_-]{8,}/g, "[redacted]")
    .slice(0, 240);
}


function normalizeToolCall(call: AgentToolCall): AgentToolCall | null {
  if (!call || typeof call !== "object") return null;
  const name = typeof call.name === "string" ? call.name.trim() : "";
  if (!name || !KNOWN_TOOLS.has(name)) return null;
  const id =
    typeof call.id === "string" && call.id.trim()
      ? call.id.trim().slice(0, 120)
      : crypto.randomUUID();
  const args: JsonObject =
    call.arguments &&
    typeof call.arguments === "object" &&
    !Array.isArray(call.arguments)
      ? call.arguments
      : {};
  return { id, name: name as AgentToolName, arguments: args };
}

function resolveFinishReason(
  providerReason: AgentFinishReason | undefined,
  toolCalls: number,
): AgentFinishReason {
  if (providerReason === "length" || providerReason === "content_filter") {
    return providerReason;
  }
  if (toolCalls > 0) return "tool_calls";
  if (providerReason === "tool_calls") return "stop";
  return providerReason ?? "stop";
}

export interface AgentStreamRun {
  providers: AgentProvider[];
  request: AgentProviderRequest;
  requestId: string;
  signal?: AbortSignal;
  /** Receives already-filtered text deltas and untouched tool calls. */
  onEvent: (event: AgentProviderEvent) => void;
  /** Called before each provider attempt so the stream can send a keepalive. */
  onAttempt?: (info: {
    provider: string;
    attempt: number;
    total: number;
    switched: boolean;
  }) => void;
  log: (event: AiEvent) => void;
  timeoutMs?: number;
}

/** Mid-stream timeout fallback: continue from the partial text already sent. */
function withAgentContinuation(
  request: AgentProviderRequest,
  partial: string,
): AgentProviderRequest {
  const tail = stripForeignScripts(stripThinking(partial.slice(-1200)));
  return {
    ...request,
    messages: [
      ...request.messages,
      { role: "assistant", content: tail },
      {
        role: "user",
        content:
          "أكمل الإجابة من النقطة التي توقفت عندها تماماً بنفس اللغة العربية ومن دون تكرار أو مقدمة.",
      },
    ],
  };
}

/**
 * Streams the first healthy agent provider. A failure before any event is a
 * clean switch to the next provider. A timeout after partial output (Jarvis
 * stalled mid-answer) also falls back to the next provider and asks it to
 * continue from the partial text. Other failures after output has streamed are
 * thrown, so the caller keeps the partial answer and does not mix two models.
 */
export async function runAgentStream(
  run: AgentStreamRun,
): Promise<AgentStreamResult> {
  const surface: AiSurface = "agent";
  const ordered = orderForAttempt(surface, run.providers);
  if (ordered.length === 0) {
    throw new ProviderError({
      provider: "none",
      category: "auth",
      message: "No agent provider is configured.",
    });
  }

  const cooling = run.providers
    .filter((provider) => isCooling(surface, provider.name))
    .map((provider) => provider.name);
  if (cooling.length > 0) {
    // A recent timeout or error parks a lane for a short window; surface it so
    // a skipped provider is never a silent mystery in the server log.
    console.info(
      `[origin-agent] request_id=${run.requestId} attempt_order=${ordered.map((provider) => provider.name).join(",")} cooling=${cooling.join(",")}`,
    );
  }
  let attempts = 0;
  let switched = false;
  let lastError: ProviderError | null = null;
  let accumulatedText = "";

  for (let index = 0; index < ordered.length; index += 1) {
    const provider = ordered[index];
    if (run.signal?.aborted) break;
    attempts += 1;
    const startedAt = Date.now();
    const filter = new ThinkingStreamFilter();
    let text = "";
    let rawChars = 0;
    let firstEventMs: number | null = null;
    const toolCalls: AgentToolCall[] = [];
    let received = 0;
    console.info(
      `[origin-agent] provider=${provider.name} model=${provider.model} attempt=${attempts}/${ordered.length} stage=start`,
    );
    try {
      run.onAttempt?.({
        provider: provider.name,
        attempt: attempts,
        total: ordered.length,
        switched,
      });
    } catch {
      // A keepalive callback must never break the provider attempt.
    }
    let providerFinish: {
      reason?: AgentFinishReason;
      model?: string;
      usage?: AgentUsage;
    } = {};

    try {
      const request = accumulatedText
        ? withAgentContinuation(run.request, accumulatedText)
        : run.request;
      // Jarvis owns its own first-token and idle-chunk timeouts; a fixed whole
      // stream deadline would cut long answers off mid-sentence. The chat-tools
      // lanes own theirs too, so do not shorten them with the 45s default.
      const attemptTimeoutMs =
        run.timeoutMs ??
        (provider.name === "nvidia_chat_1"
          ? AGENT_QWEN_TIMEOUT_MS
          : provider.name === "openrouter"
            ? AGENT_OPENROUTER_TIMEOUT_MS
            : AGENT_PROVIDER_TIMEOUT_MS);
      const timeoutSignal =
        provider.name === "jarvis"
          ? null
          : AbortSignal.timeout(attemptTimeoutMs);
      const composed =
        run.signal && timeoutSignal
          ? AbortSignal.any([run.signal, timeoutSignal])
          : (run.signal ?? timeoutSignal ?? undefined);

      for await (const event of provider.stream(request, composed)) {
        if (event.type === "text_delta") {
          // Strictly text only: the reasoning filter never sees tool JSON.
          rawChars += event.text.length;
          const clean = stripForeignScripts(filter.push(event.text));
          if (!clean) continue;
          text += clean;
          received += 1;
          if (firstEventMs === null) firstEventMs = Date.now() - startedAt;
          run.onEvent({ type: "text_delta", text: clean });
          continue;
        }
        if (event.type === "tool_call") {
          const call = normalizeToolCall(event.call);
          if (!call) continue;
          toolCalls.push(call);
          received += 1;
          if (firstEventMs === null) firstEventMs = Date.now() - startedAt;
          run.onEvent({ type: "tool_call", call });
          continue;
        }
        providerFinish = {
          reason: event.reason,
          model: event.model,
          usage: event.usage,
        };
      }

      const tail = stripForeignScripts(filter.flush());
      if (tail) {
        text += tail;
        received += 1;
        run.onEvent({ type: "text_delta", text: tail });
      }

      if (received === 0 || (toolCalls.length === 0 && !text.trim())) {
        // Redacted diagnostics only: no writer text or provider payload.
        console.warn(
          `[origin-agent] provider=${provider.name} outcome=empty category=bad_output request_id=${run.requestId} attempt=${attempts}/${ordered.length} model=${provider.model} elapsed_ms=${Date.now() - startedAt} raw_chars=${rawChars} clean_chars=${text.length} tool_calls=${toolCalls.length} finish=${providerFinish.reason ?? "none"}`,
        );
        throw new ProviderError({
          provider: provider.name,
          category: "bad_output",
          message: "Agent provider returned an empty response.",
        });
      }

      const finishReason = resolveFinishReason(
        providerFinish.reason,
        toolCalls.length,
      );
      const model = providerFinish.model ?? provider.model;
      const fullText = accumulatedText + text;
      const finishEvent: AgentProviderEvent = {
        type: "finish",
        reason: finishReason,
        provider: provider.name,
        model,
        ...(providerFinish.usage ? { usage: providerFinish.usage } : {}),
      };
      run.onEvent(finishEvent);

      const elapsedMs = Date.now() - startedAt;
      run.log({
        requestId: run.requestId,
        surface,
        provider: provider.name,
        outcome: "ok",
        latencyMs: elapsedMs,
        attempt: attempts,
        meta: {
          model,
          chars: fullText.length,
          tool_calls: toolCalls.length,
          finish: finishReason,
        },
      });
      console.info(
        `[origin-agent] provider=${provider.name} model=${model} outcome=ok status=200 category=none elapsed_ms=${elapsedMs} first_event_ms=${firstEventMs ?? -1} attempt=${attempts}/${ordered.length} chars=${fullText.length} tool_calls=${toolCalls.length}`,
      );

      return {
        provider: provider.name,
        model,
        text: fullText,
        toolCalls,
        finishReason,
        ...(providerFinish.usage ? { usage: providerFinish.usage } : {}),
        switched,
        attempts,
      };
    } catch (error) {
      const providerError =
        error instanceof ProviderError
          ? error
          : new ProviderError({
              provider: provider.name,
              category: "server",
              message: error instanceof Error ? error.message : String(error),
            });

      // An abort is the caller's choice, not a provider failure: no cooldown.
      if (run.signal?.aborted) throw providerError;

      lastError = providerError;
      coolDown(surface, provider.name, providerError.category);
      const elapsedMs = Date.now() - startedAt;
      const nextProvider =
        index < ordered.length - 1 ? ordered[index + 1].name : "none";
      run.log({
        requestId: run.requestId,
        surface,
        provider: provider.name,
        outcome: received === 0 ? "fallback" : "retry",
        category: providerError.category,
        latencyMs: elapsedMs,
        attempt: attempts,
        meta: {
          model: provider.model,
          status: providerError.status,
          partial_chars: text.length,
          tool_calls: toolCalls.length,
        },
      });
      console.warn(
        `[origin-agent] provider=${provider.name} model=${provider.model} outcome=${received === 0 ? "fallback" : "retry"} category=${providerError.category} status=${providerError.status ?? 0} elapsed_ms=${elapsedMs} first_event_ms=${firstEventMs ?? -1} attempt=${attempts}/${ordered.length} next=${nextProvider} reason="${redactErrorText(providerError.message)}"`,
      );

      if (received > 0) {
        const canContinueAfterStall =
          providerError.category === "timeout" && index < ordered.length - 1;
        if (!canContinueAfterStall) {
          // Partial output already reached the caller: do not mix providers.
          throw providerError;
        }
        // Keep the partial text and let the next provider continue it.
        if (text) accumulatedText += text;
      }
      switched = true;
    }
  }

  throw (
    lastError ??
    new ProviderError({
      provider: "none",
      category: "server",
      message: "All agent providers failed.",
    })
  );
}
