import { NextRequest } from "next/server";
import type { SceneImageRow } from "@/lib/data/supabase/rows";
import { toSceneImage } from "@/lib/data/supabase/rows";
import type { Scene } from "@/lib/data/types";
import { buildImageProviders } from "@/lib/ai/providers";
import { generateImage } from "@/lib/ai/router";
import { isFreeRetry, markDone, markFailed, markRunning } from "@/lib/ai/retries";
import { buildImagePrompt } from "@/lib/ai/promptsBuild";
import {
  buildSceneImageBrief,
  type SceneImageBubble,
} from "@/lib/ai/orchestrator";
import { resolveAspect } from "@/lib/ai/image/aspect";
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

/**
 * POST /api/ai/image — one manga panel per scene.
 *
 * The prompt comes from the scene-focused visual director: the active scene and
 * the looks of the characters in it, nothing else. The provider chain is
 * Cloudflare, Hugging Face, then Pollinations, and every provider receives the
 * same width and height for the chosen aspect. A provider that rejects the
 * frame simply hands over to the next one.
 *
 * The pixel data never passes through the browser. The bucket is private, so
 * the route uploads with the user's own session (the storage policy pins the
 * first folder to the user id) and returns a one-hour signed URL.
 */

export const runtime = "nodejs";
export const dynamic = "force-dynamic";
// The English brief gets 12s on Gemini plus 8s on Groq before the provider call.
export const maxDuration = 120;

const BUCKET = "scene-images";
const SIGNED_URL_TTL_SECONDS = 60 * 60;

interface ImageBody {
  projectId?: string;
  sceneId?: string;
  requestId?: string;
  aspectRatio?: string;
}

interface FallbackPayload {
  fallback: true;
  prompt: string;
  provider: string;
  reason: string;
  bubbles: SceneImageBubble[];
  aspectRatio: string;
}

/** The active scene as the director reads it: its own lines only. */
function sceneScript(scene: Scene): string {
  const lines = scene.blocks
    .map((block) => {
      if (block.type === "dialogue") {
        return `${block.speaker_name || "؟"}: ${block.text}`;
      }
      if (block.type === "parenthetical") return `(${block.text})`;
      if (block.type === "transition") return `[انتقال] ${block.text}`;
      return block.text;
    })
    .map((line) => line.trim())
    .filter(Boolean);

  return [
    scene.summary ? `الملخص: ${scene.summary}` : "",
    scene.beat ? `الفكرة: ${scene.beat}` : "",
    lines.join("\n"),
  ]
    .filter(Boolean)
    .join("\n")
    .slice(0, 4000);
}

export async function POST(request: NextRequest) {
  const body = await readJson<ImageBody>(request);
  if (!body?.projectId || !body?.sceneId) return jsonError("bad_request", 400);

  const auth = await authenticate();
  if (!auth) return jsonError("unauthenticated", 401);

  const context = await loadStudioContext(auth.supabase, body.projectId, body.sceneId);
  if (!context) return jsonError("not_found", 404);

  const requestId = safeRequestId(body.requestId);
  const freeRetry = isFreeRetry(requestId);
  let usedAfterCharge: number | undefined;

  if (!freeRetry) {
    const quota = await consumeQuota(auth.supabase, "image");
    if (!quota.allowed) {
      return jsonError("quota", 429, { used: quota.used, limit: quota.limit });
    }
    usedAfterCharge = quota.used;
  }
  markRunning(requestId);

  const aspect = resolveAspect(body.aspectRatio);

  // The director reads the active scene alone and returns the image prompt and
  // the Arabic balloon lines. Without its key, the style-lock prompt is used.
  // Best-effort and time-boxed: a Gemini failure or timeout returns an empty
  // brief, and the panel is still drawn from the local prompt.
  const brief = await buildSceneImageBrief(
    body.projectId,
    body.sceneId,
    sceneScript(context.scene),
    auth.supabase,
    // The rows are already in memory; passing them avoids three extra reads.
    { signal: request.signal, context },
  );

  const prompt =
    brief.available && brief.visualPrompt
      ? brief.visualPrompt
      : buildImagePrompt({
          project: context.project,
          scene: context.scene,
          characters: context.characters,
        });

  const providers = buildImageProviders();
  const log = createEventSink(auth.supabase, auth.user.id);

  const fallback = async (reason: string) => {
    console.warn(`[origin] image fell back to the shot card: ${reason}`);
    markFailed(requestId);
    if (!freeRetry) await refundQuota(auth.supabase, "image");
    const payload: FallbackPayload = {
      fallback: true,
      prompt,
      provider: "shot-card",
      reason,
      bubbles: brief.bubbles,
      aspectRatio: aspect.ratio,
    };
    // 200 on purpose: a shot card is a valid answer, not a broken page.
    return Response.json(payload, { headers: { "Cache-Control": "no-store" } });
  };

  if (providers.length === 0) return fallback("no_provider");

  try {
    const result = await generateImage({
      providers,
      request: {
        prompt,
        width: aspect.width,
        height: aspect.height,
        seed: Date.now() % 1_000_000,
      },
      requestId,
      signal: request.signal,
      log,
    });

    const extension = result.contentType.includes("jpeg")
      ? "jpg"
      : result.contentType.includes("webp")
        ? "webp"
        : "png";
    const path = `${auth.user.id}/${context.project.id}/${context.scene.id}/${crypto.randomUUID()}.${extension}`;

    const upload = await auth.supabase.storage.from(BUCKET).upload(path, result.bytes, {
      contentType: result.contentType,
      upsert: false,
    });
    if (upload.error) return fallback("storage");

    // `scene_images_one_active_idx` allows one active row per scene, so the
    // previous image is retired in its own statement before the insert.
    const deactivate = await auth.supabase
      .from("scene_images")
      .update({ is_active: false })
      .eq("scene_id", context.scene.id)
      .eq("is_active", true);
    if (deactivate.error) {
      console.warn(`[origin] could not retire old image: ${deactivate.error.message}`);
    }

    const inserted = await auth.supabase
      .from("scene_images")
      .insert({
        project_id: context.project.id,
        scene_id: context.scene.id,
        prompt,
        provider: result.provider,
        storage_path: path,
        style_lock_snapshot: context.project.style_lock,
        is_active: true,
        is_fallback: false,
      })
      .select("*")
      .maybeSingle();

    if (inserted.error || !inserted.data) {
      console.error(`[origin] scene_images insert failed: ${inserted.error?.message}`);
      await auth.supabase.storage.from(BUCKET).remove([path]);
      return fallback("storage");
    }

    const signed = await auth.supabase.storage
      .from(BUCKET)
      .createSignedUrl(path, SIGNED_URL_TTL_SECONDS);

    if (signed.error || !signed.data?.signedUrl) {
      console.warn(`[origin] signed url failed: ${signed.error?.message}`);
    }

    markDone(requestId);

    const image = toSceneImage(
      inserted.data as SceneImageRow,
      signed.data?.signedUrl ?? null,
    );

    return Response.json(
      {
        fallback: false,
        image,
        signedUrl: signed.data?.signedUrl ?? null,
        prompt,
        provider: result.provider,
        // The overlay draws these without a second request or click.
        bubbles: brief.bubbles,
        aspectRatio: aspect.ratio,
        width: aspect.width,
        height: aspect.height,
        quota: { surface: "image", used: usedAfterCharge, charged: !freeRetry },
      },
      { headers: { "Cache-Control": "no-store" } },
    );
  } catch (error) {
    // The router logs each provider status; this records why the panel became
    // a shot card without ever printing a key.
    const detail = error instanceof Error ? error.message : String(error);
    console.error(`[origin] image generation failed: ${detail.slice(0, 300)}`);
    return fallback(`provider: ${detail.slice(0, 160)}`);
  }
}
