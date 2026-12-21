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
  Search,
  Shield,
  Skull,
  Sun,
  Trophy,
  UserX,
  Vote,
} from "lucide-react";
import {
  PHASE_META,
  ROLE_META,
  getValidNightTargets,
  getValidVoteTargets,
} from "@/components/mafia/mock-data";
import { PlayerAvatar } from "@/components/mafia/player-avatar";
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
  "[-webkit-tap-highlight-color:transparent] outline-none focus:outline-none focus-visible:ring-2 focus-visible:ring-accent/45 focus-visible:ring-offset-2 focus-visible:ring-offset-paper";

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
      return <Moon strokeWidth={1.8} className="h-3.5 w-3.5 shrink-0 text-info" />;
    case "morning":
      return <Sun strokeWidth={1.8} className="h-3.5 w-3.5 shrink-0 text-warning" />;
    case "elimination":
      return <UserX strokeWidth={1.8} className="h-3.5 w-3.5 shrink-0 text-danger" />;
    case "investigation":
      return <Search strokeWidth={1.8} className="h-3.5 w-3.5 shrink-0 text-info" />;
    case "vote":
      return <Vote strokeWidth={1.8} className="h-3.5 w-3.5 shrink-0 text-accent" />;
    case "verdict":
      return <Trophy strokeWidth={1.8} className="h-3.5 w-3.5 shrink-0 text-accent" />;
    default:
      return <Shield strokeWidth={1.8} className="h-3.5 w-3.5 shrink-0 text-muted" />;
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

  // Smooth scroll only to latest item inside the feed; respects reduced-motion.
  useEffect(() => {
    const el = feedEndRef.current;
    if (!el) return;
    const reduce =
      typeof window !== "undefined" &&
      typeof window.matchMedia === "function" &&
      window.matchMedia("(prefers-reduced-motion: reduce)").matches;
    el.scrollIntoView({ behavior: reduce ? "auto" : "smooth", block: "nearest" });
  }, [state.events.length]);

  function handleSpeechSubmit(e: React.FormEvent) {
    e.preventDefault();
    const trimmed = speechDraft.trim();
    if (!trimmed) return;
    onSendSpeech(trimmed);
    setSpeechDraft("");
  }

  return (
    <div
      dir="rtl"
      className="flex min-h-dvh w-full flex-col overflow-x-hidden bg-paper text-ink"
    >
      {/* Compact single-row top header */}
      <header className="sticky top-0 z-20 border-b border-line bg-surface">
        <div className="mx-auto flex h-13 w-full max-w-3xl items-center justify-between gap-2 px-2.5 sm:px-5">
          <Link
            href="/"
            aria-label="رجوع"
            title="رجوع"
            className={cn(
              "grid h-10 w-10 shrink-0 place-items-center rounded-full text-ink-soft transition-colors hover:bg-surface-2 hover:text-ink",
              FOCUS_RING,
            )}
          >
            <ChevronRight strokeWidth={1.75} className="h-[22px] w-[22px] shrink-0" />
          </Link>

          <div className="flex min-w-0 items-center gap-2 text-[13.5px]">
            <span className="inline-flex shrink-0 items-center gap-1.5 font-bold text-ink">
              <PhaseIcon phase={state.phase} className="h-4 w-4 text-accent" />
              <span>{PHASE_META[state.phase].label}</span>
            </span>
            <span aria-hidden="true" className="text-muted/60">
              ·
            </span>
            <span className="truncate text-[12.5px] font-medium text-muted tabular-nums">
              الجولة {state.round}
            </span>
          </div>

          <div className="relative shrink-0">
            <button
              type="button"
              onClick={() => setConfirmExitOpen((open) => !open)}
              aria-expanded={confirmExitOpen}
              aria-label="إعادة الإعداد أو الخروج"
              title="إعادة الجولة"
              className={cn(
                "grid h-10 w-10 place-items-center rounded-full text-ink-soft transition-colors hover:bg-surface-2 hover:text-ink",
                FOCUS_RING,
              )}
            >
              <RotateCcw strokeWidth={1.75} className="h-[18px] w-[18px]" />
            </button>

            {confirmExitOpen ? (
              <div
                role="dialog"
                aria-label="تأكيد العودة للإعدادات"
                className="absolute end-0 top-11 z-30 w-52 rounded-2xl border border-line bg-surface p-2.5 shadow-lg"
              >
                <p className="px-1 text-[12.5px] font-medium leading-snug text-ink">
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
                      "flex-1 rounded-xl bg-danger px-2.5 py-1.5 text-[12px] font-bold text-white",
                      FOCUS_RING,
                    )}
                  >
                    خروج
                  </button>
                  <button
                    type="button"
                    onClick={() => setConfirmExitOpen(false)}
                    className={cn(
                      "flex-1 rounded-xl border border-line bg-surface-2 px-2.5 py-1.5 text-[12px] font-medium text-ink",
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

      {/* Main content: Player grid + compact discussion/event feed */}
      <main className="mx-auto flex w-full max-w-3xl flex-1 flex-col gap-5 px-3.5 pt-3.5 pb-6 sm:px-5 sm:pt-5">
        {/* Quiet 1-line phase guidance */}
        <div className="flex flex-wrap items-center justify-between gap-2 px-0.5 text-[12.5px]">
          <p className="min-w-0 text-muted">
            {state.phase === "night" && humanHasNightAction && human
              ? ROLE_META[human.role].nightPrompt
              : PHASE_META[state.phase].shortHint}
          </p>
          {human ? (
            <span className="shrink-0 text-[12px] font-semibold text-ink-soft">
              دورك:{" "}
              <span className="text-accent">{ROLE_META[human.role].label}</span>
            </span>
          ) : (
            <span className="shrink-0 text-[12px] font-medium text-muted">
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
                ? "border-success/30 bg-success/8"
                : "border-danger/30 bg-danger/8",
            )}
          >
            <div className="inline-flex items-center gap-2 text-[18px] font-bold text-ink sm:text-[20px]">
              <Trophy
                strokeWidth={1.9}
                className={cn(
                  "h-5 w-5",
                  state.winner === "town" ? "text-success" : "text-danger",
                )}
              />
              <span>
                {state.winner === "town" ? "فوز أهل المدينة" : "فوز المافيا"}
              </span>
            </div>
            <p className="mt-1 text-[13px] text-muted">
              {state.winner === "town"
                ? "تم كشف جميع أفراد المافيا وإنقاذ القرية بنجاح."
                : "استطاعت المافيا فرض سيطرتها على القرية."}
            </p>
          </section>
        ) : null}

        {/* Responsive Player Grid: 2 cols mobile, 3 cols desktop */}
        <section aria-label="اللاعبون">
          <div className="grid grid-cols-2 gap-2.5 md:grid-cols-3 sm:gap-3">
            {state.players.map((player, index) => {
              const isLastOdd =
                state.players.length === 7 && index === state.players.length - 1;
              const isSpeaking = state.speakingPlayerId === player.id && state.phase !== "game_over";
              const isSelected = state.selectedTargetId === player.id;
              const isSelectable = selectableSet.has(player.id);
              const visibleRole = visibleRoleForPlayer(state, player);
              const detectiveMark = state.detectiveNotes[player.id];

              const cardClasses = cn(
                "relative flex min-w-0 flex-col gap-2 rounded-2xl border p-3 text-right transition-colors motion-reduce:transition-none",
                isLastOdd &&
                  "col-span-2 mx-auto w-full max-w-[calc(50%-0.3125rem)] md:col-span-1 md:col-start-2 md:max-w-none",
                !player.alive
                  ? "border-line bg-surface-2/60 opacity-60"
                  : isSelected
                    ? "border-accent bg-accent/10"
                    : isSpeaking
                      ? "border-accent/60 bg-accent/5 ring-2 ring-accent/35"
                      : isSelectable
                        ? "border-line bg-surface hover:border-accent/55 hover:bg-surface-2"
                        : "border-line bg-surface",
                isSelectable && "cursor-pointer",
                FOCUS_RING,
              );

              const content = (
                <>
                  {/* Selected check marker */}
                  {isSelected ? (
                    <span
                      aria-hidden="true"
                      className="absolute start-2.5 top-2.5 grid h-5 w-5 place-items-center rounded-full bg-accent text-accent-fg"
                    >
                      <Check strokeWidth={2.6} className="h-3 w-3" />
                    </span>
                  ) : null}

                  <div className="flex min-w-0 items-center gap-2.5">
                    <PlayerAvatar
                      shape={player.avatarShape}
                      color={player.avatarColor}
                      tint={player.avatarTint}
                      size="md"
                      dimmed={!player.alive}
                    />
                    <div className="min-w-0 flex-1">
                      <p
                        className={cn(
                          "truncate text-[14px] font-bold leading-snug",
                          player.alive ? "text-ink" : "line-through text-muted",
                        )}
                      >
                        {player.name}
                      </p>
                      <p className="truncate text-[11.5px] text-muted">
                        {player.dialect}
                        <span className="mx-1 opacity-60" aria-hidden="true">
                          ·
                        </span>
                        {player.style}
                      </p>
                    </div>
                  </div>

                  {/* Single quiet status/role footer line */}
                  <div className="flex min-h-[20px] flex-wrap items-center justify-between gap-1.5 border-t border-line/60 pt-2 text-[11px]">
                    {visibleRole ? (
                      <span
                        className={cn(
                          "font-semibold",
                          visibleRole === "mafia"
                            ? "text-danger"
                            : visibleRole === "detective"
                              ? "text-info"
                              : visibleRole === "doctor"
                                ? "text-success"
                                : "text-muted",
                        )}
                      >
                        {ROLE_META[visibleRole].label}
                      </span>
                    ) : detectiveMark !== undefined ? (
                      <span
                        className={cn(
                          "inline-flex items-center gap-1 font-semibold",
                          detectiveMark ? "text-danger" : "text-success",
                        )}
                      >
                        <Search className="h-3 w-3 shrink-0" />
                        {detectiveMark ? "مافيا" : "بريء"}
                      </span>
                    ) : (
                      <span className="text-muted/80">دور سري</span>
                    )}

                    {!player.alive ? (
                      <span className="inline-flex items-center gap-1 text-muted">
                        <Skull className="h-3 w-3 shrink-0" />
                        خارج اللعبة
                      </span>
                    ) : isSelected ? (
                      <span className="font-semibold text-accent">مختار</span>
                    ) : isSpeaking ? (
                      <span className="inline-flex items-center gap-1 font-semibold text-accent">
                        <MessageSquare className="h-3 w-3 shrink-0" />
                        يتحدث
                      </span>
                    ) : isSelectable ? (
                      <span className="text-muted">اضغط للاختيار</span>
                    ) : (
                      <span className="text-muted/75">على قيد الحياة</span>
                    )}
                  </div>
                </>
              );

              return isSelectable ? (
                <button
                  key={player.id}
                  type="button"
                  onClick={() => onSelectTarget(player.id)}
                  aria-pressed={isSelected}
                  className={cardClasses}
                >
                  {content}
                </button>
              ) : (
                <div key={player.id} className={cardClasses}>
                  {content}
                </div>
              );
            })}
          </div>
        </section>

        {/* Compact Discussion & Event Feed */}
        <section aria-label="مجريات الجولة" className="flex flex-1 flex-col gap-2.5">
          <div className="flex items-center justify-between px-0.5">
            <h2 className="text-[12.5px] font-semibold text-ink-soft">
              سجل الجولة
            </h2>
            <span className="text-[11.5px] text-muted tabular-nums">
              {state.events.length} حدث
            </span>
          </div>

          <div className="space-y-2">
            {state.events.map((event) => {
              const isSpeech = event.kind === "speech" || event.kind === "last_words";
              if (!isSpeech) {
                return (
                  <div
                    key={event.id}
                    className={cn(
                      "flex items-start gap-2 rounded-xl border px-3 py-2 text-[12.5px] leading-relaxed",
                      event.kind === "elimination"
                        ? "border-danger/25 bg-danger/6 text-ink"
                        : event.kind === "investigation"
                          ? "border-info/25 bg-info/6 text-ink"
                          : event.kind === "verdict"
                            ? "border-accent/30 bg-accent/8 font-medium text-ink"
                            : "border-line bg-surface-2/70 text-ink-soft",
                    )}
                  >
                    <span className="mt-0.5">
                      <EventIcon kind={event.kind} />
                    </span>
                    <p className="min-w-0 flex-1 break-words">{event.text}</p>
                  </div>
                );
              }

              return (
                <article
                  key={event.id}
                  className="flex items-start gap-2.5 rounded-2xl border border-line bg-surface px-3.5 py-2.5"
                >
                  <span
                    aria-hidden="true"
                    style={{ backgroundColor: event.speakerColor ?? "#57534e" }}
                    className="mt-1.5 h-2.5 w-2.5 shrink-0 rounded-full"
                  />
                  <div className="min-w-0 flex-1">
                    <div className="flex flex-wrap items-baseline gap-1.5">
                      <span className="text-[13px] font-bold text-ink">
                        {event.speakerName}
                      </span>
                      {event.kind === "last_words" ? (
                        <span className="text-[11px] font-medium text-danger">
                          كلمة أخيرة
                        </span>
                      ) : event.speakerMeta ? (
                        <span className="text-[11px] text-muted">
                          {event.speakerMeta}
                        </span>
                      ) : null}
                    </div>
                    <p className="mt-0.5 break-words text-[13.5px] leading-relaxed text-ink-soft">
                      {event.text}
                    </p>
                  </div>
                </article>
              );
            })}
            <div ref={feedEndRef} />
          </div>
        </section>
      </main>

      {/* Sticky Safe-Area Adaptive Bottom Action Bar */}
      <footer className="sticky bottom-0 z-20 border-t border-line bg-surface px-3.5 pt-2.5 pb-[max(0.75rem,env(safe-area-inset-bottom))] sm:px-5">
        <div className="mx-auto w-full max-w-3xl">
          {state.phase === "night" ? (
            humanHasNightAction && human ? (
              <div className="flex items-center justify-between gap-2.5">
                <p className="min-w-0 flex-1 truncate text-[12.5px] text-ink-soft">
                  {selectedPlayer
                    ? `المختار: ${selectedPlayer.name}`
                    : ROLE_META[human.role].nightPrompt}
                </p>
                <button
                  type="button"
                  disabled={!state.selectedTargetId}
                  onClick={onConfirmNight}
                  className={cn(
                    "inline-flex h-10 shrink-0 items-center justify-center rounded-full bg-accent px-5 text-[13px] font-bold text-accent-fg whitespace-nowrap transition-opacity disabled:opacity-45",
                    FOCUS_RING,
                  )}
                >
                  تأكيد الاختيار
                </button>
              </div>
            ) : (
              <div className="flex items-center justify-between gap-2.5">
                <p className="min-w-0 flex-1 truncate text-[12.5px] text-muted">
                  الليل يخيم على القرية… اضغط لكشف أحداث الصباح
                </p>
                <button
                  type="button"
                  onClick={onConfirmNight}
                  className={cn(
                    "inline-flex h-10 shrink-0 items-center gap-1.5 rounded-full bg-accent px-5 text-[13px] font-bold text-accent-fg whitespace-nowrap",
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
              <p className="min-w-0 flex-1 truncate text-[12.5px] text-ink-soft">
                {state.lastNightSummary?.saved
                  ? "نجا الجميع الليلة بفضل حماية الطبيب"
                  : "انتقل إلى النقاش لسماع آراء اللاعبين"}
              </p>
              <button
                type="button"
                onClick={onAdvanceMorning}
                className={cn(
                  "inline-flex h-10 shrink-0 items-center gap-1.5 rounded-full bg-accent px-5 text-[13px] font-bold text-accent-fg whitespace-nowrap",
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
                    "h-10 min-w-0 flex-1 rounded-full border border-line bg-surface-2 px-4 text-[13.5px] text-ink placeholder:text-muted focus:border-accent/60",
                    FOCUS_RING,
                  )}
                />
                <button
                  type="submit"
                  disabled={!speechDraft.trim()}
                  aria-label="إرسال"
                  className={cn(
                    "grid h-10 w-10 shrink-0 place-items-center rounded-full bg-accent text-accent-fg transition-opacity disabled:opacity-40",
                    FOCUS_RING,
                  )}
                >
                  <ArrowUp strokeWidth={2.2} className="h-4 w-4" />
                </button>
                <button
                  type="button"
                  onClick={onAdvanceDiscussion}
                  className={cn(
                    "inline-flex h-10 shrink-0 items-center rounded-full border border-line bg-surface-2 px-3.5 text-[12.5px] font-semibold text-ink whitespace-nowrap hover:bg-paper-2",
                    FOCUS_RING,
                  )}
                >
                  {remainingSpeakers > 0 ? "التالي" : "للتصويت"}
                </button>
              </form>
            ) : (
              <div className="flex items-center justify-between gap-2.5">
                <p className="min-w-0 flex-1 truncate text-[12.5px] text-muted tabular-nums">
                  {remainingSpeakers > 0
                    ? `متبقي ${remainingSpeakers} متحدث في هذه الجولة`
                    : "انتهت جميع المداخلات — جاهز للتصويت"}
                </p>
                <button
                  type="button"
                  onClick={onAdvanceDiscussion}
                  className={cn(
                    "inline-flex h-10 shrink-0 items-center gap-1.5 rounded-full bg-accent px-5 text-[13px] font-bold text-accent-fg whitespace-nowrap",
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
                <p className="min-w-0 flex-1 truncate text-[12.5px] text-ink-soft">
                  {selectedPlayer
                    ? `تصويتك ضد: ${selectedPlayer.name}`
                    : "اضغط على بطاقة لاعب للتصويت"}
                </p>
                <button
                  type="button"
                  disabled={!state.selectedTargetId}
                  onClick={onConfirmVote}
                  className={cn(
                    "inline-flex h-10 shrink-0 items-center justify-center rounded-full bg-accent px-5 text-[13px] font-bold text-accent-fg whitespace-nowrap transition-opacity disabled:opacity-45",
                    FOCUS_RING,
                  )}
                >
                  تأكيد التصويت
                </button>
              </div>
            ) : (
              <div className="flex items-center justify-between gap-2.5">
                <p className="min-w-0 flex-1 truncate text-[12.5px] text-muted">
                  اللاعبون يحسمون تصويت الجولة…
                </p>
                <button
                  type="button"
                  onClick={onConfirmVote}
                  className={cn(
                    "inline-flex h-10 shrink-0 items-center gap-1.5 rounded-full bg-accent px-5 text-[13px] font-bold text-accent-fg whitespace-nowrap",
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
              <p className="min-w-0 flex-1 truncate text-[12.5px] text-ink-soft">
                حان وقت الكلمة الأخيرة قبل بداية الجولة التالية
              </p>
              <button
                type="button"
                onClick={onFinishLastWords}
                className={cn(
                  "inline-flex h-10 shrink-0 items-center gap-1.5 rounded-full bg-accent px-5 text-[13px] font-bold text-accent-fg whitespace-nowrap",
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
                  "flex h-11 flex-1 items-center justify-center rounded-full bg-accent px-5 text-[14px] font-bold text-accent-fg whitespace-nowrap",
                  FOCUS_RING,
                )}
              >
                العب تاني
              </button>
              <button
                type="button"
                onClick={onBackToSetup}
                className={cn(
                  "flex h-11 shrink-0 items-center justify-center rounded-full border border-line bg-surface-2 px-4 text-[13px] font-semibold text-ink whitespace-nowrap hover:bg-paper-2",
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
