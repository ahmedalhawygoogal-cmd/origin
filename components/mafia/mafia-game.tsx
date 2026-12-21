"use client";

import { useState } from "react";
import {
  advanceDiscussionStep,
  createMatch,
  finishLastWords,
  resolveNight,
  resolveVotes,
  startDiscussionPhase,
  submitHumanSpeech,
} from "@/components/mafia/mock-data";
import { GameBoard } from "@/components/mafia/game-board";
import { SetupScreen } from "@/components/mafia/setup-screen";
import type {
  MafiaGameState,
  MafiaMode,
  MafiaPlayerCount,
} from "@/components/mafia/types";

export function MafiaGame() {
  const [setupMode, setSetupMode] = useState<MafiaMode>("play");
  const [setupCount, setSetupCount] = useState<MafiaPlayerCount>(6);
  const [match, setMatch] = useState<MafiaGameState | null>(null);

  function handleStart() {
    setMatch(createMatch(setupMode, setupCount));
  }

  function handlePlayAgain() {
    setMatch(createMatch(setupMode, setupCount));
  }

  function handleBackToSetup() {
    setMatch(null);
  }

  function handleSelectTarget(playerId: string) {
    setMatch((prev) => {
      if (!prev) return prev;
      return {
        ...prev,
        selectedTargetId: prev.selectedTargetId === playerId ? null : playerId,
      };
    });
  }

  function handleConfirmNight() {
    setMatch((prev) => (prev ? resolveNight(prev, prev.selectedTargetId) : prev));
  }

  function handleAdvanceMorning() {
    setMatch((prev) => (prev ? startDiscussionPhase(prev) : prev));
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

  function handleFinishLastWords() {
    setMatch((prev) => (prev ? finishLastWords(prev) : prev));
  }

  if (!match) {
    return (
      <SetupScreen
        mode={setupMode}
        playerCount={setupCount}
        onModeChange={setSetupMode}
        onPlayerCountChange={setSetupCount}
        onStart={handleStart}
      />
    );
  }

  return (
    <GameBoard
      state={match}
      onSelectTarget={handleSelectTarget}
      onConfirmNight={handleConfirmNight}
      onAdvanceMorning={handleAdvanceMorning}
      onAdvanceDiscussion={handleAdvanceDiscussion}
      onSendSpeech={handleSendSpeech}
      onConfirmVote={handleConfirmVote}
      onFinishLastWords={handleFinishLastWords}
      onPlayAgain={handlePlayAgain}
      onBackToSetup={handleBackToSetup}
    />
  );
}
