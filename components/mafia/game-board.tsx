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
import {
  PHASE_META,
  ROLE_META,
  getLastWordsText,
  getValidNightTargets,
  getValidVoteTargets,
} from "@/components/mafia/mock-data";
import {
  CharacterAvatar,
  getCharacterAccentDot,
  getCharacterCoat,
} from "@/components/mafia/character-avatar";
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

const ROOM_BACKDROP_STYLE: React.CSSProperties = {
  backgroundColor: "#070B12",
  backgroundImage: "linear-gradient(180deg, #070B12 0%, #0E131D 100%)",
};

const WOOD_TABLE_RIM_STYLE: React.CSSProperties = {
  backgroundColor: "#2D1B10",
};

const WOOD_TABLE_TOP_STYLE: React.CSSProperties = {
  backgroundColor: "#5A3924",
  backgroundImage: "linear-gradient(180deg, #6B452D 0%, #462C1C 100%)",
};

const NARRATOR_CARD_STYLE: React.CSSProperties = {
  backgroundColor: "#0D1119",
};

export interface CenterCardContent {
  isSpeech: boolean;
  label: string;
  accentDot?: string;
  speakerId?: string;
  text: string;
}

export function getCenterCardContent(state: MafiaGameState): CenterCardContent {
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
      return {
        isSpeech: true,
        label: departed.name,
        accentDot: getCharacterAccentDot(departed.id),
        speakerId: departed.id,
        text: getLastWordsText(departed),
      };
    }
  }

  const publicEvents = state.events.filter(
    (event) =>
      event.kind !== "speech" &&
      event.kind !== "last_words" &&
      event.kind !== "investigation" &&
      !(event.kind === "system" && event.text.startsWith("دورك السري")),
  );
  const latestPublic = publicEvents[publicEvents.length - 1];
  return {
    isSpeech: false,
    label: "الراوي",
    text: latestPublic?.text ?? PHASE_META[state.phase].shortHint,
  };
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
): MafiaRole | null {
  if (state.phase === "game_over" || state.mode === "watch") return player.role;
  if (!player.alive && player.revealedRole) return player.revealedRole;
  if (player.isHuman) return player.role;
  return null;
}

export function GameBoard({
  state,
  onSelectTarget,
  onConfirmNight,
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
  const [confirmExitOpen, setConfirmExitOpen] = useState(false);
  const [isLogOpen, setIsLogOpen] = useState(false);
  const feedEndRef = useRef<HTMLDivElement>(null);

  const human = state.players.find((p) => p.isHuman) ?? null;
  const humanAlive = Boolean(human?.alive);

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
    state.phase === "night"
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

  const centerCard = getCenterCardContent(state);
  // Compact phase name for narrow screens so the label never clips with ellipsis.
  const mobilePhaseLabel =
    state.phase === "game_over" ? "النهاية" : PHASE_META[state.phase].label;
  const seatCoords = state.players.length === 7 ? SEATS_7 : SEATS_6;
  const selectionTone: "gold" | "crimson" =
    state.phase === "voting" || (state.phase === "night" && human?.role === "mafia")
      ? "crimson"
      : "gold";

  return (
    <div
      dir="rtl"
      style={ROOM_BACKDROP_STYLE}
      className="flex min-h-dvh w-full flex-col overflow-x-hidden bg-[#070B12] text-[#F3EFE6]"
    >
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
                {state.events.length}
              </span>
            </button>

            <button
              type="button"
              onClick={onToggleMuted}
              aria-pressed={muted}
              aria-label="كتم صوت الراوي"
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
      <main className="mx-auto flex w-full max-w-4xl flex-1 flex-col justify-center gap-3 px-2.5 pt-2.5 pb-4 sm:gap-4 sm:px-5 sm:pt-4 sm:pb-6">
        {/* Quiet 1-line phase guidance */}
        <div className="flex flex-wrap items-center justify-between gap-2 px-0.5 text-[12.5px]">
          <p className="min-w-0 text-[#94A3B8]">
            {state.phase === "night" && humanHasNightAction && human
              ? ROLE_META[human.role].nightPrompt
              : PHASE_META[state.phase].shortHint}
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

        {/* Oval Wooden Roundtable with Seated 2D Characters & Centered Narrator Card */}
        <section aria-label="طاولة اللعبة واللاعبون" className="w-full py-1 sm:py-2">
          <div
            className={cn(
              "relative mx-auto w-full max-w-[360px] sm:max-w-[740px]",
                            state.players.length === 7
                ? "h-[596px] sm:h-[500px] md:h-[524px]"
                : "h-[536px] sm:h-[464px] md:h-[484px]",
          )}
        >
            {/* 2D Oval Wooden Roundtable centered behind the seats */}
            <div
              style={WOOD_TABLE_RIM_STYLE}
              className={cn(
                "absolute inset-x-[32px] rounded-[50%] p-[6px] sm:inset-x-[66px] sm:inset-y-[58px] sm:p-[8px] md:inset-x-[76px] md:inset-y-[66px]",
                state.players.length === 7
                  ? "top-[68px] bottom-[64px]"
                  : "inset-y-[58px]",
              )}
            >
              <div
                style={WOOD_TABLE_TOP_STYLE}
                className="h-full w-full rounded-[50%]"
              />
            </div>

            {/* Centered Live Speech / Narrator (الراوي) Card inside the wooden table */}
            <div
              style={NARRATOR_CARD_STYLE}
              role="status"
              aria-live="polite"
              className={cn(
                "absolute left-1/2 z-10 w-[min(208px,70%)] -translate-x-1/2 -translate-y-1/2 rounded-xl border-[1.5px] border-[#C9A063] px-3 py-2.5 text-center transition-colors duration-200 motion-reduce:transition-none sm:w-[288px] sm:px-4 sm:py-3 md:w-[320px]",
                state.players.length === 7
                  ? "top-[52.5%] sm:top-1/2"
                  : "top-1/2",
              )}
            >
              <p className="flex max-w-full items-center justify-center gap-1.5 text-[11px] font-bold text-[#C9A063] sm:text-[11.5px]">
                {centerCard.isSpeech && centerCard.accentDot ? (
                  <span
                    aria-hidden="true"
                    style={{ backgroundColor: centerCard.accentDot }}
                    className="h-2 w-2 shrink-0 rounded-full"
                  />
                ) : null}
                <span className="truncate">{centerCard.label}</span>
              </p>
              <p className="mt-1 line-clamp-4 break-words text-[11.5px] font-bold leading-relaxed text-[#F3EFE6] sm:text-[13px]">
                {centerCard.text}
              </p>
            </div>

            {/* Seated 2D Mafia Characters around the table perimeter */}
            {state.players.map((player, index) => {
              const coord = seatCoords[index] ?? SEATS_6[index % SEATS_6.length];
              const isSpeaking =
                state.speakingPlayerId === player.id && state.phase !== "game_over";
              const isSelected = state.selectedTargetId === player.id;
              const isSelectable = selectableSet.has(player.id);
              const visibleRole = visibleRoleForPlayer(state, player);
              const detectiveMark = state.detectiveNotes[player.id];
              const accentDot = getCharacterAccentDot(player.id);
              const seatSelectedTone = isSelected ? selectionTone : null;

              const seatPositionStyle = {
                "--mx": coord.mx,
                "--my": coord.my,
                "--dx": coord.dx,
                "--dy": coord.dy,
              } as React.CSSProperties;

              const seatClasses = cn(
                "group absolute z-20 flex w-[86px] -translate-x-1/2 -translate-y-1/2 flex-col items-center rounded-2xl p-0 transition-transform duration-150 motion-reduce:transition-none motion-reduce:transform-none sm:w-[104px] md:w-[112px]",
                "left-[var(--mx)] top-[var(--my)] sm:left-[var(--dx)] sm:top-[var(--dy)]",
                isSpeaking && !isSelected && "z-30 scale-[1.04]",
                isSelected && "z-30 scale-[1.04]",
                isSelectable && "cursor-pointer hover:scale-[1.03]",
                FOCUS_RING,
              );

              const nameplateBorder = !player.alive
                ? "#334155"
                : seatSelectedTone === "crimson"
                  ? "#F43F5E"
                  : seatSelectedTone === "gold"
                    ? "#E0A94E"
                    : isSpeaking
                      ? "#F2C94C"
                      : getCharacterCoat(player.id);

              const nameplateClasses = cn(
                "relative z-10 -mt-1.5 w-full rounded-xl border bg-[#0D121B] px-1.5 py-1 text-center transition-colors motion-reduce:transition-none sm:px-2 sm:py-1.5",
                !player.alive && "opacity-70",
                seatSelectedTone && "border-2",
              );

              const seatContent = (
                <>
                  {/* Character SVG + corner status badges */}
                  <div className="relative flex items-center justify-center">
                    <div
                      className={cn(
                        "rounded-[20px] border-2 p-0.5 transition-colors motion-reduce:transition-none",
                        seatSelectedTone === "crimson"
                          ? "border-[#F43F5E]"
                          : seatSelectedTone === "gold"
                            ? "border-[#E0A94E]"
                            : isSpeaking && player.alive
                              ? "border-[#F2C94C]"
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
                  · {state.events.length} حدث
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
              {state.events.map((event) => {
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
              humanAlive ? (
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
                    placeholder="اكتب رأيك أو اتهامك…"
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
                    للتصويت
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
