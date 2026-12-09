import type { AiEvent } from "./types";

/**
 * Structured `ai_events` logging.
 *
 * Every attempt writes one line: surface, provider, outcome, category, latency
 * and a small `meta` object. There is no prompt, no completion and no key in
 * here — only what an operator needs to see which provider is degrading.
 *
 * The route supplies the sink (it owns the database client), so this module
 * stays free of Supabase and can be reused by a worker later.
 */
export type AiEventSink = (event: AiEvent) => void;

export function consoleAiEvent(event: AiEvent): void {
  console.info(
    "[ai_event] " +
      JSON.stringify({
        request_id: event.requestId,
        surface: event.surface,
        provider: event.provider,
        outcome: event.outcome,
        category: event.category ?? null,
        latency_ms: event.latencyMs,
        attempt: event.attempt ?? 1,
        meta: event.meta ?? {},
      }),
  );
}

/** Runs every sink, and never lets logging break a request. */
export function fanOutAiEvent(...sinks: AiEventSink[]): AiEventSink {
  return (event) => {
    for (const sink of sinks) {
      try {
        sink(event);
      } catch {
        // Logging is best-effort by definition.
      }
    }
  };
}
