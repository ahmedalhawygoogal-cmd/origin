import { NextRequest } from "next/server";
import {
  buildImageProvider,
  buildTextProvider,
  providerModels,
} from "@/lib/ai/providers";
import { ProviderError } from "@/lib/ai/types";
import { authenticate, jsonError } from "@/lib/ai/server";
import { agentProviderModels, buildAgentProvider } from "@/lib/ai/agent/router";
import { AGENT_TOOLS } from "@/lib/ai/agent/types";
import { listJarvisModels } from "@/lib/ai/providers/jarvis";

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

type DiagLane = "text" | "image" | "agent";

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
  /** Jarvis only: model IDs listed by /models after a failed probe. */
  models?: string[];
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
const AGENT_TARGETS = ["jarvis", "nvidia_chat_1", "nvidia_chat_2"] as const;

const TEXT_TIMEOUT_MS = 25_000;
const IMAGE_TIMEOUT_MS = 60_000;
const CACHE_MS = 15_000;

type DiagScope = "all" | "text" | "image" | "agent";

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

function modelFor(id: string): string {
  return providerModels()[id] ?? agentProviderModels()[id] ?? "unknown";
}

function failure(id: string, lane: DiagLane, error: string, status = 0): DiagResult {
  return {
    id,
    lane,
    model: modelFor(id),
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
        model: modelFor(id),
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
      model: modelFor(id),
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
      model: modelFor(id),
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
      model: modelFor(id),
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
      model: modelFor(id),
      configured: true,
      ok: false,
      status: error instanceof ProviderError ? (error.status ?? 0) : 0,
      latencyMs: Date.now() - started,
      error: redact(error instanceof Error ? error.message : String(error)).slice(0, 300),
    };
  }
}

/** Real tiny request per agent key, with one tool schema attached. */
async function probeAgent(id: string): Promise<DiagResult> {
  const provider = buildAgentProvider(id);
  if (!provider) return failure(id, "agent", "missing key in this deployment");

  const model = modelFor(id);
  const started = Date.now();
  try {
    let text = "";
    let toolCalls = 0;
    let finishReason: string | null = null;
    for await (const event of provider.stream(
      {
        system: "You are a health check. Reply with one short word only. Do not call tools.",
        messages: [{ role: "user", content: "Reply with the single word: ready" }],
        tools: AGENT_TOOLS.filter((tool) => tool.name === "read_bible"),
        maxTokens: 128,
      },
      AbortSignal.timeout(TEXT_TIMEOUT_MS),
    )) {
      if (event.type === "text_delta") text += event.text;
      if (event.type === "tool_call") toolCalls += 1;
      if (event.type === "finish") {
        finishReason = event.reason;
        if (text.trim().length > 0 || toolCalls > 0) break;
      }
    }
    const latencyMs = Date.now() - started;
    const ok = text.trim().length > 0 || toolCalls > 0;
    return {
      id,
      lane: "agent",
      model,
      configured: true,
      ok,
      status: ok ? 200 : 0,
      latencyMs,
      error: ok
        ? null
        : finishReason === "error"
          ? "provider finished with an error"
          : "provider returned an empty answer",
    };
  } catch (error) {
    let models: string[] | undefined;
    if (id === "jarvis" && process.env.JARVIS_API_KEY) {
      const listed = await listJarvisModels(
        process.env.JARVIS_API_KEY,
        process.env.JARVIS_BASE_URL,
      );
      if (listed.length > 0) models = listed;
    }
    return {
      id,
      lane: "agent",
      model,
      configured: true,
      ok: false,
      status: error instanceof ProviderError ? (error.status ?? 0) : 0,
      latencyMs: Date.now() - started,
      error: redact(error instanceof Error ? error.message : String(error)).slice(0, 300),
      ...(models ? { models } : {}),
    };
  }
}

function diagAccessAllowed(email: string | undefined): boolean {
  const allowed = (process.env.DIAG_ALLOWED_EMAILS ?? "")
    .split(",")
    .map((item) => item.trim().toLowerCase())
    .filter(Boolean);
  if (allowed.length === 0) return process.env.NODE_ENV !== "production";
  return Boolean(email && allowed.includes(email.trim().toLowerCase()));
}

export async function GET(request: NextRequest) {
  const auth = await authenticate();
  if (!auth) return jsonError("unauthenticated", 401);
  if (!diagAccessAllowed(auth.user.email)) return jsonError("forbidden", 403);

  const lane = request.nextUrl.searchParams.get("lane");
  const wantText = lane !== "image" && lane !== "agent";
  const wantImage = lane !== "text" && lane !== "agent";
  const wantAgent = lane !== "text" && lane !== "image";
  const scope: DiagScope =
    wantText && wantImage && wantAgent
      ? "all"
      : wantText
        ? "text"
        : wantImage
          ? "image"
          : "agent";

  // A cached single-lane result never answers a request that also needs the
  // other lane, so one lane's probe cannot hide the other lane for 15 seconds.
  const cacheCovers = cachedScope === "all" || cachedScope === scope;
  if (Date.now() - cachedAt < CACHE_MS && cachedBody && cacheCovers) {
    const results = cachedBody.results.filter(
      (result) =>
        (result.lane === "text" && wantText) ||
        (result.lane === "image" && wantImage) ||
        (result.lane === "agent" && wantAgent),
    );
    return Response.json(
      { cached: true, results },
      { headers: { "Cache-Control": "no-store" } },
    );
  }

  const [text, image, agent] = await Promise.all([
    wantText ? Promise.all(TEXT_TARGETS.map(probeText)) : Promise.resolve([]),
    wantImage ? Promise.all(IMAGE_TARGETS.map(probeImage)) : Promise.resolve([]),
    wantAgent ? Promise.all(AGENT_TARGETS.map(probeAgent)) : Promise.resolve([]),
  ]);

  const results = [...text, ...image, ...agent];
  cachedAt = Date.now();
  cachedScope = scope;
  cachedBody = { results };

  return Response.json(
    { cached: false, results },
    { headers: { "Cache-Control": "no-store" } },
  );
}
