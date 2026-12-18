"use client";

import { useState } from "react";
import Link from "next/link";
import {
  ArrowLeft,
  BookOpen,
  ImageIcon,
  MessagesSquare,
  Settings,
  Sparkles,
  UserRound,
} from "lucide-react";
import { t } from "@/lib/i18n";
import { useAppSettings } from "@/lib/settings";
import { deriveCustomColors, themeTone } from "@/lib/theme/customColors";
import { cn } from "@/lib/utils";

const PILLARS = [
  {
    slug: "bible",
    icon: BookOpen,
    title: "landing.feature1.title",
    body: "landing.feature1.body",
  },
  {
    slug: "roleplay",
    icon: MessagesSquare,
    title: "landing.feature2.title",
    body: "landing.feature2.body",
  },
  {
    slug: "draw",
    icon: ImageIcon,
    title: "landing.feature3.title",
    body: "landing.feature3.body",
  },
] as const;

const CHAMPAGNE = "226, 194, 139";
const HERO_BACKDROP = "/images/origin-hero-bg.webp";

function accent(percent: number, rest = "transparent") {
  return `color-mix(in srgb, var(--accent) ${percent}%, ${rest})`;
}

function NibIcon() {
  return (
    <svg
      aria-hidden="true"
      viewBox="0 0 24 24"
      fill="none"
      stroke="currentColor"
      strokeWidth="1.1"
      strokeLinecap="round"
      strokeLinejoin="round"
      className="h-[22px] w-[22px] shrink-0 md:h-[26px] md:w-[26px]"
    >
      {/* Angled fountain-pen nib, tip pointing down-left */}
      <path d="M3.8 20.6c1.9-5 4-9.1 7.3-12.3 1.9-1.8 4.1-3.1 6.4-3.4.9-.1 1.4.8 1 1.6-1 2.3-2.7 4.8-4.6 7-2.6 2.9-6.2 5.2-10.1 7.1Z" />
      <path d="M4.9 19.4 9.7 14" />
      <circle
        cx="10.45"
        cy="13.15"
        r="0.95"
        fill="currentColor"
        stroke="none"
      />
      <path d="M15.6 7.4c.9-.9 2.2-1.7 3.3-1.9" opacity="0.7" />
      {/* Curved calligraphic trailing stroke beneath the nib */}
      <path
        d="M2.4 21.7c5.4 1.1 12 .2 17.6-3.1"
        strokeWidth="1.25"
        opacity="0.9"
      />
      {/* Tiny 4-point star spark */}
      <path
        d="M20.1 3.2l.55 1.55 1.55.55-1.55.55-.55 1.55-.55-1.55-1.55-.55 1.55-.55.55-1.55Z"
        fill="currentColor"
        stroke="none"
        opacity="0.9"
      />
    </svg>
  );
}

function DiamondDivider({ className }: { className?: string }) {
  return (
    <div
      aria-hidden="true"
      className={cn("flex items-center justify-center gap-2.5 md:gap-3", className)}
    >
      <span
        className="h-px w-12 md:w-20"
        style={{
          background: `linear-gradient(90deg, transparent, rgba(${CHAMPAGNE}, 0.65))`,
        }}
      />
      <span
        className="h-[7px] w-[7px] rotate-45"
        style={{
          border: `1px solid rgba(${CHAMPAGNE}, 0.88)`,
          boxShadow: `0 0 9px rgba(${CHAMPAGNE}, 0.5)`,
        }}
      />
      <span
        className="h-px w-12 md:w-20"
        style={{
          background: `linear-gradient(90deg, rgba(${CHAMPAGNE}, 0.65), transparent)`,
        }}
      />
    </div>
  );
}

export function LandingHero({ signedIn }: { signedIn: boolean }) {
  const [pillarsOpen, setPillarsOpen] = useState(false);
  const { settings } = useAppSettings();
  const derived = deriveCustomColors(settings.customBg, settings.customAccent);
  const isDark = themeTone(settings.theme, derived) === "dark";
  const isObsidian = settings.theme === "obsidian";
  // Default Obsidian keeps the original golden backdrop. Every other dark
  // theme (blue, crimson, dark, custom) tints the whole image to --accent.
  const tintBackdrop = isDark && !isObsidian;

  const headlineStyle = isDark
    ? {
        backgroundImage: `linear-gradient(180deg, color-mix(in srgb, var(--ink) 78%, #FFF7E6) 0%, color-mix(in srgb, var(--accent) 64%, var(--ink)) 52%, color-mix(in srgb, var(--accent) 80%, #241708) 100%)`,
        WebkitBackgroundClip: "text",
        backgroundClip: "text",
        color: "transparent",
        WebkitTextFillColor: "transparent",
      }
    : { color: "var(--ink)" };

  return (
    <div
      className="landing-canvas relative flex min-h-dvh flex-col overflow-hidden"
      data-landing-backdrop={isDark ? "on" : "off"}
      style={{ backgroundColor: "var(--paper)" }}
    >
      {/* Real cinematic backdrop. Black pixels blend into --paper by screen
          blending, and the whole stage is tinted to --accent off Obsidian. */}
      <div
        aria-hidden="true"
        className="pointer-events-none absolute inset-0 z-0 overflow-hidden"
        style={{ backgroundColor: "var(--paper)" }}
      >
        <div
          className="landing-backdrop-stage absolute inset-x-0 top-0 mx-auto h-dvh w-full overflow-hidden transition-opacity duration-500 md:max-w-[540px] lg:max-w-[620px]"
          style={{
            backgroundColor: "var(--paper)",
            isolation: "isolate",
            opacity: isDark ? 1 : 0,
          }}
        >
          {/* eslint-disable-next-line @next/next/no-img-element */}
          <img
            src={HERO_BACKDROP}
            alt=""
            draggable={false}
            className="h-full w-full select-none object-cover object-center"
            style={{ mixBlendMode: "screen" }}
          />
          <div
            className="pointer-events-none absolute inset-0 transition-opacity duration-500"
            style={{
              backgroundColor: "var(--accent)",
              mixBlendMode: "color",
              opacity: tintBackdrop ? 0.92 : 0,
            }}
          />
        </div>
      </div>

      {/* Header */}
      <header
        className="relative z-20 mx-auto flex w-full max-w-6xl items-center justify-between px-4 pb-1.5 pt-3.5 sm:px-6 md:px-10 md:pb-2 md:pt-4"
        style={{ borderBottom: "none" }}
      >
        <Link
          href="/"
          aria-label="Origin"
          className="flex min-w-0 items-center gap-2.5"
          style={{ color: "var(--accent)" }}
        >
          <NibIcon />
          <span
            className="brand-latin font-serif text-[22px] font-medium leading-none tracking-[0.01em] md:text-[26px]"
            style={{ color: "var(--ink)" }}
          >
            Origin
          </span>
          <span
            className="brand-latin inline-flex items-center rounded-full px-2 py-[3px] text-[10px] font-medium leading-none md:text-[11px]"
            style={{
              border: `1px solid ${accent(40)}`,
              background: `color-mix(in srgb, var(--surface) 42%, transparent)`,
              color: "var(--ink)",
            }}
          >
            2.0
          </span>
        </Link>

        <nav className="flex shrink-0 items-center gap-2">
          <Link
            href="/agent"
            prefetch
            aria-label="الوكيل الإبداعي"
            title="الوكيل الإبداعي"
            className="landing-icon-btn brand-latin grid h-10 w-10 shrink-0 place-items-center rounded-xl text-[13px] font-semibold"
          >
            AI
          </Link>
          <Link
            href="/settings"
            aria-label="الإعدادات"
            title="الإعدادات"
            className="landing-icon-btn grid h-10 w-10 shrink-0 place-items-center rounded-xl"
          >
            <Settings className="h-[17px] w-[17px]" strokeWidth={1.6} />
          </Link>
          <Link
            href={signedIn ? "/profile" : "/auth"}
            aria-label={signedIn ? t("nav.profile") : t("auth.signin")}
            title={signedIn ? t("nav.profile") : t("auth.signin")}
            className="landing-icon-btn grid h-10 w-10 shrink-0 place-items-center rounded-xl"
          >
            <UserRound className="h-[17px] w-[17px]" strokeWidth={1.6} />
          </Link>
        </nav>
      </header>

      <main className="relative z-10 flex w-full flex-1 flex-col items-center px-4">
        {/* Copy block centered inside the glowing ring of the backdrop */}
        <div className="landing-hero-copy flex w-full max-w-[430px] flex-col items-center text-center md:max-w-3xl lg:max-w-4xl">
          <span
            className="inline-flex items-center rounded-full px-4 py-1 text-[11px] font-medium leading-none md:px-5 md:py-1.5 md:text-[13px]"
            style={{
              border: `1px solid ${accent(44)}`,
              background: `color-mix(in srgb, var(--surface) 40%, transparent)`,
              color: "var(--ink)",
              boxShadow: `inset 0 1px 0 ${accent(12)}`,
            }}
          >
            {t("landing.eyebrow")}
          </span>

          <h1
            className="mt-3 flex flex-col items-center text-center text-[28px] font-semibold leading-[1.28] tracking-[-0.01em] min-[390px]:text-[32px] sm:text-[36px] md:mt-6 md:text-[52px] lg:text-[62px]"
            style={headlineStyle}
          >
            <span className="whitespace-nowrap">ابنِ عالمك، واكتب فيلمك،</span>
            <span>مشهداً بمشهد.</span>
          </h1>

          <p
            className="mt-2.5 flex flex-col items-center text-[13px] leading-[1.82] md:mt-5 md:text-base md:leading-[1.9]"
            style={{ color: "var(--muted)" }}
          >
            <span>كتاب مقدس واحد يقرأه كل شيء: سيناريوك،</span>
            <span>جلسات عِش المشهد، وصور ارسم المشهد.</span>
          </p>

          <DiamondDivider className="mt-3.5 md:mt-6" />
        </div>

        {/* Luminous pill CTAs, placed right under the star spark and ripples */}
        <div className="landing-cta-row flex w-full max-w-[400px] items-center justify-center gap-3 md:max-w-[460px]">
          <Link
            href={signedIn ? "/dashboard" : "/onboarding"}
            className="landing-primary-cta inline-flex h-[50px] min-w-0 flex-1 items-center justify-center gap-2 whitespace-nowrap rounded-full text-[14px] font-bold transition-transform active:scale-[0.98] md:h-[56px] md:text-[15px]"
          >
            <span>{t("landing.enterStudio")}</span>
            <ArrowLeft className="h-4 w-4 shrink-0" strokeWidth={1.8} />
          </Link>
          <Link
            href="/dashboard"
            className="landing-secondary-cta inline-flex h-[50px] min-w-0 flex-1 items-center justify-center whitespace-nowrap rounded-full text-[14px] font-bold transition-transform active:scale-[0.98] md:h-[56px] md:text-[15px]"
          >
            {t("landing.dashboard")}
          </Link>
        </div>

        {/* Collapsible 3 pillars */}
        <section
          className="landing-pillars mt-3.5 w-full max-w-[400px] md:mt-3 md:max-w-2xl"
          aria-label={t("landing.how.title")}
        >
          <div className="relative">
            <span
              aria-hidden="true"
              className="absolute inset-x-0 top-0 h-px"
              style={{
                background: `linear-gradient(90deg, transparent, rgba(${CHAMPAGNE}, 0.55) 50%, transparent)`,
              }}
            />
            <span
              aria-hidden="true"
              className="absolute inset-x-0 bottom-0 h-px"
              style={{
                background: `linear-gradient(90deg, transparent, rgba(${CHAMPAGNE}, 0.55) 50%, transparent)`,
              }}
            />
            <button
              type="button"
              aria-expanded={pillarsOpen}
              aria-controls="landing-pillars"
              onClick={() => setPillarsOpen((open) => !open)}
              className="landing-pillars-toggle flex w-full items-center justify-between gap-3 py-2.5 md:py-2"
              style={{ color: "var(--ink)" }}
            >
              <span className="inline-flex min-w-0 items-center gap-1.5">
                <Sparkles
                  aria-hidden="true"
                  className="h-3.5 w-3.5 shrink-0"
                  style={{
                    color: `rgb(${CHAMPAGNE})`,
                    filter: `drop-shadow(0 0 5px rgba(${CHAMPAGNE}, 0.55))`,
                  }}
                  strokeWidth={1.4}
                />
                <span className="inline-flex items-center gap-1.5 whitespace-nowrap text-[12.5px] font-medium md:text-[13.5px]">
                  <span>كيف يعمل</span>
                  <span dir="ltr" className="brand-latin">
                    Origin
                  </span>
                  <span>؟ • ٣ مسارات</span>
                </span>
              </span>
              <span
                className="grid h-8 w-8 shrink-0 place-items-center rounded-full"
                style={{
                  border: `1px solid rgba(${CHAMPAGNE}, 0.55)`,
                  color: "var(--ink)",
                  boxShadow: `inset 0 1px 0 rgba(${CHAMPAGNE}, 0.18)`,
                }}
              >
                <ArrowLeft
                  aria-hidden="true"
                  className={cn(
                    "h-3.5 w-3.5 transition-transform duration-300",
                    pillarsOpen && "-rotate-90",
                  )}
                  strokeWidth={1.6}
                />
              </span>
            </button>
          </div>

          <div
            id="landing-pillars"
            className="collapsible-grid"
            data-open={pillarsOpen}
          >
            <div className="collapsible-inner">
              <div className="mt-3 grid grid-cols-1 gap-3 md:grid-cols-3">
                {PILLARS.map(({ slug, icon: Icon, title, body }) => (
                  <Link
                    key={slug}
                    href={`/guide?tab=${slug}`}
                    className="flex flex-col items-start gap-2 rounded-2xl p-3.5 text-right transition-colors"
                    style={{
                      background: `color-mix(in srgb, var(--surface) 82%, transparent)`,
                      border: `1px solid ${accent(26)}`,
                    }}
                  >
                    <span
                      className="grid h-8 w-8 place-items-center rounded-full"
                      style={{
                        border: `1px solid ${accent(40)}`,
                        color: "var(--accent)",
                      }}
                    >
                      <Icon
                        aria-hidden="true"
                        className="h-3.5 w-3.5"
                        strokeWidth={1.7}
                      />
                    </span>
                    <span
                      className="text-[13.5px] font-bold"
                      style={{ color: "var(--ink)" }}
                    >
                      {t(title)}
                    </span>
                    <span
                      className="text-[11.5px] leading-relaxed"
                      style={{ color: "var(--muted)" }}
                    >
                      {t(body)}
                    </span>
                  </Link>
                ))}
              </div>
            </div>
          </div>
        </section>

        {/* Footer */}
        <footer className="landing-footer relative z-10 mt-auto flex w-full max-w-[400px] flex-col items-center gap-1.5 pb-3 pt-3 md:max-w-2xl md:gap-1.5 md:pb-3 md:pt-2">
          <DiamondDivider />
          <p
            className="text-center text-xs md:text-sm"
            style={{ color: "color-mix(in srgb, var(--ink) 76%, var(--muted))" }}
          >
            <span className="brand-latin">Origin</span> — كل عالم يبدأ من فكرة.
          </p>
        </footer>
      </main>
    </div>
  );
}
