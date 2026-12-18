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

function HaloRing() {
  return (
    <svg
      aria-hidden="true"
      viewBox="0 0 420 420"
      className="pointer-events-none absolute left-1/2 top-1/2 h-[300px] w-[300px] -translate-x-1/2 -translate-y-1/2 md:h-[480px] md:w-[480px]"
    >
      <defs>
        <linearGradient id="haloRing" x1="0" y1="0" x2="0" y2="1">
          <stop offset="0%" stopColor="var(--accent)" stopOpacity="0" />
          <stop
            offset="14%"
            stopColor={`color-mix(in srgb, var(--accent) 62%, rgb(${CHAMPAGNE}))`}
            stopOpacity="0.28"
          />
          <stop
            offset="50%"
            stopColor={`color-mix(in srgb, var(--accent) 55%, rgb(${CHAMPAGNE}))`}
            stopOpacity="0.95"
          />
          <stop
            offset="86%"
            stopColor={`color-mix(in srgb, var(--accent) 62%, rgb(${CHAMPAGNE}))`}
            stopOpacity="0.28"
          />
          <stop offset="100%" stopColor="var(--accent)" stopOpacity="0" />
        </linearGradient>
        <filter id="haloBlur" x="-40%" y="-40%" width="180%" height="180%">
          <feGaussianBlur stdDeviation="5" />
        </filter>
      </defs>
      {/* Soft glow layer */}
      <g filter="url(#haloBlur)" opacity="0.55">
        <path
          d="M210 14A196 196 0 0 0 210 406"
          fill="none"
          stroke="url(#haloRing)"
          strokeWidth="5"
        />
        <path
          d="M210 14A196 196 0 0 1 210 406"
          fill="none"
          stroke="url(#haloRing)"
          strokeWidth="5"
        />
      </g>
      {/* Crisp glowing side arcs */}
      <path
        d="M210 14A196 196 0 0 0 210 406"
        fill="none"
        stroke="url(#haloRing)"
        strokeWidth="1.35"
      />
      <path
        d="M210 14A196 196 0 0 1 210 406"
        fill="none"
        stroke="url(#haloRing)"
        strokeWidth="1.35"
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

function FloorRipples() {
  return (
    <div
      aria-hidden="true"
      className="pointer-events-none relative mx-auto my-0.5 flex h-[58px] w-full max-w-[360px] items-center justify-center md:my-3 md:h-[86px] md:max-w-[580px]"
    >
      {/* Strong warm golden floor glow */}
      <div
        className="absolute left-1/2 top-[56%] h-[72%] w-[96%] -translate-x-1/2 -translate-y-1/2 rounded-full blur-[22px] md:blur-[26px]"
        style={{
          background:
            "radial-gradient(ellipse at center, rgba(255, 224, 160, 0.65) 0%, rgba(226, 194, 139, 0.32) 42%, transparent 72%)",
        }}
      />
      <svg
        viewBox="0 0 16 16"
        className="absolute left-1/2 top-[2%] h-3 w-3 -translate-x-1/2 md:h-3.5 md:w-3.5"
        style={{
          color: "#FFF4DC",
          filter:
            "drop-shadow(0 0 5px rgba(255, 228, 170, 0.95)) drop-shadow(0 0 12px rgba(217, 178, 119, 0.8))",
        }}
      >
        <path
          d="M8 0.4 9.5 6.5 15.6 8 9.5 9.5 8 15.6 6.5 9.5 0.4 8 6.5 6.5Z"
          fill="currentColor"
        />
      </svg>
      <svg
        viewBox="0 0 600 90"
        aria-hidden="true"
        className="relative h-full w-full"
        style={{
          filter:
            "drop-shadow(0 0 9px rgba(255, 224, 160, 0.55)) drop-shadow(0 0 18px rgba(217, 178, 119, 0.35))",
        }}
      >
        <defs>
          <linearGradient id="rippleOuter" x1="0" y1="0" x2="1" y2="0">
            <stop offset="0%" stopColor="var(--accent)" stopOpacity="0" />
            <stop offset="16%" stopColor="var(--accent)" stopOpacity="0.35" />
            <stop offset="36%" stopColor="#F6E2B8" stopOpacity="0.82" />
            <stop offset="50%" stopColor="#FFF4DC" stopOpacity="0.92" />
            <stop offset="64%" stopColor="#F6E2B8" stopOpacity="0.82" />
            <stop offset="84%" stopColor="var(--accent)" stopOpacity="0.35" />
            <stop offset="100%" stopColor="var(--accent)" stopOpacity="0" />
          </linearGradient>
          <linearGradient id="rippleMid" x1="0" y1="0" x2="1" y2="0">
            <stop offset="0%" stopColor="var(--accent)" stopOpacity="0" />
            <stop offset="30%" stopColor="#F6E2B8" stopOpacity="0.38" />
            <stop offset="50%" stopColor="#FFF4DC" stopOpacity="0.85" />
            <stop offset="70%" stopColor="#F6E2B8" stopOpacity="0.38" />
            <stop offset="100%" stopColor="var(--accent)" stopOpacity="0" />
          </linearGradient>
          <linearGradient id="rippleInner" x1="0" y1="0" x2="1" y2="0">
            <stop offset="0%" stopColor="var(--accent)" stopOpacity="0" />
            <stop offset="50%" stopColor="#F6E2B8" stopOpacity="0.7" />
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
          strokeWidth="1.7"
        />
        <ellipse
          cx="300"
          cy="45"
          rx="200"
          ry="16"
          fill="none"
          stroke="url(#rippleMid)"
          strokeWidth="1.2"
        />
        <ellipse
          cx="300"
          cy="45"
          rx="132"
          ry="9"
          fill="none"
          stroke="url(#rippleInner)"
          strokeWidth="1"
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

  const coneClip = "polygon(44% 0%, 56% 0%, 100% 100%, 0% 100%)";

  return (
    <div className="landing-canvas relative flex min-h-dvh flex-col overflow-hidden">
      {/* Conical flaring top spotlight: narrow at top, wider and softer below */}
      <div
        aria-hidden="true"
        className="pointer-events-none absolute inset-x-0 top-0 z-0 h-[56vh] min-h-[380px] overflow-hidden md:h-[62vh]"
      >
        {/* Ambient halo behind the cone */}
        <div
          className="absolute inset-0"
          style={{
            background:
              "radial-gradient(ellipse 54% 74% at 50% 0%, color-mix(in srgb, var(--accent) 30%, transparent) 0%, color-mix(in srgb, var(--accent) 10%, transparent) 44%, transparent 78%)",
          }}
        />
        {/* Flaring cone */}
        <div
          className="absolute inset-0"
          style={{
            clipPath: coneClip,
            WebkitClipPath: coneClip,
            WebkitMaskImage:
              "linear-gradient(to bottom, #000 0%, rgba(0,0,0,0.85) 38%, rgba(0,0,0,0.3) 72%, transparent 96%)",
            maskImage:
              "linear-gradient(to bottom, #000 0%, rgba(0,0,0,0.85) 38%, rgba(0,0,0,0.3) 72%, transparent 96%)",
          }}
        >
          <div
            className="absolute inset-0 blur-[28px] md:blur-[42px]"
            style={{
              background:
                "linear-gradient(180deg, color-mix(in srgb, var(--accent) 52%, #fff7e4) 0%, color-mix(in srgb, var(--accent) 84%, #fff0d0) 16%, color-mix(in srgb, var(--accent) 62%, transparent) 46%, transparent 90%)",
            }}
          />
          {/* Bright narrow hot core at the very top center */}
          <div
            className="absolute inset-0 blur-[18px] md:blur-[26px]"
            style={{
              background:
                "radial-gradient(ellipse 22% 46% at 50% 0%, color-mix(in srgb, var(--accent) 30%, #fffaf0) 0%, color-mix(in srgb, var(--accent) 60%, #fff2d6) 34%, transparent 74%)",
            }}
          />
        </div>
        {/* Sparse dust strictly inside the cone */}
        <div
          className="absolute inset-0 opacity-70"
          style={{
            clipPath: coneClip,
            WebkitClipPath: coneClip,
            WebkitMaskImage:
              "linear-gradient(to bottom, rgba(0,0,0,0.95) 0%, rgba(0,0,0,0.6) 42%, transparent 86%)",
            maskImage:
              "linear-gradient(to bottom, rgba(0,0,0,0.95) 0%, rgba(0,0,0,0.6) 42%, transparent 86%)",
          }}
        >
          <div className="landing-dust absolute inset-0" />
        </div>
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
        <div className="flex w-full flex-1 flex-col items-center justify-center">
          {/* Hero centerpiece */}
          <div className="relative mx-auto flex w-full max-w-[430px] flex-col items-center justify-center px-0 py-2 text-center md:max-w-3xl md:py-8 lg:max-w-4xl">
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
              className="relative z-10 mt-3.5 flex flex-col items-center text-[28px] font-semibold leading-[1.28] tracking-[-0.01em] text-center min-[390px]:text-[32px] md:mt-7 md:text-[54px] lg:text-[62px]"
              style={headlineStyle}
            >
              <span className="whitespace-nowrap">ابنِ عالمك، واكتب فيلمك،</span>
              <span>مشهداً بمشهد.</span>
            </h1>

            <p
              className="relative z-10 mt-3 flex flex-col items-center text-sm leading-[1.85] md:mt-6 md:text-base md:leading-[1.9]"
              style={{ color: "var(--muted)" }}
            >
              <span>كتاب مقدس واحد يقرأه كل شيء: سيناريوك،</span>
              <span>جلسات عِش المشهد، وصور ارسم المشهد.</span>
            </p>

            <DiamondDivider className="relative z-10 mt-4 md:mt-8" />
          </div>

          {/* Floor ripple stage */}
          <FloorRipples />

          {/* Pill CTAs */}
          <div className="mt-0.5 flex w-full max-w-[400px] items-center justify-center gap-3 md:mt-2 md:max-w-[460px]">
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
            className="mt-4 w-full max-w-[400px] md:mt-6 md:max-w-2xl"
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
                className="flex w-full items-center justify-between gap-3 py-2.5 md:py-3"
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
        <footer className="relative z-10 mx-auto mt-auto flex w-full max-w-[400px] flex-col items-center gap-1.5 pb-3 pt-3 md:max-w-2xl md:gap-2 md:pb-6 md:pt-4">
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
