import {
  ProviderError,
  categoryForStatus,
  type TextRequest,
} from "../types";
import { ThinkingStreamFilter, stripThinking } from "../sanitize";

/**
 * Groq and OpenRouter both speak the OpenAI chat-completions dialect, including
 * the `data: {...}` SSE stream. One implementation keeps their failure modes
 * identical, so the router's fallback logic behaves the same everywhere.
 */
export interface OpenAiCompatOptions {
  provider: string;
  endpoint: string;
  apiKey: string;
  model: string;
  /** Groq ignores these; OpenRouter uses them for its free-tier ranking. */
  headers?: Record<string, string>;
  timeoutMs?: number;
  /** Extra body fields, e.g. OpenRouter's `reasoning: { enabled: false }`. */
  extraBody?: Record<string, unknown>;
  /**
   * Diag only. A reasoning model that never sends `content` can still answer
   * with its thinking tail, but only the health check may use that as text.
   * A writer never sees reasoning, in any lane.
   */
  allowReasoningFallback?: boolean;
}

const DEFAULT_TIMEOUT_MS = 45_000;

export async function* streamOpenAiCompat(
  options: OpenAiCompatOptions,
  request: TextRequest,
  signal?: AbortSignal,
): AsyncGenerator<string> {
  const timeout = AbortSignal.timeout(options.timeoutMs ?? DEFAULT_TIMEOUT_MS);
  const composed = signal ? AbortSignal.any([signal, timeout]) : timeout;

  let response: Response;
  try {
    response = await fetch(options.endpoint, {
      method: "POST",
      headers: {
        Authorization: `Bearer ${options.apiKey}`,
        "Content-Type": "application/json",
        ...(options.headers ?? {}),
      },
      body: JSON.stringify({
        model: options.model,
        stream: true,
        temperature: request.temperature,
        max_tokens: request.maxTokens,
        ...(request.json ? { response_format: { type: "json_object" } } : {}),
        ...(options.extraBody ?? {}),
        messages: [{ role: "system", content: request.system }, ...request.messages],
      }),
      signal: composed,
    });
  } catch (error) {
    throw new ProviderError({
      provider: options.provider,
      category: isAbort(error) ? "timeout" : "server",
      message: error instanceof Error ? error.message : String(error),
    });
  }

  if (!response.ok || !response.body) {
    const body = await response.text().catch(() => "");
    throw new ProviderError({
      provider: options.provider,
      category: categoryForStatus(response.status, body),
      message: `${options.provider} ${response.status}: ${body.slice(0, 300)}`,
      status: response.status,
    });
  }

  const reader = response.body.getReader();
  const decoder = new TextDecoder();
  let buffer = "";
  // Some models think first: their stream carries `reasoning_content` and only
  // then `content`. The thinking is discarded, and any think tag or plain
  // «thinking process» preamble is filtered out of `content` before it streams.
  const filter = new ThinkingStreamFilter();
  let answered = false;
  let thinking = "";

  while (true) {
    const { done, value } = await reader.read();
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

      const error = (parsed as { error?: { message?: string } }).error;
      if (error) {
        throw new ProviderError({
          provider: options.provider,
          category: categoryForStatus(429, error.message ?? ""),
          message: `${options.provider}: ${error.message ?? "stream error"}`,
        });
      }

      const delta = pickDelta(parsed);
      if (delta.content) {
        const clean = filter.push(delta.content);
        if (clean) {
          answered = true;
          yield clean;
        }
      }
      if (options.allowReasoningFallback && delta.reasoning) thinking += delta.reasoning;
    }
  }

  const tail = filter.flush();
  if (tail) {
    answered = true;
    yield tail;
  }

  // Restricted to /api/ai/diag: a health check may accept thinking as an
  // answer, because a model that reasons past its token budget would otherwise
  // look dead. A writer-facing lane never reaches this branch.
  if (!answered && options.allowReasoningFallback) {
    const fallback = stripThinking(thinking);
    if (fallback) yield fallback.slice(-2_000);
  }
}

function pickDelta(payload: unknown): { content: string; reasoning: string } {
  const delta = (
    payload as {
      choices?: {
        delta?: { content?: string | null; reasoning?: string | null; reasoning_content?: string | null };
      }[];
    }
  ).choices?.[0]?.delta;
  return {
    content: delta?.content ?? "",
    reasoning: delta?.reasoning ?? delta?.reasoning_content ?? "",
  };
}

export function isAbort(error: unknown): boolean {
  return (
    error instanceof Error &&
    (error.name === "AbortError" || error.name === "TimeoutError")
  );
}
