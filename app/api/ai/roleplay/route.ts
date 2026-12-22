import { NextRequest } from "next/server";
import { buildRoleplayProviders } from "@/lib/ai/providers";
import {
  buildUnifiedStoryContext,
  runFastOrchestratedLane,
} from "@/lib/ai/orchestrator";
import { isFreeRetry, markDone, markFailed, markRunning } from "@/lib/ai/retries";
import { ndjsonResponse } from "@/lib/ai/ndjson";
import {
  buildCharacterScenePrompt,
  buildRoleplayPrompt,
} from "@/lib/ai/promptsBuild";
import {
  authenticate,
  createEventSink,
  isUuid,
  jsonError,
  readJson,
  redactSecrets,
  refundQuota,
  safeRequestId,
  tryConsumeQuota,
} from "@/lib/ai/server";
import { classifyRoleplayIntent } from "@/lib/ai/roleplayIntent";
import { stripThinking } from "@/lib/ai/sanitize";
import { ProviderError } from "@/lib/ai/types";
import type { AiLanguage, AiLength, RoleplayStyle } from "@/lib/settings";

/**
 * POST /api/ai/roleplay — «عيش المشهد».
 *
 * Two shapes, one paid call each:
 *
 *   narrator  — the referee runs the world and never speaks for the protagonist.
 *   character — the chosen character answers in person, from the full Bible
 *               card, its own knowledge and its own goal. The client starts a
 *               new thread per character, so two characters never share a chat.
 *
 * A provider failure is returned as an error frame. The route never invents a
 * line to hide a dead key: a canned reply that looks like AI is worse than a
 * clear failure.
 */

export const runtime = "nodejs";
export const dynamic = "force-dynamic";
export const maxDuration = 60;

interface RoleplayBody {
  projectId?: string;
  sceneId?: string;
  message?: string;
  mode?: "open" | "reply";
  requestId?: string;
  roleplayStyle?: RoleplayStyle;
  aiLanguage?: AiLanguage;
  aiLength?: AiLength;
  /**
   * The character the writer chose to meet. `"narrator"` (or nothing) keeps
   * the scene open with the referee only, so no enemy is forced on the writer.
   */
  targetCharacterId?: string | null;
  /**
   * The character the writer speaks as. `"passerby"` is the anonymous person
   * in the scene; missing means the protagonist.
   */
  speakerCharacterId?: string | null;
  /** Last turns of this character's thread, so it continues instead of restarting. */
  transcript?: { role?: string; speaker_name?: string; text?: string }[];
}

/** Only the tail of the thread, cleaned: the model needs the seam, not history. */
function sessionTail(
  raw: RoleplayBody["transcript"],
  lastMessage?: string,
): { role: string; speaker_name?: string; text: string }[] {
  if (!Array.isArray(raw)) return [];
  const turns = raw.slice(-12).flatMap((turn) => {
    const text = typeof turn?.text === "string" ? turn.text.trim().slice(0, 900) : "";
    if (!text) return [];
    const role = turn.role === "user" || turn.role === "character" ? turn.role : "referee";
    return [
      {
        role,
        speaker_name: typeof turn.speaker_name === "string" ? turn.speaker_name.slice(0, 80) : undefined,
        text,
      },
    ];
  });
  // The panel sends the player's new line twice; keep the dedicated field only.
  const last = turns[turns.length - 1];
  if (lastMessage && last?.role === "user" && last.text === lastMessage.trim()) turns.pop();
  return turns;
}

export async function POST(request: NextRequest) {
  const auth = await authenticate();
  if (!auth) return jsonError("unauthenticated", 401);

  const body = await readJson<RoleplayBody>(request);
  if (!body || !isUuid(body.projectId) || !isUuid(body.sceneId)) {
    return jsonError("bad_request", 400);
  }

  const context = await buildUnifiedStoryContext(body.projectId, body.sceneId, auth.supabase);
  if (!context) return jsonError("not_found", 404);
  const { project, scene, characters, packet } = context;

  const providers = buildRoleplayProviders();
  if (providers.length === 0) {
    return jsonError("no_provider", 503, {
      message:
        "No roleplay provider configured. Add GROQ_ROLEPLAY_API_KEY (primary), then NVIDIA_TEXT_API_KEY or GEMINI_ORCHESTRATOR_API_KEY.",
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

  const mode = body.mode === "reply" ? "reply" : "open";
  const transcript = sessionTail(body.transcript, body.message);

  // The writer picks the character; the server never picks an enemy for them.
  // The protagonist is the writer's own seat, so it is never a target.
  const speaker =
    body.targetCharacterId && body.targetCharacterId !== "narrator"
      ? (characters.find(
          (character) =>
            character.id === body.targetCharacterId && character.role !== "protagonist",
        ) ?? null)
      : null;

  // Who the writer is talking as. It never changes who answers: it only tells
  // the character who stands in front of it, so the tone and the relationship
  // are personal instead of generic.
  const speakerId =
    typeof body.speakerCharacterId === "string" ? body.speakerCharacterId : null;
  const speakerIsPasserby = speakerId === "passerby";
  const actor =
    speakerId && speakerId !== "passerby"
      ? (characters.find(
          // A character never speaks to itself, even if a client asks.
          (character) => character.id === speakerId && character.id !== speaker?.id,
        ) ?? null)
      : null;

  const roleplayStyle: RoleplayStyle =
    body.roleplayStyle === "descriptive" ? "descriptive" : "cinematic";
  const aiLanguage: AiLanguage =
    body.aiLanguage === "simple" || body.aiLanguage === "english"
      ? body.aiLanguage
      : "fusha";
  const aiLength: AiLength =
    body.aiLength === "short" || body.aiLength === "detailed"
      ? body.aiLength
      : "balanced";
  // A greeting is not a scene move: the answer stays small and in character.
  const intent = classifyRoleplayIntent(body.message);

  const prompt = speaker
    ? buildCharacterScenePrompt({
        project,
        characters,
        scene,
        character: speaker,
        transcript,
        message: body.message?.slice(0, 2000),
        mode,
        roleplayStyle,
        aiLanguage,
        aiLength,
        intent,
        speaker: actor ?? undefined,
        speakerIsPasserby,
      })
    : buildRoleplayPrompt({
        project,
        characters,
        scene,
        transcript,
        message: body.message?.slice(0, 2000),
        mode,
        roleplayStyle,
        aiLanguage,
        aiLength,
        intent,
        speaker: actor ?? undefined,
        speakerIsPasserby,
      });

  const role: "referee" | "character" = speaker ? "character" : "referee";

  const log = createEventSink(auth.supabase, auth.user.id);
  let streamed = 0;
  let send: (frame: Record<string, unknown>) => void = () => {};
  const guard = createProtagonistGuard(
    characters
      .filter((character) => character.role === "protagonist")
      .map((character) => character.name),
    (text) => {
      streamed += text.length;
      send({ type: "delta", role, text });
    },
  );

  return ndjsonResponse(async (sendFrame) => {
    send = sendFrame;
    send({
      type: "meta",
      role,
      provider: providers[0].name,
      ...(speaker
        ? { character_id: speaker.id, speaker_name: speaker.name }
        : {}),
    });

    try {
      const result = await runFastOrchestratedLane({
        surface: "roleplay",
        providers,
        packet,
        request: {
          system: prompt.system,
          messages: prompt.messages,
          // A character voice needs room; a referee beat needs rhythm.
          temperature: speaker ? 1 : 0.9,
          // A short greeting gets a small budget, so no model spends it on a
          // scene nobody asked for.
          maxTokens:
            intent === "simple"
              ? 300
              : aiLength === "short"
                ? speaker
                  ? 350
                  : 500
                : aiLength === "detailed"
                  ? speaker
                    ? 900
                    : 1300
                  : speaker
                    ? 600
                    : 900,
        },
        requestId,
        signal: request.signal,
        onDelta: (delta) => guard.push(delta),
        log,
      });
      guard.flush();

      // Second line of defence: no adapter may pass a thinking block through,
      // and the final answer is checked before it becomes a turn.
      const cleaned = stripThinking(result.text);
      const text = speaker ? stripSpeakerPrefix(cleaned, speaker.name) : cleaned;

      if (!text) {
        // No canned replacement: an empty answer is a failed answer.
        const refunded = !freeRetry && (await refundQuota(auth.user.id, "text"));
        if (refunded) markDone(requestId);
        else markFailed(requestId);
        send({ type: "error", code: "bad_output", refunded });
        return;
      }

      send({
        type: "turn",
        role,
        ...(speaker ? { character_id: speaker.id, speaker_name: speaker.name } : {}),
        text,
      });

      markDone(requestId);
      send({
        type: "done",
        provider: result.provider,
        guardTrimmed: guard.trimmed(),
        quota: { surface: "text", charged: !freeRetry, used: usedAfterCharge },
      });
    } catch (error) {
      const aborted = request.signal.aborted;
      if (aborted) {
        markDone(requestId);
        send({
          type: "done",
          provider: "partial",
          quota: { surface: "text", charged: !freeRetry, used: usedAfterCharge },
        });
        return;
      }

      const category = error instanceof ProviderError ? error.category : "server";
      const detail = redactSecrets(error instanceof Error ? error.message : String(error));

      // Logged without a key: status, category and the provider's own words.
      console.warn(
        `[origin] roleplay ${role} failed (${category}): ${detail.slice(0, 200)}`,
      );

      if (streamed > 0) {
        // The user already has real tokens; keep them and stop honestly.
        markDone(requestId);
        send({
          type: "done",
          provider: "partial",
          quota: { surface: "text", charged: !freeRetry, used: usedAfterCharge },
        });
        return;
      }

      const refunded = !freeRetry && (await refundQuota(auth.user.id, "text"));
      if (refunded) markDone(requestId);
      else markFailed(requestId);
      send({ type: "error", code: category, refunded });
    }
  });
}

/** Removes the character name the model sometimes prefixes to its own line. */
function stripSpeakerPrefix(text: string, name: string): string {
  const escaped = name.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
  return text.replace(new RegExp(`^\\s*${escaped}\\s*[:：]\\s*`), "").trim();
}

/**
 * Deterministic enforcement of the roleplay rule. While a line is shorter than
 * the longest protagonist name we cannot know whether it is attributed to the
 * protagonist, so we hold it; the moment the prefix cannot be a protagonist the
 * line streams normally. If it is, the whole line is dropped.
 */
function createProtagonistGuard(names: string[], emit: (text: string) => void) {
  const clean = names.map((name) => name.trim()).filter(Boolean);
  const maxName = clean.reduce((max, name) => Math.max(max, name.length), 0);
  let line = "";
  let safe = line.length > 0;
  let trimmed = 0;

  const looksLikeProtagonist = (candidate: string) =>
    clean.some((name) => {
      const head = candidate.trimStart();
      if (!head.startsWith(name)) return false;
      const rest = head.slice(name.length);
      return rest.length === 0 || /^[\s:：]/.test(rest);
    });

  const ownsLine = (candidate: string) =>
    clean.some((name) => new RegExp(`^\\s*${escape(name)}\\s*[:：]`).test(candidate));

  function reset() {
    line = "";
    safe = false;
  }

  return {
    push(delta: string) {
      for (const char of delta) {
        if (char === "\n") {
          if (line.trim()) emit(line);
          emit("\n");
          reset();
          continue;
        }
        line += char;
        if (safe) {
          emit(line);
          line = "";
          continue;
        }
        if (ownsLine(line)) {
          trimmed += 1;
          reset();
          continue;
        }
        if (looksLikeProtagonist(line)) continue; // still ambiguous: hold
        if (line.length > maxName + 2) {
          safe = true;
          emit(line);
          line = "";
        }
      }
    },
    flush() {
      if (line.trim() && !ownsLine(line)) emit(line);
      else if (line && ownsLine(line)) trimmed += 1;
      reset();
    },
    trimmed: () => trimmed,
  };
}

function escape(value: string) {
  return value.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
}
