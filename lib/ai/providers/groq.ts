import { streamOpenAiCompat } from "./openaiCompat";
import type { TextProvider } from "../types";

export const DEFAULT_GROQ_MODEL = "openai/gpt-oss-120b";

/**
 * Groq free tier: very fast tokens, strict requests-per-minute limits. It is the
 * first text provider because latency is what makes the scene editor feel live.
 */
export function createGroqProvider(apiKey: string, model?: string): TextProvider {
  const resolved = model || DEFAULT_GROQ_MODEL;
  return {
    name: "groq",
    stream: (request, signal) =>
      streamOpenAiCompat(
        {
          provider: "groq",
          endpoint: "https://api.groq.com/openai/v1/chat/completions",
          apiKey,
          model: resolved,
        },
        request,
        signal,
      ),
  };
}
