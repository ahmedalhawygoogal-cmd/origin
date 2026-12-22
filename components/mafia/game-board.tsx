"use client";

import { useEffect, useRef, useState } from "react";
import Link from "next/link";
import {
  ArrowUp,
  Check,
  ChevronRight,
  Gavel,
  MessageSquare,
  Moon,
  Pause,
  Play,
  RotateCcw,
  ScrollText,
  Search,
  Shield,
  Skull,
  Sun,
  Trophy,
  UserX,
  Volume2,
  VolumeX,
  Vote,
  X,
} from "lucide-react";
import { PHASE_META, ROLE_META } from "@/components/mafia/mock-data";
import { getLastWordsText } from "@/lib/mafia/placeholder-dialogue";
import {
  getEventsFor,
  getMafiaWhisperPartner,
  getMafiaWhisperThread,
  getPublicEvents,
  getValidNightTargets,
  getValidVoteTargets,
  getVisibleGameContext,
  getVisibleRoleForPlayer,
  isHumanDiscussionTurn,
} from "@/lib/mafia/engine";
import {
  CharacterAvatar,
  getCharacterAccentDot,
  getCharacterCoat,
} from "@/components/mafia/character-avatar";
import {
  TableGoldInlay,
  TableWoodGrain,
  TabletopProps,
} from "@/components/mafia/tabletop-props";
import type { NarratorVoiceStatus } from "@/components/mafia/use-narrator-voice";
import type {
  MafiaEvent,
  MafiaGameState,
  MafiaPhase,
  MafiaPlayer,
  MafiaRole,
} from "@/components/mafia/types";
import { cn } from "@/lib/utils";

interface GameBoardProps {
  state: MafiaGameState;
  onSelectTarget: (playerId: string) => void;
  onConfirmNight: () => void;
  onSendWhisperReply: (text: string) => void;
  onAdvanceDiscussion: () => void;
  onSendSpeech: (text: string) => void;
  onConfirmVote: () => void;
  onPlayAgain: () => void;
  onBackToSetup: () => void;
  muted: boolean;
  onToggleMuted: () => void;
  voiceStatus: NarratorVoiceStatus;
  voiceNotice: string | null;
  autoPaused: boolean;
  onToggleAutoPaused: () => void;
  autoControlled: boolean;
  autoStatusText: string;
  showSkip: boolean;
  onSkipAuto: () => void;
}

const FOCUS_RING =
  "[-webkit-tap-highlight-color:transparent] outline-none focus:outline-none focus-visible:ring-2 focus-visible:ring-[#C9A063]/60 focus-visible:ring-offset-2 focus-visible:ring-offset-[#070B12]";

const ROOM_BASE_STYLE: React.CSSProperties = {
  backgroundColor: "#070B12",
  backgroundImage: "linear-gradient(180deg, #070B12 0%, #0C111B 100%)",
};

const MOOD_LAYER_STYLES: Record<
  "night" | "day" | "tension" | "town_win" | "mafia_win",
  React.CSSProperties
> = {
  night: {
    backgroundImage:
      "radial-gradient(ellipse 68% 58% at 50% 50%, rgba(28, 52, 92, 0.34) 0%, rgba(6, 12, 24, 0.58) 62%, rgba(4, 7, 14, 0.82) 100%)",
  },
  day: {
    backgroundImage:
      "radial-gradient(ellipse 66% 56% at 50% 48%, rgba(201, 160, 99, 0.2) 0%, rgba(46, 38, 30, 0.22) 48%, rgba(7, 11, 18, 0.72) 100%)",
  },
  tension: {
    backgroundImage:
      "radial-gradient(ellipse 52% 46% at 50% 50%, rgba(186, 128, 72, 0.16) 0%, rgba(24, 16, 22, 0.42) 55%, rgba(4, 5, 10, 0.88) 100%)",
  },
  town_win: {
    backgroundImage:
      "radial-gradient(ellipse 66% 56% at 50% 48%, rgba(34, 197, 94, 0.15) 0%, rgba(12, 28, 22, 0.36) 58%, rgba(5, 8, 13, 0.8) 100%)",
  },
  mafia_win: {
    backgroundImage:
      "radial-gradient(ellipse 66% 56% at 50% 48%, rgba(225, 29, 72, 0.16) 0%, rgba(32, 12, 18, 0.4) 58%, rgba(5, 7, 12, 0.84) 100%)",
  },
};

function getRoomMood(state: MafiaGameState): keyof typeof MOOD_LAYER_STYLES {
  if (state.phase === "game_over") {
    return state.winner === "town" ? "town_win" : "mafia_win";
  }
  if (state.phase === "night") return "night";
  if (state.phase === "voting" || state.phase === "last_words") return "tension";
  return "day";
}

const FLOOR_SHADOW_STYLE: React.CSSProperties = {
  backgroundImage:
    "radial-gradient(ellipse 50% 50% at 50% 50%, rgba(0, 0, 0, 0.72) 0%, rgba(0, 0, 0, 0.4) 52%, rgba(0, 0, 0, 0) 78%)",
};

const WOOD_TABLE_WALL_STYLE: React.CSSProperties = {
  backgroundColor: "#24130B",
  backgroundImage:
    "linear-gradient(180deg, #3D2416 0%, #2A180E 58%, #1A0E08 100%)",
};

const WOOD_TABLE_RIM_STYLE: React.CSSProperties = {
  backgroundColor: "#3D2416",
  backgroundImage:
    "linear-gradient(180deg, #7C5133 0%, #4E2F1D 34%, #2B180E 100%)",
};

const WOOD_TABLE_TOP_STYLE: React.CSSProperties = {
  backgroundColor: "#543420",
  backgroundImage:
    "radial-gradient(ellipse 72% 62% at 50% 44%, #7A4F32 0%, #5B3822 50%, #3A2215 100%)",
};

const TABLE_LAMP_POOL_STYLE: React.CSSProperties = {
  backgroundImage:
    "radial-gradient(ellipse 64% 58% at 50% 46%, rgba(255, 224, 172, 0.22) 0%, rgba(220, 170, 102, 0.08) 48%, rgba(0, 0, 0, 0) 76%)",
};

const TABLE_NIGHT_LAMP_STYLE: React.CSSProperties = {
  backgroundImage:
    "radial-gradient(ellipse 60% 54% at 50% 46%, rgba(125, 172, 232, 0.14) 0%, rgba(22, 40, 74, 0.1) 50%, rgba(0, 0, 0, 0) 78%)",
};

const NARRATOR_CARD_STYLE: React.CSSProperties = {
  backgroundColor: "#0C1018",
  backgroundImage: "linear-gradient(180deg, #111622 0%, #0B0F17 100%)",
};

export interface CenterCardContent {
  isSpeech: boolean;
  isThinking?: boolean;
  /** Event id when the card shows a real log event (used to avoid re-narration). */
  eventId?: string;
  label: string;
  accentDot?: string;
  speakerId?: string;
  text: string;
}

export function getCenterCardContent(state: MafiaGameState): CenterCardContent {
  if (state.thinkingPlayerId) {
    const thinker =
      state.players.find((p) => p.id === state.thinkingPlayerId) ?? null;
    if (thinker) {
      return {
        isSpeech: true,
        isThinking: true,
        label: thinker.name,
        accentDot: getCharacterAccentDot(thinker.id),
        speakerId: thinker.id,
        text: "همم… لحظة",
      };
    }
  }

  if (state.phase === "discussion") {
    const latestSpeech = [...state.events]
      .reverse()
      .find(
        (event) =>
          event.kind === "speech" &&
          event.round === state.round &&
          event.phase === "discussion",
      );

    if (latestSpeech) {
      const speakerId = latestSpeech.speakerId ?? "";
      return {
        isSpeech: true,
        eventId: latestSpeech.id,
        label: latestSpeech.speakerName ?? "متحدث",
        accentDot: speakerId
          ? getCharacterAccentDot(speakerId)
          : latestSpeech.speakerColor ?? "#E0A94E",
        speakerId: latestSpeech.speakerId,
        text: latestSpeech.text,
      };
    }
  }

  if (state.phase === "last_words") {
    const departed = state.lastWordsPlayerId
      ? state.players.find((p) => p.id === state.lastWordsPlayerId) ?? null
      : null;
    if (departed) {
      const submitted = [...state.events]
        .reverse()
        .find(
          (event) =>
            event.kind === "last_words" &&
            event.round === state.round &&
            event.speakerId === departed.id,
        );
      return {
        isSpeech: true,
        ...(submitted ? { eventId: submitted.id } : {}),
        label: departed.name,
        accentDot: getCharacterAccentDot(departed.id),
        speakerId: departed.id,
        text: submitted?.text ?? getLastWordsText(departed),
      };
    }
  }

  const publicEvents = getPublicEvents(state).filter(
    (event) =>
      event.kind !== "speech" &&
      event.kind !== "last_words" &&
      event.kind !== "investigation" &&
      !(event.kind === "system" && event.text.startsWith("دورك السري")),
  );
  const latestPublic = publicEvents[publicEvents.length - 1];
  return {
    isSpeech: false,
    ...(latestPublic ? { eventId: latestPublic.id } : {}),
    label: "الراوي",
    text: latestPublic?.text ?? PHASE_META[state.phase].shortHint,
  };
}

function getEffectiveVoteCounts(state: MafiaGameState): Record<string, number> {
  if (state.voteCounts) return state.voteCounts;
  const counts: Record<string, number> = {};
  for (const targetId of Object.values(state.votes)) {
    if (targetId) {
      counts[targetId] = (counts[targetId] ?? 0) + 1;
    }
  }
  return counts;
}

interface SeatCoord {
  mx: string;
  my: string;
  dx: string;
  dy: string;
}

// Clockwise starting at bottom-center (Seat 0 = human player in Play mode)
const SEATS_6: SeatCoord[] = [
  { mx: "50%", my: "90%", dx: "50%", dy: "87%" },
  { mx: "14%", my: "74%", dx: "14%", dy: "69%" },
  { mx: "14%", my: "27%", dx: "14%", dy: "31%" },
  { mx: "50%", my: "12%", dx: "50%", dy: "14%" },
  { mx: "86%", my: "27%", dx: "86%", dy: "31%" },
  { mx: "86%", my: "74%", dx: "86%", dy: "69%" },
];

// Clockwise starting at bottom-center with balanced 2-top / 2-upper / 2-lower mobile ring
const SEATS_7: SeatCoord[] = [
  { mx: "50%", my: "90%", dx: "50%", dy: "87%" },
  { mx: "14%", my: "74%", dx: "15%", dy: "72%" },
  { mx: "14%", my: "33%", dx: "9%", dy: "37%" },
  { mx: "31%", my: "10%", dx: "32%", dy: "14%" },
  { mx: "69%", my: "10%", dx: "68%", dy: "14%" },
  { mx: "86%", my: "33%", dx: "91%", dy: "37%" },
  { mx: "86%", my: "74%", dx: "85%", dy: "72%" },
];

const ROLE_PILL_STYLES: Record<MafiaRole, string> = {
  mafia: "border-[#EF4444] bg-[#B91C1C] text-white",
  doctor: "border-[#22C55E] bg-[#15803D] text-white",
  detective: "border-[#22D3EE] bg-[#0E7490] text-white",
  villager: "border-[#64748B] bg-[#334155] text-[#E2E8F0]",
};

function PhaseIcon({ phase, className }: { phase: MafiaPhase; className?: string }) {
  switch (phase) {
    case "night":
      return <Moon strokeWidth={1.8} className={className} />;
    case "morning":
      return <Sun strokeWidth={1.8} className={className} />;
    case "discussion":
      return <MessageSquare strokeWidth={1.8} className={className} />;
    case "voting":
      return <Vote strokeWidth={1.8} className={className} />;
    case "last_words":
      return <Gavel strokeWidth={1.8} className={className} />;
    case "game_over":
      return <Trophy strokeWidth={1.8} className={className} />;
    default:
      return null;
  }
}

function EventIcon({ kind }: { kind: MafiaEvent["kind"] }) {
  switch (kind) {
    case "night":
      return <Moon strokeWidth={1.8} className="h-3.5 w-3.5 shrink-0 text-sky-400" />;
    case "morning":
      return <Sun strokeWidth={1.8} className="h-3.5 w-3.5 shrink-0 text-amber-300" />;
    case "elimination":
      return <UserX strokeWidth={1.8} className="h-3.5 w-3.5 shrink-0 text-rose-400" />;
    case "investigation":
      return <Search strokeWidth={1.8} className="h-3.5 w-3.5 shrink-0 text-sky-400" />;
    case "vote":
      return <Vote strokeWidth={1.8} className="h-3.5 w-3.5 shrink-0 text-[#C9A063]" />;
    case "verdict":
      return <Trophy strokeWidth={1.8} className="h-3.5 w-3.5 shrink-0 text-[#C9A063]" />;
    default:
      return <Shield strokeWidth={1.8} className="h-3.5 w-3.5 shrink-0 text-[#94A3B8]" />;
  }
}

function visibleRoleForPlayer(
  state: MafiaGameState,
  player: MafiaPlayer,
  viewerId: string | null,
): MafiaRole | null {
  return getVisibleRoleForPlayer(state, viewerId, player.id);
}

export function GameBoard({
  state,
  onSelectTarget,
  onConfirmNight,
  onSendWhisperReply,
  onAdvanceDiscussion,
  onSendSpeech,
  onConfirmVote,
  onPlayAgain,
  onBackToSetup,
  muted,
  onToggleMuted,
  voiceStatus,
  voiceNotice,
  autoPaused,
  onToggleAutoPaused,
  autoControlled,
  autoStatusText,
  showSkip,
  onSkipAuto,
}: GameBoardProps) {
  const [speechDraft, setSpeechDraft] = useState("");
  const [whisperDraft, setWhisperDraft] = useState("");
  const [cluesOpen, setCluesOpen] = useState(false);
  const [confirmExitOpen, setConfirmExitOpen] = useState(false);
  const [isLogOpen, setIsLogOpen] = useState(false);
  const [eliminationFlash, setEliminationFlash] = useState(false);
  const [saveGleam, setSaveGleam] = useState(false);
  const feedEndRef = useRef<HTMLDivElement>(null);

  const aliveCount = state.players.filter((p) => p.alive).length;
  const prevAliveCountRef = useRef(aliveCount);
  const lastSaveRoundRef = useRef<number | null>(null);

  // Brief one-shot crimson edge flash when a player is eliminated.
  useEffect(() => {
    const prevAlive = prevAliveCountRef.current;
    prevAliveCountRef.current = aliveCount;
    if (aliveCount >= prevAlive || state.round < 1) return;

    const reduce =
      typeof window !== "undefined" &&
      typeof window.matchMedia === "function" &&
      window.matchMedia("(prefers-reduced-motion: reduce)").matches;
    if (reduce) return;

    let clearTimer: number | null = null;
    const rafId = window.requestAnimationFrame(() => {
      setEliminationFlash(true);
      clearTimer = window.setTimeout(() => setEliminationFlash(false), 680);
    });
    return () => {
      window.cancelAnimationFrame(rafId);
      if (clearTimer !== null) window.clearTimeout(clearTimer);
    };
  }, [aliveCount, state.round]);

  // Brief one-shot emerald shield gleam when the Doctor saves someone.
  useEffect(() => {
    const savedNow =
      state.phase === "morning" && Boolean(state.lastNightSummary?.saved);
    if (!savedNow) return;
    if (lastSaveRoundRef.current === state.round) return;
    lastSaveRoundRef.current = state.round;

    const reduce =
      typeof window !== "undefined" &&
      typeof window.matchMedia === "function" &&
      window.matchMedia("(prefers-reduced-motion: reduce)").matches;
    if (reduce) return;

    let clearTimer: number | null = null;
    const rafId = window.requestAnimationFrame(() => {
      setSaveGleam(true);
      clearTimer = window.setTimeout(() => setSaveGleam(false), 900);
    });
    return () => {
      window.cancelAnimationFrame(rafId);
      if (clearTimer !== null) window.clearTimeout(clearTimer);
    };
  }, [state.phase, state.round, state.lastNightSummary?.saved]);

  const human = state.players.find((p) => p.isHuman) ?? null;
  const humanAlive = Boolean(human?.alive);
  const whisperPartner =
    state.phase === "night" &&
    state.mode === "play" &&
    humanAlive &&
    human?.role === "mafia"
      ? getMafiaWhisperPartner(state, human.id)
      : null;
  const whisperThread =
    whisperPartner && human
      ? getMafiaWhisperThread(state, human.id)
      : [];
  const showWhisperBox =
    Boolean(whisperPartner) &&
    whisperThread.length > 0 &&
    !state.thinkingPlayerId;
  const humanWhisperReplied = whisperThread.some(
    (event) => event.speakerId === human?.id,
  );
  const humanClues =
    human && state.mode === "play" && human.role === "detective"
      ? getVisibleGameContext(state, human.id).detectiveClues
      : [];
  const isHumanDoctorNight =
    state.phase === "night" &&
    state.mode === "play" &&
    humanAlive &&
    human?.role === "doctor";

  const validNightTargets =
    state.phase === "night" && state.mode === "play" && humanAlive
      ? getValidNightTargets(state)
      : [];
  const humanHasNightAction = validNightTargets.length > 0;

  const validVoteTargets =
    state.phase === "voting" && state.mode === "play" && humanAlive
      ? getValidVoteTargets(state)
      : [];
  const humanCanVote = validVoteTargets.length > 0;

  const selectableSet = new Set(
    state.thinkingPlayerId
      ? []
      : state.phase === "night"
        ? validNightTargets
        : state.phase === "voting"
          ? validVoteTargets
          : [],
  );

  const selectedPlayer = state.selectedTargetId
    ? state.players.find((p) => p.id === state.selectedTargetId) ?? null
    : null;

  // Scroll to the latest log entry only while the log drawer is open; respects reduced-motion.
  useEffect(() => {
    if (!isLogOpen) return;
    const el = feedEndRef.current;
    if (!el) return;
    const reduce =
      typeof window !== "undefined" &&
      typeof window.matchMedia === "function" &&
      window.matchMedia("(prefers-reduced-motion: reduce)").matches;
    el.scrollIntoView({ behavior: reduce ? "auto" : "smooth", block: "nearest" });
  }, [isLogOpen, state.events.length]);

  // Close drawer/popover on Escape key.
  useEffect(() => {
    if (!isLogOpen && !confirmExitOpen) return;
    function handleKeyDown(e: KeyboardEvent) {
      if (e.key === "Escape") {
        setIsLogOpen(false);
        setConfirmExitOpen(false);
      }
    }
    window.addEventListener("keydown", handleKeyDown);
    return () => window.removeEventListener("keydown", handleKeyDown);
  }, [isLogOpen, confirmExitOpen]);

  function handleSpeechSubmit(e: React.FormEvent) {
    e.preventDefault();
    const trimmed = speechDraft.trim();
    if (!trimmed) return;
    onSendSpeech(trimmed);
    setSpeechDraft("");
  }

  function handleWhisperSubmit(e: React.FormEvent) {
    e.preventDefault();
    const trimmed = whisperDraft.trim();
    if (!trimmed) return;
    onSendWhisperReply(trimmed);
    setWhisperDraft("");
  }

  const centerCard = getCenterCardContent(state);
  const visibleLogEvents =
    state.mode === "watch" ? state.events : getEventsFor(state, human?.id ?? null);
  const voteCounts =
    state.phase === "voting" ? getEffectiveVoteCounts(state) : {};
  const canSeeDetectiveClue =
    Boolean(state.detectiveClue) &&
    (state.mode === "watch" || human?.role === "detective");
  // Compact phase name for narrow screens so the label never clips with ellipsis.
  const mobilePhaseLabel =
    state.phase === "game_over" ? "النهاية" : PHASE_META[state.phase].label;
  const seatCoords = state.players.length === 7 ? SEATS_7 : SEATS_6;
  const selectionTone: "gold" | "crimson" =
    state.phase === "voting" || (state.phase === "night" && human?.role === "mafia")
      ? "crimson"
      : "gold";

  const roomMood = getRoomMood(state);
  const hasActiveSpeakerFocus =
    state.phase !== "game_over" &&
    Boolean(state.speakingPlayerId || state.thinkingPlayerId);
  const isSavedMorning =
    state.phase === "morning" && Boolean(state.lastNightSummary?.saved);

  return (
    <div
      dir="rtl"
      style={ROOM_BASE_STYLE}
      className="relative flex min-h-dvh w-full flex-col overflow-x-hidden bg-[#070B12] text-[#F3EFE6]"
    >
      {/* Subtle CSS-only room lighting mood shift (compositor-only opacity) */}
      {(Object.keys(MOOD_LAYER_STYLES) as Array<keyof typeof MOOD_LAYER_STYLES>).map(
        (moodKey) => (
          <div
            key={moodKey}
            aria-hidden="true"
            style={MOOD_LAYER_STYLES[moodKey]}
            className={cn(
              "pointer-events-none fixed inset-0 z-0 transition-opacity duration-500 ease-out motion-reduce:transition-none",
              roomMood === moodKey ? "opacity-100" : "opacity-0",
            )}
          />
        ),
      )}

      {/* Brief one-shot crimson edge flash when a player is eliminated */}
      <div
        aria-hidden="true"
        style={{
          backgroundImage:
            "radial-gradient(ellipse 64% 58% at 50% 50%, rgba(225, 29, 72, 0) 42%, rgba(190, 24, 58, 0.38) 100%)",
        }}
        className={cn(
          "pointer-events-none fixed inset-0 z-30 transition-opacity ease-out motion-reduce:hidden",
          eliminationFlash
            ? "opacity-100 duration-100"
            : "opacity-0 duration-500",
        )}
      />
      {/* Minimal dark top bar */}
      <header className="sticky top-0 z-20 border-b border-[#1C2635] bg-[#0A0F17] pt-[env(safe-area-inset-top)]">
        <div className="mx-auto flex h-13 w-full max-w-4xl items-center justify-between gap-2 px-2 sm:px-5">
          <Link
            href="/"
            aria-label="رجوع"
            title="رجوع"
            className={cn(
              "grid h-10 w-10 shrink-0 place-items-center rounded-full text-[#CBD5E1] transition-colors hover:bg-white/8 hover:text-[#F3EFE6]",
              FOCUS_RING,
            )}
          >
            <ChevronRight strokeWidth={1.75} className="h-[22px] w-[22px] shrink-0" />
          </Link>

          <div className="flex min-w-0 items-center gap-1.5 text-[13px] sm:gap-2 sm:text-[13.5px]">
            <span className="inline-flex min-w-0 items-center gap-1.5 font-bold text-[#F3EFE6] sm:shrink-0">
              <PhaseIcon
                phase={state.phase}
                className="h-4 w-4 shrink-0 text-[#C9A063]"
              />
              <span className="truncate whitespace-nowrap sm:hidden">
                {mobilePhaseLabel} · ج{state.round}
              </span>
              <span className="hidden whitespace-nowrap sm:inline">
                {PHASE_META[state.phase].label}
              </span>
            </span>
            <span
              aria-hidden="true"
              className="hidden text-[#94A3B8]/55 sm:inline"
            >
              ·
            </span>
            <span className="hidden truncate text-[12px] font-medium text-[#94A3B8] tabular-nums whitespace-nowrap sm:inline sm:text-[12.5px]">
              الجولة {state.round}
            </span>
          </div>

          <div className="relative flex shrink-0 items-center gap-1">
            <button
              type="button"
              onClick={() => {
                setConfirmExitOpen(false);
                setIsLogOpen((open) => !open);
              }}
              aria-expanded={isLogOpen}
              aria-controls="mafia-round-log-drawer"
              aria-label="فتح سجل الجولة"
              className={cn(
                "inline-flex h-10 shrink-0 items-center gap-1.5 rounded-full border px-2 text-[12px] font-semibold whitespace-nowrap transition-colors motion-reduce:transition-none sm:px-3",
                isLogOpen
                  ? "border-[#C9A063]/65 bg-[#C9A063]/14 text-[#F3EFE6]"
                  : "border-white/10 bg-white/[0.04] text-[#CBD5E1] hover:border-white/20 hover:text-[#F3EFE6]",
                FOCUS_RING,
              )}
            >
              <ScrollText strokeWidth={1.75} className="h-4 w-4 shrink-0 text-[#C9A063]" aria-hidden="true" />
              <span className="hidden min-[420px]:inline">السجل</span>
              <span className="text-[11px] font-medium text-[#94A3B8] tabular-nums">
                {visibleLogEvents.length}
              </span>
            </button>

            <button
              type="button"
              onClick={onToggleMuted}
              aria-pressed={muted}
              aria-label={muted ? "تشغيل صوت الراوي" : "كتم صوت الراوي"}
              title={
                muted
                  ? "تشغيل الصوت"
                  : voiceStatus === "no_arabic_voice"
                    ? "صوت عربي غير متاح"
                    : voiceStatus === "unsupported"
                      ? "الصوت غير مدعوم"
                      : "كتم الصوت"
              }
              className={cn(
                "grid h-10 w-10 shrink-0 place-items-center rounded-full transition-colors hover:bg-white/8 motion-reduce:transition-none",
                muted ? "text-[#94A3B8]" : "text-[#C9A063]",
                FOCUS_RING,
              )}
            >
              {muted ? (
                <VolumeX strokeWidth={1.75} className="h-[18px] w-[18px]" aria-hidden="true" />
              ) : (
                <Volume2 strokeWidth={1.75} className="h-[18px] w-[18px]" aria-hidden="true" />
              )}
            </button>

            <button
              type="button"
              onClick={onToggleAutoPaused}
              disabled={state.phase === "game_over"}
              aria-pressed={autoPaused}
              aria-label="إيقاف التشغيل التلقائي مؤقتاً"
              title={autoPaused ? "متابعة" : "إيقاف مؤقت"}
              className={cn(
                "grid h-10 w-10 shrink-0 place-items-center rounded-full transition-colors hover:bg-white/8 disabled:opacity-40 motion-reduce:transition-none",
                autoPaused ? "text-[#C9A063]" : "text-[#CBD5E1]",
                FOCUS_RING,
              )}
            >
              {autoPaused ? (
                <Play strokeWidth={1.9} className="h-[18px] w-[18px]" aria-hidden="true" />
              ) : (
                <Pause strokeWidth={1.9} className="h-[18px] w-[18px]" aria-hidden="true" />
              )}
            </button>

            <button
              type="button"
              onClick={() => {
                setIsLogOpen(false);
                setConfirmExitOpen((open) => !open);
              }}
              aria-expanded={confirmExitOpen}
              aria-label="إعادة الإعداد أو الخروج"
              title="إعادة الجولة"
              className={cn(
                "grid h-10 w-10 shrink-0 place-items-center rounded-full text-[#94A3B8] transition-colors hover:bg-white/8 hover:text-[#F3EFE6]",
                FOCUS_RING,
              )}
            >
              <RotateCcw strokeWidth={1.75} className="h-[18px] w-[18px]" />
            </button>

            {confirmExitOpen ? (
              <div
                role="dialog"
                aria-label="تأكيد العودة للإعدادات"
                className="absolute end-0 top-11 z-30 w-52 rounded-xl border border-[#2A3648] bg-[#0D121B] p-2.5"
              >
                <p className="px-1 text-[12.5px] font-medium leading-snug text-[#F3EFE6]">
                  إنهاء الجولة الحالية والعودة للإعدادات؟
                </p>
                <div className="mt-2.5 flex items-center gap-1.5">
                  <button
                    type="button"
                    onClick={() => {
                      setConfirmExitOpen(false);
                      onBackToSetup();
                    }}
                    className={cn(
                      "flex-1 rounded-xl bg-rose-600 px-2.5 py-1.5 text-[12px] font-bold text-white hover:bg-rose-500",
                      FOCUS_RING,
                    )}
                  >
                    خروج
                  </button>
                  <button
                    type="button"
                    onClick={() => setConfirmExitOpen(false)}
                    className={cn(
                      "flex-1 rounded-xl border border-white/12 bg-white/6 px-2.5 py-1.5 text-[12px] font-medium text-[#F3EFE6] hover:bg-white/10",
                      FOCUS_RING,
                    )}
                  >
                    إلغاء
                  </button>
                </div>
              </div>
            ) : null}
          </div>
        </div>
      </header>

      {/* Main focused roundtable stage */}
      <main className="relative z-10 mx-auto flex w-full max-w-4xl flex-1 flex-col justify-center gap-3 px-2.5 pt-2.5 pb-4 sm:gap-4 sm:px-5 sm:pt-4 sm:pb-6">
        {/* Quiet 1-line phase guidance */}
        <div className="flex flex-wrap items-center justify-between gap-2 px-0.5 text-[12.5px]">
          <p className="min-w-0 text-[#94A3B8]">
            {state.phase === "night" && humanHasNightAction && human
              ? ROLE_META[human.role].nightPrompt
              : PHASE_META[state.phase].shortHint}
            {state.phase === "night" &&
            humanHasNightAction &&
            human?.role === "doctor" &&
            state.lastProtectedId ? (
              <span className="block text-[11.5px] text-[#64748B]">
                لا يمكن للطبيب حماية نفس اللاعب ليلتين متتاليتين.
              </span>
            ) : null}
          </p>
          {human ? (
            <span className="shrink-0 text-[12px] font-semibold text-[#CBD5E1]">
              دورك:{" "}
              <span className="text-[#C9A063]">{ROLE_META[human.role].label}</span>
            </span>
          ) : (
            <span className="shrink-0 text-[12px] font-medium text-[#94A3B8]">
              وضع المشاهدة
            </span>
          )}
        </div>

        {/* Detective Inspection Result Card (Detective in Play mode or Watch mode only) */}
        {canSeeDetectiveClue && state.detectiveClue ? (
          <div
            role="status"
            aria-live="polite"
            className={cn(
              "mx-auto flex w-full max-w-md items-center justify-center gap-2 rounded-xl border px-3 py-2 text-[12px] font-bold sm:text-[12.5px]",
              state.detectiveClue.isMafia
                ? "border-rose-400/60 bg-[#2A1218] text-rose-100"
                : "border-emerald-400/60 bg-[#0F2A20] text-emerald-100",
            )}
          >
            <Search
              strokeWidth={2}
              aria-hidden="true"
              className={cn(
                "h-3.5 w-3.5 shrink-0",
                state.detectiveClue.isMafia
                  ? "text-rose-300"
                  : "text-emerald-300",
              )}
            />
            <span className="truncate">
              نتيجة الفحص: {state.detectiveClue.targetName} —{" "}
              {state.detectiveClue.isMafia ? "مافيا" : "بريء"}
            </span>
            <span
              aria-hidden="true"
              className="shrink-0 text-[11px] font-medium opacity-70 tabular-nums"
            >
              ج{state.detectiveClue.round}
            </span>
          </div>
        ) : null}

        {/* Detective private clue history chip and expandable list */}
        {human && state.mode === "play" && human.role === "detective" && humanClues.length > 0 ? (
          <div className="mx-auto w-full max-w-md">
            <button
              type="button"
              onClick={() => setCluesOpen((open) => !open)}
              aria-expanded={cluesOpen}
              aria-controls="mafia-detective-clues"
              className={cn(
                "mx-auto flex h-8 items-center gap-1.5 rounded-full border border-sky-400/40 bg-sky-500/10 px-3 text-[11.5px] font-semibold text-sky-100 transition-colors hover:border-sky-300/60 motion-reduce:transition-none",
                FOCUS_RING,
              )}
            >
              <Search strokeWidth={2} className="h-3.5 w-3.5 shrink-0" aria-hidden="true" />
              <span>فحوصاتي ({humanClues.length})</span>
              <ChevronRight
                strokeWidth={2}
                aria-hidden="true"
                className={cn(
                  "h-3.5 w-3.5 shrink-0 transition-transform motion-reduce:transition-none",
                  cluesOpen ? "rotate-90" : "rotate-0",
                )}
              />
            </button>
            {cluesOpen ? (
              <ul
                id="mafia-detective-clues"
                className="mt-2 space-y-1 rounded-xl border border-sky-400/25 bg-[#0C1420] p-2"
              >
                {humanClues.map((clue, index) => (
                  <li
                    key={`${clue.targetId}:${clue.round}:${index}`}
                    className="flex items-center justify-between gap-2 rounded-lg bg-white/[0.03] px-2.5 py-1.5 text-[11.5px]"
                  >
                    <span className="min-w-0 truncate font-semibold text-[#F3EFE6]">
                      {clue.targetName}
                    </span>
                    <span className="flex shrink-0 items-center gap-1.5">
                      <span
                        className={cn(
                          "rounded-full border px-1.5 py-[1px] text-[10px] font-bold",
                          clue.isMafia
                            ? "border-rose-400/60 bg-rose-500/15 text-rose-200"
                            : "border-emerald-400/60 bg-emerald-500/15 text-emerald-200",
                        )}
                      >
                        {clue.isMafia ? "مافيا" : "بريء"}
                      </span>
                      <span className="text-[10px] text-[#94A3B8] tabular-nums">
                        ج{clue.round}
                      </span>
                    </span>
                  </li>
                ))}
              </ul>
            ) : null}
          </div>
        ) : null}

        {/* Game Over Winner Banner */}
        {state.phase === "game_over" && state.winner ? (
          <section
            aria-label="نتيجة اللعبة"
            className={cn(
              "rounded-xl border-2 p-4 text-center sm:p-4",
              state.winner === "town"
                ? "border-emerald-400/70 bg-[#0F2A20]"
                : "border-rose-400/70 bg-[#2A1218]",
            )}
          >
            <div className="inline-flex items-center gap-2 text-[18px] font-bold text-[#F3EFE6] sm:text-[20px]">
              <Trophy
                strokeWidth={1.9}
                className={cn(
                  "h-5 w-5",
                  state.winner === "town" ? "text-emerald-400" : "text-rose-400",
                )}
              />
              <span>
                {state.winner === "town" ? "فوز أهل المدينة" : "فوز المافيا"}
              </span>
            </div>
            <p className="mt-1 text-[13px] text-[#CBD5E1]">
              {state.winner === "town"
                ? "تم كشف جميع أفراد المافيا وإنقاذ القرية بنجاح."
                : "استطاعت المافيا فرض سيطرتها على القرية."}
            </p>
          </section>
        ) : null}

        {/* 2.5D Oval Mahogany Roundtable with Seated Characters & Centered Narrator Card */}
        <section aria-label="طاولة اللعبة واللاعبون" className="w-full py-1 sm:py-2">
          <div
            className={cn(
              "relative mx-auto w-full max-w-[360px] sm:max-w-[740px]",
              state.players.length === 7
                ? "h-[596px] sm:h-[500px] md:h-[524px]"
                : "h-[536px] sm:h-[464px] md:h-[484px]",
            )}
          >
            {/* Soft dark floor shadow underneath so the table floats physically */}
            <div
              aria-hidden="true"
              style={FLOOR_SHADOW_STYLE}
              className={cn(
                "pointer-events-none absolute inset-x-[6px] rounded-[50%] sm:inset-x-[30px] md:inset-x-[36px]",
                state.players.length === 7
                  ? "top-[92px] bottom-[28px] sm:top-[82px] sm:bottom-[26px] md:top-[88px] md:bottom-[30px]"
                  : "top-[82px] bottom-[24px] sm:top-[78px] sm:bottom-[26px] md:top-[84px] md:bottom-[30px]",
              )}
            />

            {/* Thick beveled outer mahogany side wall (2.5D stacked slab depth) */}
            <div
              aria-hidden="true"
              style={WOOD_TABLE_WALL_STYLE}
              className={cn(
                "pointer-events-none absolute inset-x-[26px] rounded-[50%] border border-[#140B06] shadow-[0_18px_34px_rgba(0,0,0,0.62)] sm:inset-x-[58px] md:inset-x-[66px]",
                state.players.length === 7
                  ? "top-[74px] bottom-[44px] sm:top-[70px] sm:bottom-[42px] md:top-[78px] md:bottom-[48px]"
                  : "top-[66px] bottom-[42px] sm:top-[68px] sm:bottom-[42px] md:top-[76px] md:bottom-[48px]",
              )}
            />

            {/* Top beveled mahogany rim with raised warm upper highlight */}
            <div
              style={WOOD_TABLE_RIM_STYLE}
              className={cn(
                "absolute inset-x-[26px] rounded-[50%] border-x border-b border-t border-x-[#1D0F08] border-b-[#190C06] border-t-[#A4724B]/60 p-[8px] shadow-[inset_0_2px_0_rgba(255,214,168,0.18),inset_0_-3px_0_rgba(18,9,5,0.6)] sm:inset-x-[58px] sm:p-[10px] md:inset-x-[66px] md:p-[11px]",
                state.players.length === 7
                  ? "top-[62px] bottom-[56px] sm:top-[56px] sm:bottom-[58px] md:top-[64px] md:bottom-[64px]"
                  : "top-[54px] bottom-[54px] sm:top-[54px] sm:bottom-[58px] md:top-[62px] md:bottom-[64px]",
              )}
            >
              {/* Recessed wood tabletop surface */}
              <div
                style={WOOD_TABLE_TOP_STYLE}
                className="relative h-full w-full overflow-hidden rounded-[50%] border border-[#24130A] shadow-[inset_0_4px_14px_rgba(14,7,3,0.62)]"
              >
                {/* Brushed mahogany wood-grain SVG lines */}
                <TableWoodGrain />

                {/* Static overhead lamp light pool warming center of table (cool shift at Night) */}
                <div
                  aria-hidden="true"
                  style={TABLE_LAMP_POOL_STYLE}
                  className={cn(
                    "pointer-events-none absolute inset-0 rounded-[50%] transition-opacity duration-500 motion-reduce:transition-none",
                    state.phase === "night" ? "opacity-25" : "opacity-100",
                  )}
                />
                <div
                  aria-hidden="true"
                  style={TABLE_NIGHT_LAMP_STYLE}
                  className={cn(
                    "pointer-events-none absolute inset-0 rounded-[50%] transition-opacity duration-500 motion-reduce:transition-none",
                    state.phase === "night" ? "opacity-100" : "opacity-0",
                  )}
                />

                {/* Understated inlaid antique-gold ring framing the center zone */}
                <TableGoldInlay />

                {/* Tiny flat-SVG noir tabletop props tucked quietly near the inner edge */}
                <TabletopProps playerCount={state.players.length} />
              </div>
            </div>

            {/* Compact crimson night whisper between the human mafia and AI partner */}
            {showWhisperBox && whisperPartner ? (
              <div
                role="status"
                aria-live="polite"
                className={cn(
                  "absolute left-1/2 z-10 w-[min(236px,78%)] -translate-x-1/2 -translate-y-1/2 rounded-xl border-[1.5px] border-rose-400/75 bg-[#180C13] px-2.5 py-2 text-right shadow-[0_10px_24px_rgba(0,0,0,0.56)] sm:w-[300px] sm:px-3.5 sm:py-2.5 md:w-[332px]",
                  state.players.length === 7
                    ? "top-[52.5%] sm:top-1/2"
                    : "top-1/2",
                )}
              >
                <p className="flex items-center justify-center gap-1.5 text-[10.5px] font-bold text-rose-300 sm:text-[11.5px]">
                  <MessageSquare
                    strokeWidth={2}
                    aria-hidden="true"
                    className="h-3.5 w-3.5 shrink-0"
                  />
                  <span className="truncate">
                    همسة سرية · {whisperPartner.name}
                  </span>
                </p>
                <div className="mt-1 space-y-1">
                  {whisperThread.slice(-2).map((event) => {
                    const isHumanWhisper = event.speakerId === human?.id;
                    return (
                      <p
                        key={event.id}
                        className={cn(
                          "break-words text-[10.5px] leading-snug sm:text-[12px]",
                          isHumanWhisper
                            ? "text-[#CBD5E1]"
                            : "font-semibold text-rose-50",
                        )}
                      >
                        <span className="text-[9.5px] font-medium text-rose-300/80 sm:text-[10.5px]">
                          {isHumanWhisper ? "أنت" : event.speakerName}:{" "}
                        </span>
                        {event.text}
                      </p>
                    );
                  })}
                </div>
                {!humanWhisperReplied ? (
                  <form
                    onSubmit={handleWhisperSubmit}
                    className="mt-1.5 flex items-center gap-1"
                  >
                    <input
                      type="text"
                      dir="auto"
                      name="mafia-whisper-reply"
                      autoComplete="off"
                      enterKeyHint="send"
                      maxLength={240}
                      value={whisperDraft}
                      onChange={(e) => setWhisperDraft(e.target.value)}
                      placeholder="رد سريع…"
                      aria-label="رد سريع على همسة شريكك"
                      className={cn(
                        "h-8 min-w-0 flex-1 rounded-full border border-rose-400/35 bg-[#0F1521] px-2.5 text-[11px] text-[#F3EFE6] placeholder:text-[#94A3B8] focus:border-rose-400",
                        FOCUS_RING,
                      )}
                    />
                    <button
                      type="submit"
                      disabled={!whisperDraft.trim()}
                      aria-label="إرسال الرد السري"
                      className={cn(
                        "grid h-8 w-8 shrink-0 place-items-center rounded-full bg-rose-500 text-white transition-opacity hover:bg-rose-400 disabled:opacity-40",
                        FOCUS_RING,
                      )}
                    >
                      <ArrowUp
                        strokeWidth={2.2}
                        className="h-3.5 w-3.5"
                        aria-hidden="true"
                      />
                    </button>
                  </form>
                ) : (
                  <p className="mt-1 text-center text-[9.5px] text-rose-200/70">
                    اختر ضحية واضغط تأكيد الاختيار
                  </p>
                )}
              </div>
            ) : (
            /* Centered Live Speech / Narrator (الراوي) Card inside the wooden table */
            <div
              style={NARRATOR_CARD_STYLE}
              role="status"
              aria-live="polite"
              className={cn(
                "absolute left-1/2 z-10 w-[min(208px,68%)] -translate-x-1/2 -translate-y-1/2 rounded-xl border-[1.5px] px-3 py-2.5 text-center shadow-[0_10px_24px_rgba(0,0,0,0.52)] transition-[border-color,transform,opacity] duration-200 motion-reduce:transition-none sm:w-[288px] sm:px-4 sm:py-3 md:w-[320px]",
                saveGleam
                  ? "border-emerald-400"
                  : centerCard.isThinking
                    ? "border-[#C9A063]/75"
                    : "border-[#C9A063]/95",
                state.players.length === 7
                  ? "top-[52.5%] sm:top-1/2"
                  : "top-1/2",
              )}
            >
              {/* Brief one-shot emerald shield gleam on Doctor save */}
              <span
                aria-hidden="true"
                className={cn(
                  "pointer-events-none absolute -inset-[3px] rounded-[14px] border-2 border-emerald-400/75 shadow-[0_0_24px_rgba(16,185,129,0.42)] transition-[opacity,transform] ease-out motion-reduce:hidden",
                  saveGleam
                    ? "scale-[1.03] opacity-100 duration-200"
                    : "scale-100 opacity-0 duration-700",
                )}
              />

              <p className="relative flex max-w-full items-center justify-center gap-1.5 text-[11px] font-bold text-[#C9A063] sm:text-[11.5px]">
                {isSavedMorning && !centerCard.isSpeech ? (
                  <Shield
                    strokeWidth={2.2}
                    aria-hidden="true"
                    className="h-3.5 w-3.5 shrink-0 text-emerald-400"
                  />
                ) : centerCard.isSpeech && centerCard.accentDot ? (
                  <span
                    aria-hidden="true"
                    style={{ backgroundColor: centerCard.accentDot }}
                    className="h-2 w-2 shrink-0 rounded-full"
                  />
                ) : null}
                <span className={cn("truncate", isSavedMorning && !centerCard.isSpeech && "text-emerald-300")}>
                  {centerCard.label}
                </span>
              </p>
              <p
                className={cn(
                  "relative mt-1 line-clamp-4 break-words text-[11.5px] leading-relaxed sm:text-[13px]",
                  centerCard.isThinking
                    ? "font-medium text-[#CBD5E1]"
                    : "font-bold text-[#F3EFE6]",
                )}
              >
                {centerCard.text}
              </p>
            </div>
            )}

            {/* Seated 2D Mafia Characters around the table perimeter */}
            {state.players.map((player, index) => {
              const coord = seatCoords[index] ?? SEATS_6[index % SEATS_6.length];
              const isThinking =
                state.thinkingPlayerId === player.id &&
                state.phase !== "game_over";
              const isSpeaking =
                !isThinking &&
                state.speakingPlayerId === player.id &&
                state.phase !== "game_over";
              const isSelected = state.selectedTargetId === player.id;
              const isSelectable = selectableSet.has(player.id);
              const visibleRole = visibleRoleForPlayer(
                state,
                player,
                human?.id ?? null,
              );
              const detectiveMark = state.detectiveNotes[player.id];
              const accentDot = getCharacterAccentDot(player.id);
              const seatSelectedTone = isSelected ? selectionTone : null;
              const receivedVotes =
                state.phase === "voting" ? (voteCounts[player.id] ?? 0) : 0;

              const seatPositionStyle = {
                "--mx": coord.mx,
                "--my": coord.my,
                "--dx": coord.dx,
                "--dy": coord.dy,
              } as React.CSSProperties;

              const isSilentDuringFocus =
                hasActiveSpeakerFocus &&
                player.alive &&
                !isSpeaking &&
                !isThinking &&
                !isSelected &&
                !isSelectable;

              const seatClasses = cn(
                "group absolute z-20 flex w-[86px] -translate-x-1/2 -translate-y-1/2 flex-col items-center rounded-2xl p-0 transition-[transform,opacity] duration-200 motion-reduce:transition-none motion-reduce:transform-none sm:w-[104px] md:w-[112px]",
                "left-[var(--mx)] top-[var(--my)] sm:left-[var(--dx)] sm:top-[var(--dy)]",
                (isSpeaking || isSelected || isThinking) && "z-30",
                (isSpeaking || isSelected) && "scale-[1.04]",
                isSilentDuringFocus && "opacity-[0.76]",
                isSelectable && "cursor-pointer hover:scale-[1.03]",
                FOCUS_RING,
              );

              const nameplateBorder = !player.alive
                ? "#334155"
                : seatSelectedTone === "crimson"
                  ? "#F43F5E"
                  : seatSelectedTone === "gold"
                    ? "#E0A94E"
                    : isThinking
                      ? "#C9A063"
                      : isSpeaking
                        ? "#F2C94C"
                        : getCharacterCoat(player.id);

              const nameplateClasses = cn(
                "relative z-10 -mt-1.5 w-full rounded-xl border bg-[#0D121B] px-1.5 py-1 text-center shadow-[0_6px_14px_rgba(0,0,0,0.42)] transition-colors motion-reduce:transition-none sm:px-2 sm:py-1.5",
                !player.alive && "opacity-70",
                seatSelectedTone && "border-2",
                isSpeaking &&
                  player.alive &&
                  "shadow-[0_0_0_3px_rgba(242,201,76,0.22),0_8px_18px_rgba(0,0,0,0.52)]",
                isThinking &&
                  player.alive &&
                  "shadow-[0_0_0_2px_rgba(201,160,99,0.24),0_6px_14px_rgba(0,0,0,0.44)]",
              );

              const seatContent = (
                <>
                  {/* Character SVG + warm speaker spotlight halo + corner status badges */}
                  <div className="relative flex items-center justify-center">
                    {isSpeaking && player.alive ? (
                      <span
                        aria-hidden="true"
                        style={{
                          backgroundImage:
                            "radial-gradient(circle, rgba(242,201,76,0.26) 0%, rgba(242,201,76,0.08) 46%, rgba(242,201,76,0) 72%)",
                        }}
                        className="pointer-events-none absolute -inset-3 rounded-full"
                      />
                    ) : null}
                    <div
                      className={cn(
                        "relative rounded-[20px] border-2 p-0.5 transition-colors motion-reduce:transition-none",
                        seatSelectedTone === "crimson"
                          ? "border-[#F43F5E]"
                          : seatSelectedTone === "gold"
                            ? "border-[#E0A94E]"
                            : isThinking && player.alive
                              ? "border-[#C9A063]/75"
                              : isSpeaking && player.alive
                                ? "border-[#F2C94C] shadow-[0_0_0_3px_rgba(242,201,76,0.16)]"
                                : isSelectable
                                  ? "border-transparent group-hover:border-[#C9A063]/70"
                                  : "border-transparent",
                      )}
                    >
                      <CharacterAvatar
                        characterId={player.id}
                        name={player.name}
                        showChair
                        dimmed={!player.alive}
                        className="h-[65px] w-[60px] sm:h-[76px] sm:w-[70px] md:h-[84px] md:w-[78px]"
                      />
                    </div>

                    {/* Selection check marker */}
                    {isSelected ? (
                      <span
                        aria-hidden="true"
                        className={cn(
                          "absolute -end-0.5 top-0 grid h-5 w-5 place-items-center rounded-full border-2 border-[#070B12]",
                          selectionTone === "crimson"
                            ? "bg-rose-500 text-white"
                            : "bg-[#C9A063] text-[#0B0F19]",
                        )}
                      >
                        <Check strokeWidth={2.7} className="h-3 w-3" />
                      </span>
                    ) : null}

                    {/* Eliminated badge */}
                    {!player.alive ? (
                      <span className="absolute -end-1.5 top-1 inline-flex items-center gap-0.5 rounded-full border border-rose-400/45 bg-[#1B1218] px-1.5 py-0.5 text-[8.5px] font-bold leading-none text-rose-200 sm:text-[9px]">
                        <Skull className="h-2.5 w-2.5 shrink-0" />
                        خارج
                      </span>
                    ) : null}
                  </div>

                  {/* Compact Dark Nameplate Badge */}
                  <div
                    className={nameplateClasses}
                    style={{
                      backgroundColor: "#0D121B",
                      borderColor: nameplateBorder,
                    }}
                  >
                    {/* Live Vote Count Badge (Voting phase only, when count > 0) */}
                    {receivedVotes > 0 ? (
                      <span
                        dir="ltr"
                        aria-label={`${receivedVotes} أصوات`}
                        className="absolute -start-1.5 -top-2.5 z-20 inline-flex items-center rounded-full border border-rose-400/75 bg-[#7F1D1D] px-1.5 py-[1px] text-[9.5px] font-bold leading-tight text-rose-50 tabular-nums"
                      >
                        ×{receivedVotes}
                      </span>
                    ) : null}

                    <div className="flex items-center justify-center gap-1">
                      <span
                        aria-hidden="true"
                        style={{ backgroundColor: accentDot }}
                        className={cn(
                          "h-1.5 w-1.5 shrink-0 rounded-full",
                          !player.alive && "opacity-45 grayscale",
                        )}
                      />
                      <span
                        className={cn(
                          "truncate text-[11px] font-bold leading-tight sm:text-[12px]",
                          player.alive
                            ? "text-[#F3EFE6]"
                            : "line-through text-[#94A3B8]",
                        )}
                      >
                        {player.name}
                      </span>
                    </div>

                    <div className="mt-0.5 flex items-center justify-center gap-1">
                      <span className="truncate text-[9px] leading-tight text-[#94A3B8] sm:text-[9.5px]">
                        {player.dialect}
                      </span>
                    </div>

                    {/* Muted Doctor repeat-save label during Night */}
                    {isHumanDoctorNight &&
                    player.alive &&
                    state.lastProtectedId === player.id ? (
                      <div className="mt-0.5 text-[8.5px] font-medium leading-tight text-[#94A3B8] sm:text-[9px]">
                        محمي سابقاً
                      </div>
                    ) : null}

                    {/* Role Pill (preserves exact existing visibility rules) */}
                    {visibleRole ? (
                      <div className="mt-1 flex justify-center">
                        <span
                          className={cn(
                            "inline-flex items-center rounded-full border px-1.5 py-[1px] text-[9px] font-bold leading-tight whitespace-nowrap sm:text-[9.5px]",
                            ROLE_PILL_STYLES[visibleRole],
                          )}
                        >
                          {ROLE_META[visibleRole].label}
                        </span>
                      </div>
                    ) : detectiveMark !== undefined ? (
                      <div className="mt-1 flex justify-center">
                        <span
                          className={cn(
                            "inline-flex items-center gap-0.5 rounded-full border px-1.5 py-[1px] text-[9px] font-bold leading-tight whitespace-nowrap sm:text-[9.5px]",
                            detectiveMark
                              ? "border-rose-400 bg-[#7F1D1D] text-rose-50"
                              : "border-emerald-400 bg-[#14532D] text-emerald-50",
                          )}
                        >
                          <Search className="h-2.5 w-2.5 shrink-0" />
                          {detectiveMark ? "مافيا" : "بريء"}
                        </span>
                      </div>
                    ) : null}
                  </div>
                </>
              );

              return isSelectable ? (
                <button
                  key={player.id}
                  type="button"
                  style={seatPositionStyle}
                  onClick={() => onSelectTarget(player.id)}
                  aria-pressed={isSelected}
                  aria-label={`${player.name} — ${player.dialect}`}
                  className={seatClasses}
                >
                  {seatContent}
                </button>
              ) : (
                <div
                  key={player.id}
                  style={seatPositionStyle}
                  className={seatClasses}
                >
                  {seatContent}
                </div>
              );
            })}
          </div>
        </section>

      </main>

      {/* Collapsible Round Log Drawer / Bottom Sheet (closed by default) */}
      {isLogOpen ? (
        <div
          className="fixed inset-0 z-40 flex flex-col justify-end bg-black/60 sm:flex-row sm:justify-start"
          onClick={() => setIsLogOpen(false)}
        >
          <aside
            id="mafia-round-log-drawer"
            role="dialog"
            aria-modal="true"
            aria-label="سجل الجولة"
            onClick={(e) => e.stopPropagation()}
            className="flex max-h-[72dvh] w-full flex-col rounded-t-3xl border-t border-[#243044] bg-[#0A0F17] sm:h-dvh sm:max-h-none sm:w-[380px] sm:rounded-none sm:rounded-e-3xl sm:border-e sm:border-t-0"
          >
            <div className="flex shrink-0 items-center justify-between border-b border-[#1C2635] px-4 py-3 sm:px-5">
              <div className="flex min-w-0 items-center gap-2">
                <ScrollText strokeWidth={1.8} className="h-4 w-4 shrink-0 text-[#C9A063]" />
                <h2 className="text-[14px] font-bold text-[#F3EFE6]">
                  سجل الجولة
                </h2>
                <span className="text-[12px] text-[#94A3B8] tabular-nums">
                  · {visibleLogEvents.length} حدث
                </span>
              </div>
              <button
                type="button"
                onClick={() => setIsLogOpen(false)}
                aria-label="إغلاق السجل"
                className={cn(
                  "grid h-9 w-9 shrink-0 place-items-center rounded-full text-[#CBD5E1] transition-colors hover:bg-white/10 hover:text-[#F3EFE6]",
                  FOCUS_RING,
                )}
              >
                <X strokeWidth={1.85} className="h-4 w-4" />
              </button>
            </div>

            <div className="flex-1 space-y-2 overflow-y-auto px-3.5 pt-3 pb-[max(1rem,env(safe-area-inset-bottom))] sm:px-4">
              {visibleLogEvents.map((event) => {
                const isSpeech = event.kind === "speech" || event.kind === "last_words";
                if (!isSpeech) {
                  return (
                    <div
                      key={event.id}
                      className={cn(
                        "flex items-start gap-2 rounded-xl border px-3 py-2 text-[12.5px] leading-relaxed",
                        event.kind === "elimination"
                          ? "border-rose-400/30 bg-rose-500/10 text-[#F3EFE6]"
                          : event.kind === "investigation"
                            ? "border-sky-400/30 bg-sky-500/10 text-[#F3EFE6]"
                            : event.kind === "verdict"
                              ? "border-[#C9A063]/40 bg-[#C9A063]/12 font-medium text-[#F3EFE6]"
                              : "border-[#1E293B] bg-[#0E131D] text-[#CBD5E1]",
                      )}
                    >
                      <span className="mt-0.5">
                        <EventIcon kind={event.kind} />
                      </span>
                      <p className="min-w-0 flex-1 break-words">{event.text}</p>
                    </div>
                  );
                }

                const dotColor = event.speakerId
                  ? getCharacterAccentDot(event.speakerId)
                  : event.speakerColor ?? "#94A3B8";

                return (
                  <article
                    key={event.id}
                    className="flex items-start gap-2.5 rounded-2xl border border-[#1E293B] bg-[#0E131D] px-3.5 py-2.5"
                  >
                    <span
                      aria-hidden="true"
                      style={{ backgroundColor: dotColor }}
                      className="mt-1.5 h-2.5 w-2.5 shrink-0 rounded-full"
                    />
                    <div className="min-w-0 flex-1">
                      <div className="flex flex-wrap items-baseline gap-1.5">
                        <span className="text-[13px] font-bold text-[#F3EFE6]">
                          {event.speakerName}
                        </span>
                        {event.kind === "last_words" ? (
                          <span className="text-[11px] font-medium text-rose-400">
                            كلمة أخيرة
                          </span>
                        ) : event.speakerMeta ? (
                          <span className="text-[11px] text-[#94A3B8]">
                            {event.speakerMeta}
                          </span>
                        ) : null}
                      </div>
                      <p className="mt-0.5 break-words text-[13px] leading-relaxed text-[#CBD5E1]">
                        {event.text}
                      </p>
                    </div>
                  </article>
                );
              })}
              <div ref={feedEndRef} />
            </div>
          </aside>
        </div>
      ) : null}

      {/* Sticky Safe-Area Adaptive Bottom Action Bar */}
      {/* Brief caption when speech is turned on but the browser lacks Arabic audio */}
      {voiceNotice ? (
        <div
          role="status"
          aria-live="polite"
          className="pointer-events-none fixed inset-x-0 bottom-[calc(5rem+env(safe-area-inset-bottom))] z-30 flex justify-center px-4"
        >
          <p className="rounded-full border border-[#C9A063]/60 bg-[#141B27] px-3.5 py-2 text-[12px] font-medium text-[#F3EFE6]">
            {voiceNotice}
          </p>
        </div>
      ) : null}

      <footer className="sticky bottom-0 z-20 mt-auto border-t border-[#1C2635] bg-[#0B0F18] px-3 pt-2.5 pb-[max(0.75rem,env(safe-area-inset-bottom))] sm:px-5">
        <div className="mx-auto w-full max-w-4xl">
          {state.phase === "game_over" ? (
            <div className="flex items-center gap-2.5">
              <button
                type="button"
                onClick={onPlayAgain}
                className={cn(
                  "flex h-11 flex-1 items-center justify-center rounded-full bg-[#C9A063] px-5 text-[14px] font-bold text-[#0B0F19] whitespace-nowrap hover:bg-[#D4AD72]",
                  FOCUS_RING,
                )}
              >
                العب تاني
              </button>
              <button
                type="button"
                onClick={onBackToSetup}
                className={cn(
                  "flex h-11 shrink-0 items-center justify-center rounded-full border border-white/12 bg-white/6 px-4 text-[13px] font-semibold text-[#F3EFE6] whitespace-nowrap hover:bg-white/12",
                  FOCUS_RING,
                )}
              >
                الإعدادات
              </button>
            </div>
          ) : autoControlled ? (
            <div className="flex min-h-10 items-center justify-between gap-2.5">
              <p className="min-w-0 flex-1 truncate text-[12.5px] text-[#94A3B8]">
                {autoPaused ? "التشغيل التلقائي متوقف" : autoStatusText}
              </p>
              {autoPaused ? (
                <button
                  type="button"
                  onClick={onToggleAutoPaused}
                  className={cn(
                    "inline-flex h-10 shrink-0 items-center gap-1.5 rounded-full border border-[#2A3648] bg-white/6 px-3.5 text-[12px] font-semibold text-[#F3EFE6] whitespace-nowrap hover:bg-white/12",
                    FOCUS_RING,
                  )}
                >
                  <Play strokeWidth={1.9} className="h-3.5 w-3.5" aria-hidden="true" />
                  <span>متابعة</span>
                </button>
              ) : showSkip ? (
                <button
                  type="button"
                  onClick={onSkipAuto}
                  className={cn(
                    "inline-flex h-10 shrink-0 items-center rounded-full px-3 text-[12px] font-medium text-[#94A3B8] underline decoration-[#94A3B8]/50 underline-offset-4 transition-colors hover:text-[#F3EFE6] motion-reduce:transition-none",
                    FOCUS_RING,
                  )}
                >
                  تخطي
                </button>
              ) : null}
            </div>
          ) : (
            <>
              {state.phase === "night" && humanHasNightAction && human ? (
                <div className="flex items-center justify-between gap-2.5">
                  <p className="min-w-0 flex-1 truncate text-[12.5px] text-[#CBD5E1]">
                    {selectedPlayer
                      ? `المختار: ${selectedPlayer.name}`
                      : ROLE_META[human.role].nightPrompt}
                  </p>
                  <button
                    type="button"
                    disabled={!state.selectedTargetId}
                    onClick={onConfirmNight}
                    className={cn(
                      "inline-flex h-10 shrink-0 items-center justify-center rounded-full bg-[#C9A063] px-5 text-[13px] font-bold text-[#0B0F19] whitespace-nowrap transition-opacity hover:bg-[#D4AD72] disabled:opacity-45",
                      FOCUS_RING,
                    )}
                  >
                    تأكيد الاختيار
                  </button>
                </div>
              ) : null}

              {state.phase === "discussion" &&
              state.mode === "play" &&
              humanAlive &&
              isHumanDiscussionTurn(state) ? (
                <form
                  onSubmit={handleSpeechSubmit}
                  className="flex items-center gap-2"
                >
                  <input
                    type="text"
                    dir="auto"
                    name="mafia-speech"
                    autoComplete="off"
                    enterKeyHint="send"
                    value={speechDraft}
                    onChange={(e) => setSpeechDraft(e.target.value)}
                    placeholder="دورك الآن — اكتب رأيك أو اتهامك…"
                    aria-label="رسالتك في النقاش"
                    className={cn(
                      "h-10 min-w-0 flex-1 rounded-full border border-[#2A3648] bg-[#0F1521] px-4 text-[13.5px] text-[#F3EFE6] placeholder:text-[#94A3B8] focus:border-[#C9A063]",
                      FOCUS_RING,
                    )}
                  />
                  <button
                    type="submit"
                    disabled={!speechDraft.trim()}
                    aria-label="إرسال"
                    className={cn(
                      "grid h-10 w-10 shrink-0 place-items-center rounded-full bg-[#C9A063] text-[#0B0F19] transition-opacity hover:bg-[#D4AD72] disabled:opacity-40",
                      FOCUS_RING,
                    )}
                  >
                    <ArrowUp strokeWidth={2.2} className="h-4 w-4" aria-hidden="true" />
                  </button>
                  <button
                    type="button"
                    onClick={onAdvanceDiscussion}
                    className={cn(
                      "inline-flex h-10 shrink-0 items-center rounded-full border border-white/12 bg-white/6 px-3.5 text-[12.5px] font-semibold text-[#F3EFE6] whitespace-nowrap hover:bg-white/12",
                      FOCUS_RING,
                    )}
                  >
                    تخطي دوري
                  </button>
                </form>
              ) : null}

              {state.phase === "voting" && humanCanVote ? (
                <div className="flex items-center justify-between gap-2.5">
                  <p className="min-w-0 flex-1 truncate text-[12.5px] text-[#CBD5E1]">
                    {selectedPlayer
                      ? `تصويتك ضد: ${selectedPlayer.name}`
                      : "اضغط على بطاقة لاعب للتصويت"}
                  </p>
                  <button
                    type="button"
                    disabled={!state.selectedTargetId}
                    onClick={onConfirmVote}
                    className={cn(
                      "inline-flex h-10 shrink-0 items-center justify-center rounded-full bg-[#C9A063] px-5 text-[13px] font-bold text-[#0B0F19] whitespace-nowrap transition-opacity hover:bg-[#D4AD72] disabled:opacity-45",
                      FOCUS_RING,
                    )}
                  >
                    تأكيد التصويت
                  </button>
                </div>
              ) : null}
            </>
          )}
        </div>
      </footer>
    </div>
  );
}
