import {
  ProviderError,
  categoryForStatus,
} from "../types";
import type { TextProvider, TextRequest } from "../types";
import type {
  AgentChatMessage,
  AgentFinishReason,
  AgentProvider,
  AgentProviderEvent,
  AgentToolCall,
  AgentToolName,
  AgentUsage,
  JsonObject,
  JsonValue,
} from "../agent/types";
import { isAbort } from "./openaiCompat";

/**
 * Jarvis speaks the OpenAI Responses API under `https://jarvisai.to/v1`.
 * It requires `stream: true` and does not serve Chat Completions.
 *
 * Live model list (Dec 2026): `gpt-6.3-astra` (strongest), `gpt-6-astra`, and
 * `gpt-6.1-sol` (daily driver). The agent lane defaults to `gpt-6.1-sol`
 * because it answers fast and reliably. Override with JARVIS_MODEL when needed.
 *
 * The adapter emits raw text deltas and parsed tool calls. The agent router
 * applies `ThinkingStreamFilter` to text only, never to tool JSON.
 */

export const DEFAULT_JARVIS_BASE_URL = "https://jarvisai.to/v1";
export const DEFAULT_JARVIS_MODEL = "gpt-6.1-sol";

/** Reasoning effort sent to the Responses API. `medium` keeps replies fast. */
export const JARVIS_REASONING_EFFORT = "medium";

/** Abort when Jarvis does not start answering within this window. */
export const JARVIS_FIRST_TOKEN_TIMEOUT_MS = 15_000;
/** Abort a stream that goes silent between SSE chunks for this long. */
export const JARVIS_IDLE_TIMEOUT_MS = 25_000;

interface PendingCall {
  itemId: string;
  callId: string;
  name: string;
  arguments: string;
  emitted: boolean;
}

function responsesEndpoint(baseUrl?: string): string {
  const base = (baseUrl || DEFAULT_JARVIS_BASE_URL).trim().replace(/\/+$/, "");
  return base.endsWith("/responses") ? base : `${base}/responses`;
}

function modelsEndpoint(baseUrl?: string): string {
  const base = (baseUrl || DEFAULT_JARVIS_BASE_URL).trim().replace(/\/+$/, "");
  return base.endsWith("/responses") ? `${base.slice(0, -"/responses".length)}/models` : `${base}/models`;
}

function toResponsesInput(messages: AgentChatMessage[]): JsonObject[] {
  const input: JsonObject[] = [];
  for (const message of messages) {
    if (message.role === "system") continue;
    if (message.role === "user") {
      input.push({ role: "user", content: message.content });
      continue;
    }
    if (message.role === "assistant") {
      if (message.content) {
        input.push({ role: "assistant", content: message.content });
      }
      for (const call of message.toolCalls ?? []) {
        input.push({
          type: "function_call",
          call_id: call.id,
          name: call.name,
          arguments: JSON.stringify(call.arguments),
        });
      }
      continue;
    }
    if (message.role === "tool") {
      input.push({
        type: "function_call_output",
        call_id: message.toolCallId ?? "",
        output: message.content,
      });
    }
  }
  return input;
}

function asJsonObject(value: unknown): JsonObject {
  if (!value || typeof value !== "object" || Array.isArray(value)) return {};
  return value as JsonObject;
}

function parseArguments(raw: string): JsonObject {
  if (!raw.trim()) return {};
  try {
    return asJsonObject(JSON.parse(raw));
  } catch {
    return {};
  }
}

function toFinishReason(value: unknown, hasToolCalls: boolean): AgentFinishReason | null {
  if (value === "tool_calls" || value === "function_call") return "tool_calls";
  if (value === "stop" || value === "completed") return "stop";
  if (value === "length" || value === "max_output_tokens") return "length";
  if (value === "content_filter") return "content_filter";
  if (value === "error" || value === "failed") return "error";
  return hasToolCalls ? "tool_calls" : null;
}

function parseUsage(value: unknown): AgentUsage | undefined {
  if (!value || typeof value !== "object") return undefined;
  const raw = value as Record<string, unknown>;
  const inputTokens = typeof raw.input_tokens === "number" ? raw.input_tokens : undefined;
  const outputTokens = typeof raw.output_tokens === "number" ? raw.output_tokens : undefined;
  const totalTokens =
    typeof raw.total_tokens === "number"
      ? raw.total_tokens
      : inputTokens !== undefined || outputTokens !== undefined
        ? (inputTokens ?? 0) + (outputTokens ?? 0)
        : undefined;
  if (
    inputTokens === undefined &&
    outputTokens === undefined &&
    totalTokens === undefined
  ) {
    return undefined;
  }
  return {
    ...(inputTokens !== undefined ? { inputTokens } : {}),
    ...(outputTokens !== undefined ? { outputTokens } : {}),
    ...(totalTokens !== undefined ? { totalTokens } : {}),
  };
}

function emitToolCall(
  pending: PendingCall,
  onCall: (call: AgentToolCall) => void,
): void {
  if (pending.emitted) return;
  pending.emitted = true;
  const name = pending.name.trim();
  if (!name) return;
  onCall({
    id: pending.callId || pending.itemId || crypto.randomUUID(),
    name: name as AgentToolName,
    arguments: parseArguments(pending.arguments),
  });
}

export function createJarvisProvider(
  apiKey: string,
  options: {
    name?: string;
    baseUrl?: string;
    model?: string;
    timeoutMs?: number;
    firstTokenTimeoutMs?: number;
    idleTimeoutMs?: number;
  } = {},
): AgentProvider {
  const name = options.name ?? "jarvis";
  const model = options.model || DEFAULT_JARVIS_MODEL;
  const endpoint = responsesEndpoint(options.baseUrl);
  const firstTokenTimeoutMs =
    options.firstTokenTimeoutMs ?? JARVIS_FIRST_TOKEN_TIMEOUT_MS;
  const idleTimeoutMs = options.idleTimeoutMs ?? JARVIS_IDLE_TIMEOUT_MS;

  return {
    name,
    model,
    async *stream(request, signal) {
      const instructions = [request.system, ...request.messages
        .filter((message) => message.role === "system")
        .map((message) => message.content)]
        .filter((part) => part.trim().length > 0)
        .join("\n\n");
      const input = toResponsesInput(request.messages);
      const tools = request.tools.map((tool) => ({
        type: "function",
        name: tool.name,
        description: tool.description,
        parameters: tool.parameters,
      }));

      const body: Record<string, unknown> = {
        model,
        stream: true,
        input,
        reasoning: { effort: JARVIS_REASONING_EFFORT },
        ...(instructions ? { instructions } : {}),
        ...(tools.length > 0 ? { tools, tool_choice: "auto" } : {}),
        ...(request.maxTokens !== undefined
          ? { max_output_tokens: request.maxTokens }
          : {}),
      };

      const firstTokenDeadline = Date.now() + firstTokenTimeoutMs;
      const controller = new AbortController();
      const onExternalAbort = () => controller.abort();
      if (signal) {
        if (signal.aborted) controller.abort();
        else signal.addEventListener("abort", onExternalAbort, { once: true });
      }

      let response: Response;
      let connectTimer: ReturnType<typeof setTimeout> | undefined;
      try {
        const connectDeadline = new Promise<never>((_, reject) => {
          connectTimer = setTimeout(() => {
            controller.abort();
            reject(
              new ProviderError({
                provider: name,
                category: "timeout",
                message: `${name}: no response within ${firstTokenTimeoutMs}ms.`,
              }),
            );
          }, firstTokenTimeoutMs);
        });
        response = await Promise.race([
          fetch(endpoint, {
            method: "POST",
            headers: {
              Authorization: `Bearer ${apiKey}`,
              "Content-Type": "application/json",
              Accept: "text/event-stream",
            },
            body: JSON.stringify(body),
            signal: controller.signal,
          }),
          connectDeadline,
        ]);
      } catch (error) {
        signal?.removeEventListener("abort", onExternalAbort);
        if (error instanceof ProviderError) throw error;
        throw new ProviderError({
          provider: name,
          category: isAbort(error) || controller.signal.aborted ? "timeout" : "server",
          message: error instanceof Error ? error.message : String(error),
        });
      } finally {
        if (connectTimer) clearTimeout(connectTimer);
      }

      if (!response.ok || !response.body) {
        signal?.removeEventListener("abort", onExternalAbort);
        const text = await response.text().catch(() => "");
        throw new ProviderError({
          provider: name,
          category: categoryForStatus(response.status, text),
          message: `${name} ${response.status}: ${text.slice(0, 300)}`,
          status: response.status,
        });
      }

      const reader = response.body.getReader();
      const decoder = new TextDecoder();
      const pending = new Map<string, PendingCall>();
      const emittedIds = new Set<string>();
      const queuedCalls: AgentToolCall[] = [];
      const textQueue: string[] = [];

      const queueCall = (call: AgentToolCall): void => {
        if (emittedIds.has(call.id)) return;
        emittedIds.add(call.id);
        queuedCalls.push(call);
      };

      let buffer = "";
      let firstTokenSeen = false;
      let anyTextDelta = false;
      let finishReason: AgentFinishReason | null = null;
      let usage: AgentUsage | undefined;
      let completedText = "";

      const handleEvent = (event: Record<string, unknown>): void => {
        const type = typeof event.type === "string" ? event.type : "";

        if (type === "response.output_text.delta") {
          const delta = typeof event.delta === "string" ? event.delta : "";
          if (delta) {
            firstTokenSeen = true;
            anyTextDelta = true;
            completedText = "";
            // Emit immediately through a small side channel below.
            textQueue.push(delta);
          }
          return;
        }

        if (type === "response.output_item.added") {
          const item = asJsonObject(event.item as JsonValue);
          if (item.type === "function_call") {
            firstTokenSeen = true;
            const itemId =
              typeof item.id === "string"
                ? item.id
                : typeof item.call_id === "string"
                  ? item.call_id
                  : crypto.randomUUID();
            if (!pending.has(itemId)) {
              pending.set(itemId, {
                itemId,
                callId:
                  typeof item.call_id === "string" && item.call_id
                    ? item.call_id
                    : itemId,
                name: typeof item.name === "string" ? item.name : "",
                arguments: typeof item.arguments === "string" ? item.arguments : "",
                emitted: false,
              });
            }
          }
          return;
        }

        if (type === "response.function_call_arguments.delta") {
          const itemId = typeof event.item_id === "string" ? event.item_id : "";
          const delta = typeof event.delta === "string" ? event.delta : "";
          if (!itemId) return;
          if (delta) firstTokenSeen = true;
          let entry = pending.get(itemId);
          if (!entry) {
            entry = {
              itemId,
              callId: itemId,
              name: "",
              arguments: "",
              emitted: false,
            };
            pending.set(itemId, entry);
          }
          entry.arguments += delta;
          return;
        }

        if (type === "response.function_call_arguments.done") {
          const itemId = typeof event.item_id === "string" ? event.item_id : "";
          const args = typeof event.arguments === "string" ? event.arguments : "";
          if (!itemId) return;
          if (args) firstTokenSeen = true;
          let entry = pending.get(itemId);
          if (!entry) {
            entry = {
              itemId,
              callId: itemId,
              name: "",
              arguments: "",
              emitted: false,
            };
            pending.set(itemId, entry);
          }
          if (args) entry.arguments = args;
          return;
        }

        if (type === "response.output_item.done") {
          const item = asJsonObject(event.item as JsonValue);
          if (item.type === "function_call" || item.type === "message") {
            firstTokenSeen = true;
          }
          if (item.type === "function_call") {
            const itemId =
              typeof item.id === "string" ? item.id : "";
            const existing = itemId ? pending.get(itemId) : undefined;
            const call: AgentToolCall = {
              id:
                typeof item.call_id === "string" && item.call_id
                  ? item.call_id
                  : existing?.callId || itemId || crypto.randomUUID(),
              name:
                (typeof item.name === "string" && item.name
                  ? item.name
                  : existing?.name || "") as AgentToolName,
              arguments: parseArguments(
                typeof item.arguments === "string"
                  ? item.arguments
                  : existing?.arguments || "",
              ),
            };
            if (itemId && existing) existing.emitted = true;
            if (call.name) queueCall(call);
          } else if (item.type === "message" && !anyTextDelta) {
            const content = Array.isArray(item.content) ? item.content : [];
            const text = content
              .map((part) => {
                const record = asJsonObject(part as JsonValue);
                return record.type === "output_text" && typeof record.text === "string"
                  ? record.text
                  : "";
              })
              .join("");
            if (text) {
              completedText += text;
            }
          }
          return;
        }

        if (type === "response.completed" || type === "response.incomplete") {
          firstTokenSeen = true;
          const responseValue = asJsonObject(event.response as JsonValue);
          usage = parseUsage(responseValue.usage) ?? usage;
          const reason = toFinishReason(
            responseValue.incomplete_details
              ? asJsonObject(responseValue.incomplete_details as JsonValue).reason
              : undefined,
            pending.size > 0 || responseValue.status === "incomplete",
          );
          if (type === "response.incomplete") {
            finishReason = reason === "content_filter" ? "content_filter" : "length";
          } else {
            finishReason = finishReason ?? reason;
          }

          // Some Responses streams list the final function calls only here.
          const output = Array.isArray(responseValue.output)
            ? responseValue.output
            : [];
          for (const item of output) {
            const record = asJsonObject(item as JsonValue);
            if (record.type !== "function_call") continue;
            const callId =
              typeof record.call_id === "string" && record.call_id
                ? record.call_id
                : typeof record.id === "string"
                  ? record.id
                  : "";
            const callName = typeof record.name === "string" ? record.name : "";
            const existing = [...pending.values()].find(
              (entry) => entry.callId === callId || entry.itemId === record.id,
            );
            if (existing) existing.emitted = true;
            if (callName) {
              queueCall({
                id: callId || crypto.randomUUID(),
                name: callName as AgentToolName,
                arguments: parseArguments(
                  typeof record.arguments === "string" ? record.arguments : "",
                ),
              });
            }
          }
          return;
        }

        if (type === "response.failed") {
          const responseValue = asJsonObject(event.response as JsonValue);
          const error = asJsonObject(responseValue.error as JsonValue);
          const message =
            typeof error.message === "string"
              ? error.message
              : "Jarvis response failed.";
          throw new ProviderError({
            provider: name,
            category: "server",
            message: `${name}: ${message}`,
          });
        }

        if (type === "error") {
          const error = asJsonObject(event.error as JsonValue);
          const message =
            typeof event.message === "string"
              ? event.message
              : typeof error.message === "string"
                ? error.message
                : "Jarvis stream error.";
          const status =
            typeof event.status === "number"
              ? event.status
              : typeof error.status === "number"
                ? error.status
                : undefined;
          throw new ProviderError({
            provider: name,
            category: status
              ? categoryForStatus(status, message)
              : categoryForStatus(500, message),
            message: `${name}: ${message}`,
            ...(status ? { status } : {}),
          });
        }
      };

      const drainText = (): AgentProviderEvent[] => {
        const events = textQueue.splice(0).map(
          (text): AgentProviderEvent => ({ type: "text_delta", text }),
        );
        return events;
      };

      const readChunk = async () => {
        if (!firstTokenSeen && Date.now() >= firstTokenDeadline) {
          controller.abort();
          reader.cancel().catch(() => {});
          throw new ProviderError({
            provider: name,
            category: "timeout",
            message: `${name}: no token within ${firstTokenTimeoutMs}ms.`,
          });
        }
        const budgetMs = firstTokenSeen
          ? idleTimeoutMs
          : Math.max(0, firstTokenDeadline - Date.now());
        let timer: ReturnType<typeof setTimeout> | undefined;
        try {
          return await Promise.race([
            reader.read(),
            new Promise<never>((_, reject) => {
              timer = setTimeout(() => {
                controller.abort();
                reader.cancel().catch(() => {});
                reject(
                  new ProviderError({
                    provider: name,
                    category: "timeout",
                    message: firstTokenSeen
                      ? `${name}: stream stalled for ${idleTimeoutMs}ms.`
                      : `${name}: no token within ${firstTokenTimeoutMs}ms.`,
                  }),
                );
              }, budgetMs);
            }),
          ]);
        } finally {
          if (timer) clearTimeout(timer);
        }
      };

      try {
        while (true) {
          const { done, value } = await readChunk();
          if (done) break;
          buffer += decoder.decode(value, { stream: true });
          const lines = buffer.split("\n");
          buffer = lines.pop() ?? "";

          for (const line of lines) {
            const trimmed = line.trim();
            if (!trimmed.startsWith("data:")) continue;
            const payload = trimmed.slice(5).trim();
            if (!payload || payload === "[DONE]") continue;
            let parsed: unknown;
            try {
              parsed = JSON.parse(payload);
            } catch {
              continue;
            }
            handleEvent(asJsonObject(parsed as JsonValue));
            for (const event of drainText()) yield event;
          }
        }

        if (buffer.trim().startsWith("data:")) {
          const payload = buffer.trim().slice(5).trim();
          if (payload && payload !== "[DONE]") {
            try {
              handleEvent(asJsonObject(JSON.parse(payload) as JsonValue));
              for (const event of drainText()) yield event;
            } catch (error) {
              if (error instanceof ProviderError) throw error;
            }
          }
        }

        // Any function call that only had deltas is emitted now, once.
        for (const entry of pending.values()) {
          if (!entry.emitted) emitToolCall(entry, queueCall);
        }

        for (const call of queuedCalls.splice(0)) {
          yield { type: "tool_call", call };
        }

        if (!anyTextDelta && completedText) {
          yield { type: "text_delta", text: completedText };
        }

        yield {
          type: "finish",
          reason: finishReason ?? (emittedIds.size > 0 ? "tool_calls" : "stop"),
          provider: name,
          model,
          ...(usage ? { usage } : {}),
        };
      } catch (error) {
        if (error instanceof ProviderError) throw error;
        if (isAbort(error)) {
          throw new ProviderError({
            provider: name,
            category: "timeout",
            message: `${name}: request timed out or was aborted.`,
          });
        }
        throw new ProviderError({
          provider: name,
          category: "server",
          message: error instanceof Error ? error.message : String(error),
        });
      } finally {
        signal?.removeEventListener("abort", onExternalAbort);
        try {
          reader.releaseLock();
        } catch {
          // Reader already released.
        }
      }
    },
  };
}

/**
 * Text-only adapter for lanes that use the plain TextProvider interface
 * (onboarding, spark, writing). Jarvis serves the Responses API, not Chat
 * Completions, so this wraps `createJarvisProvider` with no tools and yields
 * only text deltas. Reasoning is already filtered by the provider.
 */
export function createJarvisTextProvider(
  apiKey: string,
  options: {
    name?: string;
    baseUrl?: string;
    model?: string;
  } = {},
): TextProvider {
  const name = options.name ?? "jarvis";
  const agent = createJarvisProvider(apiKey, {
    name,
    baseUrl: options.baseUrl || DEFAULT_JARVIS_BASE_URL,
    model: options.model || DEFAULT_JARVIS_MODEL,
    firstTokenTimeoutMs: 20_000,
    idleTimeoutMs: 25_000,
  });
  return {
    name,
    async *stream(request: TextRequest, signal?: AbortSignal) {
      for await (const event of agent.stream(
        {
          system: request.system,
          messages: request.messages,
          tools: [],
          ...(request.maxTokens !== undefined
            ? { maxTokens: request.maxTokens }
            : {}),
          ...(request.temperature !== undefined
            ? { temperature: request.temperature }
            : {}),
        },
        signal,
      )) {
        if (event.type === "text_delta" && event.text) yield event.text;
      }
    },
  };
}

/** Lists the model IDs Jarvis returns, for diagnostics only. */
export async function listJarvisModels(
  apiKey: string,
  baseUrl?: string,
): Promise<string[]> {
  const timeout = AbortSignal.timeout(10_000);
  try {
    const response = await fetch(modelsEndpoint(baseUrl), {
      method: "GET",
      headers: {
        Authorization: `Bearer ${apiKey}`,
        Accept: "application/json",
      },
      signal: timeout,
    });
    if (!response.ok) return [];
    const payload = (await response.json()) as {
      data?: { id?: unknown }[];
    };
    if (!Array.isArray(payload.data)) return [];
    return payload.data
      .map((item) => (typeof item.id === "string" ? item.id : ""))
      .filter(Boolean)
      .slice(0, 30);
  } catch {
    return [];
  }
}
