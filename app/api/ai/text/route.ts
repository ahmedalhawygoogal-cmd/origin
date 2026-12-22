import { NextRequest } from "next/server";
import type { SupabaseClient } from "@supabase/supabase-js";
import { buildTextProviders } from "@/lib/ai/providers";
import {
  buildUnifiedStoryContext,
  isDirectorEnabled,
  runDirectorWithGemini,
  runFastOrchestratedLane,
  type DirectorResult,
} from "@/lib/ai/orchestrator";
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
  createEventSink,
  isUuid,
  jsonError,
  readJson,
  refundQuota,
  safeRequestId,
  tryConsumeQuota,
} from "@/lib/ai/server";
import { ProviderError } from "@/lib/ai/types";
import type { AiLanguage, AiLength } from "@/lib/settings";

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
export const maxDuration = 60;

interface TextBody {
  projectId?: string;
  sceneId?: string;
  blockId?: string;
  task?: "block" | "scene" | "bubbles";
  withCanon?: boolean;
  instruction?: string;
  aiLength?: AiLength;
  aiLanguage?: AiLanguage;
  requestId?: string;
}

/** The drawn panel's stored prompt, used when the scene has no visual brief. */
async function activeImagePrompt(
  supabase: SupabaseClient,
  sceneId: string,
): Promise<string> {
  const { data, error } = await supabase
    .from("scene_images")
    .select("prompt")
    .eq("scene_id", sceneId)
    .eq("is_active", true)
    .maybeSingle();
  if (error) {
    console.warn(`[origin] bubbles image prompt read failed: ${error.message}`);
    return "";
  }
  const row = data as { prompt?: string | null } | null;
  return typeof row?.prompt === "string" ? row.prompt.trim() : "";
}

export async function POST(request: NextRequest) {
  const auth = await authenticate();
  if (!auth) return jsonError("unauthenticated", 401);

  const body = await readJson<TextBody>(request);
  if (!body || !isUuid(body.projectId) || !isUuid(body.sceneId)) {
    return jsonError("bad_request", 400);
  }

  const task =
    body.task === "scene" ? "scene" : body.task === "bubbles" ? "bubbles" : "block";

  // One concurrent read builds the 3-layer packet; the bubble fallback panel
  // prompt is read in the same round instead of after the context returns.
  const [context, storedPanelPrompt] = await Promise.all([
    buildUnifiedStoryContext(body.projectId, body.sceneId, auth.supabase),
    task === "bubbles"
      ? activeImagePrompt(auth.supabase, body.sceneId)
      : Promise.resolve(""),
  ]);
  if (!context) return jsonError("not_found", 404);
  const { project, scene, characters, packet } = context;

  const block = body.blockId
    ? scene.blocks.find((item) => item.id === body.blockId)
    : undefined;
  if (task === "block" && !block) return jsonError("bad_request", 400);

  const providers = buildTextProviders();
  if (providers.length === 0) {
    return jsonError("no_provider", 503, {
      message:
        "No writing provider configured. Add GROQ_API_KEY, NVIDIA_TEXT_API_KEY or GEMINI_ORCHESTRATOR_API_KEY.",
    });
  }

  const requestId = safeRequestId(body.requestId);
  const freeRetry = isFreeRetry(requestId);
  let usedAfterCharge: number | undefined;

  if (!freeRetry) {
    const quota = await tryConsumeQuota(auth.supabase, "text");
    if (!quota) return jsonError("server", 503);
    if (!quota.allowed) {
      return jsonError("quota", 429, { used: quota.used, limit: quota.limit });
    }
    usedAfterCharge = quota.used;
  }
  markRunning(requestId);

  const aiLength: AiLength =
    body.aiLength === "short" || body.aiLength === "detailed"
      ? body.aiLength
      : "balanced";
  const aiLanguage: AiLanguage =
    body.aiLanguage === "simple" || body.aiLanguage === "english"
      ? body.aiLanguage
      : "fusha";

  // The bubble writer must see the drawn panel: the scene's visual brief, or
  // the active image prompt (already read in parallel) when no brief exists.
  const visualBrief =
    task === "bubbles"
      ? (scene.visual_brief?.trim() || storedPanelPrompt).slice(0, 1800)
      : "";

  const prompt =
    task === "bubbles"
      ? buildBubblesPrompt({ project, characters, scene, aiLanguage, visualBrief })
      : buildTextPrompt({
          task,
          project,
          characters,
          scene,
          block,
          withCanon: Boolean(body.withCanon) && task === "block",
          instruction: body.instruction?.slice(0, 2000),
          aiLength,
          aiLanguage,
        });

  const log = createEventSink(auth.supabase, auth.user.id);
  const abort = request.signal;

  // The director is a deep pass on Gemini, so it starts before the stream and
  // overlaps it. Only scene work needs cross-scene continuity, and a missing
  // orchestrator key means no pass at all.
  const director: Promise<DirectorResult> | null =
    task === "scene" && isDirectorEnabled()
      ? runDirectorWithGemini({
          packet,
          focus: body.instruction?.slice(0, 600),
          signal: abort,
        })
      : null;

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
      const result = await runFastOrchestratedLane({
        surface: "text",
        providers,
        packet,
        request: {
          system: prompt.system,
          messages: prompt.messages,
          // Prose wants room and heat; strict JSON wants neither.
          temperature: task === "bubbles" ? 0.2 : 0.8,
          maxTokens:
            task === "bubbles"
              ? 300
              : task === "block"
                ? aiLength === "short"
                  ? 450
                  : aiLength === "detailed"
                    ? 1300
                    : 900
                : aiLength === "short"
                  ? 900
                  : aiLength === "detailed"
                    ? 2400
                    : 1600,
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
            project_id: project.id,
            scene_id: scene.id,
            items,
          })
          .select("id")
          .maybeSingle();

        if (!error && data) canon = { id: (data as { id: string }).id, items };
        else if (error) console.warn(`[origin] canon insert failed: ${error.message}`);
      }

      // Whatever is left of the director's own 6s budget, never more.
      const review = director ? await director : null;

      markDone(requestId);
      send({
        type: "done",
        provider: result.provider,
        switched: result.switched,
        text,
        canon,
        director:
          review && review.available
            ? { findings: review.findings, summary: review.summary }
            : undefined,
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
          quota: { surface: "text", charged: !freeRetry, used: usedAfterCharge },
        });
        return;
      }

      // A successful refund settles this request: retrying must charge again,
      // so a user can never stack a refund with a free retry. If the refund
      // could not run, keep the failed state so the retry stays free.
      const refunded = !freeRetry && (await refundQuota(auth.user.id, "text"));
      if (refunded) markDone(requestId);
      else markFailed(requestId);
      const providerError = error instanceof ProviderError ? error : null;
      send({
        type: "error",
        code: providerError?.category ?? "server",
        refunded,
      });
    }
  });
}
