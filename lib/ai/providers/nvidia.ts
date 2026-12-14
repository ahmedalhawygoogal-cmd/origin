import { streamOpenAiCompat } from "./openaiCompat";
import type { TextProvider } from "../types";

/**
 * NVIDIA NIM serves the same OpenAI chat-completions dialect as Groq, so it
 * reuses that adapter. One key can back both the writing lane and the spark
 * lane; the caller passes a distinct provider name so a cooldown on one lane
 * never parks the other.
 *
 * `meta/llama-3.3-70b-instruct` answers 410 Gone, and `google/gemma-3-12b-it`
 * answers 404 Not Found on the live deployment, so neither can be the default.
 *
 * Nemotron 3.5 Lightning is live and streams its answer as `reasoning_content`
 * first. The OpenAI-compatible adapter keeps that stream and uses its tail when
 * `content` never arrives, so a small token budget still returns text instead of
 * an empty answer. Override with NVIDIA_TEXT_MODEL / NVIDIA_SPARK_MODEL when
 * NVIDIA retires it.
 */
export const NVIDIA_ENDPOINT = "https://integrate.api.nvidia.com/v1/chat/completions";
export const DEFAULT_NVIDIA_MODEL = "nvidia/nemotron-3.5-lightning-30b-a3b";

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
