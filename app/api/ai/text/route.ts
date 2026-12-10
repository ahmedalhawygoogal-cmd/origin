import { NextRequest } from "next/server";
import { buildTextProviders } from "@/lib/ai/providers";
import { streamText } from "@/lib/ai/router";
import { isFreeRetry, markDone, markFailed, markRunning } from "@/lib/ai/retries";
import { ndjsonResponse } from "@/lib/ai/ndjson";
import {
  CANON_MARKER,
  buildBubblesPrompt,
  buildTextPrompt,
  extractCanon,
} from "@/lib/ai/promptsBuild";
import {
  authenticate,
  consumeQuota,
  createEventSink,
  jsonError,
  loadStudioContext,
  readJson,
  refundQuota,
  safeRequestId,
} from "@/lib/ai/server";
import { ProviderError } from "@/lib/ai/types";

/**
 * POST /api/ai/text — streamed text for one block or one scene.
 *
 * Order of operations matters:
 *   1. authenticate, then read the project/scene through RLS
 *   2. charge the text quota once per request id (a failed run retries free)
 *   3. stream from the first healthy provider
 *   4. strip the canon marker and store any proposal the model emitted
 *   5. refund only when nothing reached the user
 */

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

interface TextBody {
  projectId?: string;
  sceneId?: string;
  blockId?: string;
  task?: "block" | "scene" | "bubbles";
  withCanon?: boolean;
  instruction?: string;
  requestId?: string;
}

export async function POST(request: NextRequest) {
  const body = await readJson<TextBody>(request);
  if (!body?.projectId || !body.sceneId) {
    return jsonError("bad_request", 400);
  }

  const auth = await authenticate();
  if (!auth) return jsonError("unauthenticated", 401);

  const context = await loadStudioContext(auth.supabase, body.projectId, body.sceneId);
  if (!context) return jsonError("not_found", 404);

  const task =
    body.task === "scene" ? "scene" : body.task === "bubbles" ? "bubbles" : "block";
  const block = body.blockId
    ? context.scene.blocks.find((item) => item.id === body.blockId)
    : undefined;
  if (task === "block" && !block) return jsonError("bad_request", 400);

  const providers = buildTextProviders();
  if (providers.length === 0) {
    return jsonError("no_provider", 503, {
      message:
        "No text provider configured. Add GROQ_API_KEY, GEMINI_API_KEY or OPENROUTER_API_KEY.",
    });
  }

  const requestId = safeRequestId(body.requestId);
  const freeRetry = isFreeRetry(requestId);
  let usedAfterCharge: number | undefined;

  if (!freeRetry) {
    const quota = await consumeQuota(auth.supabase, "text");
    if (!quota.allowed) {
      return jsonError("quota", 429, { used: quota.used, limit: quota.limit });
    }
    usedAfterCharge = quota.used;
  }
  markRunning(requestId);

  const prompt =
    task === "bubbles"
      ? buildBubblesPrompt({
          project: context.project,
          characters: context.characters,
          scene: context.scene,
        })
      : buildTextPrompt({
          task,
          project: context.project,
          characters: context.characters,
          scene: context.scene,
          block,
          withCanon: Boolean(body.withCanon) && task === "block",
          instruction: body.instruction?.slice(0, 2000),
        });

  const log = createEventSink(auth.supabase, auth.user.id);
  const abort = request.signal;

  return ndjsonResponse(async (send) => {
    let streamed = 0;
    let pending = "";
    let holding = false;
    const full = { value: "" };

    const flushPlain = (text: string) => {
      if (!text) return;
      streamed += text.length;
      send({ type: "delta", text });
    };

    // Keep back enough characters to detect the marker split across deltas.
    const onDelta = (delta: string) => {
      full.value += delta;
      pending += delta;

      const index = pending.indexOf(CANON_MARKER);
      if (index >= 0) {
        flushPlain(pending.slice(0, index));
        pending = "";
        holding = true;
        return;
      }
      if (holding) return;

      const keep = Math.min(pending.length, CANON_MARKER.length);
      const safe = pending.slice(0, pending.length - keep);
      pending = pending.slice(pending.length - keep);
      flushPlain(safe);
    };

    try {
      const result = await streamText({
        surface: "text",
        providers,
        request: {
          system: prompt.system,
          messages: prompt.messages,
          // Prose wants room and heat; strict JSON wants neither.
          temperature: task === "bubbles" ? 0.2 : 0.8,
          maxTokens: task === "block" ? 900 : task === "bubbles" ? 700 : 1600,
          json: task === "bubbles",
        },
        requestId,
        signal: abort,
        onDelta,
        log,
      });

      if (!holding) flushPlain(pending);
      pending = "";

      const { text, items } = extractCanon(result.text);
      let canon: { id: string; items: typeof items } | undefined;

      if (items.length > 0) {
        const { data, error } = await auth.supabase
          .from("canon_proposals")
          .insert({
            project_id: context.project.id,
            scene_id: context.scene.id,
            items,
          })
          .select("id")
          .maybeSingle();

        if (!error && data) canon = { id: (data as { id: string }).id, items };
        else if (error) console.warn(`[origin] canon insert failed: ${error.message}`);
      }

      markDone(requestId);
      send({
        type: "done",
        provider: result.provider,
        switched: result.switched,
        text,
        canon,
        quota: { surface: "text", charged: !freeRetry, used: usedAfterCharge },
      });
    } catch (error) {
      const aborted = abort?.aborted === true;
      if (aborted || streamed > 0) {
        // The user already has text: keep the charge, no free retry loop.
        markDone(requestId);
        send({
          type: "done",
          provider: "partial",
          switched: false,
          text: "",
          quota: { surface: "text", charged: true, used: usedAfterCharge },
        });
        return;
      }

      markFailed(requestId);
      if (!freeRetry) await refundQuota(auth.supabase, "text");
      const providerError = error instanceof ProviderError ? error : null;
      send({
        type: "error",
        code: providerError?.category ?? "server",
        refunded: !freeRetry,
      });
    }
  });
}
