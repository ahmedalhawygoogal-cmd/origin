import { streamOpenAiCompat } from "./openaiCompat";
import type { TextProvider } from "../types";

/**
 * Benchmarked on the seeded Arabic manga scene (continuation + roleplay):
 * qwen3.8-27b answered in ~0.5–1.3s with distinct character voices, and it
 * kept the writer's dialect. gpt-oss-120b often spent its budget on reasoning
 * and returned an empty completion, and allam-2-7b looped on one sentence.
 * Override with GROQ_MODEL when Groq adds a better free model.
 */
export const DEFAULT_GROQ_MODEL = "qwen/qwen3.8-27b";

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
