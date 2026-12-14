import { streamOpenAiCompat } from "./openaiCompat";
import type { TextProvider } from "../types";

/**
 * Live probe, Dec 2026: every `:free` slug on OpenRouter now reasons before it
 * answers, and Muse Ember refuses to turn that off ("Reasoning is mandatory for
 * this endpoint"), so a short call returns empty content. Nemotron 3.5
 * Lightning accepts `reasoning: { enabled: false }` and answered an Arabic line
 * in under half a second, so it is the default. Override with OPENROUTER_MODEL.
 */
export const DEFAULT_OPENROUTER_MODEL = "nvidia/nemotron-3.5-lightning:free";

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
          // Skip the thinking pass: it eats the token budget and can leave
          // `content` empty. A model that cannot switch it off answers 400 and
          // the router falls to the next lane.
          extraBody: { reasoning: { enabled: false } },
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
