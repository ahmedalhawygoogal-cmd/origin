import { NextRequest } from "next/server";
import { buildOnboardingProviders } from "@/lib/ai/providers";
import { buildOnboardingPrompt } from "@/lib/ai/promptsBuild";
import { completeText } from "@/lib/ai/router";
import { normalizeProposal, parseProposalJson } from "@/lib/ai/onboardingProposal";
import {
  authenticate,
  createEventSink,
  jsonError,
  readJson,
  scheduleAfter,
} from "@/lib/ai/server";
import { recordOnboardingPreferences } from "@/lib/ai/writerProfile";
import { allowRequest } from "@/lib/ai/rateLimit";
import {
  isFormatKey,
  isGenreKey,
  isToneKey,
  isVisualKey,
  type OnboardingAnswers,
} from "@/lib/data/starter";
import type { AiLanguage } from "@/lib/settings";
import type { TextProvider } from "@/lib/ai/types";

/**
 * POST /api/ai/onboarding — turns the six answers into one proposal.
 *
 * The route only reads and generates: the project is written by the client
 * through the normal store, so RLS and the existing sync path stay in charge.
 * There is no template fallback: if every configured provider fails, the route
 * returns a clear Arabic error so the writer can retry with their own idea.
 */

export const runtime = "nodejs";
export const dynamic = "force-dynamic";
export const maxDuration = 90;

/** Per-provider budget: a full 4096-token Arabic JSON usually lands well inside this. */
const PROVIDER_TIMEOUT_MS = 25_000;
/**
 * Overall budget inside maxDuration. With 25s per provider, at least three
 * providers get a full turn even when the first ones hang, and the outer
 * signal still protects the function from running past the platform limit.
 */
const TOTAL_TIMEOUT_MS = 80_000;
/**
 * Safe default output cap. Free-tier providers answer HTTP 400 when max_tokens
 * is 16k, so every OpenAI-compatible lane gets 4096 and Gemini gets 8192.
 */
const MAX_TOKENS = 4_096;
const PROVIDER_MAX_TOKENS: Record<string, number> = {
  gemini: 8_192,
  gemini_orchestrator: 8_192,
};

const headers = { "Cache-Control": "no-store" };

const ERRORS = {
  rate_limit:
    "طلبات كثيرة في وقت قصير. انتظر قليلًا ثم أعد توليد الاقتراح.",
  no_provider:
    "خدمة الذكاء الاصطناعي غير مهيأة الآن. أعد المحاولة بعد قليل.",
  failed:
    "تعذّر توليد الاقتراح من مزود الذكاء الاصطناعي الآن، ولم نستخدم أي قالب جاهز. أعد المحاولة بعد لحظة.",
} as const;

function withTimeout(provider: TextProvider, timeoutMs: number): TextProvider {
  const cap = PROVIDER_MAX_TOKENS[provider.name] ?? MAX_TOKENS;
  return {
    name: provider.name,
    async *stream(request, signal) {
      const timeout = AbortSignal.timeout(timeoutMs);
      const composed = signal ? AbortSignal.any([signal, timeout]) : timeout;
      yield* provider.stream(
        { ...request, maxTokens: Math.min(request.maxTokens, cap) },
        composed,
      );
    },
  };
}

function errorSummary(error: unknown): string {
  const err = error as {
    provider?: string;
    category?: string;
    status?: number;
    message?: string;
  } | null;
  const raw = err?.message ?? (error instanceof Error ? error.message : String(error));
  const safe = raw
    .replace(/Bearer\s+\S+/gi, "Bearer [redacted]")
    .replace(/\b(?:sk|gsk|nvapi|xai|AIza)[-_A-Za-z0-9]{8,}\b/g, "[redacted]")
    .replace(/\bAQ\.[A-Za-z0-9_-]{8,}/g, "[redacted]");
  return `provider=${err?.provider ?? "none"} category=${err?.category ?? "unknown"} status=${
    err?.status ?? "n/a"
  } message=${safe.slice(0, 300)}`;
}

interface OnboardingBody {
  genre?: string;
  tone?: string;
  format?: string;
  visualStyle?: string;
  title?: string;
  hero?: string;
  idea?: string;
  /** Output language from the writer's settings; Arabic when omitted. */
  aiLanguage?: string;
}

const text = (value: unknown, max: number): string =>
  typeof value === "string" ? value.trim().slice(0, max) : "";

export async function POST(request: NextRequest) {
  const body = await readJson<OnboardingBody>(request);
  if (!body) return jsonError("bad_request", 400);

  const auth = await authenticate();
  if (!auth) return jsonError("unauthenticated", 401);

  const answers: OnboardingAnswers = {
    genre: isGenreKey(String(body.genre)) ? String(body.genre) : "scifi",
    tone: isToneKey(String(body.tone)) ? String(body.tone) : "dark",
    format: isFormatKey(String(body.format)) ? String(body.format) : "script",
    visualStyle: isVisualKey(String(body.visualStyle))
      ? String(body.visualStyle)
      : "anime_cinematic",
    title: text(body.title, 120),
    hero: text(body.hero, 600),
    idea: text(body.idea, 4000),
  };

  const aiLanguage: AiLanguage =
    body.aiLanguage === "simple" || body.aiLanguage === "english"
      ? body.aiLanguage
      : "fusha";

  // Best-effort memory: it never blocks the proposal.
  scheduleAfter(async () => {
    try {
      await recordOnboardingPreferences(auth.supabase, auth.user.id, {
        genre: answers.genre,
        tone: answers.tone,
      });
    } catch {
      // Memory is optional; a failed write must not affect the proposal.
    }
  });

  // Onboarding does not charge the writing quota, so it has its own per-user
  // limit; over the limit returns a clear Arabic error instead of a template.
  if (!allowRequest(`onboarding:${auth.user.id}`, 10, 10 * 60_000)) {
    return jsonError("rate_limit", 429, { message: ERRORS.rate_limit });
  }

  const providers = buildOnboardingProviders();
  console.info(
    `[origin] onboarding request providers=[${providers.map((p) => p.name).join(",")}] ideaChars=${answers.idea.length}`,
  );
  if (providers.length === 0) {
    return jsonError("no_provider", 503, { message: ERRORS.no_provider });
  }

  const prompt = buildOnboardingPrompt({ ...answers, aiLanguage });
  const log = createEventSink(auth.supabase, auth.user.id);
  const total = AbortSignal.timeout(TOTAL_TIMEOUT_MS);
  const signal = request.signal ? AbortSignal.any([request.signal, total]) : total;
  const timedProviders = providers.map((provider) =>
    withTimeout(provider, PROVIDER_TIMEOUT_MS),
  );

  try {
    const result = await completeText({
      surface: "text",
      providers: timedProviders,
      request: {
        system: prompt.system,
        messages: prompt.messages,
        temperature: 0.85,
        maxTokens: MAX_TOKENS,
        json: true,
      },
      requestId: crypto.randomUUID(),
      signal,
      log,
    });

    // parseProposalJson repairs fences, unescaped Arabic quotes/newlines and a
    // response that was cut off before the closing brace.
    const parsed = parseProposalJson(result.text);
    const proposal = normalizeProposal(parsed, answers, aiLanguage);
    if (!proposal) {
      console.warn(
        `[origin] onboarding proposal invalid after JSON repair (provider=${result.provider}, attempts=${result.attempts}, chars=${result.text.length}, parsed=${parsed ? "object" : "null"}, start=${JSON.stringify(
          result.text.slice(0, 120),
        )})`,
      );
      return jsonError("bad_output", 502, { message: ERRORS.failed });
    }

    console.info(
      `[origin] onboarding proposal ok provider=${result.provider} attempts=${result.attempts} chars=${result.text.length}`,
    );
    return Response.json({ proposal, provider: result.provider }, { headers });
  } catch (error) {
    console.warn(`[origin] onboarding proposal failed (${errorSummary(error)})`);
    return jsonError("provider_failed", 502, { message: ERRORS.failed });
  }
}
