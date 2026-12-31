import { streamOpenAiCompat } from "./openaiCompat";
import type { TextProvider } from "../types";

/**
 * Live catalog check, 26 Dec 2026: among the 14 `:free` slugs that advertise
 * tools, GLM 5.3 is the strongest agentic model (coding_agent_index 40) and
 * handles Arabic well. Its reasoning is mandatory, so `enabled: false` is
 * rejected with 400; cap it at the lowest supported effort instead. Override
 * with OPENROUTER_MODEL.
 */
export const DEFAULT_OPENROUTER_MODEL = "z-ai/glm-5.3:free";

/**
 * OpenRouter `reasoning` body for a model. The default GLM 5.3 endpoint rejects
 * disabling reasoning, so it gets the smallest supported effort. Other slugs
 * keep the old behaviour and skip the thinking pass when they can.
 */
export function openRouterReasoningBody(model: string): Record<string, unknown> {
  return model === DEFAULT_OPENROUTER_MODEL
    ? { reasoning: { effort: "low" } }
    : { reasoning: { enabled: false } };
}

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
          // Cap reasoning on models that force it; skip it on the rest.
          extraBody: openRouterReasoningBody(resolved),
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
