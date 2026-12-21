"use client";

import { useEffect, useRef, useState } from "react";
import Link from "next/link";
import {
  ArrowLeft,
  ArrowUp,
  Check,
  ChevronRight,
  Gavel,
  MessageSquare,
  Moon,
  RotateCcw,
  ScrollText,
  Search,
  Shield,
  Skull,
  Sun,
  Trophy,
  UserX,
  Vote,
  X,
} from "lucide-react";
import {
  PHASE_META,
  ROLE_META,
  getValidNightTargets,
  getValidVoteTargets,
} from "@/components/mafia/mock-data";
import {
  CharacterAvatar,
  getCharacterAccentDot,
} from "@/components/mafia/character-avatar";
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
  onAdvanceMorning: () => void;
  onAdvanceDiscussion: () => void;
  onSendSpeech: (text: string) => void;
  onConfirmVote: () => void;
  onFinishLastWords: () => void;
  onPlayAgain: () => void;
  onBackToSetup: () => void;
}

const FOCUS_RING =
  "[-webkit-tap-highlight-color:transparent] outline-none focus:outline-none focus-visible:ring-2 focus-visible:ring-[#C9A063]/60 focus-visible:ring-offset-2 focus-visible:ring-offset-[#0B0F19]";

function getRoomBackdropStyle(phase: MafiaPhase): React.CSSProperties {
  if (phase === "morning" || phase === "discussion") {
    return {
      backgroundColor: "#0B0F19",
      backgroundImage:
        "radial-gradient(ellipse 84% 52% at 50% 30%, rgba(201, 160, 99, 0.14) 0%, rgba(120, 86, 52, 0.08) 42%, transparent 74%), radial-gradient(ellipse 90% 42% at 50% 100%, rgba(26, 33, 50, 0.58) 0%, transparent 70%), linear-gradient(180deg, #0B0F19 0%, #111622 52%, #141926 100%)",
    };
  }
  if (phase === "last_words") {
    return {
      backgroundColor: "#0B0F19",
      backgroundImage:
        "radial-gradient(ellipse 76% 48% at 50% 32%, rgba(153, 72, 72, 0.14) 0%, rgba(30, 22, 34, 0.1) 45%, transparent 75%), linear-gradient(180deg, #0B0F19 0%, #0F1420 55%, #141926 100%)",
    };
  }
  if (phase === "game_over") {
    return {
      backgroundColor: "#0B0F19",
      backgroundImage:
        "radial-gradient(ellipse 82% 50% at 50% 26%, rgba(201, 160, 99, 0.16) 0%, rgba(34, 42, 62, 0.1) 46%, transparent 75%), linear-gradient(180deg, #0B0F19 0%, #101522 54%, #141926 100%)",
    };
  }
  // Cooler midnight tone during Night / Voting
  return {
    backgroundColor: "#0B0F19",
    backgroundImage:
      "radial-gradient(ellipse 80% 50% at 50% 30%, rgba(56, 86, 138, 0.17) 0%, rgba(20, 30, 54, 0.12) 45%, transparent 75%), radial-gradient(ellipse 92% 44% at 50% 100%, rgba(8, 12, 22, 0.72) 0%, transparent 72%), linear-gradient(180deg, #0B0F19 0%, #0E1320 54%, #141926 100%)",
  };
}

const WOOD_TABLE_OUTER_STYLE: React.CSSProperties = {
  backgroundImage:
    "radial-gradient(ellipse 78% 68% at 50% 22%, #6D462C 0%, #5A3924 44%, #3A2316 100%)",
  boxShadow:
    "0 24px 48px -18px rgba(0, 0, 0, 0.8), 0 0 0 1px rgba(122, 78, 50, 0.6), inset 0 2px 3px rgba(255, 221, 184, 0.14), inset 0 -6px 14px rgba(18, 9, 4, 0.65)",
};

const WOOD_TABLE_INNER_STYLE: React.CSSProperties = {
  borderColor: "#7A4E32",
  backgroundImage:
    "repeating-linear-gradient(96deg, rgba(255, 214, 170, 0.02) 0px, rgba(255, 214, 170, 0.02) 2px, transparent 2px, transparent 14px), radial-gradient(ellipse 82% 72% at 50% 28%, #573722 0%, #442A1A 54%, #311D12 100%)",
  boxShadow:
    "inset 0 8px 22px rgba(12, 6, 3, 0.6), inset 0 0 0 1px rgba(201, 160, 99, 0.14)",
};

const NARRATOR_CARD_STYLE: React.CSSProperties = {
  backgroundColor: "#121621",
  boxShadow: "0 12px 28px -10px rgba(0, 0, 0, 0.78)",
};

interface CenterCardContent {
  isSpeech: boolean;
  label: string;
  sublabel?: string;
  accentDot?: string;
  text: string;
}

function getCenterCardContent(state: MafiaGameState): CenterCardContent {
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
        sublabel: latestSpeech.speakerMeta?.split(" · ")[0],
        accentDot: speakerId
          ? getCharacterAccentDot(speakerId)
          : latestSpeech.speakerColor ?? "#E0A94E",
        text: latestSpeech.text,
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
    sublabel: PHASE_META[state.phase].label,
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
  { mx: "50%", my: "90%", dx: "50%", dy: "89%" },
  { mx: "15%", my: "75%", dx: "13.5%", dy: "69.5%" },
  { mx: "15%", my: "25%", dx: "13.5%", dy: "30.5%" },
  { mx: "50%", my: "10%", dx: "50%", dy: "11%" },
  { mx: "85%", my: "25%", dx: "86.5%", dy: "30.5%" },
  { mx: "85%", my: "75%", dx: "86.5%", dy: "69.5%" },
];

// Clockwise starting at bottom-center with balanced 2-top / 2-upper / 2-lower mobile ring
const SEATS_7: SeatCoord[] = [
  { mx: "50%", my: "91%", dx: "50%", dy: "89%" },
  { mx: "15%", my: "74%", dx: "16.5%", dy: "74%" },
  { mx: "15%", my: "31%", dx: "8.5%", dy: "41%" },
  { mx: "30%", my: "9%", dx: "31.5%", dy: "14.5%" },
  { mx: "70%", my: "9%", dx: "68.5%", dy: "14.5%" },
  { mx: "85%", my: "31%", dx: "91.5%", dy: "41%" },
  { mx: "85%", my: "74%", dx: "83.5%", dy: "74%" },
];

const ROLE_PILL_STYLES: Record<MafiaRole, string> = {
  mafia: "border-rose-400/45 bg-rose-500/20 text-rose-200",
  doctor: "border-emerald-400/45 bg-emerald-500/20 text-emerald-200",
  detective: "border-cyan-400/45 bg-cyan-500/20 text-cyan-200",
  villager: "border-slate-400/35 bg-slate-500/20 text-slate-200",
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
  onAdvanceMorning,
  onAdvanceDiscussion,
  onSendSpeech,
  onConfirmVote,
  onFinishLastWords,
  onPlayAgain,
  onBackToSetup,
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

  const remainingSpeakers = Math.max(
    0,
    state.discussionQueue.length - state.discussionCursor,
  );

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
  const seatCoords = state.players.length === 7 ? SEATS_7 : SEATS_6;
  const selectionTone: "gold" | "crimson" =
    state.phase === "voting" || (state.phase === "night" && human?.role === "mafia")
      ? "crimson"
      : "gold";

  return (
    <div
      dir="rtl"
      style={getRoomBackdropStyle(state.phase)}
      className="flex min-h-dvh w-full flex-col overflow-x-hidden text-[#F3EFE6]"
    >
      {/* Minimal dark top bar */}
      <header className="sticky top-0 z-20 border-b border-white/10 bg-[#0E1320]">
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
            <span className="inline-flex shrink-0 items-center gap-1.5 font-bold text-[#F3EFE6] whitespace-nowrap">
              <PhaseIcon phase={state.phase} className="h-4 w-4 text-[#C9A063]" />
              <span>{PHASE_META[state.phase].label}</span>
            </span>
            <span aria-hidden="true" className="text-[#94A3B8]/55">
              ·
            </span>
            <span className="truncate text-[12px] font-medium text-[#94A3B8] tabular-nums whitespace-nowrap sm:text-[12.5px]">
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
                "inline-flex h-10 shrink-0 items-center gap-1.5 rounded-full border px-2.5 text-[12px] font-semibold whitespace-nowrap transition-colors motion-reduce:transition-none sm:px-3",
                isLogOpen
                  ? "border-[#C9A063]/65 bg-[#C9A063]/14 text-[#F3EFE6]"
                  : "border-white/10 bg-white/[0.04] text-[#CBD5E1] hover:border-white/20 hover:text-[#F3EFE6]",
                FOCUS_RING,
              )}
            >
              <ScrollText strokeWidth={1.75} className="h-4 w-4 shrink-0 text-[#C9A063]" />
              <span>السجل</span>
              <span className="text-[11px] font-medium text-[#94A3B8] tabular-nums">
                {state.events.length}
              </span>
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
                className="absolute end-0 top-11 z-30 w-52 rounded-2xl border border-white/12 bg-[#121621] p-2.5 shadow-xl"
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
              "rounded-2xl border p-4 text-center sm:p-5",
              state.winner === "town"
                ? "border-emerald-400/35 bg-emerald-500/12"
                : "border-rose-400/35 bg-rose-500/12",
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
                ? "h-[580px] sm:h-[452px] md:h-[490px]"
                : "h-[520px] sm:h-[440px] md:h-[476px]",
            )}
          >
            {/* 2D Oval Wooden Roundtable centered behind the seats */}
            <div
              style={WOOD_TABLE_OUTER_STYLE}
              className={cn(
                "absolute inset-x-[34px] rounded-[50%] p-2.5 sm:inset-x-[66px] sm:inset-y-[58px] sm:p-3.5 md:inset-x-[76px] md:inset-y-[66px]",
                state.players.length === 7
                  ? "top-[64px] bottom-[62px]"
                  : "inset-y-[58px]",
              )}
            >
              <div
                style={WOOD_TABLE_INNER_STYLE}
                className="h-full w-full rounded-[50%] border"
              />
            </div>

            {/* Centered Live Speech / Narrator (الراوي) Card inside the wooden table */}
            <div
              style={NARRATOR_CARD_STYLE}
              role="status"
              aria-live="polite"
              className={cn(
                "absolute left-1/2 z-10 w-[min(212px,74%)] -translate-x-1/2 -translate-y-1/2 rounded-2xl border px-3 py-2.5 text-center transition-colors duration-200 motion-reduce:transition-none sm:w-[286px] sm:px-5 sm:py-3.5 md:w-[324px]",
                centerCard.isSpeech
                  ? "border-[#E0A94E]/85 shadow-[0_0_0_1px_rgba(224,169,78,0.22),0_12px_28px_-10px_rgba(0,0,0,0.82)]"
                  : "border-[#C9A063]/80",
                state.players.length === 7
                  ? "top-[52.5%] sm:top-1/2"
                  : "top-1/2",
              )}
            >
              <p className="inline-flex max-w-full items-center justify-center gap-1.5 text-[11px] font-bold tracking-wide sm:text-[11.5px]">
                {centerCard.isSpeech && centerCard.accentDot ? (
                  <span
                    aria-hidden="true"
                    style={{ backgroundColor: centerCard.accentDot }}
                    className="h-2 w-2 shrink-0 rounded-full"
                  />
                ) : null}
                <span
                  className={cn(
                    "truncate",
                    centerCard.isSpeech ? "text-[#F3EFE6]" : "text-[#C9A063]",
                  )}
                >
                  {centerCard.label}
                </span>
                {centerCard.sublabel ? (
                  <>
                    <span aria-hidden="true" className="text-[#C9A063]/50">
                      ·
                    </span>
                    <span className="truncate font-medium text-[#94A3B8]">
                      {centerCard.sublabel}
                    </span>
                  </>
                ) : null}
              </p>
              <div
                aria-hidden="true"
                className={cn(
                  "mx-auto my-1.5 h-px w-10 sm:my-2",
                  centerCard.isSpeech ? "bg-[#E0A94E]/45" : "bg-[#C9A063]/35",
                )}
              />
              <p className="line-clamp-4 break-words text-[11.5px] font-medium leading-relaxed text-[#F3EFE6] sm:text-[13px]">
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
                "group absolute z-20 flex w-[84px] -translate-x-1/2 -translate-y-1/2 flex-col items-center rounded-2xl p-0.5 transition-transform duration-150 motion-reduce:transition-none motion-reduce:transform-none sm:w-[104px] md:w-[114px]",
                "left-[var(--mx)] top-[var(--my)] sm:left-[var(--dx)] sm:top-[var(--dy)]",
                isSpeaking && !isSelected && "z-30 scale-[1.04]",
                isSelected && "z-30 scale-[1.04]",
                isSelectable && "cursor-pointer hover:scale-[1.03]",
                FOCUS_RING,
              );

              const nameplateClasses = cn(
                "relative z-10 -mt-2 w-full rounded-xl border bg-[#10141F] px-1.5 py-1 text-center transition-colors motion-reduce:transition-none sm:px-2 sm:py-1.5",
                !player.alive
                  ? "border-white/10 opacity-75"
                  : seatSelectedTone === "crimson"
                    ? "border-rose-400 ring-1 ring-rose-400/50"
                    : seatSelectedTone === "gold"
                      ? "border-[#C9A063] ring-1 ring-[#C9A063]/50"
                      : isSpeaking
                        ? "border-[#E0A94E] shadow-[0_0_0_2px_rgba(224,169,78,0.28),0_0_14px_rgba(224,169,78,0.26)]"
                        : isSelectable
                          ? "border-white/16 group-hover:border-[#C9A063]/65"
                          : "border-white/12",
              );

              const seatContent = (
                <>
                  {/* Character SVG + corner status badges */}
                  <div className="relative flex items-center justify-center">
                    <CharacterAvatar
                      characterId={player.id}
                      name={player.name}
                      showChair
                      dimmed={!player.alive}
                      speaking={isSpeaking && player.alive}
                      selectedTone={seatSelectedTone}
                      className="h-[62px] w-[58px] sm:h-[74px] sm:w-[68px] md:h-[82px] md:w-[76px]"
                    />

                    {/* Selection check marker */}
                    {isSelected ? (
                      <span
                        aria-hidden="true"
                        className={cn(
                          "absolute -end-0.5 top-0 grid h-5 w-5 place-items-center rounded-full border border-[#0B0F19] shadow-sm",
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
                  <div className={nameplateClasses}>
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
                              ? "border-rose-400/45 bg-rose-500/20 text-rose-200"
                              : "border-emerald-400/45 bg-emerald-500/20 text-emerald-200",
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
            className="flex max-h-[72dvh] w-full flex-col rounded-t-3xl border-t border-white/12 bg-[#0E1320] shadow-2xl sm:h-dvh sm:max-h-none sm:w-[380px] sm:rounded-none sm:rounded-e-3xl sm:border-e sm:border-t-0"
          >
            <div className="flex shrink-0 items-center justify-between border-b border-white/10 px-4 py-3 sm:px-5">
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
                              : "border-white/10 bg-[#121621] text-[#CBD5E1]",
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
                    className="flex items-start gap-2.5 rounded-2xl border border-white/10 bg-[#121621] px-3.5 py-2.5"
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
      <footer className="sticky bottom-0 z-20 border-t border-white/10 bg-[#0E1320] px-3 pt-2.5 pb-[max(0.75rem,env(safe-area-inset-bottom))] shadow-[0_-10px_28px_-14px_rgba(0,0,0,0.75)] sm:px-5">
        <div className="mx-auto w-full max-w-4xl">
          {state.phase === "night" ? (
            humanHasNightAction && human ? (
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
            ) : (
              <div className="flex items-center justify-between gap-2.5">
                <p className="min-w-0 flex-1 truncate text-[12.5px] text-[#94A3B8]">
                  الليل يخيم على القرية… اضغط لكشف أحداث الصباح
                </p>
                <button
                  type="button"
                  onClick={onConfirmNight}
                  className={cn(
                    "inline-flex h-10 shrink-0 items-center gap-1.5 rounded-full bg-[#C9A063] px-5 text-[13px] font-bold text-[#0B0F19] whitespace-nowrap hover:bg-[#D4AD72]",
                    FOCUS_RING,
                  )}
                >
                  <span>التالي</span>
                  <ArrowLeft className="h-3.5 w-3.5" />
                </button>
              </div>
            )
          ) : null}

          {state.phase === "morning" ? (
            <div className="flex items-center justify-between gap-2.5">
              <p className="min-w-0 flex-1 truncate text-[12.5px] text-[#CBD5E1]">
                {state.lastNightSummary?.saved
                  ? "نجا الجميع الليلة بفضل حماية الطبيب"
                  : "انتقل إلى النقاش لسماع آراء اللاعبين"}
              </p>
              <button
                type="button"
                onClick={onAdvanceMorning}
                className={cn(
                  "inline-flex h-10 shrink-0 items-center gap-1.5 rounded-full bg-[#C9A063] px-5 text-[13px] font-bold text-[#0B0F19] whitespace-nowrap hover:bg-[#D4AD72]",
                  FOCUS_RING,
                )}
              >
                <span>التالي</span>
                <ArrowLeft className="h-3.5 w-3.5" />
              </button>
            </div>
          ) : null}

          {state.phase === "discussion" ? (
            state.mode === "play" && humanAlive ? (
              <form
                onSubmit={handleSpeechSubmit}
                className="flex items-center gap-2"
              >
                <input
                  type="text"
                  dir="auto"
                  value={speechDraft}
                  onChange={(e) => setSpeechDraft(e.target.value)}
                  placeholder="اكتب رأيك أو اتهامك…"
                  aria-label="رسالتك في النقاش"
                  className={cn(
                    "h-10 min-w-0 flex-1 rounded-full border border-white/12 bg-[#141A29] px-4 text-[13.5px] text-[#F3EFE6] placeholder:text-[#94A3B8] focus:border-[#C9A063]/65",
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
                  <ArrowUp strokeWidth={2.2} className="h-4 w-4" />
                </button>
                <button
                  type="button"
                  onClick={onAdvanceDiscussion}
                  className={cn(
                    "inline-flex h-10 shrink-0 items-center rounded-full border border-white/12 bg-white/6 px-3.5 text-[12.5px] font-semibold text-[#F3EFE6] whitespace-nowrap hover:bg-white/12",
                    FOCUS_RING,
                  )}
                >
                  {remainingSpeakers > 0 ? "التالي" : "للتصويت"}
                </button>
              </form>
            ) : (
              <div className="flex items-center justify-between gap-2.5">
                <p className="min-w-0 flex-1 truncate text-[12.5px] text-[#94A3B8] tabular-nums">
                  {remainingSpeakers > 0
                    ? `متبقي ${remainingSpeakers} متحدث في هذه الجولة`
                    : "انتهت جميع المداخلات — جاهز للتصويت"}
                </p>
                <button
                  type="button"
                  onClick={onAdvanceDiscussion}
                  className={cn(
                    "inline-flex h-10 shrink-0 items-center gap-1.5 rounded-full bg-[#C9A063] px-5 text-[13px] font-bold text-[#0B0F19] whitespace-nowrap hover:bg-[#D4AD72]",
                    FOCUS_RING,
                  )}
                >
                  <span>{remainingSpeakers > 0 ? "الدور التالي" : "إلى التصويت"}</span>
                  <ArrowLeft className="h-3.5 w-3.5" />
                </button>
              </div>
            )
          ) : null}

          {state.phase === "voting" ? (
            humanCanVote ? (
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
            ) : (
              <div className="flex items-center justify-between gap-2.5">
                <p className="min-w-0 flex-1 truncate text-[12.5px] text-[#94A3B8]">
                  اللاعبون يحسمون تصويت الجولة…
                </p>
                <button
                  type="button"
                  onClick={onConfirmVote}
                  className={cn(
                    "inline-flex h-10 shrink-0 items-center gap-1.5 rounded-full bg-[#C9A063] px-5 text-[13px] font-bold text-[#0B0F19] whitespace-nowrap hover:bg-[#D4AD72]",
                    FOCUS_RING,
                  )}
                >
                  <span>التالي</span>
                  <ArrowLeft className="h-3.5 w-3.5" />
                </button>
              </div>
            )
          ) : null}

          {state.phase === "last_words" ? (
            <div className="flex items-center justify-between gap-2.5">
              <p className="min-w-0 flex-1 truncate text-[12.5px] text-[#CBD5E1]">
                حان وقت الكلمة الأخيرة قبل بداية الجولة التالية
              </p>
              <button
                type="button"
                onClick={onFinishLastWords}
                className={cn(
                  "inline-flex h-10 shrink-0 items-center gap-1.5 rounded-full bg-[#C9A063] px-5 text-[13px] font-bold text-[#0B0F19] whitespace-nowrap hover:bg-[#D4AD72]",
                  FOCUS_RING,
                )}
              >
                <span>التالي</span>
                <ArrowLeft className="h-3.5 w-3.5" />
              </button>
            </div>
          ) : null}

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
          ) : null}
        </div>
      </footer>
    </div>
  );
}
