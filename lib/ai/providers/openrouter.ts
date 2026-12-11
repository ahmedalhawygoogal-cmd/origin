import { streamOpenAiCompat } from "./openaiCompat";
import type { TextProvider } from "../types";

/**
 * Benchmarked on a real Arabic onboarding JSON prompt and a spark prompt
 * (Dec 2026). `google/gemma-4-31b-it:free` was rate-limited upstream in 7 of 8
 * calls, and `nvidia/nemotron-3-ultra` often passed the 45s budget, so the fast
 * reliable pick is Muse Ember: valid Arabic JSON in 21-28s and Arabic sparks in
 * 7-15s, 6 of 6 calls clean. Override with OPENROUTER_MODEL.
 */
export const DEFAULT_OPENROUTER_MODEL = "meta/muse-ember-1.1:free";

/**
 * OpenRouter carries onboarding and the daily spark: its free pool is generous
 * but the model behind a slug can change, so the slug is env-configurable.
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
          // Free models reason before they answer, so they need more than 45s.
          timeoutMs: 60_000,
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
