import {
  ProviderError,
  categoryForStatus,
  type TextProvider,
  type TextRequest,
} from "../types";
import { isAbort } from "./openaiCompat";
import { ThinkingStreamFilter } from "../sanitize";

/**
 * Google closes older Gemini models to new keys: `gemini-2.5-flash` now answers
 * 404 "no longer available to new users" and names `gemini-3.5-flash-lite` as
 * the replacement. Raise this constant, or set GEMINI_MODEL, when Google moves
 * the floor again.
 */
export const DEFAULT_GEMINI_MODEL = "gemini-3.5-flash-lite";

const ENDPOINT = "https://generativelanguage.googleapis.com/v1beta/models";
const DEFAULT_TIMEOUT_MS = 45_000;

/**
 * Google AI Studio streams `streamGenerateContent?alt=sse` behind the native
 * `x-goog-api-key` header. The `AQ.` keys from AI Studio authenticate there, not
 * on the `/openai/` compatibility endpoint, so this adapter never goes near it.
 * The request shape is not OpenAI compatible anyway (`contents` / `parts`, the
 * system prompt in its own field), and it keeps the same error categories.
 */
export function createGeminiProvider(
  apiKey: string,
  model?: string,
  /** Distinct name per key, so a cooldown never crosses lanes. */
  name = "gemini",
): TextProvider {
  const resolved = model || DEFAULT_GEMINI_MODEL;

  return {
    name,
    async *stream(request: TextRequest, signal?: AbortSignal) {
      const timeout = AbortSignal.timeout(DEFAULT_TIMEOUT_MS);
      const composed = signal ? AbortSignal.any([signal, timeout]) : timeout;

      const body = {
        systemInstruction: { parts: [{ text: request.system }] },
        contents: request.messages.map((message) => ({
          role: message.role === "assistant" ? "model" : "user",
          parts: [{ text: message.content }],
        })),
        generationConfig: {
          temperature: request.temperature,
          maxOutputTokens: request.maxTokens,
          ...(request.json ? { responseMimeType: "application/json" } : {}),
        },
      };

      let response: Response;
      try {
        response = await fetch(
          `${ENDPOINT}/${encodeURIComponent(resolved)}:streamGenerateContent?alt=sse`,
          {
            method: "POST",
            headers: {
              "Content-Type": "application/json",
              "x-goog-api-key": apiKey,
            },
            body: JSON.stringify(body),
            signal: composed,
          },
        );
      } catch (error) {
        throw new ProviderError({
          provider: name,
          category: isAbort(error) ? "timeout" : "server",
          message: error instanceof Error ? error.message : String(error),
        });
      }

      if (!response.ok || !response.body) {
        const text = await response.text().catch(() => "");
        throw new ProviderError({
          provider: name,
          category: categoryForStatus(response.status, text),
          message: `gemini ${response.status}: ${text.slice(0, 300)}`,
          status: response.status,
        });
      }

      const reader = response.body.getReader();
      const decoder = new TextDecoder();
      let buffer = "";
      // Gemini can echo a thinking block in `parts`; strip it like every other
      // adapter, so no lane streams model reasoning to a writer.
      const filter = new ThinkingStreamFilter();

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
          if (!payload) continue;

          let parsed: {
            candidates?: { content?: { parts?: { text?: string }[] } }[];
            promptFeedback?: { blockReason?: string };
            error?: { message?: string };
          };
          try {
            parsed = JSON.parse(payload);
          } catch {
            continue;
          }

          if (parsed.error) {
            throw new ProviderError({
              provider: name,
              category: categoryForStatus(429, parsed.error.message ?? ""),
              message: `gemini: ${parsed.error.message ?? "stream error"}`,
            });
          }

          // A safety refusal is a bad answer, not a network problem: the router
          // must move to the next provider instead of retrying the same prompt.
          if (parsed.promptFeedback?.blockReason) {
            throw new ProviderError({
              provider: name,
              category: "bad_output",
              message: `gemini blocked: ${parsed.promptFeedback.blockReason}`,
            });
          }

          const parts = parsed.candidates?.[0]?.content?.parts ?? [];
          const text = parts.map((part) => part.text ?? "").join("");
          if (!text) continue;
          const clean = filter.push(text);
          if (clean) yield clean;
        }
      }

      const tail = filter.flush();
      if (tail) yield tail;
    },
  };
}
