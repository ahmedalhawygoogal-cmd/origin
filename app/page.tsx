"use client";

import { useEffect, useState } from "react";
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
import { usesSupabase } from "@/lib/supabase/config";
import { t } from "@/lib/i18n";
import { cn } from "@/lib/utils";

type TrackSlug = "bible" | "roleplay" | "draw";

interface FeatureTrack {
  slug: TrackSlug;
  icon: typeof BookOpen;
  title: "landing.feature1.title" | "landing.feature2.title" | "landing.feature3.title";
  body: "landing.feature1.body" | "landing.feature2.body" | "landing.feature3.body";
  explanation: string;
}

const features: FeatureTrack[] = [
  {
    slug: "bible",
    icon: BookOpen,
    title: "landing.feature1.title",
    body: "landing.feature1.body",
    explanation:
      "مرجع دائم يحفظ قوانين عالمك وبطاقات شخصياتك في مكان واحد، ليمنع أي تناقض أثناء الكتابة.",
  },
  {
    slug: "roleplay",
    icon: MessagesSquare,
    title: "landing.feature2.title",
    body: "landing.feature2.body",
    explanation:
      "مساحة لعب حوارية تتحكم فيها بالبطل ويجيبك المشرف الذكي بلسان العالم والخصوم، ثم تحفظ الحوار في الكراسة.",
  },
  {
    slug: "draw",
    icon: ImageIcon,
    title: "landing.feature3.title",
    body: "landing.feature3.body",
    explanation:
      "يحوّل مشهدك المكتوب إلى لوحة مانجا بنفس الهوية البصرية لعالمك مع فقاعات حوار عربية واضحة.",
  },
];

function NibMark() {
  return (
    <svg
      aria-hidden="true"
      viewBox="0 0 28 24"
      className="h-5 w-6 shrink-0"
      fill="none"
    >
      <path
        d="M21.5 3.5L12 8.2L9.2 15.8L16.8 13L21.5 3.5Z"
        stroke="var(--ol-accent-soft)"
        strokeWidth="1.3"
        strokeLinejoin="round"
      />
      <path
        d="M9.2 15.8L15.4 9.6"
        stroke="var(--ol-accent-soft)"
        strokeWidth="1.2"
        strokeLinecap="round"
      />
      <circle cx="15.8" cy="9.2" r="1.2" fill="var(--ol-accent)" />
      <path
        d="M3.5 18.8C7.5 18.8 10.5 17 13.5 16.5"
        stroke="var(--ol-border-strong)"
        strokeWidth="1.1"
        strokeLinecap="round"
      />
    </svg>
  );
}

function DiamondRule({ className }: { className?: string }) {
  return (
    <div
      aria-hidden="true"
      className={cn("flex items-center justify-center gap-2.5", className)}
    >
      <span className="h-px w-20 bg-gradient-to-r from-[#E2C28B]/65 via-[#E2C28B]/55 to-transparent md:w-28" />
      <span
        className="h-1.5 w-1.5 rotate-45 border border-[#E2C28B]/75"
        style={{ backgroundColor: "var(--ol-bg)" }}
      />
      <span className="h-px w-20 bg-gradient-to-l from-[#E2C28B]/65 via-[#E2C28B]/55 to-transparent md:w-28" />
    </div>
  );
}

export default function LandingPage() {
  const [signedIn, setSignedIn] = useState(false);
  const [pillarsOpen, setPillarsOpen] = useState(false);

  useEffect(() => {
    if (!usesSupabase) return;
    let active = true;
    let unsubscribe: (() => void) | undefined;

    void import("@/lib/supabase/client").then(({ getSupabaseBrowserClient }) => {
      if (!active) return;
      const supabase = getSupabaseBrowserClient();
      void supabase.auth.getSession().then(({ data }) => {
        if (active) setSignedIn(!!data.session);
      });
      const { data: sub } = supabase.auth.onAuthStateChange((_event, session) =>
        setSignedIn(!!session),
      );
      unsubscribe = () => sub.subscription.unsubscribe();
    });

    return () => {
      active = false;
      unsubscribe?.();
    };
  }, []);

  return (
    <div dir="rtl" className="origin-landing flex min-h-[100dvh] flex-col">
      {/* Exact Top Spotlight */}
      <div
        aria-hidden="true"
        className="pointer-events-none absolute inset-x-0 top-0 flex h-[56vh] min-h-[380px] justify-center overflow-hidden"
      >
        {/* Delicate warm outer radial wash */}
        <div
          className="h-full w-[340px] opacity-95 md:w-[640px]"
          style={{
            background:
              "radial-gradient(ellipse 52% 72% at 50% 0%, rgba(242, 204, 144, 0.36) 0%, rgba(201, 160, 99, 0.16) 38%, rgba(201, 160, 99, 0.04) 68%, transparent 100%)",
          }}
        />
        {/* Tighter, warmer, brighter inner beam descending onto the eyebrow pill */}
        <div
          className="absolute top-0 h-[82%] w-[92px] blur-[22px] md:w-[150px]"
          style={{
            background:
              "linear-gradient(180deg, rgba(255, 244, 220, 0.58) 0%, rgba(235, 193, 128, 0.28) 32%, rgba(201, 160, 99, 0.08) 68%, transparent 100%)",
          }}
        />
        {/* Subtle static golden dust dots inside the beam */}
        <div
          className="absolute top-0 h-[78%] w-[200px] opacity-65 md:w-[280px]"
          style={{
            backgroundImage: [
              "radial-gradient(1px 1px at 43% 14%, rgba(255, 243, 219, 0.72) 0%, transparent 100%)",
              "radial-gradient(1.5px 1.5px at 57% 20%, rgba(246, 220, 170, 0.6) 0%, transparent 100%)",
              "radial-gradient(1px 1px at 48% 30%, rgba(255, 243, 219, 0.55) 0%, transparent 100%)",
              "radial-gradient(1.5px 1.5px at 54% 39%, rgba(235, 193, 128, 0.5) 0%, transparent 100%)",
              "radial-gradient(1px 1px at 44% 48%, rgba(255, 243, 219, 0.45) 0%, transparent 100%)",
              "radial-gradient(2px 2px at 56% 56%, rgba(242, 204, 144, 0.38) 0%, transparent 100%)",
              "radial-gradient(1px 1px at 50% 66%, rgba(255, 243, 219, 0.36) 0%, transparent 100%)",
              "radial-gradient(1px 1px at 46% 74%, rgba(235, 193, 128, 0.3) 0%, transparent 100%)",
            ].join(", "),
            WebkitMaskImage:
              "radial-gradient(ellipse 52% 76% at 50% 24%, #000 0%, transparent 82%)",
            maskImage:
              "radial-gradient(ellipse 52% 76% at 50% 24%, #000 0%, transparent 82%)",
          }}
        />
      </div>

      {/* Slim Single-Row Header */}
      <header className="relative z-20 mx-auto flex h-14 w-full max-w-6xl shrink-0 items-center justify-between gap-2 px-4 sm:h-16 sm:px-6 md:px-10">
        {/* Right (RTL Start): Nib + Origin + 2.0 badge */}
        <Link
          href="/"
          aria-label="Origin"
          className="inline-flex min-w-0 items-center gap-2"
        >
          <NibMark />
          <span className="brand-latin font-serif text-[22px] font-semibold tracking-tight text-[var(--ol-ink)] md:text-[24px]">
            Origin
          </span>
          <span className="origin-badge-pill rounded-full px-2.5 py-0.5 text-[11px] font-medium leading-none tracking-wide">
            2.0
          </span>
        </Link>

        {/* Left (RTL End): 3 hairline-bordered rounded-square icon buttons */}
        <nav
          aria-label="التنقل الرئيسي"
          className="flex shrink-0 items-center gap-2"
        >
          <Link
            href="/agent?from=/"
            prefetch
            aria-label="الوكيل الإبداعي"
            title="الوكيل الإبداعي"
            className="origin-icon-btn"
          >
            <span className="brand-latin text-[12px] font-bold tracking-tight text-[var(--ol-accent-soft)]">
              AI
            </span>
          </Link>

          <Link
            href="/settings"
            aria-label="الإعدادات"
            title="الإعدادات"
            className="origin-icon-btn"
          >
            <Settings className="h-[17px] w-[17px]" strokeWidth={1.6} />
          </Link>

          <Link
            href={signedIn ? "/profile" : "/auth"}
            aria-label={signedIn ? t("nav.profile") : t("auth.signin")}
            title={signedIn ? t("nav.profile") : t("auth.signin")}
            className="origin-icon-btn relative"
          >
            <UserRound className="h-[17px] w-[17px]" strokeWidth={1.6} />
            {signedIn ? (
              <span
                aria-hidden="true"
                className="absolute top-1.5 end-1.5 h-1.5 w-1.5 rounded-full bg-[var(--ol-accent)]"
              />
            ) : null}
          </Link>
        </nav>
      </header>

      {/* Responsive Hero Stage */}
      <main className="relative z-10 mx-auto flex w-full max-w-[430px] flex-1 flex-col items-center justify-center px-4 py-8 sm:px-6 md:max-w-3xl md:px-10 md:py-12 lg:max-w-4xl">
        <section className="relative flex w-full flex-col items-center gap-6 text-center md:gap-7">
          {/* Center Halo Ring + Headline */}
          <div className="relative flex flex-col items-center justify-center px-2 py-8 sm:px-4 md:py-12">
            {/* Crisp SVG Halo Ring */}
            <svg
              aria-hidden="true"
              className="pointer-events-none absolute top-1/2 left-1/2 h-[318px] w-[318px] -translate-x-1/2 -translate-y-1/2 md:h-[460px] md:w-[460px]"
              viewBox="0 0 420 420"
              fill="none"
            >
              <defs>
                <linearGradient id="haloRing" x1="0" y1="0" x2="0" y2="1">
                  <stop offset="0%" stopColor="#E6C288" stopOpacity="0.60" />
                  <stop offset="50%" stopColor="#C9A063" stopOpacity="0.30" />
                  <stop offset="100%" stopColor="#C9A063" stopOpacity="0.03" />
                </linearGradient>
              </defs>
              <circle
                cx="210"
                cy="210"
                r="196"
                stroke="url(#haloRing)"
                strokeWidth="1.2"
              />
            </svg>

            {/* Small Bordered Eyebrow Pill */}
            <span
              className="origin-badge-pill relative inline-flex items-center rounded-full px-4 py-1 text-[12px] font-medium md:px-5 md:py-1.5 md:text-[13px]"
              style={{
                color: "#F6E3BC",
                borderColor: "rgba(226, 194, 139, 0.42)",
              }}
            >
              {t("landing.eyebrow")}
            </span>

            {/* Bold Prominent Arabic Headline */}
            <h1
              className="relative mt-4 text-center text-[30px] font-semibold leading-[1.28] min-[390px]:text-[34px] md:mt-5 md:text-[56px] lg:text-[64px]"
              style={{
                background:
                  "linear-gradient(180deg, #FFF5E1 0%, #E7C389 55%, #B88B4D 100%)",
                WebkitBackgroundClip: "text",
                backgroundClip: "text",
                color: "transparent",
              }}
            >
              <span className="whitespace-nowrap">ابنِ عالمك، واكتب فيلمك،</span>
              <br />
              مشهداً بمشهد.
            </h1>

            {/* Concise 2-Line Balanced Subtitle */}
            <p className="relative mt-3.5 text-center text-[13px] leading-[1.8] text-[#EAE0D0]/85 min-[390px]:text-[13.5px] md:mt-4 md:text-[16px]">
              <span className="block whitespace-nowrap">
                كتاب مقدس واحد يقرأه كل شيء: سيناريوك،
              </span>
              <span className="block whitespace-nowrap">
                جلسات عِش المشهد، وصور ارسم المشهد.
              </span>
            </p>

            <DiamondRule className="relative mt-4 md:mt-6" />
          </div>

          {/* Floor Ripple Oval Stage */}
          <div
            aria-hidden="true"
            className="pointer-events-none relative mx-auto my-2 flex h-[72px] w-full max-w-[360px] items-center justify-center md:max-w-[560px]"
          >
            {/* Soft horizontal warm ambient glow underneath */}
            <div
              className="absolute bottom-1 h-[22px] w-[68%] rounded-full opacity-100 blur-[16px]"
              style={{
                background:
                  "radial-gradient(ellipse at center, rgba(255, 224, 166, 0.68) 0%, rgba(201, 160, 99, 0.2) 60%, transparent 100%)",
              }}
            />

            {/* Tiny glowing star dot centered just above */}
            <div
              className="absolute top-[6px] h-[5px] w-[5px] rounded-full"
              style={{
                background: "#FFF2D6",
                boxShadow: "0 0 10px 3px rgba(242, 208, 146, 0.85)",
              }}
            />

            {/* True perspective ripple ellipses */}
            <svg className="h-full w-full" viewBox="0 0 600 90" fill="none">
              <defs>
                <linearGradient id="rippleOuter" x1="0" y1="0" x2="1" y2="0">
                  <stop offset="0%" stopColor="#C9A063" stopOpacity="0.58" />
                  <stop offset="50%" stopColor="#FFF3DA" stopOpacity="0.92" />
                  <stop offset="100%" stopColor="#C9A063" stopOpacity="0.58" />
                </linearGradient>
                <linearGradient id="rippleInner" x1="0" y1="0" x2="1" y2="0">
                  <stop offset="0%" stopColor="#C9A063" stopOpacity="0.03" />
                  <stop offset="50%" stopColor="#E6C288" stopOpacity="0.4" />
                  <stop offset="100%" stopColor="#C9A063" stopOpacity="0.03" />
                </linearGradient>
              </defs>
              <ellipse
                cx="300"
                cy="52"
                rx="275"
                ry="26"
                stroke="url(#rippleOuter)"
                strokeWidth="1.2"
              />
              <ellipse
                cx="300"
                cy="52"
                rx="200"
                ry="16"
                stroke="url(#rippleInner)"
                strokeWidth="1"
              />
              <ellipse
                cx="300"
                cy="52"
                rx="125"
                ry="9"
                stroke="url(#rippleInner)"
                strokeWidth="0.9"
              />
            </svg>
          </div>

          {/* Two Balanced Pill CTAs Side-by-Side */}
          <div className="relative grid w-full max-w-[376px] grid-cols-2 gap-3 md:max-w-[460px] md:gap-4">
            <Link
              href={signedIn ? "/dashboard" : "/onboarding"}
              className="origin-cta-primary inline-flex h-[52px] items-center justify-center gap-2 whitespace-nowrap rounded-full px-5 text-[14px] font-bold leading-none transition-all min-[390px]:px-7 md:h-[56px] md:px-10 md:text-[15px]"
            >
              <span>{t("landing.enterStudio")}</span>
              <ArrowLeft className="h-4 w-4 shrink-0" />
            </Link>

            <Link
              href="/dashboard"
              className="origin-cta-secondary inline-flex h-[52px] items-center justify-center whitespace-nowrap rounded-full px-5 text-[14px] font-bold leading-none transition-all min-[390px]:px-7 md:h-[56px] md:px-10 md:text-[15px]"
            >
              {t("landing.dashboard")}
            </Link>
          </div>

          {/* Collapsible Pillars Row */}
          <div className="relative w-full md:max-w-2xl">
            <button
              type="button"
              aria-expanded={pillarsOpen}
              onClick={() => setPillarsOpen((open) => !open)}
              className="relative flex w-full items-center justify-between gap-3 bg-gradient-to-r from-transparent via-[#C9A063]/[0.06] to-transparent px-2 py-3 text-right transition-opacity hover:opacity-90 md:px-3 md:py-3.5"
            >
              <span
                aria-hidden="true"
                className="pointer-events-none absolute inset-x-0 top-0 h-px bg-gradient-to-r from-transparent via-[#E4C084]/55 to-transparent"
              />
              <span
                aria-hidden="true"
                className="pointer-events-none absolute inset-x-0 bottom-0 h-px bg-gradient-to-r from-transparent via-[#E4C084]/55 to-transparent"
              />

              <span className="flex min-w-0 items-center gap-2 text-[13.5px] font-medium text-[var(--ol-ink)] md:text-[14.5px]">
                <Sparkles
                  className="h-4 w-4 shrink-0 text-[var(--ol-accent)]"
                  strokeWidth={1.6}
                />
                <span className="inline-flex items-center gap-1.5 truncate">
                  <span>كيف يعمل</span>
                  <span dir="ltr">Origin</span>
                  <span>؟ • ٣ مسارات</span>
                </span>
              </span>

              <span className="grid h-7 w-7 shrink-0 place-items-center rounded-full border border-[#E2C28B]/45 text-[var(--ol-accent-soft)]">
                <ArrowLeft
                  className={cn(
                    "h-3.5 w-3.5 transition-transform duration-200",
                    pillarsOpen && "-rotate-90",
                  )}
                />
              </span>
            </button>

            {pillarsOpen ? (
              <div className="mt-4 grid grid-cols-1 gap-4 text-right md:grid-cols-3">
                {features.map((feature) => {
                  const Icon = feature.icon;
                  return (
                    <Link
                      key={feature.slug}
                      href={`/guide?tab=${feature.slug}`}
                      className="origin-pillar-card flex flex-col justify-between rounded-2xl p-4 transition-colors"
                    >
                      <div>
                        <div className="flex items-center justify-between gap-2">
                          <span
                            className="grid h-8 w-8 shrink-0 place-items-center rounded-lg border text-[var(--ol-accent-soft)]"
                            style={{
                              borderColor: "var(--ol-border)",
                              backgroundColor:
                                "color-mix(in srgb, var(--ol-accent) 10%, transparent)",
                            }}
                          >
                            <Icon className="h-4 w-4" strokeWidth={1.6} />
                          </span>
                          <ArrowLeft className="h-3.5 w-3.5 text-[var(--ol-muted)]" />
                        </div>

                        <h2 className="mt-3 text-[14.5px] font-bold text-[var(--ol-ink)]">
                          {t(feature.title)}
                        </h2>
                        <p className="mt-1.5 text-[12.5px] leading-relaxed text-[var(--ol-ink-soft)]">
                          {feature.explanation}
                        </p>
                      </div>
                    </Link>
                  );
                })}
              </div>
            ) : null}
          </div>
        </section>
      </main>

      {/* Minimal Footer */}
      <footer className="relative z-10 mx-auto mt-auto flex w-full max-w-[430px] shrink-0 flex-col items-center gap-2.5 px-4 pt-6 pb-[max(1.5rem,env(safe-area-inset-bottom))] text-center md:max-w-3xl md:px-10 md:pb-6">
        <DiamondRule />
        <p className="text-xs font-medium text-[#EDE3D2]/75 md:text-sm">
          {t("landing.footer")}
        </p>
      </footer>
    </div>
  );
}
