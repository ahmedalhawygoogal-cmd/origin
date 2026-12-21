"use client";

import { useState } from "react";
import Link from "next/link";
import {
  Check,
  ChevronDown,
  ChevronRight,
  Eye,
  Gamepad2,
  SlidersHorizontal,
  Users,
} from "lucide-react";
import {
  PLAYER_DIALECT_OPTIONS,
  ROLE_SUMMARY_TEXT,
  getCastPreview,
} from "@/components/mafia/mock-data";
import {
  CharacterAvatar,
  getCharacterCoat,
} from "@/components/mafia/character-avatar";
import type {
  MafiaDiscussionRounds,
  MafiaGameConfig,
  MafiaLanguageMode,
  MafiaPlayerCount,
  MafiaPreferredRole,
} from "@/components/mafia/types";
import { cn } from "@/lib/utils";

interface SetupScreenProps {
  config: MafiaGameConfig;
  onConfigChange: (patch: Partial<MafiaGameConfig>) => void;
  onStart: () => void;
}

const ROLE_PREFERENCE_OPTIONS: { value: MafiaPreferredRole; label: string }[] = [
  { value: "random", label: "عشوائي" },
  { value: "mafia", label: "مافيا" },
  { value: "detective", label: "محقق" },
  { value: "doctor", label: "طبيب" },
  { value: "villager", label: "قروي" },
];

const DISCUSSION_ROUND_OPTIONS: MafiaDiscussionRounds[] = [2, 3, 4];

const LANGUAGE_MODE_OPTIONS: { value: MafiaLanguageMode; label: string }[] = [
  { value: "dialects", label: "لهجات" },
  { value: "fusha", label: "فصحى" },
  { value: "english", label: "English" },
];

const FOCUS_RING =
  "[-webkit-tap-highlight-color:transparent] outline-none focus:outline-none focus-visible:ring-2 focus-visible:ring-[#C9A063]/60 focus-visible:ring-offset-2 focus-visible:ring-offset-[#070B12]";

const SETUP_BACKDROP_STYLE = {
  backgroundColor: "#070B12",
  backgroundImage: "linear-gradient(180deg, #070B12 0%, #0E131D 100%)",
};

function getSettingsSummary(config: MafiaGameConfig): string {
  const roundsText = `${config.discussionRounds} جولات`;
  const languageText =
    LANGUAGE_MODE_OPTIONS.find((item) => item.value === config.languageMode)
      ?.label ?? "لهجات";
  const revealText = config.revealRoleOnDeath ? "كشف الدور" : "إخفاء الدور";
  return `${roundsText} · ${languageText} · ${revealText}`;
}

export function SetupScreen({
  config,
  onConfigChange,
  onStart,
}: SetupScreenProps) {
  const [settingsOpen, setSettingsOpen] = useState(false);
  const {
    mode,
    playerCount,
    preferredRole,
    playerName,
    playerDialect,
    discussionRounds,
    languageMode,
    revealRoleOnDeath,
  } = config;
  const cast = getCastPreview(mode, playerCount, {
    playerName,
    playerDialect,
  });
  const settingsSummary = getSettingsSummary(config);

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
                onClick={() => onConfigChange({ mode: "play" })}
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
                onClick={() => onConfigChange({ mode: "watch" })}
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

          {/* Compact Identity Row & Preferred role chips (Play mode only) */}
          {mode === "play" ? (
            <>
              <section aria-label="بياناتك على الطاولة" className="grid grid-cols-[minmax(0,1.3fr)_minmax(0,1fr)] gap-2.5 sm:gap-3">
                <div className="min-w-0 space-y-1.5">
                  <label
                    htmlFor="mafia-player-name"
                    className="block px-0.5 text-[12.5px] font-semibold text-[#CBD5E1]"
                  >
                    اسمك على الطاولة
                  </label>
                  <input
                    id="mafia-player-name"
                    type="text"
                    dir="auto"
                    maxLength={24}
                    value={playerName}
                    onChange={(e) =>
                      onConfigChange({ playerName: e.target.value })
                    }
                    placeholder="أنت"
                    className={cn(
                      "h-11 w-full min-w-0 rounded-xl border border-[#1E293B] bg-[#0E131D] px-3 text-[13.5px] font-medium text-[#F3EFE6] placeholder:text-[#64748B] transition-colors focus:border-[#C9A063]",
                      FOCUS_RING,
                    )}
                  />
                </div>

                <div className="min-w-0 space-y-1.5">
                  <label
                    htmlFor="mafia-player-dialect"
                    className="block px-0.5 text-[12.5px] font-semibold text-[#CBD5E1]"
                  >
                    لهجتك
                  </label>
                  <div className="relative">
                    <select
                      id="mafia-player-dialect"
                      value={playerDialect}
                      onChange={(e) =>
                        onConfigChange({ playerDialect: e.target.value })
                      }
                      className={cn(
                        "h-11 w-full min-w-0 appearance-none rounded-xl border border-[#1E293B] bg-[#0E131D] ps-3 pe-8 text-[13.5px] font-medium text-[#F3EFE6] transition-colors focus:border-[#C9A063]",
                        FOCUS_RING,
                      )}
                    >
                      {PLAYER_DIALECT_OPTIONS.map((dialect) => (
                        <option
                          key={dialect}
                          value={dialect}
                          className="bg-[#0E131D] text-[#F3EFE6]"
                        >
                          {dialect}
                        </option>
                      ))}
                    </select>
                    <ChevronDown
                      aria-hidden="true"
                      strokeWidth={1.85}
                      className="pointer-events-none absolute end-2.5 top-1/2 h-4 w-4 -translate-y-1/2 text-[#94A3B8]"
                    />
                  </div>
                </div>
              </section>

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
                        onClick={() =>
                          onConfigChange({ preferredRole: option.value })
                        }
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
            </>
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
                    onClick={() => onConfigChange({ playerCount: count })}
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

          {/* Collapsible game settings section (closed by default) */}
          <section aria-label="إعدادات الجيم" className="space-y-2.5">
            <button
              type="button"
              aria-expanded={settingsOpen}
              aria-controls="mafia-setup-settings-panel"
              onClick={() => setSettingsOpen((open) => !open)}
              className={cn(
                "flex w-full items-center justify-between gap-3 rounded-2xl border px-3.5 py-3 text-right transition-colors motion-reduce:transition-none",
                settingsOpen
                  ? "border-[#C9A063]/65 bg-[#121622] text-[#F3EFE6]"
                  : "border-[#1E293B] bg-[#0E131D] text-[#CBD5E1] hover:border-[#334155] hover:bg-[#111825]",
                FOCUS_RING,
              )}
            >
              <div className="flex min-w-0 items-center gap-2.5">
                <span className="grid h-8 w-8 shrink-0 place-items-center rounded-lg border border-[#2A3648] bg-[#0B0F12] text-[#C9A063]">
                  <SlidersHorizontal strokeWidth={1.8} className="h-4 w-4" />
                </span>
                <div className="min-w-0">
                  <span className="block text-[13px] font-bold leading-snug text-[#F3EFE6]">
                    إعدادات الجيم
                  </span>
                  <span className="block truncate text-[11.5px] leading-snug text-[#94A3B8] tabular-nums">
                    {settingsSummary}
                  </span>
                </div>
              </div>
              <ChevronDown
                aria-hidden="true"
                strokeWidth={1.85}
                className={cn(
                  "h-4 w-4 shrink-0 text-[#94A3B8] transition-transform duration-150 motion-reduce:transition-none",
                  settingsOpen && "rotate-180 text-[#C9A063]",
                )}
              />
            </button>

            {settingsOpen ? (
              <div
                id="mafia-setup-settings-panel"
                className="space-y-4 rounded-2xl border border-[#1E293B] bg-[#0E131D] p-3.5 sm:p-4"
              >
                {/* Discussion rounds before voting */}
                <div className="space-y-2">
                  <p className="text-[12.5px] font-semibold text-[#CBD5E1]">
                    جولات النقاش قبل التصويت
                  </p>
                  <div
                    role="group"
                    aria-label="جولات النقاش قبل التصويت"
                    className="grid grid-cols-3 gap-1 rounded-xl border border-[#1E293B] bg-[#0B0F12] p-1"
                  >
                    {DISCUSSION_ROUND_OPTIONS.map((rounds) => {
                      const active = discussionRounds === rounds;
                      return (
                        <button
                          key={rounds}
                          type="button"
                          aria-pressed={active}
                          onClick={() =>
                            onConfigChange({ discussionRounds: rounds })
                          }
                          className={cn(
                            "flex h-9 items-center justify-center rounded-lg text-[13px] font-bold whitespace-nowrap transition-colors motion-reduce:transition-none tabular-nums",
                            active
                              ? "bg-[#243044] text-[#F3EFE6]"
                              : "text-[#94A3B8] hover:text-[#F3EFE6]",
                            FOCUS_RING,
                          )}
                        >
                          {rounds}
                        </button>
                      );
                    })}
                  </div>
                </div>

                {/* Language mode chips */}
                <div className="space-y-2">
                  <p className="text-[12.5px] font-semibold text-[#CBD5E1]">
                    لغة اللاعبين
                  </p>
                  <div
                    role="group"
                    aria-label="لغة اللاعبين"
                    className="flex flex-wrap gap-2"
                  >
                    {LANGUAGE_MODE_OPTIONS.map((option) => {
                      const active = languageMode === option.value;
                      return (
                        <button
                          key={option.value}
                          type="button"
                          aria-pressed={active}
                          onClick={() =>
                            onConfigChange({ languageMode: option.value })
                          }
                          className={cn(
                            "inline-flex h-9 items-center justify-center rounded-full border px-4 text-[12.5px] font-bold whitespace-nowrap transition-colors motion-reduce:transition-none",
                            active
                              ? "border-[#C9A063] bg-[#C9A063] text-[#0B0F12]"
                              : "border-[#1E293B] bg-[#0B0F12] text-[#CBD5E1] hover:border-[#334155] hover:text-[#F3EFE6]",
                            FOCUS_RING,
                          )}
                        >
                          {option.label}
                        </button>
                      );
                    })}
                  </div>
                </div>

                {/* Reveal role on death accessible toggle */}
                <div className="flex items-center justify-between gap-3 border-t border-[#1E293B] pt-3">
                  <span
                    id="mafia-reveal-role-label"
                    className="min-w-0 text-[12.5px] font-semibold text-[#CBD5E1]"
                  >
                    كشف دور اللاعب عند موته
                  </span>
                  <button
                    type="button"
                    role="switch"
                    aria-checked={revealRoleOnDeath}
                    aria-labelledby="mafia-reveal-role-label"
                    onClick={() =>
                      onConfigChange({ revealRoleOnDeath: !revealRoleOnDeath })
                    }
                    className={cn(
                      "relative inline-flex h-6 w-11 shrink-0 cursor-pointer items-center rounded-full border transition-colors duration-150 motion-reduce:transition-none",
                      revealRoleOnDeath
                        ? "border-[#C9A063] bg-[#C9A063]"
                        : "border-[#334155] bg-[#0B0F12]",
                      FOCUS_RING,
                    )}
                  >
                    <span
                      aria-hidden="true"
                      className={cn(
                        "pointer-events-none block h-4.5 w-4.5 rounded-full shadow-xs transition-transform duration-150 motion-reduce:transition-none",
                        revealRoleOnDeath
                          ? "bg-[#0B0F12] -translate-x-5"
                          : "bg-[#94A3B8] -translate-x-0.5",
                      )}
                    />
                  </button>
                </div>
              </div>
            ) : null}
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
