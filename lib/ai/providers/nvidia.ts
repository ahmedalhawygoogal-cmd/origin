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
 * first. That reasoning is never shown to a writer: the adapter discards it and
 * only `/api/ai/diag` may read it, so a small token budget still returns text in
 * the health check instead of an empty answer. Override with NVIDIA_TEXT_MODEL /
 * NVIDIA_SPARK_MODEL when NVIDIA retires the model.
 */
export const NVIDIA_ENDPOINT = "https://integrate.api.nvidia.com/v1/chat/completions";
export const DEFAULT_NVIDIA_MODEL = "nvidia/nemotron-3.5-lightning-30b-a3b";

/**
 * Agent fallback lanes on the shared NVIDIA NIM endpoint.
 *
 * Checked against GET /v1/models on 2026-12-26: the older Qwen2.5/Qwen3,
 * DeepSeek-R1, Llama-3.1-405B and Nemotron-Ultra-253B slugs are no longer in
 * the catalog. The two live chat-capable slugs below replace them, and Jarvis
 * (`gpt-6.1-sol`) stays first in the agent chain so it resumes automatically.
 *   - lane 1: Qwen MoE with natural Arabic prose and tool calling. It is the
 *     strongest Arabic voice but can take 10-12s to settle, so the agent
 *     router gives this lane a 15s first-token window.
 *   - lane 2: Nemotron 3.5 Lightning (verified ~960ms live) as the fast safety
 *     net behind Qwen, and from a different family for reasoning diversity.
 */
export const DEFAULT_NVIDIA_CHAT_1_MODEL = "qwen/qwen4-35b-a3b";
export const DEFAULT_NVIDIA_CHAT_2_MODEL = "nvidia/nemotron-3.5-lightning-30b-a3b";

export function createNvidiaProvider(
  name: string,
  apiKey: string,
  model?: string,
  /** Diag only: let the reasoning tail stand in for a missing answer. */
  allowReasoningFallback = false,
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
          allowReasoningFallback,
        },
        request,
        signal,
      ),
  };
}
