"use client";

import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import {
  createGame,
  finishDiscussion,
  finishLastWords,
  getAiNightActors,
  getAiVoters,
  getMafiaWhisperPartner,
  getMafiaWhisperThread,
  getNightTargetsFor,
  getPendingAiDiscussionSpeaker,
  getValidNightTargets,
  getValidVoteTargets,
  getVisibleGameContext,
  getVoteTargetsFor,
  isHumanDiscussionTurn,
  recordAiDiscussionSpeech,
  recordMafiaWhisper,
  resolveNight,
  resolveVotes,
  skipHumanDiscussionTurn,
  startDiscussionPhase,
  submitAiLastWords,
  submitHumanSpeech,
  type MafiaAiNightChoices,
} from "@/lib/mafia/engine";
import {
  buildMafiaTurnFallback,
  type MafiaTurnAction,
} from "@/lib/mafia/ai";
import {
  DEFAULT_GAME_CONFIG,
  getCastPreview,
} from "@/components/mafia/mock-data";
import { GameBoard, getCenterCardContent } from "@/components/mafia/game-board";
import { getCharacterVisual } from "@/components/mafia/character-avatar";
import { SetupScreen } from "@/components/mafia/setup-screen";
import { useNarratorVoice } from "@/components/mafia/use-narrator-voice";
import type {
  MafiaGameConfig,
  MafiaGameState,
} from "@/components/mafia/types";

const DRAMATIC_PAUSE_MS = 800;
const AI_TURN_TIMEOUT_MS = 12_000;
/** Total budget for one batched night/vote phase; the engine fills the rest. */
const AI_BATCH_BUDGET_MS = 14_000;

interface AutoPlanActions {
  resolveNightAuto: () => void;
  startDiscussion: () => void;
  aiSpeak: (speakerId: string) => void;
  aiWhisper: (speakerId: string) => void;
  finishDiscussion: () => void;
  resolveVotesAuto: () => void;
  aiLastWords: (playerId: string) => void;
  finishLastWords: () => void;
}

const NOOP_AUTO_ACTIONS: AutoPlanActions = {
  resolveNightAuto: () => {},
  startDiscussion: () => {},
  aiSpeak: () => {},
  aiWhisper: () => {},
  finishDiscussion: () => {},
  resolveVotesAuto: () => {},
  aiLastWords: () => {},
  finishLastWords: () => {},
};

interface AutoPlan {
  key: string;
  text: string;
  speakerId?: string;
  eventId?: string;
  isThinking?: boolean;
  next: (() => void) | null;
  autoControlled: boolean;
  statusText: string;
  /** False while the card shows a thinking placeholder or waits for AI text. */
  narrate: boolean;
}

interface MafiaTurnApiResponse {
  text?: string;
  targetId?: string;
  reason?: string;
  fallback?: boolean;
}

function normalizeTurnResponse(data: unknown): MafiaTurnApiResponse | null {
  if (!data || typeof data !== "object") return null;
  const raw = data as Record<string, unknown>;
  const result: MafiaTurnApiResponse = {};
  if (typeof raw.text === "string") result.text = raw.text;
  if (typeof raw.targetId === "string") result.targetId = raw.targetId;
  if (typeof raw.reason === "string") result.reason = raw.reason;
  if (typeof raw.fallback === "boolean") result.fallback = raw.fallback;
  return result;
}

/**
 * One AI turn request. Never throws: a network failure, timeout or bad status
 * returns null so the caller can apply the local deterministic fallback.
 */
async function requestMafiaTurn(
  state: MafiaGameState,
  playerId: string,
  action: MafiaTurnAction,
  signal: AbortSignal,
  timeoutMs = AI_TURN_TIMEOUT_MS,
  whisperReply?: string,
): Promise<MafiaTurnApiResponse | null> {
  try {
    const timeout = AbortSignal.timeout(Math.max(300, timeoutMs));
    const combined = AbortSignal.any([signal, timeout]);
    const payload: Record<string, unknown> = { state, playerId, action };
    if (action === "mafia_whisper" && whisperReply?.trim()) {
      payload.reply = whisperReply.trim();
    }
    const response = await fetch("/api/mafia/turn", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify(payload),
      signal: combined,
    });
    if (!response.ok) return null;
    const data = normalizeTurnResponse(await response.json().catch(() => null));
    if (data?.fallback) {
      // Quiet trace only; gameplay stays immersive.
      console.info(`[mafia] fallback turn used (${action})`);
    }
    return data;
  } catch {
    return null;
  }
}

/**
 * Decides the current narration line and the next automatic transition.
 * Human turns always return `next: null`, so auto-play stops and waits.
 */
function buildAutoPlan(
  state: MafiaGameState,
  actions: AutoPlanActions,
): AutoPlan {
  const baseKey = `${state.phase}:${state.round}:${state.events.length}:${state.discussionCursor}:${state.humanSpokeThisRound ? 1 : 0}:${state.winner ?? ""}:${state.thinkingPlayerId ?? ""}`;
  const card = getCenterCardContent(state);
  const human = state.players.find((p) => p.isHuman) ?? null;
  const humanAlive = Boolean(human?.alive);

  if (state.phase === "game_over") {
    return {
      key: `${baseKey}:over`,
      text: card.text,
      speakerId: card.speakerId,
      eventId: card.eventId,
      next: null,
      autoControlled: false,
      statusText: "",
      narrate: true,
    };
  }

  if (state.phase === "night") {
    const isThinking = Boolean(state.thinkingPlayerId);
    const targets =
      state.mode === "play" && humanAlive && !isThinking
        ? getValidNightTargets(state)
        : [];
    const humanHasAction = targets.length > 0;
    const whisperPartner =
      human &&
      humanAlive &&
      human.role === "mafia" &&
      state.mode === "play"
        ? getMafiaWhisperPartner(state, human.id)
        : null;
    const whisperThread =
      whisperPartner && human
        ? getMafiaWhisperThread(state, human.id)
        : [];
    const needsWhisper = Boolean(
      whisperPartner && !isThinking && whisperThread.length === 0,
    );
    return {
      key: `${baseKey}:night:${
        needsWhisper
          ? "whisper"
          : humanHasAction
            ? "human"
            : isThinking
              ? "thinking"
              : "auto"
      }`,
      text: card.text,
      speakerId: card.speakerId,
      eventId: card.eventId,
      isThinking: card.isThinking,
      next: needsWhisper && whisperPartner
        ? () => actions.aiWhisper(whisperPartner.id)
        : humanHasAction || isThinking
          ? null
          : actions.resolveNightAuto,
      autoControlled: needsWhisper ? true : !humanHasAction,
      statusText: needsWhisper
        ? "شريكك في المافيا يهمس لك…"
        : humanHasAction
          ? ""
          : isThinking
            ? "الليل يمر ببطء…"
            : "الراوي يروي الليل…",
      narrate: !card.isThinking && !needsWhisper,
    };
  }

  if (state.phase === "morning") {
    return {
      key: `${baseKey}:morning`,
      text: card.text,
      speakerId: card.speakerId,
      eventId: card.eventId,
      next: actions.startDiscussion,
      autoControlled: true,
      statusText: "الراوي يروي الصباح…",
      narrate: true,
    };
  }

  if (state.phase === "discussion") {
    const isThinking = Boolean(state.thinkingPlayerId);
    const humanTurn = isHumanDiscussionTurn(state);
    const aiSpeaker = isThinking ? null : getPendingAiDiscussionSpeaker(state);
    const speaker = card.speakerId
      ? state.players.find((p) => p.id === card.speakerId) ?? null
      : null;
    const speakerVerb =
      card.speakerId && getCharacterVisual(card.speakerId).persona === "female"
        ? "تتحدث"
        : "يتحدث";
    const stage = humanTurn
      ? "human"
      : isThinking
        ? "thinking"
        : aiSpeaker
          ? `ai:${aiSpeaker.id}`
          : "end";
    return {
      key: `${baseKey}:discussion:${stage}`,
      text: card.text,
      speakerId: card.speakerId,
      eventId: card.eventId,
      isThinking: card.isThinking,
      next:
        humanTurn || isThinking
          ? null
          : aiSpeaker
            ? () => actions.aiSpeak(aiSpeaker.id)
            : actions.finishDiscussion,
      autoControlled: !humanTurn,
      statusText: humanTurn
        ? ""
        : card.isThinking
          ? card.speakerId &&
            getCharacterVisual(card.speakerId).persona === "female"
            ? `تفكر ${card.label}…`
            : `يفكر ${card.label}…`
          : aiSpeaker && card.isSpeech
            ? speaker?.isHuman
              ? "تتحدث الآن…"
              : `${speakerVerb} ${card.label}…`
            : "الراوي يدير النقاش…",
      narrate: !card.isThinking,
    };
  }

  if (state.phase === "voting") {
    const isThinking = Boolean(state.thinkingPlayerId);
    const targets =
      state.mode === "play" && humanAlive && !isThinking
        ? getValidVoteTargets(state)
        : [];
    const humanCanVote = targets.length > 0;
    return {
      key: `${baseKey}:voting:${humanCanVote ? "human" : isThinking ? "thinking" : "auto"}`,
      text: card.text,
      speakerId: card.speakerId,
      eventId: card.eventId,
      isThinking: card.isThinking,
      next: humanCanVote || isThinking ? null : actions.resolveVotesAuto,
      autoControlled: !humanCanVote,
      statusText: humanCanVote
        ? ""
        : isThinking
          ? "اللاعبون يحسمون أصواتهم…"
          : "اللاعبون يجمعون الأصوات…",
      narrate: !card.isThinking,
    };
  }

  // last_words
  const departed = state.lastWordsPlayerId
    ? state.players.find((p) => p.id === state.lastWordsPlayerId) ?? null
    : null;
  const isThinking = Boolean(state.thinkingPlayerId);
  const submitted = departed
    ? state.events.some(
        (event) =>
          event.kind === "last_words" &&
          event.round === state.round &&
          event.speakerId === departed.id,
      )
    : false;
  const humanDeparted = Boolean(
    departed && departed.isHuman && state.mode === "play",
  );
  const needsAi = Boolean(
    departed && !submitted && !humanDeparted && !isThinking,
  );
  const stage = !departed
    ? "none"
    : submitted
      ? "submitted"
      : isThinking
        ? "thinking"
        : humanDeparted
          ? "human"
          : "ai";
  return {
    key: `${baseKey}:last-words:${departed?.id ?? "none"}:${stage}`,
    text: card.text,
    speakerId: card.speakerId,
    eventId: card.eventId,
    isThinking: card.isThinking,
    next: isThinking
      ? null
      : needsAi && departed
        ? () => actions.aiLastWords(departed.id)
        : actions.finishLastWords,
    autoControlled: true,
    statusText: card.isThinking
      ? `الكلمة الأخيرة: ${card.label}`
      : "الكلمة الأخيرة…",
    narrate: !isThinking && !needsAi,
  };
}

export function MafiaGame() {
  const [setupConfig, setSetupConfig] =
    useState<MafiaGameConfig>(DEFAULT_GAME_CONFIG);
  const [match, setMatch] = useState<MafiaGameState | null>(null);
  const [muted, setMuted] = useState(true);
  const [autoPaused, setAutoPaused] = useState(false);
  const [voiceNotice, setVoiceNotice] = useState<string | null>(null);

  const voice = useNarratorVoice();
  const voiceCancel = voice.cancel;

  // Keep the html/body background dark on /mafia so no cream band shows below
  // the footer or flashes during overscroll. Restored when leaving the route.
  useEffect(() => {
    const html = document.documentElement;
    const body = document.body;
    const previousHtmlBg = html.style.backgroundColor;
    const previousBodyBg = body.style.backgroundColor;
    const previousScheme = html.style.colorScheme;
    html.style.backgroundColor = "#070B12";
    body.style.backgroundColor = "#070B12";
    html.style.colorScheme = "dark";
    return () => {
      html.style.backgroundColor = previousHtmlBg;
      body.style.backgroundColor = previousBodyBg;
      html.style.colorScheme = previousScheme;
    };
  }, []);

  const applyStartDiscussion = useCallback(() => {
    setMatch((prev) => (prev ? startDiscussionPhase(prev) : prev));
  }, []);
  const applyFinishDiscussion = useCallback(() => {
    setMatch((prev) => (prev ? finishDiscussion(prev) : prev));
  }, []);
  const applyFinishLastWords = useCallback(() => {
    setMatch((prev) => (prev ? finishLastWords(prev) : prev));
  }, []);

  const matchRef = useRef<MafiaGameState | null>(match);
  const gameEpochRef = useRef(0);
  const aiAbortRef = useRef<AbortController | null>(null);
  const aiBusyRef = useRef(false);

  useEffect(() => {
    matchRef.current = match;
  }, [match]);

  const setThinking = useCallback((playerId: string | null) => {
    setMatch((prev) => {
      if (!prev || prev.thinkingPlayerId === playerId) return prev;
      return { ...prev, thinkingPlayerId: playerId };
    });
  }, []);

  const abortAiWork = useCallback(() => {
    aiAbortRef.current?.abort();
    aiAbortRef.current = null;
    aiBusyRef.current = false;
  }, []);

  const beginAiWork = useCallback(() => {
    abortAiWork();
    const controller = new AbortController();
    aiAbortRef.current = controller;
    aiBusyRef.current = true;
    return controller;
  }, [abortAiWork]);

  const endAiWork = useCallback((controller: AbortController) => {
    if (aiAbortRef.current === controller) {
      aiAbortRef.current = null;
      aiBusyRef.current = false;
    }
  }, []);

  /* ---------------------------------------------------------------------- */
  /*                            AI turn drivers                             */
  /* ---------------------------------------------------------------------- */

  const applyAiNight = useCallback(
    async (humanTargetId: string | null) => {
      const snapshot = matchRef.current;
      if (
        !snapshot ||
        snapshot.phase !== "night" ||
        aiBusyRef.current
      ) {
        return;
      }
      const epoch = gameEpochRef.current;
      const controller = beginAiWork();
      const choices: MafiaAiNightChoices = {};
      const startedAt = Date.now();
      try {
        const actors = getAiNightActors(snapshot);
        for (const actor of actors) {
          if (controller.signal.aborted || epoch !== gameEpochRef.current) {
            return;
          }
          const remaining =
            AI_BATCH_BUDGET_MS - (Date.now() - startedAt);
          if (remaining < 400) break;
          setThinking(actor.playerId);
          const response = await requestMafiaTurn(
            snapshot,
            actor.playerId,
            "night_choice",
            controller.signal,
            Math.min(AI_TURN_TIMEOUT_MS, remaining),
          );
          if (controller.signal.aborted || epoch !== gameEpochRef.current) {
            return;
          }
          if (response?.targetId) {
            if (actor.role === "mafia") {
              choices.mafiaTargetId = response.targetId;
            } else if (actor.role === "doctor") {
              choices.doctorTargetId = response.targetId;
            } else {
              choices.detectiveTargetId = response.targetId;
            }
          }
        }
      } finally {
        endAiWork(controller);
      }
      if (controller.signal.aborted || epoch !== gameEpochRef.current) {
        return;
      }
      setMatch((prev) => {
        if (
          !prev ||
          prev.phase !== "night" ||
          prev.round !== snapshot.round
        ) {
          return prev;
        }
        return resolveNight(prev, humanTargetId, Math.random, choices);
      });
    },
    [beginAiWork, endAiWork, setThinking],
  );

  const applyAiWhisper = useCallback(
    async (speakerId: string) => {
      const snapshot = matchRef.current;
      if (
        !snapshot ||
        snapshot.phase !== "night" ||
        snapshot.mode !== "play" ||
        aiBusyRef.current
      ) {
        return;
      }
      const human = snapshot.players.find((p) => p.isHuman);
      if (!human || !human.alive || human.role !== "mafia") return;
      const partner = getMafiaWhisperPartner(snapshot, human.id);
      if (!partner || partner.id !== speakerId) return;
      if (getMafiaWhisperThread(snapshot, human.id).length > 0) return;
      const epoch = gameEpochRef.current;
      const controller = beginAiWork();
      setThinking(speakerId);
      let response: MafiaTurnApiResponse | null = null;
      try {
        response = await requestMafiaTurn(
          snapshot,
          speakerId,
          "mafia_whisper",
          controller.signal,
        );
      } finally {
        endAiWork(controller);
      }
      if (controller.signal.aborted || epoch !== gameEpochRef.current) {
        return;
      }
      const text =
        typeof response?.text === "string" ? response.text.trim() : "";
      setMatch((prev) => {
        if (
          !prev ||
          prev.phase !== "night" ||
          prev.round !== snapshot.round
        ) {
          return prev;
        }
        const line =
          text ||
          buildMafiaTurnFallback(
            getVisibleGameContext(snapshot, speakerId),
            "mafia_whisper",
            getNightTargetsFor(snapshot, speakerId),
          )?.text ||
          "";
        const next = line
          ? recordMafiaWhisper(prev, {
              ownerId: human.id,
              speakerId,
              text: line,
            })
          : prev;
        if (next === prev) {
          return prev.thinkingPlayerId
            ? { ...prev, thinkingPlayerId: null }
            : prev;
        }
        return next;
      });
    },
    [beginAiWork, endAiWork, setThinking],
  );

  const applyMafiaWhisperReply = useCallback(
    async (text: string) => {
      const snapshot = matchRef.current;
      const trimmed = text.trim().slice(0, 240);
      if (
        !snapshot ||
        snapshot.phase !== "night" ||
        snapshot.mode !== "play" ||
        aiBusyRef.current ||
        !trimmed
      ) {
        return;
      }
      const human = snapshot.players.find((p) => p.isHuman);
      if (!human || !human.alive || human.role !== "mafia") return;
      const partner = getMafiaWhisperPartner(snapshot, human.id);
      if (!partner) return;
      const thread = getMafiaWhisperThread(snapshot, human.id);
      if (
        thread.length === 0 ||
        thread.some((event) => event.speakerId === human.id)
      ) {
        return;
      }
      // Show the human's quick reply at once, then fetch the partner answer.
      setMatch((prev) =>
        prev && prev.phase === "night" && prev.round === snapshot.round
          ? recordMafiaWhisper(prev, {
              ownerId: human.id,
              speakerId: human.id,
              text: trimmed,
            })
          : prev,
      );
      const epoch = gameEpochRef.current;
      const controller = beginAiWork();
      setThinking(partner.id);
      let response: MafiaTurnApiResponse | null = null;
      try {
        response = await requestMafiaTurn(
          snapshot,
          partner.id,
          "mafia_whisper",
          controller.signal,
          AI_TURN_TIMEOUT_MS,
          trimmed,
        );
      } finally {
        endAiWork(controller);
      }
      if (controller.signal.aborted || epoch !== gameEpochRef.current) {
        return;
      }
      const replyText =
        typeof response?.text === "string" ? response.text.trim() : "";
      setMatch((prev) => {
        if (
          !prev ||
          prev.phase !== "night" ||
          prev.round !== snapshot.round
        ) {
          return prev;
        }
        const line =
          replyText ||
          buildMafiaTurnFallback(
            getVisibleGameContext(snapshot, partner.id),
            "mafia_whisper",
            getNightTargetsFor(snapshot, partner.id),
          )?.text ||
          "";
        const next = line
          ? recordMafiaWhisper(prev, {
              ownerId: human.id,
              speakerId: partner.id,
              text: line,
            })
          : prev;
        if (next === prev) {
          return prev.thinkingPlayerId
            ? { ...prev, thinkingPlayerId: null }
            : prev;
        }
        return next;
      });
    },
    [beginAiWork, endAiWork, setThinking],
  );

  const applyAiVotes = useCallback(
    async (humanVoteId: string | null) => {
      const snapshot = matchRef.current;
      if (
        !snapshot ||
        snapshot.phase !== "voting" ||
        aiBusyRef.current
      ) {
        return;
      }
      const epoch = gameEpochRef.current;
      const controller = beginAiWork();
      const votes: Record<string, string> = {};
      const startedAt = Date.now();
      try {
        const voters = getAiVoters(snapshot);
        for (const voterId of voters) {
          if (controller.signal.aborted || epoch !== gameEpochRef.current) {
            return;
          }
          const remaining =
            AI_BATCH_BUDGET_MS - (Date.now() - startedAt);
          if (remaining < 400) break;
          setThinking(voterId);
          const response = await requestMafiaTurn(
            snapshot,
            voterId,
            "vote",
            controller.signal,
            Math.min(AI_TURN_TIMEOUT_MS, remaining),
          );
          if (controller.signal.aborted || epoch !== gameEpochRef.current) {
            return;
          }
          if (response?.targetId) {
            votes[voterId] = response.targetId;
          }
        }
      } finally {
        endAiWork(controller);
      }
      if (controller.signal.aborted || epoch !== gameEpochRef.current) {
        return;
      }
      setMatch((prev) => {
        if (
          !prev ||
          prev.phase !== "voting" ||
          prev.round !== snapshot.round
        ) {
          return prev;
        }
        return resolveVotes(prev, humanVoteId, Math.random, votes);
      });
    },
    [beginAiWork, endAiWork, setThinking],
  );

  const applyAiSpeak = useCallback(
    async (speakerId: string) => {
      const snapshot = matchRef.current;
      if (
        !snapshot ||
        snapshot.phase !== "discussion" ||
        aiBusyRef.current
      ) {
        return;
      }
      const pending = getPendingAiDiscussionSpeaker(snapshot);
      if (!pending || pending.id !== speakerId) return;
      const epoch = gameEpochRef.current;
      const controller = beginAiWork();
      setThinking(speakerId);
      let response: MafiaTurnApiResponse | null = null;
      try {
        response = await requestMafiaTurn(
          snapshot,
          speakerId,
          "speak",
          controller.signal,
        );
      } finally {
        endAiWork(controller);
      }
      if (controller.signal.aborted || epoch !== gameEpochRef.current) {
        return;
      }
      const text =
        typeof response?.text === "string" ? response.text.trim() : "";
      setMatch((prev) => {
        if (!prev || prev.phase !== "discussion") return prev;
        const line =
          text ||
          buildMafiaTurnFallback(
            getVisibleGameContext(prev, speakerId),
            "speak",
            [],
          )?.text ||
          "";
        const next = line
          ? recordAiDiscussionSpeech(prev, speakerId, line)
          : prev;
        if (next === prev) {
          return prev.thinkingPlayerId
            ? { ...prev, thinkingPlayerId: null }
            : prev;
        }
        return next;
      });
    },
    [beginAiWork, endAiWork, setThinking],
  );

  const applyAiLastWords = useCallback(
    async (playerId: string) => {
      const snapshot = matchRef.current;
      if (
        !snapshot ||
        snapshot.phase !== "last_words" ||
        snapshot.lastWordsPlayerId !== playerId ||
        aiBusyRef.current
      ) {
        return;
      }
      const departed = snapshot.players.find((p) => p.id === playerId);
      if (!departed || (departed.isHuman && snapshot.mode === "play")) return;
      const epoch = gameEpochRef.current;
      const controller = beginAiWork();
      setThinking(playerId);
      let response: MafiaTurnApiResponse | null = null;
      try {
        response = await requestMafiaTurn(
          snapshot,
          playerId,
          "last_words",
          controller.signal,
        );
      } finally {
        endAiWork(controller);
      }
      if (controller.signal.aborted || epoch !== gameEpochRef.current) {
        return;
      }
      const text =
        typeof response?.text === "string" ? response.text.trim() : "";
      setMatch((prev) => {
        if (
          !prev ||
          prev.phase !== "last_words" ||
          prev.lastWordsPlayerId !== playerId
        ) {
          return prev;
        }
        const line =
          text ||
          buildMafiaTurnFallback(
            getVisibleGameContext(prev, playerId),
            "last_words",
            [],
          )?.text ||
          "";
        const next = line
          ? submitAiLastWords(prev, playerId, line)
          : prev;
        if (next === prev) {
          return prev.thinkingPlayerId
            ? { ...prev, thinkingPlayerId: null }
            : prev;
        }
        return next;
      });
    },
    [beginAiWork, endAiWork, setThinking],
  );

  const autoActions = useMemo<AutoPlanActions>(
    () => ({
      resolveNightAuto: () => {
        void applyAiNight(null);
      },
      startDiscussion: applyStartDiscussion,
      aiSpeak: (speakerId: string) => {
        void applyAiSpeak(speakerId);
      },
      aiWhisper: (speakerId: string) => {
        void applyAiWhisper(speakerId);
      },
      finishDiscussion: applyFinishDiscussion,
      resolveVotesAuto: () => {
        void applyAiVotes(null);
      },
      aiLastWords: (playerId: string) => {
        void applyAiLastWords(playerId);
      },
      finishLastWords: applyFinishLastWords,
    }),
    [
      applyAiNight,
      applyAiWhisper,
      applyAiVotes,
      applyAiSpeak,
      applyAiLastWords,
      applyStartDiscussion,
      applyFinishDiscussion,
      applyFinishLastWords,
    ],
  );

  const stepSignatureRef = useRef<string | null>(null);
  const runTokenRef = useRef(0);
  const pauseTimerRef = useRef<number | null>(null);
  const nextActionRef = useRef<(() => void) | null>(null);
  const lastNarratedRef = useRef<string | null>(null);
  const voiceNoticeTimerRef = useRef<number | null>(null);
  const voiceCueShownRef = useRef(false);

  const clearPauseTimer = useCallback(() => {
    if (pauseTimerRef.current !== null) {
      window.clearTimeout(pauseTimerRef.current);
      pauseTimerRef.current = null;
    }
  }, []);

  const resetGameRuntime = useCallback(() => {
    gameEpochRef.current += 1;
    abortAiWork();
    lastNarratedRef.current = null;
    stepSignatureRef.current = null;
    runTokenRef.current += 1;
    clearPauseTimer();
    nextActionRef.current = null;
    voice.cancel();
  }, [abortAiWork, clearPauseTimer, voice]);

  // Auto-advance driver: speak the current line, pause for drama, then run the
  // next transition. AI turns fetch their line/choice first; human turns always
  // produce a plan without `next`, so play waits.
  useEffect(() => {
    if (!match || autoPaused) {
      stepSignatureRef.current = null;
      nextActionRef.current = null;
      runTokenRef.current += 1;
      clearPauseTimer();
      voice.cancel();
      return;
    }

    const plan = buildAutoPlan(match, autoActions);
    const signature = `${plan.key}:${muted ? "muted" : "voice"}`;
    if (stepSignatureRef.current === signature) return;

    stepSignatureRef.current = signature;
    const token = runTokenRef.current + 1;
    runTokenRef.current = token;
    clearPauseTimer();
    nextActionRef.current = plan.next;

    void (async () => {
      let alreadyNarrated = false;
      if (plan.narrate) {
        alreadyNarrated = Boolean(
          plan.eventId && lastNarratedRef.current === plan.eventId,
        );
        if (!alreadyNarrated) {
          await voice.speak({
            text: plan.text,
            speakerId: plan.speakerId,
            muted,
          });
          if (runTokenRef.current !== token) return;
          if (plan.eventId) lastNarratedRef.current = plan.eventId;
        }
      }
      if (runTokenRef.current !== token) return;
      if (!plan.next) {
        nextActionRef.current = null;
        return;
      }
      const delay = plan.narrate
        ? alreadyNarrated
          ? 120
          : DRAMATIC_PAUSE_MS
        : 60;
      pauseTimerRef.current = window.setTimeout(() => {
        pauseTimerRef.current = null;
        if (runTokenRef.current !== token) return;
        nextActionRef.current = null;
        plan.next?.();
      }, delay);
    })();
  }, [match, autoPaused, muted, voice, clearPauseTimer, autoActions]);

  // Abort any in-flight AI request when the component unmounts.
  useEffect(() => {
    return () => {
      gameEpochRef.current += 1;
      aiAbortRef.current?.abort();
      aiAbortRef.current = null;
      aiBusyRef.current = false;
    };
  }, []);

  // Allow one quiet unavailable cue again only after server TTS recovers.
  useEffect(() => {
    if (voice.voiceStatus === "ready") voiceCueShownRef.current = false;
  }, [voice.voiceStatus]);

  // Cancel pending speech and timers when leaving the game screen. Depend on
  // the stable cancel callback so voiceStatus updates never stop playback.
  useEffect(() => {
    return () => {
      runTokenRef.current += 1;
      if (pauseTimerRef.current !== null) {
        window.clearTimeout(pauseTimerRef.current);
        pauseTimerRef.current = null;
      }
      if (voiceNoticeTimerRef.current !== null) {
        window.clearTimeout(voiceNoticeTimerRef.current);
        voiceNoticeTimerRef.current = null;
      }
      voiceCancel();
    };
  }, [voiceCancel]);

  function handleConfigChange(patch: Partial<MafiaGameConfig>) {
    setSetupConfig((prev) => ({ ...prev, ...patch }));
  }

  function createMatch(config: MafiaGameConfig): MafiaGameState {
    const cast = getCastPreview(config.mode, config.playerCount, {
      playerName: config.playerName,
      playerDialect: config.playerDialect,
    });
    return createGame(config, cast);
  }

  function handleStart() {
    // Unlock the shared audio element inside this click gesture when unmuted.
    if (!muted) voice.unlock();
    resetGameRuntime();
    setAutoPaused(false);
    setMatch(createMatch(setupConfig));
  }

  function handlePlayAgain() {
    if (!muted) voice.unlock();
    resetGameRuntime();
    setAutoPaused(false);
    setMatch(createMatch(setupConfig));
  }

  function handleBackToSetup() {
    resetGameRuntime();
    setMatch(null);
  }

  function handleSkipAuto() {
    const next = nextActionRef.current;
    if (!next) return;
    nextActionRef.current = null;
    runTokenRef.current += 1;
    clearPauseTimer();
    voice.cancel();
    next();
  }

  function handleToggleMuted() {
    const turningOn = muted;
    // Invalidate the current auto step so a canceled line cannot advance twice.
    runTokenRef.current += 1;
    setMuted(!turningOn);
    if (!turningOn) {
      voice.cancel();
      return;
    }
    // Unlock the audio element inside this click gesture.
    const status = voice.unlock();
    if (status !== "unavailable" || voiceCueShownRef.current) return;
    // Only an explicit speaker tap while TTS is unavailable shows one quiet cue.
    voiceCueShownRef.current = true;
    setVoiceNotice("الصوت غير متاح الآن — يكمل النص بهدوء");
    if (voiceNoticeTimerRef.current !== null) {
      window.clearTimeout(voiceNoticeTimerRef.current);
    }
    voiceNoticeTimerRef.current = window.setTimeout(() => {
      voiceNoticeTimerRef.current = null;
      setVoiceNotice(null);
    }, 3500);
  }

  function handleSelectTarget(playerId: string) {
    setMatch((prev) => {
      if (!prev || prev.thinkingPlayerId) return prev;
      const human = prev.players.find((p) => p.isHuman);
      if (!human) return prev;
      // Validate against the engine so illegal picks (dead seats, mafia
      // teammates, self-votes, or a doctor repeat save) cannot be selected.
      const allowed =
        prev.phase === "night"
          ? getNightTargetsFor(prev, human.id)
          : prev.phase === "voting"
            ? getVoteTargetsFor(prev, human.id)
            : [];
      if (!allowed.includes(playerId)) return prev;
      return {
        ...prev,
        selectedTargetId: prev.selectedTargetId === playerId ? null : playerId,
      };
    });
  }

  function handleConfirmNight() {
    const snapshot = matchRef.current;
    if (!snapshot || snapshot.phase !== "night") return;
    const targetId = snapshot.selectedTargetId;
    if (!targetId) return;
    void applyAiNight(targetId);
  }

  function handleSendWhisperReply(text: string) {
    void applyMafiaWhisperReply(text);
  }

  function handleAdvanceDiscussion() {
    // Human "skip": move past the human seat, then auto-play calls the next AI.
    setMatch((prev) => (prev ? skipHumanDiscussionTurn(prev) : prev));
  }

  function handleSendSpeech(text: string) {
    setMatch((prev) => (prev ? submitHumanSpeech(prev, text) : prev));
  }

  function handleConfirmVote() {
    const snapshot = matchRef.current;
    if (!snapshot || snapshot.phase !== "voting") return;
    const targetId = snapshot.selectedTargetId;
    if (!targetId) return;
    void applyAiVotes(targetId);
  }

  if (!match) {
    return (
      <SetupScreen
        config={setupConfig}
        onConfigChange={handleConfigChange}
        onStart={handleStart}
      />
    );
  }

  const plan = buildAutoPlan(match, NOOP_AUTO_ACTIONS);

  return (
    <GameBoard
      state={match}
      onSelectTarget={handleSelectTarget}
      onConfirmNight={handleConfirmNight}
      onSendWhisperReply={handleSendWhisperReply}
      onAdvanceDiscussion={handleAdvanceDiscussion}
      onSendSpeech={handleSendSpeech}
      onConfirmVote={handleConfirmVote}
      onPlayAgain={handlePlayAgain}
      onBackToSetup={handleBackToSetup}
      muted={muted}
      onToggleMuted={handleToggleMuted}
      voiceStatus={voice.voiceStatus}
      voiceNotice={voiceNotice}
      autoPaused={autoPaused}
      onToggleAutoPaused={() => setAutoPaused((prev) => !prev)}
      autoControlled={plan.autoControlled}
      autoStatusText={plan.statusText}
      showSkip={Boolean(plan.next) && !autoPaused}
      onSkipAuto={handleSkipAuto}
    />
  );
}
