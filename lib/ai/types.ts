/**
 * The shared vocabulary of the AI layer. Everything the router, the providers
 * and the API routes exchange lives here, so a new provider only has to satisfy
 * these interfaces and never knows about Supabase, quotas or the UI.
 */

export type AiSurface = "text" | "roleplay" | "image" | "spark" | "agent";

export type ProviderErrorCategory =
  | "rate_limit"
  | "quota"
  | "auth"
  | "timeout"
  | "server"
  | "bad_output";

/** What a failure means, not which vendor produced it. */
export interface ProviderErrorInit {
  provider: string;
  category: ProviderErrorCategory;
  message: string;
  status?: number;
}

export class ProviderError extends Error {
  readonly provider: string;
  readonly category: ProviderErrorCategory;
  readonly status?: number;

  constructor({ provider, category, message, status }: ProviderErrorInit) {
    super(message);
    this.name = "ProviderError";
    this.provider = provider;
    this.category = category;
    this.status = status;
  }
}

/** Maps an HTTP status from any OpenAI-compatible endpoint to a category. */
export function categoryForStatus(status: number, body: string): ProviderErrorCategory {
  const lower = body.toLowerCase();
  if (status === 401 || status === 403) return "auth";
  if (status === 402) return "quota";
  if (status === 429) {
    // Free tiers answer 429 for both "slow down" and "you are out of credit".
    if (/(quota|credit|billing|exceeded your current)/.test(lower)) return "quota";
    return "rate_limit";
  }
  if (status === 408 || status === 504) return "timeout";
  if (status >= 500) return "server";
  if (status >= 400) return "bad_output";
  return "server";
}

export interface AiMessage {
  role: "system" | "user" | "assistant";
  content: string;
}

export interface TextRequest {
  system: string;
  messages: AiMessage[];
  temperature: number;
  maxTokens: number;
  /** Ask the model for JSON only; used by structured side-calls. */
  json?: boolean;
}

export interface TextProvider {
  readonly name: string;
  /** Yields deltas. Must throw `ProviderError` on any failure. */
  stream(request: TextRequest, signal?: AbortSignal): AsyncGenerator<string>;
}

export interface ImageRequest {
  prompt: string;
  /** Exact aspect the UI expects (scene stills are 16:9). */
  width: number;
  height: number;
  seed: number;
}

export interface ImageResult {
  bytes: Uint8Array;
  contentType: string;
  provider: string;
}

export interface ImageProvider {
  readonly name: string;
  generate(request: ImageRequest, signal?: AbortSignal): Promise<ImageResult>;
}

export type AiOutcome =
  | "ok"
  | "fallback"
  | "refused"
  | "error"
  | "retry"
  | "retry_free";

export interface AiEvent {
  requestId: string;
  surface: AiSurface;
  provider: string;
  outcome: AiOutcome;
  category?: ProviderErrorCategory;
  latencyMs: number;
  attempt?: number;
  /** Free-form, never secrets: model name, byte size, guard actions. */
  meta?: Record<string, unknown>;
}
