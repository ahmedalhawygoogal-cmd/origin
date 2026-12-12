import { streamOpenAiCompat } from "./openaiCompat";
import type { TextProvider } from "../types";

/**
 * SambaNova leads the roleplay lane: its free tier answers Llama 3.3 fast and
 * keeps a persona across a long exchange, which is what a live scene needs.
 * The request shape is OpenAI compatible, so it shares that adapter.
 */
export const SAMBANOVA_ENDPOINT = "https://api.sambanova.ai/v1/chat/completions";
export const DEFAULT_SAMBANOVA_MODEL = "Meta-Llama-3.3-70B-Instruct";

export function createSambaNovaProvider(apiKey: string, model?: string): TextProvider {
  const resolved = model || DEFAULT_SAMBANOVA_MODEL;
  return {
    name: "sambanova",
    stream: (request, signal) =>
      streamOpenAiCompat(
        {
          provider: "sambanova",
          endpoint: SAMBANOVA_ENDPOINT,
          apiKey,
          model: resolved,
        },
        request,
        signal,
      ),
  };
}
