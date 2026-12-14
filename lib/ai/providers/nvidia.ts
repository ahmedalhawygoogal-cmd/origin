import { streamOpenAiCompat } from "./openaiCompat";
import type { TextProvider } from "../types";

/**
 * NVIDIA NIM serves the same OpenAI chat-completions dialect as Groq, so it
 * reuses that adapter. One key can back both the writing lane and the spark
 * lane; the caller passes a distinct provider name so a cooldown on one lane
 * never parks the other.
 *
 * `meta/llama-3.3-70b-instruct` now answers 410 Gone on NIM and is no longer in
 * the live `/v1/models` list, so this default names a model that list returns.
 *
 * It is a plain instruct model on purpose: `nvidia/nemotron-3.5-lightning-30b-a3b`
 * is live but streams its answer as `reasoning_content`, so a small token budget
 * (the health check, a short bubble line) closes the stream with empty `content`.
 * Override with NVIDIA_TEXT_MODEL / NVIDIA_SPARK_MODEL when NVIDIA retires it.
 */
export const NVIDIA_ENDPOINT = "https://integrate.api.nvidia.com/v1/chat/completions";
export const DEFAULT_NVIDIA_MODEL = "google/gemma-3-12b-it";

export function createNvidiaProvider(
  name: string,
  apiKey: string,
  model?: string,
): TextProvider {
  const resolved = model || DEFAULT_NVIDIA_MODEL;
  return {
    name,
    stream: (request, signal) =>
      streamOpenAiCompat(
        {
          provider: name,
          endpoint: NVIDIA_ENDPOINT,
          apiKey,
          model: resolved,
        },
        request,
        signal,
      ),
  };
}
