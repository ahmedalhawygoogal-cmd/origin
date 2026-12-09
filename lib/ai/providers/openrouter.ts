import { streamOpenAiCompat } from "./openaiCompat";
import type { TextProvider } from "../types";

/** A stable free model; override with OPENROUTER_MODEL. */
export const DEFAULT_OPENROUTER_MODEL = "meta-llama/llama-3.3-70b-instruct:free";

/**
 * OpenRouter is the last text provider: its free pool is generous but the model
 * behind a slug can change, so the slug is env-configurable.
 */
export function createOpenRouterProvider(apiKey: string, model?: string): TextProvider {
  const resolved = model || DEFAULT_OPENROUTER_MODEL;
  return {
    name: "openrouter",
    stream: (request, signal) =>
      streamOpenAiCompat(
        {
          provider: "openrouter",
          endpoint: "https://openrouter.ai/api/v1/chat/completions",
          apiKey,
          model: resolved,
          headers: {
            "HTTP-Referer": "https://origin.studio",
            "X-Title": "Origin",
          },
        },
        request,
        signal,
      ),
  };
}
