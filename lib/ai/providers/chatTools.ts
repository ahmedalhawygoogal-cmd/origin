import {
  ProviderError,
  categoryForStatus,
} from "../types";
import type {
  AgentFinishReason,
  AgentProvider,
  AgentProviderEvent,
  AgentProviderRequest,
  AgentToolCall,
  AgentToolName,
  AgentUsage,
  JsonObject,
} from "../agent/types";
import { isAbort } from "./openaiCompat";

/**
 * Chat Completions tool-streaming adapter for the agent fallback lanes.
 * NVIDIA, Groq and OpenRouter all speak this dialect. Text deltas are raw here;
 * the agent router applies `ThinkingStreamFilter` to text only.
 */

export interface ChatToolsProviderOptions {
  name: string;
  endpoint: string;
  apiKey: string;
  model: string;
  headers?: Record<string, string>;
  extraBody?: Record<string, unknown>;
  /** Standard OpenAI-compatible sampling controls. */
  topP?: number;
  frequencyPenalty?: number;
  presencePenalty?: number;
  /** Whole-attempt cap, including connect and streaming. */
  timeoutMs?: number;
  /** Abort when no first text, reasoning or tool-call token arrives within this window. */
  firstTokenTimeoutMs?: number;
  /** Abort a stream that goes silent between SSE chunks for this long. */
  idleTimeoutMs?: number;
}

const DEFAULT_FIRST_TOKEN_TIMEOUT_MS = 9_000;
const DEFAULT_IDLE_TIMEOUT_MS = 15_000;
const DEFAULT_TOTAL_TIMEOUT_MS = 45_000;

interface PendingToolCall {
  index: number;
  id: string;
  name: string;
  arguments: string;
}

function toChatMessages(request: AgentProviderRequest): Record<string, unknown>[] {
  const messages: Record<string, unknown>[] = [];
  if (request.system.trim()) {
    messages.push({ role: "system", content: request.system });
  }
  for (const message of request.messages) {
    if (message.role === "system") {
      if (message.content.trim()) {
        messages.push({ role: "system", content: message.content });
      }
      continue;
    }
    if (message.role === "user") {
      messages.push({ role: "user", content: message.content });
      continue;
    }
    if (message.role === "assistant") {
      const toolCalls = (message.toolCalls ?? []).map((call) => ({
        id: call.id,
        type: "function",
        function: {
          name: call.name,
          arguments: JSON.stringify(call.arguments),
        },
      }));
      messages.push({
        role: "assistant",
        content: message.content || null,
        ...(toolCalls.length > 0 ? { tool_calls: toolCalls } : {}),
      });
      continue;
    }
    if (message.role === "tool") {
      messages.push({
        role: "tool",
        tool_call_id: message.toolCallId ?? "",
        content: message.content,
      });
    }
  }
  return messages;
}

function toChatTools(request: AgentProviderRequest): Record<string, unknown>[] {
  return request.tools.map((tool) => ({
    type: "function",
    function: {
      name: tool.name,
      description: tool.description,
      parameters: tool.parameters,
    },
  }));
}

function parseArguments(raw: string): JsonObject {
  if (!raw.trim()) return {};
  try {
    const parsed = JSON.parse(raw);
    if (parsed && typeof parsed === "object" && !Array.isArray(parsed)) {
      return parsed as JsonObject;
    }
  } catch {
    // Let the tool layer report the missing fields.
  }
  return {};
}

function mapFinishReason(value: unknown, hasToolCalls: boolean): AgentFinishReason {
  if (value === "tool_calls" || value === "function_call") return "tool_calls";
  if (value === "length") return "length";
  if (value === "content_filter") return "content_filter";
  if (value === "error") return "error";
  if (value === "stop") return hasToolCalls ? "tool_calls" : "stop";
  return hasToolCalls ? "tool_calls" : "stop";
}

function parseUsage(value: unknown): AgentUsage | undefined {
  if (!value || typeof value !== "object") return undefined;
  const raw = value as Record<string, unknown>;
  const prompt = typeof raw.prompt_tokens === "number" ? raw.prompt_tokens : undefined;
  const completion =
    typeof raw.completion_tokens === "number" ? raw.completion_tokens : undefined;
  const total = typeof raw.total_tokens === "number" ? raw.total_tokens : undefined;
  if (prompt === undefined && completion === undefined && total === undefined) {
    return undefined;
  }
  return {
    ...(prompt !== undefined ? { inputTokens: prompt } : {}),
    ...(completion !== undefined ? { outputTokens: completion } : {}),
    ...(total !== undefined ? { totalTokens: total } : {}),
  };
}

export function createChatToolsProvider(
  options: ChatToolsProviderOptions,
): AgentProvider {
  return {
    name: options.name,
    model: options.model,
    async *stream(request, signal) {
      const firstTokenTimeoutMs =
        options.firstTokenTimeoutMs ?? DEFAULT_FIRST_TOKEN_TIMEOUT_MS;
      const idleTimeoutMs = options.idleTimeoutMs ?? DEFAULT_IDLE_TIMEOUT_MS;
      const totalTimeoutMs = options.timeoutMs ?? DEFAULT_TOTAL_TIMEOUT_MS;
      const controller = new AbortController();
      let timedOut = false;
      const markTimedOut = () => {
        timedOut = true;
        controller.abort();
      };
      const totalTimer = setTimeout(markTimedOut, totalTimeoutMs);
      const onExternalAbort = () => controller.abort();
      if (signal) {
        if (signal.aborted) controller.abort();
        else signal.addEventListener("abort", onExternalAbort, { once: true });
      }
      const cleanupAbort = () => {
        clearTimeout(totalTimer);
        signal?.removeEventListener("abort", onExternalAbort);
      };

      const tools = toChatTools(request);
      const body: Record<string, unknown> = {
        model: options.model,
        stream: true,
        messages: toChatMessages(request),
        ...(request.temperature !== undefined
          ? { temperature: request.temperature }
          : {}),
        ...(request.maxTokens !== undefined ? { max_tokens: request.maxTokens } : {}),
        ...(options.topP !== undefined ? { top_p: options.topP } : {}),
        ...(options.frequencyPenalty !== undefined
          ? { frequency_penalty: options.frequencyPenalty }
          : {}),
        ...(options.presencePenalty !== undefined
          ? { presence_penalty: options.presencePenalty }
          : {}),
        ...(tools.length > 0 ? { tools, tool_choice: "auto" } : {}),
        ...(options.extraBody ?? {}),
      };

      let response: Response;
      let connectTimer: ReturnType<typeof setTimeout> | undefined;
      try {
        const connectDeadline = new Promise<never>((_, reject) => {
          connectTimer = setTimeout(() => {
            markTimedOut();
            reject(
              new ProviderError({
                provider: options.name,
                category: "timeout",
                message: `${options.name}: no response within ${firstTokenTimeoutMs}ms.`,
              }),
            );
          }, firstTokenTimeoutMs);
        });
        response = await Promise.race([
          fetch(options.endpoint, {
            method: "POST",
            headers: {
              Authorization: `Bearer ${options.apiKey}`,
              "Content-Type": "application/json",
              Accept: "text/event-stream",
              ...(options.headers ?? {}),
            },
            body: JSON.stringify(body),
            signal: controller.signal,
          }),
          connectDeadline,
        ]);
      } catch (error) {
        cleanupAbort();
        if (error instanceof ProviderError) throw error;
        throw new ProviderError({
          provider: options.name,
          category:
            timedOut || isAbort(error) || controller.signal.aborted
              ? "timeout"
              : "server",
          message: error instanceof Error ? error.message : String(error),
        });
      } finally {
        if (connectTimer) clearTimeout(connectTimer);
      }

      if (!response.ok || !response.body) {
        const text = await response.text().catch(() => "");
        cleanupAbort();
        throw new ProviderError({
          provider: options.name,
          category: categoryForStatus(response.status, text),
          message: `${options.name} ${response.status}: ${text.slice(0, 300)}`,
          status: response.status,
        });
      }

      const startedAt = Date.now();
      const reader = response.body.getReader();
      const decoder = new TextDecoder();
      const pending = new Map<number, PendingToolCall>();
      let buffer = "";
      let finishReason: AgentFinishReason | null = null;
      let usage: AgentUsage | undefined;
      let firstTokenSeen = false;
      // Reasoning models (Qwen, Nemotron) stream `reasoning_content` for many
      // seconds before the first `content` token on creative Arabic prompts.
      // Those deltas prove the stream is alive, so each one re-arms the
      // first-token deadline. The whole-attempt timer still caps the stream.
      let reasoningChars = 0;
      let firstTokenDeadline = Date.now() + firstTokenTimeoutMs;
      let contentChars = 0;
      let toolCallDeltas = 0;

      const readChunk = async () => {
        const firstRemaining = firstTokenDeadline - Date.now();
        if (!firstTokenSeen && firstRemaining <= 0) {
          markTimedOut();
          reader.cancel().catch(() => {});
          throw new ProviderError({
            provider: options.name,
            category: "timeout",
            message: `${options.name}: no answer token within ${firstTokenTimeoutMs}ms (reasoning_chars=${reasoningChars}).`,
          });
        }
        const budgetMs = firstTokenSeen
          ? idleTimeoutMs
          : Math.max(0, firstRemaining);
        let timer: ReturnType<typeof setTimeout> | undefined;
        try {
          return await Promise.race([
            reader.read(),
            new Promise<never>((_, reject) => {
              timer = setTimeout(() => {
                markTimedOut();
                reader.cancel().catch(() => {});
                reject(
                  new ProviderError({
                    provider: options.name,
                    category: "timeout",
                    message: firstTokenSeen
                      ? `${options.name}: stream stalled for ${idleTimeoutMs}ms.`
                      : `${options.name}: no answer token within ${firstTokenTimeoutMs}ms (reasoning_chars=${reasoningChars}).`,
                  }),
                );
              }, budgetMs);
            }),
          ]);
        } finally {
          if (timer) clearTimeout(timer);
        }
      };

      const emitPending = (): AgentProviderEvent[] => {
        const events: AgentProviderEvent[] = [];
        const ordered = [...pending.values()].sort((a, b) => a.index - b.index);
        pending.clear();
        for (const call of ordered) {
          if (!call.name.trim()) continue;
          const toolCall: AgentToolCall = {
            id: call.id || crypto.randomUUID(),
            name: call.name as AgentToolName,
            arguments: parseArguments(call.arguments),
          };
          events.push({ type: "tool_call", call: toolCall });
        }
        return events;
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
            const record = parsed as {
              error?: { message?: string; code?: string };
              usage?: unknown;
              choices?: {
                delta?: {
                  content?: string | null;
                  reasoning?: string | null;
                  reasoning_content?: string | null;
                  tool_calls?: {
                    index?: number;
                    id?: string;
                    function?: { name?: string; arguments?: string };
                  }[];
                };
                finish_reason?: string | null;
              }[];
            };

            if (record.error) {
              const message = record.error.message ?? "stream error";
              throw new ProviderError({
                provider: options.name,
                category: categoryForStatus(429, message),
                message: `${options.name}: ${message}`,
              });
            }

            const chunkUsage = parseUsage(record.usage);
            if (chunkUsage) usage = chunkUsage;
            const choice = record.choices?.[0];
            if (!choice) continue;

            const delta = choice.delta;
            const reasoning = delta?.reasoning_content ?? delta?.reasoning;
            if (reasoning) {
              reasoningChars += reasoning.length;
              if (!firstTokenSeen) {
                firstTokenDeadline = Date.now() + firstTokenTimeoutMs;
              }
            }
            if (delta?.content) {
              firstTokenSeen = true;
              contentChars += delta.content.length;
              yield { type: "text_delta", text: delta.content };
            }
            for (const deltaCall of delta?.tool_calls ?? []) {
              firstTokenSeen = true;
              toolCallDeltas += 1;
              const index =
                typeof deltaCall.index === "number" ? deltaCall.index : 0;
              let entry = pending.get(index);
              if (!entry) {
                entry = { index, id: "", name: "", arguments: "" };
                pending.set(index, entry);
              }
              if (typeof deltaCall.id === "string" && deltaCall.id) {
                entry.id = deltaCall.id;
              }
              if (typeof deltaCall.function?.name === "string") {
                entry.name += deltaCall.function.name;
              }
              if (typeof deltaCall.function?.arguments === "string") {
                entry.arguments += deltaCall.function.arguments;
              }
            }
            if (choice.finish_reason) {
              finishReason = mapFinishReason(
                choice.finish_reason,
                pending.size > 0,
              );
            }
          }
        }

        const elapsedMs = Date.now() - startedAt;
        // Lightweight diagnostics: separates an API error, a timeout and an
        // empty-content stream (for example reasoning that used the whole
        // token budget) without printing prompt or answer text.
        console.info(
          `[origin-chat-tools] provider=${options.name} model=${options.model} outcome=stream_closed reasoning_chars=${reasoningChars} content_chars=${contentChars} tool_call_deltas=${toolCallDeltas} tool_calls=${pending.size} finish=${finishReason ?? "none"} elapsed_ms=${elapsedMs}`,
        );
        for (const event of emitPending()) yield event;
        yield {
          type: "finish",
          reason: finishReason ?? "stop",
          provider: options.name,
          model: options.model,
          ...(usage ? { usage } : {}),
        };
      } catch (error) {
        if (error instanceof ProviderError) throw error;
        if (isAbort(error)) {
          throw new ProviderError({
            provider: options.name,
            category: "timeout",
            message: `${options.name}: request timed out or was aborted.`,
          });
        }
        throw new ProviderError({
          provider: options.name,
          category: "server",
          message: error instanceof Error ? error.message : String(error),
        });
      } finally {
        cleanupAbort();
        try {
          reader.releaseLock();
        } catch {
          // Reader already released.
        }
      }
    },
  };
}
