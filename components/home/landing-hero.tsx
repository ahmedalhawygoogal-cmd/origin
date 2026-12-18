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
      strokeWidth="1.15"
      strokeLinecap="round"
      strokeLinejoin="round"
      className="h-[21px] w-[21px] shrink-0 md:h-6 md:w-6"
    >
      <path d="M12 2.6c2.8 2.6 5.5 4.9 5.5 8.6 0 2.6-1.7 4.6-3.7 6.2L12 21l-1.8-3.6C8.2 15.8 6.5 13.8 6.5 11.2c0-3.7 2.7-6 5.5-8.6Z" />
      <path d="M12 9v5.5" />
      <circle cx="12" cy="10.6" r="1" fill="currentColor" stroke="none" />
      <path
        d="M18.6 3.1l.4 1 1 .4-1 .4-.4 1-.4-1-1-.4 1-.4.4-1Z"
        fill="currentColor"
        stroke="none"
        opacity="0.85"
      />
    </svg>
  );
}

function HaloRing() {
  return (
    <svg
      aria-hidden="true"
      viewBox="0 0 420 420"
      className="pointer-events-none absolute left-1/2 top-1/2 h-[310px] w-[310px] -translate-x-1/2 -translate-y-1/2 md:h-[480px] md:w-[480px]"
    >
      <defs>
        <linearGradient id="haloRing" x1="0" y1="0" x2="0" y2="1">
          <stop offset="0%" stopColor="var(--accent)" stopOpacity="0.58" />
          <stop offset="100%" stopColor="var(--accent)" stopOpacity="0" />
        </linearGradient>
      </defs>
      <circle
        cx="210"
        cy="210"
        r="196"
        fill="none"
        stroke="url(#haloRing)"
        strokeWidth="1"
      />
    </svg>
  );
}

function DiamondDivider({ className }: { className?: string }) {
  return (
    <div
      aria-hidden="true"
      className={cn("flex items-center justify-center gap-3", className)}
    >
      <span
        className="h-px w-16 md:w-28"
        style={{
          background: `linear-gradient(90deg, transparent, ${accent(60)})`,
        }}
      />
      <span
        className="h-[5px] w-[5px] rotate-45"
        style={{
          background: "var(--accent)",
          boxShadow: `0 0 8px ${accent(70)}`,
        }}
      />
      <span
        className="h-px w-16 md:w-28"
        style={{
          background: `linear-gradient(90deg, ${accent(60)}, transparent)`,
        }}
      />
    </div>
  );
}

function FloorRipples() {
  return (
    <div
      aria-hidden="true"
      className="pointer-events-none relative mx-auto my-1 flex h-[64px] w-full max-w-[360px] items-center justify-center md:my-3 md:h-[82px] md:max-w-[560px]"
    >
      <div
        className="absolute left-1/2 top-[54%] h-[46%] w-[88%] -translate-x-1/2 -translate-y-1/2 rounded-full blur-[20px]"
        style={{
          background: `radial-gradient(ellipse at center, ${accent(52)} 0%, ${accent(20)} 48%, transparent 72%)`,
        }}
      />
      <svg
        viewBox="0 0 16 16"
        className="absolute left-1/2 top-[8%] h-2.5 w-2.5 -translate-x-1/2"
        style={{
          color: "var(--accent)",
          filter: `drop-shadow(0 0 6px ${accent(85)})`,
        }}
      >
        <path
          d="M8 0.6 9.35 6.65 15.4 8 9.35 9.35 8 15.4 6.65 9.35 0.6 8 6.65 6.65Z"
          fill="currentColor"
        />
      </svg>
      <svg
        viewBox="0 0 600 90"
        aria-hidden="true"
        className="relative h-full w-full"
        style={{
          filter: `drop-shadow(0 0 8px ${accent(32)})`,
        }}
      >
        <defs>
          <linearGradient id="rippleOuter" x1="0" y1="0" x2="1" y2="0">
            <stop offset="0%" stopColor="var(--accent)" stopOpacity="0" />
            <stop offset="18%" stopColor="var(--accent)" stopOpacity="0.22" />
            <stop offset="50%" stopColor="var(--accent)" stopOpacity="0.9" />
            <stop offset="82%" stopColor="var(--accent)" stopOpacity="0.22" />
            <stop offset="100%" stopColor="var(--accent)" stopOpacity="0" />
          </linearGradient>
          <linearGradient id="rippleMid" x1="0" y1="0" x2="1" y2="0">
            <stop offset="0%" stopColor="var(--accent)" stopOpacity="0" />
            <stop offset="50%" stopColor="var(--accent)" stopOpacity="0.62" />
            <stop offset="100%" stopColor="var(--accent)" stopOpacity="0" />
          </linearGradient>
          <linearGradient id="rippleInner" x1="0" y1="0" x2="1" y2="0">
            <stop offset="0%" stopColor="var(--accent)" stopOpacity="0" />
            <stop offset="50%" stopColor="var(--accent)" stopOpacity="0.45" />
            <stop offset="100%" stopColor="var(--accent)" stopOpacity="0" />
          </linearGradient>
        </defs>
        <ellipse
          cx="300"
          cy="45"
          rx="268"
          ry="24"
          fill="none"
          stroke="url(#rippleOuter)"
          strokeWidth="1.3"
        />
        <ellipse
          cx="300"
          cy="45"
          rx="200"
          ry="16"
          fill="none"
          stroke="url(#rippleMid)"
          strokeWidth="1"
        />
        <ellipse
          cx="300"
          cy="45"
          rx="132"
          ry="9"
          fill="none"
          stroke="url(#rippleInner)"
          strokeWidth="0.9"
        />
      </svg>
    </div>
  );
}

export function LandingHero({ signedIn }: { signedIn: boolean }) {
  const [pillarsOpen, setPillarsOpen] = useState(false);
  const { settings } = useAppSettings();
  const derived = deriveCustomColors(settings.customBg, settings.customAccent);
  const isDark = themeTone(settings.theme, derived) === "dark";

  const headlineStyle = isDark
    ? {
        backgroundImage: `linear-gradient(180deg, color-mix(in srgb, var(--ink) 76%, #FFF5E1) 0%, color-mix(in srgb, var(--accent) 62%, var(--ink)) 52%, color-mix(in srgb, var(--accent) 78%, #241708) 100%)`,
        WebkitBackgroundClip: "text",
        backgroundClip: "text",
        color: "transparent",
        WebkitTextFillColor: "transparent",
      }
    : { color: "var(--ink)" };

  return (
    <div className="landing-canvas relative flex min-h-dvh flex-col overflow-hidden">
      {/* Top vertical spotlight beam */}
      <div
        aria-hidden="true"
        className="pointer-events-none absolute inset-x-0 top-0 z-0 flex h-[56vh] min-h-[380px] justify-center overflow-hidden"
      >
        <div
          className="absolute inset-0"
          style={{
            background:
              "radial-gradient(ellipse 52% 72% at 50% 0%, color-mix(in srgb, var(--accent) 34%, transparent) 0%, color-mix(in srgb, var(--accent) 12%, transparent) 42%, transparent 80%)",
          }}
        />
        <div
          className="relative h-[82%] w-[92px] shrink-0 blur-[22px] md:w-[150px]"
          style={{
            background:
              "linear-gradient(180deg, color-mix(in srgb, var(--accent) 58%, #ffffff 42%) 0%, color-mix(in srgb, var(--accent) 86%, #ffffff 14%) 30%, color-mix(in srgb, var(--accent) 48%, transparent) 68%, transparent 100%)",
          }}
        />
        <div className="landing-dust absolute inset-0 opacity-60" />
      </div>

      {isDark ? (
        <>
          <div
            aria-hidden="true"
            className="pointer-events-none absolute inset-0 z-[1]"
            style={{
              background:
                "radial-gradient(ellipse 78% 72% at 50% 44%, transparent 45%, rgba(0, 0, 0, 0.62) 100%)",
            }}
          />
          <div
            aria-hidden="true"
            className="landing-grain pointer-events-none absolute inset-0 z-[2] opacity-[0.035]"
          />
        </>
      ) : null}

      {/* Header */}
      <header
        className="relative z-20 mx-auto flex w-full max-w-6xl items-center justify-between px-4 pb-2 pt-4 sm:px-6 md:px-10"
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
        <div className="flex w-full flex-1 flex-col items-center justify-center">
          {/* Hero centerpiece */}
          <div className="relative mx-auto flex w-full max-w-[430px] flex-col items-center justify-center px-0 py-3 text-center md:max-w-3xl md:py-8 lg:max-w-4xl">
            <HaloRing />

            <span
              className="relative z-10 inline-flex items-center rounded-full px-4 py-1 text-[11px] font-medium leading-none md:px-5 md:py-1.5 md:text-[13px]"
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
              className="relative z-10 mt-5 flex flex-col items-center text-[28px] font-semibold leading-[1.28] tracking-[-0.01em] text-center min-[390px]:text-[32px] md:mt-7 md:text-[54px] lg:text-[62px]"
              style={headlineStyle}
            >
              <span className="whitespace-nowrap">ابنِ عالمك، واكتب فيلمك،</span>
              <span>مشهداً بمشهد.</span>
            </h1>

            <p
              className="relative z-10 mt-4 flex flex-col items-center text-sm leading-[1.9] md:mt-6 md:text-base md:leading-[1.9]"
              style={{ color: "var(--muted)" }}
            >
              <span>كتاب مقدس واحد يقرأه كل شيء: سيناريوك،</span>
              <span>جلسات عِش المشهد، وصور ارسم المشهد.</span>
            </p>

            <DiamondDivider className="relative z-10 mt-5 md:mt-8" />
          </div>

          {/* Floor ripple stage */}
          <FloorRipples />

          {/* Pill CTAs */}
          <div className="mt-1 flex w-full max-w-[400px] items-center justify-center gap-3 md:mt-2 md:max-w-[460px]">
            <Link
              href={signedIn ? "/dashboard" : "/onboarding"}
              className="landing-primary-cta inline-flex h-[50px] min-w-0 flex-1 items-center justify-center gap-2 rounded-full text-[14px] font-bold whitespace-nowrap transition-transform active:scale-[0.98] md:h-[56px] md:text-[15px]"
            >
              <span>{t("landing.enterStudio")}</span>
              <ArrowLeft className="h-4 w-4 shrink-0" strokeWidth={1.8} />
            </Link>
            <Link
              href="/dashboard"
              className="landing-secondary-cta inline-flex h-[50px] min-w-0 flex-1 items-center justify-center rounded-full text-[14px] font-bold whitespace-nowrap transition-transform active:scale-[0.98] md:h-[56px] md:text-[15px]"
            >
              {t("landing.dashboard")}
            </Link>
          </div>

          {/* Collapsible 3 pillars */}
          <section
            className="mt-5 w-full max-w-[400px] md:mt-6 md:max-w-2xl"
            aria-label={t("landing.how.title")}
          >
            <div className="relative">
              <span
                aria-hidden="true"
                className="absolute inset-x-0 top-0 h-px"
                style={{
                  background: `linear-gradient(90deg, transparent, ${accent(45)} 50%, transparent)`,
                }}
              />
              <span
                aria-hidden="true"
                className="absolute inset-x-0 bottom-0 h-px"
                style={{
                  background: `linear-gradient(90deg, transparent, ${accent(45)} 50%, transparent)`,
                }}
              />
              <button
                type="button"
                aria-expanded={pillarsOpen}
                aria-controls="landing-pillars"
                onClick={() => setPillarsOpen((open) => !open)}
                className="flex w-full items-center justify-between gap-3 py-3"
                style={{ color: "var(--ink)" }}
              >
                <span className="inline-flex min-w-0 items-center gap-1.5">
                  <Sparkles
                    aria-hidden="true"
                    className="h-3.5 w-3.5 shrink-0"
                    style={{ color: "var(--accent)" }}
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
                    border: `1px solid ${accent(45)}`,
                    color: "var(--ink)",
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
                        background: `color-mix(in srgb, var(--surface) 55%, transparent)`,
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
        </div>

        {/* Footer */}
        <footer className="relative z-10 mx-auto mt-auto flex w-full max-w-[400px] flex-col items-center gap-2 pb-5 pt-4 md:max-w-2xl md:pb-6">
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
