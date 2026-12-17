import {
  ProviderError,
  type AiEvent,
  type AiSurface,
  type ImageProvider,
  type ImageRequest,
  type ImageResult,
  type ProviderErrorCategory,
  type TextProvider,
  type TextRequest,
} from "./types";

/**
 * The router owns three policies and nothing else:
 *
 *   1. order     — the env list decides; a provider on cooldown moves to the back.
 *   2. fallback  — before the first token we may switch provider silently.
 *                  After the first token we may still retry, but the user keeps
 *                  what they already received and is never charged twice.
 *   3. cooldown  — a provider that is rate limited or out of credit is parked so
 *                  the next request does not waste its latency.
 *
 * All state is per-process and in memory: it is a latency optimisation, never a
 * source of truth. A cold worker simply tries the env order again.
 */

const COOLDOWN_MS: Record<ProviderErrorCategory, number> = {
  rate_limit: 60_000,
  quota: 10 * 60_000,
  auth: 10 * 60_000,
  timeout: 20_000,
  server: 20_000,
  bad_output: 30_000,
};

const cooldowns = new Map<string, number>();

const key = (surface: AiSurface, provider: string) => `${surface}:${provider}`;

/** Removes token-like strings from provider error text before it is logged. */
function redactSecrets(value: string): string {
  return value
    .replace(/Bearer\s+\S+/gi, "Bearer [redacted]")
    .replace(/\b(?:sk|gsk|nvapi|xai|AIza)[-_A-Za-z0-9]{8,}\b/g, "[redacted]")
    .replace(/\bAQ\.[A-Za-z0-9_-]{8,}/g, "[redacted]");
}

export function coolDown(
  surface: AiSurface,
  provider: string,
  category: ProviderErrorCategory,
  durationMs?: number,
) {
  cooldowns.set(key(surface, provider), Date.now() + (durationMs ?? COOLDOWN_MS[category]));
}

export function isCooling(surface: AiSurface, provider: string): boolean {
  const until = cooldowns.get(key(surface, provider));
  if (!until) return false;
  if (until <= Date.now()) {
    cooldowns.delete(key(surface, provider));
    return false;
  }
  return true;
}


/** "groq, gemini" -> ["groq", "gemini"], de-duplicated and trimmed. */
export function parseProviderList(value: string | undefined, fallback: string[]): string[] {
  const names = (value ?? "")
    .split(",")
    .map((name) => name.trim().toLowerCase())
    .filter(Boolean);
  return names.length > 0 ? [...new Set(names)] : fallback;
}

/**
 * Env order is the intent; cooling providers are simply moved to the back so a
 * healthy third provider is still reachable when the first two are parked.
 */
export function orderForAttempt<T extends { name: string }>(
  surface: AiSurface,
  providers: T[],
): T[] {
  const ready = providers.filter((provider) => !isCooling(surface, provider.name));
  const cooling = providers.filter((provider) => isCooling(surface, provider.name));
  return [...ready, ...cooling];
}

export interface StreamTextRun {
  surface: Extract<AiSurface, "text" | "roleplay" | "spark">;
  providers: TextProvider[];
  request: TextRequest;
  requestId: string;
  signal?: AbortSignal;
  onDelta: (delta: string) => void;
  log: (event: AiEvent) => void;
}

export interface StreamTextResult {
  provider: string;
  text: string;
  /** True when the first provider failed before its first token. */
  switched: boolean;
  attempts: number;
}

/**
 * Streams the first provider that produces text. A failure with no text yet is
 * a clean switch. A failure after the first token keeps the partial text and
 * retries on the next provider with a continuation instruction, so the user
 * still gets one coherent answer and pays for one request.
 */
export async function streamText(run: StreamTextRun): Promise<StreamTextResult> {
  const ordered = orderForAttempt(run.surface, run.providers);
  if (ordered.length === 0) {
    throw new ProviderError({
      provider: "none",
      category: "auth",
      message: `No ${run.surface} provider is configured.`,
    });
  }

  let text = "";
  let attempts = 0;
  let switched = false;
  let lastError: ProviderError | null = null;

  for (const provider of ordered) {
    if (run.signal?.aborted) break;
    attempts += 1;
    const startedAt = Date.now();
    let produced = 0;

    try {
      const request = text
        ? withContinuation(run.request, text)
        : run.request;

      for await (const delta of provider.stream(request, run.signal)) {
        if (!delta) continue;
        produced += delta.length;
        text += delta;
        run.onDelta(delta);
      }

      if (text.trim().length === 0) {
        throw new ProviderError({
          provider: provider.name,
          category: "bad_output",
          message: "Provider returned an empty completion.",
        });
      }

      console.info(
        `[origin] ${run.surface} provider ${provider.name} ok (chars=${produced}${
          text.length > produced ? `, continued=${text.length - produced}` : ""
        })`,
      );
      run.log({
        requestId: run.requestId,
        surface: run.surface,
        provider: provider.name,
        outcome: text.length > produced ? "retry" : "ok",
        latencyMs: Date.now() - startedAt,
        attempt: attempts,
        meta: { chars: produced },
      });

      return { provider: provider.name, text, switched, attempts };
    } catch (error) {
      const providerError =
        error instanceof ProviderError
          ? error
          : new ProviderError({
              provider: provider.name,
              category: "server",
              message: error instanceof Error ? error.message : String(error),
            });

      // An abort is the user's choice, not a provider failure: no cooldown.
      if (run.signal?.aborted) throw providerError;

      lastError = providerError;
      coolDown(run.surface, provider.name, providerError.category);
      // Server-side trace only: provider, category, HTTP status and a redacted
      // message. The client still gets one generic error, never raw details.
      console.warn(
        `[origin] ${run.surface} provider ${provider.name} failed (${providerError.category}${
          providerError.status ? ` ${providerError.status}` : ""
        }): ${redactSecrets(providerError.message).slice(0, 300)}`,
      );

      if (text.length === 0) switched = true;
      run.log({
        requestId: run.requestId,
        surface: run.surface,
        provider: provider.name,
        outcome: text.length === 0 ? "fallback" : "retry",
        category: providerError.category,
        latencyMs: Date.now() - startedAt,
        attempt: attempts,
        meta: { status: providerError.status, partial: text.length },
      });
    }
  }

  if (text.trim().length > 0) {
    // Every provider failed mid-stream, but the user has a usable fragment.
    return { provider: "partial", text, switched, attempts };
  }

  throw (
    lastError ??
    new ProviderError({
      provider: "none",
      category: "server",
      message: "All providers failed.",
    })
  );
}

/** Mid-stream retry: continue exactly where the previous provider stopped. */
function withContinuation(request: TextRequest, partial: string): TextRequest {
  const tail = partial.slice(-1200);
  return {
    ...request,
    messages: [
      ...request.messages,
      {
        role: "assistant",
        content: tail,
      },
      {
        role: "user",
        content:
          "Continue the text from the exact point where it stopped. Return only the continuation: do not repeat or summarise what is already written.",
      },
    ],
  };
}

/** Buffers a streamed completion. Used for structured side-calls (e.g. a single
 * character line) that belong to the same paid request as the streamed one. */
export async function completeText(
  run: Omit<StreamTextRun, "onDelta">,
): Promise<StreamTextResult> {
  return streamText({ ...run, onDelta: () => {} });
}

/**
 * A 402 means the account behind the key is out of credit. Retrying it costs a
 * full image timeout every time, so the provider is parked for an hour instead
 * of the usual ten minutes.
 */
const IMAGE_OUT_OF_CREDIT_MS = 60 * 60_000;

export interface GenerateImageRun {
  providers: ImageProvider[];
  request: ImageRequest;
  requestId: string;
  signal?: AbortSignal;
  log: (event: AiEvent) => void;
}

export async function generateImage(run: GenerateImageRun): Promise<ImageResult> {
  const ordered = orderForAttempt("image", run.providers);
  if (ordered.length === 0) {
    throw new ProviderError({
      provider: "none",
      category: "auth",
      message: "No image provider is configured.",
    });
  }

  let lastError: ProviderError | null = null;
  let attempt = 0;

  for (const provider of ordered) {
    attempt += 1;
    const startedAt = Date.now();
    try {
      const result = await provider.generate(run.request, run.signal);
      if (result.bytes.byteLength === 0) {
        throw new ProviderError({
          provider: provider.name,
          category: "bad_output",
          message: "Provider returned an empty image.",
        });
      }
      run.log({
        requestId: run.requestId,
        surface: "image",
        provider: provider.name,
        outcome: attempt > 1 ? "fallback" : "ok",
        latencyMs: Date.now() - startedAt,
        attempt,
        meta: { bytes: result.bytes.byteLength, contentType: result.contentType },
      });
      return { ...result, provider: provider.name };
    } catch (error) {
      const providerError =
        error instanceof ProviderError
          ? error
          : new ProviderError({
              provider: provider.name,
              category: "server",
              message: error instanceof Error ? error.message : String(error),
            });
      if (run.signal?.aborted) throw providerError;
      lastError = providerError;
      coolDown(
        "image",
        provider.name,
        providerError.category,
        providerError.status === 402 ? IMAGE_OUT_OF_CREDIT_MS : undefined,
      );
      // Explicit console trace: status and provider message, never a secret.
      // Without it a silent fallback to the shot card is impossible to debug.
      console.warn(
        `[origin] image ${provider.name} failed (${providerError.category}${
          providerError.status ? ` ${providerError.status}` : ""
        }): ${providerError.message}`,
      );
      run.log({
        requestId: run.requestId,
        surface: "image",
        provider: provider.name,
        outcome: "fallback",
        category: providerError.category,
        latencyMs: Date.now() - startedAt,
        attempt,
      });
    }
  }

  throw (
    lastError ??
    new ProviderError({
      provider: "none",
      category: "server",
      message: "All image providers failed.",
    })
  );
}
