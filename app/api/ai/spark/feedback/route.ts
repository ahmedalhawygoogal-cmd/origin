import { NextRequest } from "next/server";
import { authenticate, jsonError, readJson, redactSecrets } from "@/lib/ai/server";
import { recordSparkFeedback } from "@/lib/ai/writerProfile";

/**
 * POST /api/ai/spark/feedback — one thumb per spark.
 *
 * Only a count and an optional short note are stored, under the caller's own
 * row (`writer_profiles`, isolated by RLS). The next spark reads that memory.
 */

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

interface FeedbackBody {
  feedback?: string;
  note?: string;
}

export async function POST(request: NextRequest) {
  const auth = await authenticate();
  if (!auth) return jsonError("unauthenticated", 401);

  const body = await readJson<FeedbackBody>(request);
  if (!body || (body.feedback !== "up" && body.feedback !== "down")) {
    return jsonError("bad_request", 400);
  }

  try {
    await recordSparkFeedback(auth.supabase, auth.user.id, {
      feedback: body.feedback,
      note: typeof body.note === "string" ? body.note.trim().slice(0, 500) : undefined,
    });
  } catch (error) {
    console.warn(
      `[origin] spark feedback failed: ${redactSecrets(
        error instanceof Error ? error.message : String(error),
      )}`,
    );
    return jsonError("server", 503);
  }

  return Response.json({ ok: true }, { headers: { "Cache-Control": "no-store" } });
}
