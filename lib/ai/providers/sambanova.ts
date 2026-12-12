import { streamOpenAiCompat } from "./openaiCompat";
import type { TextProvider } from "../types";

/**
 * SambaNova leads the roleplay lane: its free tier answers fast and keeps a
 * persona across a long exchange, which is what a live scene needs.
 * The request shape is OpenAI compatible, so it shares that adapter.
 *
 * `Meta-Llama-3.3-70B-Instruct` was retired from SambaNova Cloud on 2026-11-17,
 * so this default names a model the live `/v1/models` list still returns.
 * Override with SAMBANOVA_MODEL when SambaNova moves the floor again.
 */
export const SAMBANOVA_ENDPOINT = "https://api.sambanova.ai/v1/chat/completions";
export const DEFAULT_SAMBANOVA_MODEL = "gpt-oss-120b";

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
