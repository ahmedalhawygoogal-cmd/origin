import { NextRequest } from "next/server";
import {
  buildImageProvider,
  buildTextProvider,
  providerModels,
} from "@/lib/ai/providers";
import { ProviderError } from "@/lib/ai/types";
import { authenticate, jsonError } from "@/lib/ai/server";

/**
 * GET /api/ai/diag — one live probe per configured provider lane.
 *
 * Why it exists: a lane that answers from a cache or a canned card looks
 * healthy from the outside. This route makes one real, tiny call per key so an
 * operator can see which provider is actually alive, and why one is not.
 *
 * Safety rules:
 *   - the caller must be signed in;
 *   - a key value is never returned, and any key that leaks into a provider
 *     error message is replaced before the answer is written;
 *   - results are cached for 15 seconds, so a refresh cannot hammer a free tier.
 */

export const runtime = "nodejs";
export const dynamic = "force-dynamic";
export const maxDuration = 120;

type DiagLane = "text" | "image";

interface DiagResult {
  id: string;
  lane: DiagLane;
  model: string;
  /** False when the env key for this lane is missing. */
  configured: boolean;
  ok: boolean;
  status: number;
  latencyMs: number;
  error: string | null;
}

const TEXT_TARGETS = [
  "groq",
  "nvidia",
  "groq_roleplay",
  "openrouter",
  "nvidia_spark",
  "gemini_orchestrator",
  "gemini",
] as const;

const IMAGE_TARGETS = ["cloudflare", "huggingface", "pollinations"] as const;

const TEXT_TIMEOUT_MS = 25_000;
const IMAGE_TIMEOUT_MS = 60_000;
const CACHE_MS = 15_000;

type DiagScope = "all" | "text" | "image";

let cachedAt = 0;
let cachedScope: DiagScope = "all";
let cachedBody: { results: DiagResult[] } | null = null;

/** Removes every secret-looking env value from a provider message. */
function redact(value: string): string {
  let out = value;
  for (const [name, secret] of Object.entries(process.env)) {
    if (!secret || secret.length < 8) continue;
    if (!/(_KEY|_TOKEN|_SECRET)$/i.test(name)) continue;
    out = out.split(secret).join("[redacted]");
  }
  return out;
}

function failure(id: string, lane: DiagLane, error: string, status = 0): DiagResult {
  return {
    id,
    lane,
    model: providerModels()[id] ?? "unknown",
    configured: false,
    ok: false,
    status,
    latencyMs: 0,
    error,
  };
}

/** Reads the first token of a real completion. That is the whole probe. */
async function probeText(id: string): Promise<DiagResult> {
  // The only place where reasoning may stand in for an answer: a health check
  // wants to know the lane is alive, not to show thinking to a writer.
  const provider = buildTextProvider(id, { reasoningFallback: true });
  if (!provider) return failure(id, "text", "missing key in this deployment");

  const started = Date.now();
  try {
    const timeout = AbortSignal.timeout(TEXT_TIMEOUT_MS);
    let text = "";
    for await (const delta of provider.stream(
      {
        system: "You are a health check. Answer with one word only.",
        messages: [{ role: "user", content: "Reply with the single word: ready" }],
        temperature: 0,
        // A reasoning model spends its first tokens on thinking, so a very
        // small budget ends the stream with empty content.
        maxTokens: 64,
      },
      timeout,
    )) {
      text += delta;
      if (text.trim().length > 0) break;
    }
    const latencyMs = Date.now() - started;
    if (text.trim().length === 0) {
      return {
        id,
        lane: "text",
        model: providerModels()[id] ?? "unknown",
        configured: true,
        ok: false,
        status: 0,
        latencyMs,
        error: "provider returned an empty answer",
      };
    }
    return {
      id,
      lane: "text",
      model: providerModels()[id] ?? "unknown",
      configured: true,
      ok: true,
      status: 200,
      latencyMs,
      error: null,
    };
  } catch (error) {
    return {
      id,
      lane: "text",
      model: providerModels()[id] ?? "unknown",
      configured: true,
      ok: false,
      status: error instanceof ProviderError ? (error.status ?? 0) : 0,
      latencyMs: Date.now() - started,
      error: redact(error instanceof Error ? error.message : String(error)).slice(0, 300),
    };
  }
}

/** One real small panel. A provider that draws it is a provider that works. */
async function probeImage(id: string): Promise<DiagResult> {
  const provider = buildImageProvider(id);
  if (!provider) return failure(id, "image", "missing key in this deployment");

  const started = Date.now();
  try {
    const result = await provider.generate(
      {
        prompt:
          "manga panel, one swordsman on a rooftop at dusk, crisp ink linework, dramatic lighting, no text",
        width: 1024,
        height: 576,
        seed: 7,
      },
      AbortSignal.timeout(IMAGE_TIMEOUT_MS),
    );
    const latencyMs = Date.now() - started;
    const ok = result.bytes.byteLength > 0;
    return {
      id,
      lane: "image",
      model: providerModels()[id] ?? "unknown",
      configured: true,
      ok,
      status: ok ? 200 : 0,
      latencyMs,
      error: ok ? null : "provider returned an empty image",
    };
  } catch (error) {
    return {
      id,
      lane: "image",
      model: providerModels()[id] ?? "unknown",
      configured: true,
      ok: false,
      status: error instanceof ProviderError ? (error.status ?? 0) : 0,
      latencyMs: Date.now() - started,
      error: redact(error instanceof Error ? error.message : String(error)).slice(0, 300),
    };
  }
}

export async function GET(request: NextRequest) {
  const auth = await authenticate();
  if (!auth) return jsonError("unauthenticated", 401);

  const lane = request.nextUrl.searchParams.get("lane");
  const wantText = lane !== "image";
  const wantImage = lane !== "text";
  const scope: DiagScope = wantText && wantImage ? "all" : wantText ? "text" : "image";

  // A cached single-lane result never answers a request that also needs the
  // other lane, so one lane's probe cannot hide the other lane for 15 seconds.
  const cacheCovers = cachedScope === "all" || cachedScope === scope;
  if (Date.now() - cachedAt < CACHE_MS && cachedBody && cacheCovers) {
    const results = cachedBody.results.filter(
      (result) => (result.lane === "text" && wantText) || (result.lane === "image" && wantImage),
    );
    return Response.json(
      { cached: true, results },
      { headers: { "Cache-Control": "no-store" } },
    );
  }

  const [text, image] = await Promise.all([
    wantText ? Promise.all(TEXT_TARGETS.map(probeText)) : Promise.resolve([]),
    wantImage ? Promise.all(IMAGE_TARGETS.map(probeImage)) : Promise.resolve([]),
  ]);

  const results = [...text, ...image];
  cachedAt = Date.now();
  cachedScope = scope;
  cachedBody = { results };

  return Response.json(
    { cached: false, results },
    { headers: { "Cache-Control": "no-store" } },
  );
}
