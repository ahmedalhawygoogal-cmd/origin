import { streamOpenAiCompat } from "./openaiCompat";
import type { TextProvider } from "../types";

/**
 * NVIDIA NIM serves the same OpenAI chat-completions dialect as Groq, so it
 * reuses that adapter. One key can back both the writing lane and the spark
 * lane; the caller passes a distinct provider name so a cooldown on one lane
 * never parks the other.
 */
export const NVIDIA_ENDPOINT = "https://integrate.api.nvidia.com/v1/chat/completions";
export const DEFAULT_NVIDIA_MODEL = "meta/llama-3.3-70b-instruct";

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
