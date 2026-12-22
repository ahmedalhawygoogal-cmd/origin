"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import {
  advanceDiscussionStep,
  createGame,
  finishLastWords,
  getNightTargetsFor,
  getValidNightTargets,
  getValidVoteTargets,
  getVoteTargetsFor,
  isHumanDiscussionTurn,
  resolveNight,
  resolveVotes,
  startDiscussionPhase,
  submitHumanSpeech,
} from "@/lib/mafia/engine";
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

interface AutoPlanActions {
  resolveNight: () => void;
  startDiscussion: () => void;
  advanceDiscussion: () => void;
  resolveVotes: () => void;
  finishLastWords: () => void;
}

interface AutoPlan {
  key: string;
  text: string;
  speakerId?: string;
  next: (() => void) | null;
  autoControlled: boolean;
  statusText: string;
}

/**
 * Decides the current narration line and the next automatic transition.
 * Human turns always return `next: null`, so auto-play stops and waits.
 */
function buildAutoPlan(
  state: MafiaGameState,
  actions: AutoPlanActions,
): AutoPlan {
  const baseKey = `${state.phase}:${state.round}:${state.events.length}:${state.discussionCursor}:${state.humanSpokeThisRound ? 1 : 0}:${state.winner ?? ""}`;
  const card = getCenterCardContent(state);
  const human = state.players.find((p) => p.isHuman) ?? null;
  const humanAlive = Boolean(human?.alive);

  if (state.phase === "game_over") {
    return {
      key: `${baseKey}:over`,
      text: card.text,
      speakerId: card.speakerId,
      next: null,
      autoControlled: false,
      statusText: "",
    };
  }

  if (state.phase === "night") {
    const targets =
      state.mode === "play" && humanAlive ? getValidNightTargets(state) : [];
    const humanHasAction = targets.length > 0;
    return {
      key: `${baseKey}:night:${humanHasAction ? "human" : "auto"}`,
      text: card.text,
      speakerId: card.speakerId,
      next: humanHasAction ? null : actions.resolveNight,
      autoControlled: !humanHasAction,
      statusText: humanHasAction ? "" : "الراوي يروي الليل…",
    };
  }

  if (state.phase === "morning") {
    return {
      key: `${baseKey}:morning`,
      text: card.text,
      speakerId: card.speakerId,
      next: actions.startDiscussion,
      autoControlled: true,
      statusText: "الراوي يروي الصباح…",
    };
  }

  if (state.phase === "discussion") {
    // Clockwise order is driven by the engine queue. Play stops only when the
    // next queued speaker is the alive human.
    const humanTurn = isHumanDiscussionTurn(state);
    const speaker = card.speakerId
      ? state.players.find((p) => p.id === card.speakerId) ?? null
      : null;
    const speakerVerb =
      card.speakerId && getCharacterVisual(card.speakerId).persona === "female"
        ? "تتحدث"
        : "يتحدث";
    return {
      key: `${baseKey}:discussion:${humanTurn ? "human" : "auto"}${card.isThinking ? ":thinking" : ""}`,
      text: card.text,
      speakerId: card.speakerId,
      next: humanTurn ? null : actions.advanceDiscussion,
      autoControlled: !humanTurn,
      statusText: humanTurn
        ? ""
        : card.isThinking
          ? card.speakerId && getCharacterVisual(card.speakerId).persona === "female"
            ? `تفكر ${card.label}…`
            : `يفكر ${card.label}…`
          : card.isSpeech
            ? speaker?.isHuman
              ? "تتحدث الآن…"
              : `${speakerVerb} ${card.label}…`
            : "الراوي يبدأ النقاش…",
    };
  }

  if (state.phase === "voting") {
    const targets =
      state.mode === "play" && humanAlive ? getValidVoteTargets(state) : [];
    const humanCanVote = targets.length > 0;
    return {
      key: `${baseKey}:voting:${humanCanVote ? "human" : "auto"}`,
      text: card.text,
      speakerId: card.speakerId,
      next: humanCanVote ? null : actions.resolveVotes,
      autoControlled: !humanCanVote,
      statusText: humanCanVote ? "" : "اللاعبون يجمعون الأصوات…",
    };
  }

  // last_words
  return {
    key: `${baseKey}:last-words`,
    text: card.text,
    speakerId: card.speakerId,
    next: actions.finishLastWords,
    autoControlled: true,
    statusText: card.isSpeech ? `الكلمة الأخيرة: ${card.label}` : "الكلمة الأخيرة…",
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

  const applyResolveNight = useCallback(() => {
    setMatch((prev) =>
      prev ? resolveNight(prev, prev.selectedTargetId) : prev,
    );
  }, []);
  const applyStartDiscussion = useCallback(() => {
    setMatch((prev) => (prev ? startDiscussionPhase(prev) : prev));
  }, []);
  const applyAdvanceDiscussion = useCallback(() => {
    setMatch((prev) => (prev ? advanceDiscussionStep(prev) : prev));
  }, []);
  const applyResolveVotes = useCallback(() => {
    setMatch((prev) => (prev ? resolveVotes(prev, prev.selectedTargetId) : prev));
  }, []);
  const applyFinishLastWords = useCallback(() => {
    setMatch((prev) => (prev ? finishLastWords(prev) : prev));
  }, []);

  const stepSignatureRef = useRef<string | null>(null);
  const runTokenRef = useRef(0);
  const pauseTimerRef = useRef<number | null>(null);
  const nextActionRef = useRef<(() => void) | null>(null);
  const voiceNoticeTimerRef = useRef<number | null>(null);

  const clearPauseTimer = useCallback(() => {
    if (pauseTimerRef.current !== null) {
      window.clearTimeout(pauseTimerRef.current);
      pauseTimerRef.current = null;
    }
  }, []);

  // Auto-advance driver: speak the current line, pause for drama, then run the
  // next transition. Human turns produce a plan without `next`, so play waits.
  useEffect(() => {
    const actions: AutoPlanActions = {
      resolveNight: applyResolveNight,
      startDiscussion: applyStartDiscussion,
      advanceDiscussion: applyAdvanceDiscussion,
      resolveVotes: applyResolveVotes,
      finishLastWords: applyFinishLastWords,
    };

    if (!match || autoPaused) {
      stepSignatureRef.current = null;
      nextActionRef.current = null;
      runTokenRef.current += 1;
      clearPauseTimer();
      voice.cancel();
      return;
    }

    const plan = buildAutoPlan(match, actions);
    const signature = `${plan.key}:${muted ? "muted" : "voice"}`;
    if (stepSignatureRef.current === signature) return;

    stepSignatureRef.current = signature;
    const token = runTokenRef.current + 1;
    runTokenRef.current = token;
    clearPauseTimer();
    nextActionRef.current = plan.next;

    void (async () => {
      await voice.speak({
        text: plan.text,
        speakerId: plan.speakerId,
        muted,
      });
      if (runTokenRef.current !== token) return;
      if (!plan.next) {
        nextActionRef.current = null;
        return;
      }
      pauseTimerRef.current = window.setTimeout(() => {
        pauseTimerRef.current = null;
        if (runTokenRef.current !== token) return;
        nextActionRef.current = null;
        plan.next?.();
      }, DRAMATIC_PAUSE_MS);
    })();
  }, [
    match,
    autoPaused,
    muted,
    voice,
    clearPauseTimer,
    applyResolveNight,
    applyStartDiscussion,
    applyAdvanceDiscussion,
    applyResolveVotes,
    applyFinishLastWords,
  ]);

  // Cancel pending speech and timers when leaving the game screen.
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
      voice.cancel();
    };
  }, [voice]);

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
    // Only unlock browser speech when audio is turned on.
    if (!muted) voice.unlock();
    setAutoPaused(false);
    setMatch(createMatch(setupConfig));
  }

  function handlePlayAgain() {
    if (!muted) voice.unlock();
    setAutoPaused(false);
    setMatch(createMatch(setupConfig));
  }

  function handleBackToSetup() {
    voice.cancel();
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
    setMuted(!turningOn);
    if (!turningOn) return;
    // Unlock speech inside this click gesture and explain missing Arabic voices.
    const status = voice.unlock();
    if (status === "ready") return;
    setVoiceNotice(
      status === "unsupported"
        ? "الصوت غير مدعوم في هذا المتصفح"
        : "صوت عربي غير متاح في المتصفح",
    );
    if (voiceNoticeTimerRef.current !== null) {
      window.clearTimeout(voiceNoticeTimerRef.current);
    }
    voiceNoticeTimerRef.current = window.setTimeout(() => {
      voiceNoticeTimerRef.current = null;
      setVoiceNotice(null);
    }, 4000);
  }

  function handleSelectTarget(playerId: string) {
    setMatch((prev) => {
      if (!prev) return prev;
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
    setMatch((prev) => (prev ? resolveNight(prev, prev.selectedTargetId) : prev));
  }

  function handleAdvanceDiscussion() {
    setMatch((prev) => (prev ? advanceDiscussionStep(prev) : prev));
  }

  function handleSendSpeech(text: string) {
    setMatch((prev) => (prev ? submitHumanSpeech(prev, text) : prev));
  }

  function handleConfirmVote() {
    setMatch((prev) => (prev ? resolveVotes(prev, prev.selectedTargetId) : prev));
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

  const actions: AutoPlanActions = {
    resolveNight: applyResolveNight,
    startDiscussion: applyStartDiscussion,
    advanceDiscussion: applyAdvanceDiscussion,
    resolveVotes: applyResolveVotes,
    finishLastWords: applyFinishLastWords,
  };
  const plan = buildAutoPlan(match, actions);

  return (
    <GameBoard
      state={match}
      onSelectTarget={handleSelectTarget}
      onConfirmNight={handleConfirmNight}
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
