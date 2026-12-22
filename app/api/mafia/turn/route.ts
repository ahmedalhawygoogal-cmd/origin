import { z } from "zod";
import { consoleAiEvent } from "@/lib/ai/events";
import { buildTextProvider } from "@/lib/ai/providers";
import { completeText } from "@/lib/ai/router";
import { stripThinking } from "@/lib/ai/sanitize";
import { ProviderError, type TextProvider } from "@/lib/ai/types";
import {
  getMafiaWhisperPartner,
  getNightTargetsFor,
  getVisibleGameContext,
  getVoteTargetsFor,
  type MafiaGameState,
} from "@/lib/mafia/engine";
import {
  buildFallbackVoteReason,
  buildMafiaTurnFallback,
  buildMafiaTurnPrompt,
  parseMafiaTurnOutput,
  type MafiaTurnAction,
  type MafiaTurnResult,
} from "@/lib/mafia/ai";

/**
 * POST /api/mafia/turn — one AI decision for the local Mafia game.
 *
 * Input:  { state, playerId, action, reply? } where action is
 *         "night_choice" | "speak" | "vote" | "last_words" | "mafia_whisper".
 *         `reply` is allowed only for `mafia_whisper` (the human's quick reply).
 * Output: { text } | { targetId } | { targetId, reason } plus { fallback }.
 *
 * Security:
 * - The prompt is built ONLY from getVisibleGameContext(state, playerId);
 *   hidden roles, private clues and other players' secrets never enter it.
 * - Every target is checked against the engine's target picker before return.
 * - Provider errors, keys and raw payloads are never returned to the client.
 * - Any failure, timeout or invalid model answer returns a legal deterministic
 *   fallback with fallback: true so the game never freezes.
 */

export const runtime = "nodejs";
export const dynamic = "force-dynamic";
export const maxDuration = 20;

const TURN_TIMEOUT_MS = 10_500;
const MAX_BODY_BYTES = 1_000_000;

/**
 * Lightest, fastest non-reasoning lanes already configured in Origin:
 * Groq Qwen first, then Gemini Flash-Lite, then NVIDIA, then OpenRouter.
 * Jarvis and heavy reasoning passes stay off so a turn lands quickly.
 */
const MAFIA_PROVIDER_ORDER = [
  "groq_roleplay",
  "groq",
  "gemini_orchestrator",
  "nvidia_spark",
  "nvidia",
  "openrouter",
] as const;

/* -------------------------------------------------------------------------- */
/*                              Payload schema                                */
/* -------------------------------------------------------------------------- */

const roleSchema = z.enum(["mafia", "detective", "doctor", "villager"]);
const actionSchema = z.enum([
  "night_choice",
  "speak",
  "vote",
  "last_words",
  "mafia_whisper",
]);

const configSchema = z
  .object({
    mode: z.enum(["play", "watch"]),
    playerCount: z.number().int(),
    preferredRole: z.string().max(30),
    playerName: z.string().max(80),
    playerDialect: z.string().max(60),
    discussionRounds: z.number().int(),
    languageMode: z.enum(["dialects", "fusha", "english"]),
    revealRoleOnDeath: z.boolean(),
  })
  .passthrough();

const playerSchema = z
  .object({
    id: z.string().min(1).max(80),
    name: z.string().min(1).max(80),
    dialect: z.string().max(60),
    style: z.string().max(60),
    isHuman: z.boolean(),
    role: roleSchema,
    alive: z.boolean(),
    eliminatedRound: z.number().int().min(1).max(1000).optional(),
    eliminatedCause: z.enum(["night", "vote"]).optional(),
    revealedRole: roleSchema.optional(),
  })
  .passthrough();

const eventSchema = z
  .object({
    id: z.string().max(160),
    round: z.number().int().min(1).max(1000),
    phase: z.string().max(30),
    kind: z.string().max(30),
    speakerId: z.string().max(80).optional(),
    speakerName: z.string().max(80).optional(),
    speakerMeta: z.string().max(140).optional(),
    text: z.string().max(4000),
    timestamp: z.number().optional(),
    visibility: z.enum(["public", "private"]),
    ownerId: z.string().max(80).optional(),
  })
  .passthrough();

const clueSchema = z.object({
  targetId: z.string().max(80),
  targetName: z.string().max(80),
  isMafia: z.boolean(),
  round: z.number().int().min(1).max(1000),
});

const voteRecordSchema = z.object({
  round: z.number().int().min(1).max(1000),
  votes: z.record(z.string(), z.string()),
  counts: z.record(z.string(), z.number()),
  eliminatedId: z.string().nullable(),
  tiedIds: z.array(z.string()),
  tie: z.boolean(),
});

const stateSchema = z
  .object({
    config: configSchema,
    mode: z.enum(["play", "watch"]),
    playerCount: z.union([z.literal(6), z.literal(7)]),
    phase: z.enum([
      "setup",
      "night",
      "morning",
      "discussion",
      "voting",
      "last_words",
      "game_over",
    ]),
    round: z.number().int().min(1).max(1000),
    players: z.array(playerSchema).min(1).max(10),
    events: z.array(eventSchema).max(4000),
    discussionQueue: z.array(z.string().max(80)).max(80),
    discussionCursor: z.number().int().min(0).max(1000),
    lastWordsPlayerId: z.string().max(80).nullable(),
    lastProtectedId: z.string().max(80).nullable(),
    detectiveClues: z.record(z.string(), z.array(clueSchema)),
    lastNightSummary: z
      .object({
        targetedId: z.string().nullable(),
        doctorTargetId: z.string().nullable(),
        saved: z.boolean(),
        eliminatedId: z.string().nullable(),
        detectiveTargetId: z.string().nullable(),
        detectiveFoundMafia: z.boolean().nullable(),
      })
      .nullable(),
    voteHistory: z.array(voteRecordSchema).max(200),
  })
  .passthrough()
  .superRefine((state, ctx) => {
    if (state.players.length !== state.playerCount) {
      ctx.addIssue({
        code: "custom",
        message: "player count mismatch",
      });
    }
    const ids = new Set(state.players.map((player) => player.id));
    if (ids.size !== state.players.length) {
      ctx.addIssue({ code: "custom", message: "duplicate player ids" });
    }
  });

const turnRequestSchema = z
  .object({
    state: stateSchema,
    playerId: z.string().min(1).max(80),
    action: actionSchema,
    reply: z.string().max(240).optional(),
  })
  .strict()
  .superRefine((value, ctx) => {
    if (value.action !== "mafia_whisper" && value.reply !== undefined) {
      ctx.addIssue({
        code: "custom",
        message: "reply is only allowed for mafia_whisper",
      });
    }
  });

/* -------------------------------------------------------------------------- */
/*                              Turn validation                               */
/* -------------------------------------------------------------------------- */

interface LegalTurn {
  legalTargetIds: string[];
}

/**
 * Server-side rule check. The requested action must match the current phase,
 * the player's seat and the engine target picker. Returns null when illegal.
 */
function validateTurn(
  state: MafiaGameState,
  playerId: string,
  action: MafiaTurnAction,
): LegalTurn | null {
  const player = state.players.find((candidate) => candidate.id === playerId);
  if (!player) return null;
  // Human decisions are local and instant: the AI route stays AI-only.
  if (player.isHuman) return null;

  // Last words belong to the already-eliminated player of this phase.
  if (action === "last_words") {
    if (state.phase !== "last_words") return null;
    if (state.lastWordsPlayerId !== playerId) return null;
    return { legalTargetIds: [] };
  }

  if (!player.alive) return null;

  if (action === "mafia_whisper") {
    if (state.phase !== "night" || state.mode !== "play") return null;
    if (player.role !== "mafia") return null;
    const humanMafia = state.players.find(
      (candidate) =>
        candidate.isHuman &&
        candidate.alive &&
        candidate.role === "mafia",
    );
    if (!humanMafia) return null;
    const partner = getMafiaWhisperPartner(state, humanMafia.id);
    if (!partner || partner.id !== playerId) return null;
    const legalTargetIds = getNightTargetsFor(state, playerId);
    return legalTargetIds.length > 0 ? { legalTargetIds } : null;
  }

  if (action === "night_choice") {
    if (state.phase !== "night") return null;
    const legalTargetIds = getNightTargetsFor(state, playerId);
    return legalTargetIds.length > 0 ? { legalTargetIds } : null;
  }

  if (action === "speak") {
    if (state.phase !== "discussion") return null;
    if (state.discussionQueue[state.discussionCursor] !== playerId) return null;
    const legalTargetIds = state.players
      .filter((candidate) => candidate.alive && candidate.id !== playerId)
      .map((candidate) => candidate.id);
    return { legalTargetIds };
  }

  if (action === "vote") {
    if (state.phase !== "voting") return null;
    const legalTargetIds = getVoteTargetsFor(state, playerId);
    return legalTargetIds.length > 0 ? { legalTargetIds } : null;
  }

  return null;
}

/* -------------------------------------------------------------------------- */
/*                              Model provider                                */
/* -------------------------------------------------------------------------- */

function buildMafiaProviders(): TextProvider[] {
  const providers: TextProvider[] = [];
  for (const name of MAFIA_PROVIDER_ORDER) {
    const provider = buildTextProvider(name);
    if (provider) providers.push(provider);
  }
  return providers;
}

async function requestModel(
  prompt: ReturnType<typeof buildMafiaTurnPrompt>,
  providers: TextProvider[],
  requestId: string,
  action: MafiaTurnAction,
  signal: AbortSignal,
): Promise<string> {
  if (providers.length === 0) return "";
  const deadline = AbortSignal.timeout(TURN_TIMEOUT_MS);
  const composed = AbortSignal.any([signal, deadline]);
  try {
    const result = await completeText({
      surface: "spark",
      providers,
      request: {
        system: prompt.system,
        messages: [{ role: "user", content: prompt.user }],
        temperature: prompt.temperature,
        maxTokens: prompt.maxTokens,
        json: prompt.json,
      },
      requestId,
      signal: composed,
      log: (event) => consoleAiEvent(event),
    });
    return result.text;
  } catch (error) {
    // Only a category reaches the log; raw provider errors stay server-side.
    const category = error instanceof ProviderError ? error.category : "server";
    console.warn(`[origin] mafia turn ${action} failed (${category})`);
    return "";
  }
}

/* -------------------------------------------------------------------------- */
/*                                 Response                                   */
/* -------------------------------------------------------------------------- */

function jsonResponse(body: unknown, status: number): Response {
  return new Response(JSON.stringify(body), {
    status,
    headers: {
      "Content-Type": "application/json",
      "Cache-Control": "no-store",
    },
  });
}

export async function POST(request: Request): Promise<Response> {
  const declaredLength = Number(request.headers.get("content-length") ?? "0");
  if (Number.isFinite(declaredLength) && declaredLength > MAX_BODY_BYTES) {
    return jsonResponse({ error: "payload_too_large" }, 413);
  }

  let body: unknown;
  try {
    body = await request.json();
  } catch {
    return jsonResponse({ error: "bad_request" }, 400);
  }

  const parsed = turnRequestSchema.safeParse(body);
  if (!parsed.success) return jsonResponse({ error: "bad_request" }, 400);

  const state = parsed.data.state as unknown as MafiaGameState;
  const { playerId, action } = parsed.data;

  const turn = validateTurn(state, playerId, action);
  if (!turn) return jsonResponse({ error: "invalid_action" }, 400);

  // Strictly the viewer's legal context: zero hidden roles in the prompt.
  const context = getVisibleGameContext(state, playerId);
  const prompt = buildMafiaTurnPrompt(
    context,
    action,
    action === "mafia_whisper"
      ? { whisperReply: parsed.data.reply?.trim() || undefined }
      : undefined,
  );

  let raw = "";
  const providers = buildMafiaProviders();
  if (providers.length > 0) {
    raw = await requestModel(
      prompt,
      providers,
      crypto.randomUUID(),
      action,
      request.signal,
    );
  }

  const cleanedRaw = raw ? stripThinking(raw) : "";
  const viewerName = context.players.find(
    (player) => player.id === playerId,
  )?.name;

  let result: MafiaTurnResult | null = cleanedRaw
    ? parseMafiaTurnOutput(action, cleanedRaw, {
        legalTargetIds: turn.legalTargetIds,
        viewerName,
      })
    : null;

  let fallback = false;
  if (!result) {
    result = buildMafiaTurnFallback(context, action, turn.legalTargetIds);
    fallback = true;
  }
  if (!result) return jsonResponse({ error: "invalid_action" }, 400);

  if (action === "night_choice") {
    if (!result.targetId) {
      const repaired = buildMafiaTurnFallback(
        context,
        action,
        turn.legalTargetIds,
      );
      if (!repaired?.targetId) {
        return jsonResponse({ error: "invalid_action" }, 400);
      }
      result = repaired;
      fallback = true;
    }
    return jsonResponse(
      { action, targetId: result.targetId, fallback },
      200,
    );
  }

  if (action === "vote") {
    const repaired =
      result.targetId && turn.legalTargetIds.includes(result.targetId)
        ? result
        : buildMafiaTurnFallback(context, action, turn.legalTargetIds);
    if (!repaired?.targetId) {
      return jsonResponse({ error: "invalid_action" }, 400);
    }
    if (repaired !== result) fallback = true;
    return jsonResponse(
      {
        action,
        targetId: repaired.targetId,
        reason: repaired.reason || buildFallbackVoteReason(context),
        fallback,
      },
      200,
    );
  }

  const text = result.text?.trim();
  if (!text) {
    const repaired = buildMafiaTurnFallback(
      context,
      action,
      turn.legalTargetIds,
    );
    if (!repaired?.text) {
      return jsonResponse({ error: "invalid_action" }, 400);
    }
    return jsonResponse(
      { action, text: repaired.text, fallback: true },
      200,
    );
  }

  return jsonResponse({ action, text, fallback }, 200);
}
