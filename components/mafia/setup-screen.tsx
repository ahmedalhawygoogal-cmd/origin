"use client";

import Link from "next/link";
import { Check, ChevronRight, Eye, Gamepad2, Users } from "lucide-react";
import { ROLE_SUMMARY_TEXT, getCastPreview } from "@/components/mafia/mock-data";
import { PlayerAvatar } from "@/components/mafia/player-avatar";
import type { MafiaMode, MafiaPlayerCount } from "@/components/mafia/types";
import { cn } from "@/lib/utils";

interface SetupScreenProps {
  mode: MafiaMode;
  playerCount: MafiaPlayerCount;
  onModeChange: (mode: MafiaMode) => void;
  onPlayerCountChange: (count: MafiaPlayerCount) => void;
  onStart: () => void;
}

const FOCUS_RING =
  "[-webkit-tap-highlight-color:transparent] outline-none focus:outline-none focus-visible:ring-2 focus-visible:ring-accent/45 focus-visible:ring-offset-2 focus-visible:ring-offset-paper";

export function SetupScreen({
  mode,
  playerCount,
  onModeChange,
  onPlayerCountChange,
  onStart,
}: SetupScreenProps) {
  const cast = getCastPreview(mode, playerCount);

  return (
    <div
      dir="rtl"
      className="min-h-dvh w-full overflow-x-hidden bg-paper text-ink"
    >
      <div className="mx-auto flex min-h-dvh w-full max-w-3xl flex-col px-4 pt-3 pb-[max(1.5rem,env(safe-area-inset-bottom))] sm:px-6 sm:pt-5">
        {/* Compact top row: back link to Origin home */}
        <header className="flex h-12 items-center justify-between">
          <Link
            href="/"
            aria-label="رجوع"
            className={cn(
              "inline-flex h-10 w-10 items-center justify-center rounded-full text-ink-soft transition-colors hover:bg-surface-2 hover:text-ink",
              FOCUS_RING,
            )}
          >
            <ChevronRight strokeWidth={1.75} className="h-[22px] w-[22px] shrink-0" />
          </Link>
          <span className="text-[12px] font-medium text-muted">
            Origin
          </span>
        </header>

        {/* Centered title block */}
        <main className="flex flex-1 flex-col gap-6 pt-3 sm:gap-7 sm:pt-6">
          <section className="space-y-2 text-center sm:space-y-2.5">
            <h1 className="font-manga text-[28px] font-bold leading-tight tracking-tight text-ink sm:text-[34px]">
              مافيا الذكاء الاصطناعي
            </h1>
            <p className="mx-auto max-w-md text-[14px] leading-relaxed text-muted sm:text-[15px]">
              جولة استنتاج سريعة مع شخصيات عربية تتجادل وتصوّت بلهجات مختلفة
            </p>
          </section>

          {/* Mode toggle cards */}
          <section aria-label="اختر طريقة اللعب" className="space-y-2.5">
            <p className="px-0.5 text-[12.5px] font-semibold text-ink-soft">
              طريقة المشاركة
            </p>
            <div className="grid grid-cols-1 gap-2.5 sm:grid-cols-2 sm:gap-3">
              <button
                type="button"
                aria-pressed={mode === "play"}
                onClick={() => onModeChange("play")}
                className={cn(
                  "flex items-start justify-between gap-3 rounded-2xl border p-4 text-right transition-colors motion-reduce:transition-none",
                  mode === "play"
                    ? "border-accent bg-accent/8 text-ink"
                    : "border-line bg-surface text-ink-soft hover:border-line-strong/30 hover:bg-surface-2",
                  FOCUS_RING,
                )}
              >
                <div className="flex min-w-0 items-start gap-3">
                  <span
                    className={cn(
                      "mt-0.5 grid h-10 w-10 shrink-0 place-items-center rounded-xl border",
                      mode === "play"
                        ? "border-accent/30 bg-accent/12 text-accent"
                        : "border-line bg-surface-2 text-muted",
                    )}
                  >
                    <Gamepad2 strokeWidth={1.8} className="h-5 w-5" />
                  </span>
                  <div className="min-w-0 space-y-0.5">
                    <span className="block text-[15px] font-bold text-ink">
                      العب معاهم
                    </span>
                    <span className="block text-[12.5px] leading-snug text-muted">
                      احصل على دور سري، ناقش وصوّت بنفسك
                    </span>
                  </div>
                </div>
                <span
                  aria-hidden="true"
                  className={cn(
                    "mt-1 grid h-5 w-5 shrink-0 place-items-center rounded-full border",
                    mode === "play"
                      ? "border-accent bg-accent text-accent-fg"
                      : "border-line bg-transparent text-transparent",
                  )}
                >
                  <Check strokeWidth={2.5} className="h-3 w-3" />
                </span>
              </button>

              <button
                type="button"
                aria-pressed={mode === "watch"}
                onClick={() => onModeChange("watch")}
                className={cn(
                  "flex items-start justify-between gap-3 rounded-2xl border p-4 text-right transition-colors motion-reduce:transition-none",
                  mode === "watch"
                    ? "border-accent bg-accent/8 text-ink"
                    : "border-line bg-surface text-ink-soft hover:border-line-strong/30 hover:bg-surface-2",
                  FOCUS_RING,
                )}
              >
                <div className="flex min-w-0 items-start gap-3">
                  <span
                    className={cn(
                      "mt-0.5 grid h-10 w-10 shrink-0 place-items-center rounded-xl border",
                      mode === "watch"
                        ? "border-accent/30 bg-accent/12 text-accent"
                        : "border-line bg-surface-2 text-muted",
                    )}
                  >
                    <Eye strokeWidth={1.8} className="h-5 w-5" />
                  </span>
                  <div className="min-w-0 space-y-0.5">
                    <span className="block text-[15px] font-bold text-ink">
                      اتفرج عليهم
                    </span>
                    <span className="block text-[12.5px] leading-snug text-muted">
                      شاهد كل الأدوار مكشوفة وتابع مجريات الجولة
                    </span>
                  </div>
                </div>
                <span
                  aria-hidden="true"
                  className={cn(
                    "mt-1 grid h-5 w-5 shrink-0 place-items-center rounded-full border",
                    mode === "watch"
                      ? "border-accent bg-accent text-accent-fg"
                      : "border-line bg-transparent text-transparent",
                  )}
                >
                  <Check strokeWidth={2.5} className="h-3 w-3" />
                </span>
              </button>
            </div>
          </section>

          {/* Player count segmented control */}
          <section aria-label="عدد اللاعبين" className="space-y-2.5">
            <div className="flex flex-wrap items-center justify-between gap-2 px-0.5">
              <span className="inline-flex items-center gap-1.5 text-[12.5px] font-semibold text-ink-soft">
                <Users strokeWidth={1.8} className="h-3.5 w-3.5 text-muted" />
                عدد اللاعبين
              </span>
              <span className="text-[12px] text-muted tabular-nums">
                {ROLE_SUMMARY_TEXT[playerCount]}
              </span>
            </div>

            <div className="grid grid-cols-2 gap-1 rounded-2xl border border-line bg-surface-2 p-1">
              {([6, 7] as MafiaPlayerCount[]).map((count) => {
                const active = playerCount === count;
                return (
                  <button
                    key={count}
                    type="button"
                    aria-pressed={active}
                    onClick={() => onPlayerCountChange(count)}
                    className={cn(
                      "flex h-11 items-center justify-center rounded-xl text-[14px] font-bold whitespace-nowrap transition-colors motion-reduce:transition-none tabular-nums",
                      active
                        ? "bg-surface text-ink shadow-xs"
                        : "text-muted hover:text-ink",
                      FOCUS_RING,
                    )}
                  >
                    {count === 6 ? "6 لاعبين" : "7 لاعبين"}
                  </button>
                );
              })}
            </div>
          </section>

          {/* Cast preview */}
          <section aria-label="الشخصيات المشاركة" className="space-y-2.5">
            <p className="px-0.5 text-[12.5px] font-semibold text-ink-soft">
              الطاقم المشارك
            </p>
            <div className="grid grid-cols-2 gap-2.5 md:grid-cols-3 sm:gap-3">
              {cast.map((persona, index) => {
                const isLastOdd = cast.length === 7 && index === cast.length - 1;
                return (
                  <div
                    key={persona.id}
                    className={cn(
                      "flex min-w-0 items-center gap-2.5 rounded-2xl border border-line bg-surface px-3 py-2.5",
                      isLastOdd &&
                        "col-span-2 mx-auto w-full max-w-[calc(50%-0.3125rem)] md:col-span-1 md:col-start-2 md:max-w-none",
                    )}
                  >
                    <PlayerAvatar
                      shape={persona.avatarShape}
                      color={persona.avatarColor}
                      tint={persona.avatarTint}
                      size="md"
                    />
                    <div className="min-w-0 flex-1">
                      <p className="truncate text-[13.5px] font-bold leading-snug text-ink">
                        {persona.name}
                      </p>
                      <p className="truncate text-[11.5px] text-muted">
                        {persona.dialect}
                        <span className="mx-1 opacity-60" aria-hidden="true">
                          ·
                        </span>
                        {persona.style}
                      </p>
                    </div>
                  </div>
                );
              })}
            </div>
          </section>

          {/* Primary CTA */}
          <div className="pt-1 sm:pt-2">
            <button
              type="button"
              onClick={onStart}
              className={cn(
                "flex h-12 w-full items-center justify-center rounded-2xl bg-accent px-6 text-[15px] font-bold text-accent-fg transition-transform duration-150 hover:opacity-95 active:scale-[0.98] motion-reduce:transition-none sm:h-[52px]",
                FOCUS_RING,
              )}
            >
              ابدأ الجيم
            </button>
            <p className="mt-2.5 text-center text-[11.5px] text-muted">
              محاكاة محلية سريعة — يمكنك اللعب والمشاهدة مباشرة بدون انتظار
            </p>
          </div>
        </main>
      </div>
    </div>
  );
}
