"use client";

import Link from "next/link";
import { Check, ChevronRight, Eye, Gamepad2, Users } from "lucide-react";
import { ROLE_SUMMARY_TEXT, getCastPreview } from "@/components/mafia/mock-data";
import { CharacterAvatar } from "@/components/mafia/character-avatar";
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
  "[-webkit-tap-highlight-color:transparent] outline-none focus:outline-none focus-visible:ring-2 focus-visible:ring-[#C9A063]/60 focus-visible:ring-offset-2 focus-visible:ring-offset-[#0B0F19]";

const SETUP_BACKDROP_STYLE = {
  backgroundColor: "#0B0F19",
  backgroundImage:
    "radial-gradient(ellipse 68% 36% at 50% 6%, rgba(201, 160, 99, 0.14) 0%, transparent 72%), radial-gradient(ellipse 60% 34% at 12% 24%, rgba(126, 41, 45, 0.16) 0%, transparent 70%), radial-gradient(ellipse 58% 38% at 88% 82%, rgba(126, 41, 45, 0.1) 0%, transparent 72%), linear-gradient(180deg, #0B0F19 0%, #101522 54%, #141926 100%)",
};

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
      style={SETUP_BACKDROP_STYLE}
      className="min-h-dvh w-full overflow-x-hidden text-[#F3EFE6]"
    >
      <div className="mx-auto flex min-h-dvh w-full max-w-3xl flex-col px-4 pt-3 pb-[max(1.5rem,env(safe-area-inset-bottom))] sm:px-6 sm:pt-5">
        {/* Compact top row: back link to Origin home */}
        <header className="flex h-12 items-center justify-between">
          <Link
            href="/"
            aria-label="رجوع"
            className={cn(
              "inline-flex h-10 w-10 items-center justify-center rounded-full text-[#CBD5E1] transition-colors hover:bg-white/8 hover:text-[#F3EFE6]",
              FOCUS_RING,
            )}
          >
            <ChevronRight strokeWidth={1.75} className="h-[22px] w-[22px] shrink-0" />
          </Link>
          <span className="text-[12px] font-medium text-[#94A3B8]">
            Origin
          </span>
        </header>

        {/* Centered title block */}
        <main className="flex flex-1 flex-col gap-6 pt-3 sm:gap-7 sm:pt-6">
          <section className="space-y-2.5 text-center">
            <h1 className="font-manga text-[28px] font-bold leading-tight tracking-tight text-[#F3EFE6] sm:text-[34px]">
              مافيا الذكاء الاصطناعي
            </h1>
            <div
              aria-hidden="true"
              className="mx-auto h-px w-20 bg-gradient-to-l from-transparent via-[#C9A063]/75 to-[#9F2D34]/65"
            />
            <p className="mx-auto max-w-md text-[14px] leading-relaxed text-[#94A3B8] sm:text-[15px]">
              جولة استنتاج سريعة مع شخصيات عربية تتجادل وتصوّت بلهجات مختلفة
            </p>
          </section>

          {/* Mode toggle cards */}
          <section aria-label="اختر طريقة اللعب" className="space-y-2.5">
            <p className="px-0.5 text-[12.5px] font-semibold text-[#CBD5E1]">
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
                    ? "border-[#C9A063]/75 bg-[#C9A063]/12 text-[#F3EFE6]"
                    : "border-white/10 bg-[#121621] text-[#CBD5E1] hover:border-white/20 hover:bg-[#171D2C]",
                  FOCUS_RING,
                )}
              >
                <div className="flex min-w-0 items-start gap-3">
                  <span
                    className={cn(
                      "mt-0.5 grid h-10 w-10 shrink-0 place-items-center rounded-xl border",
                      mode === "play"
                        ? "border-[#C9A063]/40 bg-[#C9A063]/15 text-[#C9A063]"
                        : "border-white/10 bg-white/5 text-[#94A3B8]",
                    )}
                  >
                    <Gamepad2 strokeWidth={1.8} className="h-5 w-5" />
                  </span>
                  <div className="min-w-0 space-y-0.5">
                    <span className="block text-[15px] font-bold text-[#F3EFE6]">
                      العب معاهم
                    </span>
                    <span className="block text-[12.5px] leading-snug text-[#94A3B8]">
                      احصل على دور سري، ناقش وصوّت بنفسك
                    </span>
                  </div>
                </div>
                <span
                  aria-hidden="true"
                  className={cn(
                    "mt-1 grid h-5 w-5 shrink-0 place-items-center rounded-full border",
                    mode === "play"
                      ? "border-[#C9A063] bg-[#C9A063] text-[#0B0F19]"
                      : "border-white/20 bg-transparent text-transparent",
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
                    ? "border-[#C9A063]/75 bg-[#C9A063]/12 text-[#F3EFE6]"
                    : "border-white/10 bg-[#121621] text-[#CBD5E1] hover:border-white/20 hover:bg-[#171D2C]",
                  FOCUS_RING,
                )}
              >
                <div className="flex min-w-0 items-start gap-3">
                  <span
                    className={cn(
                      "mt-0.5 grid h-10 w-10 shrink-0 place-items-center rounded-xl border",
                      mode === "watch"
                        ? "border-[#C9A063]/40 bg-[#C9A063]/15 text-[#C9A063]"
                        : "border-white/10 bg-white/5 text-[#94A3B8]",
                    )}
                  >
                    <Eye strokeWidth={1.8} className="h-5 w-5" />
                  </span>
                  <div className="min-w-0 space-y-0.5">
                    <span className="block text-[15px] font-bold text-[#F3EFE6]">
                      اتفرج عليهم
                    </span>
                    <span className="block text-[12.5px] leading-snug text-[#94A3B8]">
                      شاهد كل الأدوار مكشوفة وتابع مجريات الجولة
                    </span>
                  </div>
                </div>
                <span
                  aria-hidden="true"
                  className={cn(
                    "mt-1 grid h-5 w-5 shrink-0 place-items-center rounded-full border",
                    mode === "watch"
                      ? "border-[#C9A063] bg-[#C9A063] text-[#0B0F19]"
                      : "border-white/20 bg-transparent text-transparent",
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
              <span className="inline-flex items-center gap-1.5 text-[12.5px] font-semibold text-[#CBD5E1]">
                <Users strokeWidth={1.8} className="h-3.5 w-3.5 text-[#94A3B8]" />
                عدد اللاعبين
              </span>
              <span className="text-[12px] text-[#94A3B8] tabular-nums">
                {ROLE_SUMMARY_TEXT[playerCount]}
              </span>
            </div>

            <div className="grid grid-cols-2 gap-1 rounded-2xl border border-white/10 bg-[#121621] p-1">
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
                        ? "bg-[#1E2538] text-[#F3EFE6] shadow-xs"
                        : "text-[#94A3B8] hover:text-[#F3EFE6]",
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
            <p className="px-0.5 text-[12.5px] font-semibold text-[#CBD5E1]">
              الطاقم المشارك
            </p>
            <div className="grid grid-cols-2 gap-2.5 md:grid-cols-3 sm:gap-3">
              {cast.map((persona, index) => {
                const isLastOdd = cast.length === 7 && index === cast.length - 1;
                return (
                  <div
                    key={persona.id}
                    className={cn(
                      "flex min-w-0 items-center gap-2.5 rounded-2xl border border-white/10 bg-[#121621] px-3 py-2.5",
                      isLastOdd &&
                        "col-span-2 mx-auto w-full max-w-[calc(50%-0.3125rem)] md:col-span-1 md:col-start-2 md:max-w-none",
                    )}
                  >
                    <div className="grid h-12 w-11 shrink-0 place-items-center overflow-hidden rounded-xl border border-white/10 bg-[#0B0F19]/80">
                      <CharacterAvatar
                        characterId={persona.id}
                        showChair={false}
                        className="h-11 w-10"
                      />
                    </div>
                    <div className="min-w-0 flex-1">
                      <p className="truncate text-[13.5px] font-bold leading-snug text-[#F3EFE6]">
                        {persona.name}
                      </p>
                      <p className="truncate text-[11.5px] text-[#94A3B8]">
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
                "flex h-12 w-full items-center justify-center rounded-2xl bg-[#C9A063] px-6 text-[15px] font-bold text-[#0B0F19] transition-transform duration-150 hover:bg-[#D4AD72] active:scale-[0.98] motion-reduce:transition-none sm:h-[52px]",
                FOCUS_RING,
              )}
            >
              ابدأ الجيم
            </button>
            <p className="mt-2.5 text-center text-[11.5px] text-[#94A3B8]">
              محاكاة محلية سريعة — يمكنك اللعب والمشاهدة مباشرة بدون انتظار
            </p>
          </div>
        </main>
      </div>
    </div>
  );
}
