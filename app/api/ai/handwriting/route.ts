import { NextRequest } from "next/server";
import { DEFAULT_GEMINI_MODEL } from "@/lib/ai/providers/gemini";
import {
  authenticate,
  isUuid,
  jsonError,
  loadStudioContext,
  readJson,
  redactSecrets,
  refundQuota,
  tryConsumeQuota,
} from "@/lib/ai/server";

/**
 * POST /api/ai/handwriting — reads the inked notebook page and returns clean
 * Arabic/mixed text. Gemini vision does the reading; the text quota pays for
 * it, and a failed call refunds the charge.
 */

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

const ENDPOINT = "https://generativelanguage.googleapis.com/v1beta/models";
const MAX_IMAGE_BYTES = 6_000_000;
const MAX_HANDWRITING_BODY_BYTES = 8_500_000;

interface HandwritingBody {
  projectId?: string;
  sceneId?: string;
  image?: string;
  requestId?: string;
}

interface GeminiReply {
  candidates?: { content?: { parts?: { text?: string }[] } }[];
  promptFeedback?: { blockReason?: string };
  error?: { message?: string };
}

const PROMPT = [
  "اقرأ الكتابة اليدوية في الصورة وحوّلها إلى نص رقمي نظيف.",
  "اللغة غالبًا العربية، وقد توجد كلمات إنجليزية. لا تترجم، ولا تشرح، ولا تضف أي شيء من عندك.",
  "حافظ على فواصل الأسطر كما تظهر في الصفحة. الحوار المكتوب بصيغة «الاسم: الكلام» يبقى كما هو.",
  "أعد النص وحده، بلا عنوان ولا علامات اقتباس خارجية. وإن لم تجد كتابة واضحة فأعد سلسلة فارغة.",
].join("\n");

export async function POST(request: NextRequest) {
  const auth = await authenticate();
  if (!auth) return jsonError("unauthenticated", 401);

  const body = await readJson<HandwritingBody>(request, MAX_HANDWRITING_BODY_BYTES);
  if (!body || !isUuid(body.projectId) || !isUuid(body.sceneId) || !body.image) {
    return jsonError("bad_request", 400);
  }

  const match = /^data:(image\/(?:png|jpeg|jpg|webp));base64,([A-Za-z0-9+/=\s]+)$/.exec(
    body.image,
  );
  if (!match) return jsonError("bad_request", 400);
  const mimeType = match[1].replace("image/jpg", "image/jpeg");
  const base64 = match[2].replace(/\s/g, "");
  if (base64.length * 0.75 > MAX_IMAGE_BYTES) return jsonError("bad_request", 413);

  const apiKey = process.env.GEMINI_API_KEY;
  if (!apiKey) {
    return jsonError("no_provider", 503, {
      message: "Handwriting needs GEMINI_API_KEY.",
    });
  }

  // Reading the scene through RLS proves the caller can edit this notebook.
  const context = await loadStudioContext(auth.supabase, body.projectId, body.sceneId);
  if (!context) return jsonError("not_found", 404);

  const quota = await tryConsumeQuota(auth.supabase, "text");
  if (!quota) return jsonError("server", 503);
  if (!quota.allowed) {
    return jsonError("quota", 429, { used: quota.used, limit: quota.limit });
  }

  const model = process.env.GEMINI_VISION_MODEL || DEFAULT_GEMINI_MODEL;

  try {
    const response = await fetch(
      `${ENDPOINT}/${encodeURIComponent(model)}:generateContent`,
      {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
          "x-goog-api-key": apiKey,
        },
        body: JSON.stringify({
          contents: [
            {
              role: "user",
              parts: [
                { text: PROMPT },
                { inlineData: { mimeType, data: base64 } },
              ],
            },
          ],
          generationConfig: { temperature: 0.1, maxOutputTokens: 2000 },
        }),
        signal: AbortSignal.timeout(45_000),
      },
    );

    if (!response.ok) {
      const detail = redactSecrets(await response.text().catch(() => ""));
      console.warn(`[origin] handwriting ${response.status}: ${detail.slice(0, 200)}`);
      await refundQuota(auth.user.id, "text");
      return jsonError(response.status === 429 ? "rate_limit" : "server", 502);
    }

    const payload = (await response.json()) as GeminiReply;
    if (payload.promptFeedback?.blockReason) {
      await refundQuota(auth.user.id, "text");
      return jsonError("bad_output", 422);
    }

    const text = (payload.candidates?.[0]?.content?.parts ?? [])
      .map((part) => part.text ?? "")
      .join("")
      .replace(/^```[a-z]*\n?/i, "")
      .replace(/```$/, "")
      .trim();

    if (!text) {
      await refundQuota(auth.user.id, "text");
      return jsonError("bad_output", 422);
    }

    return new Response(
      JSON.stringify({ text, quota: { surface: "text", charged: true, used: quota.used } }),
      {
        headers: { "Content-Type": "application/json", "Cache-Control": "no-store" },
      },
    );
  } catch (error) {
    console.warn(
      `[origin] handwriting failed: ${redactSecrets(
        error instanceof Error ? error.message : String(error),
      )}`,
    );
    await refundQuota(auth.user.id, "text");
    return jsonError("server", 502);
  }
}
