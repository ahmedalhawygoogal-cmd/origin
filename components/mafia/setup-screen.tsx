"use client";

import Link from "next/link";
import { Check, ChevronRight, Eye, Gamepad2, Users } from "lucide-react";
import { ROLE_SUMMARY_TEXT, getCastPreview } from "@/components/mafia/mock-data";
import {
  CharacterAvatar,
  getCharacterCoat,
} from "@/components/mafia/character-avatar";
import type {
  MafiaMode,
  MafiaPlayerCount,
  MafiaPreferredRole,
} from "@/components/mafia/types";
import { cn } from "@/lib/utils";

interface SetupScreenProps {
  mode: MafiaMode;
  playerCount: MafiaPlayerCount;
  preferredRole: MafiaPreferredRole;
  onModeChange: (mode: MafiaMode) => void;
  onPlayerCountChange: (count: MafiaPlayerCount) => void;
  onPreferredRoleChange: (role: MafiaPreferredRole) => void;
  onStart: () => void;
}

const ROLE_PREFERENCE_OPTIONS: { value: MafiaPreferredRole; label: string }[] = [
  { value: "random", label: "عشوائي" },
  { value: "mafia", label: "مافيا" },
  { value: "detective", label: "محقق" },
  { value: "doctor", label: "طبيب" },
  { value: "villager", label: "قروي" },
];

const FOCUS_RING =
  "[-webkit-tap-highlight-color:transparent] outline-none focus:outline-none focus-visible:ring-2 focus-visible:ring-[#C9A063]/60 focus-visible:ring-offset-2 focus-visible:ring-offset-[#070B12]";

const SETUP_BACKDROP_STYLE = {
  backgroundColor: "#070B12",
  backgroundImage: "linear-gradient(180deg, #070B12 0%, #0E131D 100%)",
};

export function SetupScreen({
  mode,
  playerCount,
  preferredRole,
  onModeChange,
  onPlayerCountChange,
  onPreferredRoleChange,
  onStart,
}: SetupScreenProps) {
  const cast = getCastPreview(mode, playerCount);

  return (
    <div
      dir="rtl"
      style={SETUP_BACKDROP_STYLE}
      className="flex min-h-dvh w-full flex-col overflow-x-hidden bg-[#070B12] text-[#F3EFE6]"
    >
      <div className="mx-auto flex min-h-dvh w-full max-w-3xl flex-1 flex-col px-4 pt-3 pb-[max(1.5rem,env(safe-area-inset-bottom))] sm:px-6 sm:pt-5">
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
                    ? "border-[#C9A063] bg-[#1A1812] text-[#F3EFE6]"
                    : "border-[#1E293B] bg-[#0E131D] text-[#CBD5E1] hover:border-[#334155] hover:bg-[#111825]",
                  FOCUS_RING,
                )}
              >
                <div className="flex min-w-0 items-start gap-3">
                  <span
                    className={cn(
                      "mt-0.5 grid h-10 w-10 shrink-0 place-items-center rounded-xl border",
                      mode === "play"
                        ? "border-[#C9A063] bg-[#C9A063] text-[#0B0F12]"
                        : "border-[#2A3648] bg-white/5 text-[#94A3B8]",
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
                    ? "border-[#C9A063] bg-[#1A1812] text-[#F3EFE6]"
                    : "border-[#1E293B] bg-[#0E131D] text-[#CBD5E1] hover:border-[#334155] hover:bg-[#111825]",
                  FOCUS_RING,
                )}
              >
                <div className="flex min-w-0 items-start gap-3">
                  <span
                    className={cn(
                      "mt-0.5 grid h-10 w-10 shrink-0 place-items-center rounded-xl border",
                      mode === "watch"
                        ? "border-[#C9A063] bg-[#C9A063] text-[#0B0F12]"
                        : "border-[#2A3648] bg-white/5 text-[#94A3B8]",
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

          {/* Preferred role chips (Play mode only) */}
          {mode === "play" ? (
            <section aria-label="دورك في الجيم" className="space-y-2.5">
              <p className="px-0.5 text-[12.5px] font-semibold text-[#CBD5E1]">
                دورك في الجيم
              </p>
              <div
                role="group"
                aria-label="دورك في الجيم"
                className="flex flex-wrap gap-2"
              >
                {ROLE_PREFERENCE_OPTIONS.map((option) => {
                  const active = preferredRole === option.value;
                  return (
                    <button
                      key={option.value}
                      type="button"
                      aria-pressed={active}
                      onClick={() => onPreferredRoleChange(option.value)}
                      className={cn(
                        "inline-flex h-9 items-center justify-center rounded-full border px-4 text-[12.5px] font-bold whitespace-nowrap transition-colors motion-reduce:transition-none",
                        active
                          ? "border-[#C9A063] bg-[#C9A063] text-[#0B0F12]"
                          : "border-[#1E293B] bg-[#0E131D] text-[#CBD5E1] hover:border-[#334155] hover:bg-[#111825] hover:text-[#F3EFE6]",
                        FOCUS_RING,
                      )}
                    >
                      {option.label}
                    </button>
                  );
                })}
              </div>
            </section>
          ) : null}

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

            <div className="grid grid-cols-2 gap-1 rounded-2xl border border-[#1E293B] bg-[#0E131D] p-1">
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
                        ? "bg-[#243044] text-[#F3EFE6]"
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
                      "flex min-w-0 items-center gap-2.5 rounded-2xl border border-[#1E293B] bg-[#0E131D] px-3 py-2.5",
                      isLastOdd &&
                        "col-span-2 mx-auto w-full max-w-[calc(50%-0.3125rem)] md:col-span-1 md:col-start-2 md:max-w-none",
                    )}
                  >
                    <div
                      className="grid h-14 w-12 shrink-0 place-items-center overflow-hidden rounded-xl border-2 bg-[#0B0F12]"
                      style={{ borderColor: getCharacterCoat(persona.id) }}
                    >
                      <CharacterAvatar
                        characterId={persona.id}
                        showChair={false}
                        className="h-[52px] w-[46px]"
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
                "flex h-12 w-full items-center justify-center rounded-2xl bg-[#C9A063] px-6 text-[15px] font-bold text-[#0B0F12] transition-colors duration-150 hover:bg-[#D4AD72] active:scale-[0.98] motion-reduce:transition-none sm:h-[52px]",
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
