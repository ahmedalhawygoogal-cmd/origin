"use client";

import { useEffect, useState } from "react";
import Link from "next/link";
import { BookOpen, ImageIcon, MessagesSquare, PenTool, Settings, Sparkles, UserRound } from "lucide-react";
import { usesSupabase } from "@/lib/supabase/config";
import { getSupabaseBrowserClient } from "@/lib/supabase/client";
import { Brand } from "@/components/brand";
import { t } from "@/lib/i18n";

const features = [
  {
    icon: BookOpen,
    title: "landing.feature1.title",
    body: "landing.feature1.body",
  },
  {
    icon: MessagesSquare,
    title: "landing.feature2.title",
    body: "landing.feature2.body",
  },
  {
    icon: ImageIcon,
    title: "landing.feature3.title",
    body: "landing.feature3.body",
  },
] as const;

export default function LandingPage() {
  const [signedIn, setSignedIn] = useState(false);
  useEffect(() => {
    if (!usesSupabase) return;
    const supabase = getSupabaseBrowserClient();
    supabase.auth.getSession().then(({ data }) => setSignedIn(!!data.session));
    const { data: sub } = supabase.auth.onAuthStateChange((_event, session) =>
      setSignedIn(!!session),
    );
    return () => sub.subscription.unsubscribe();
  }, []);

  return (
    <div className="min-h-dvh">
      <header className="border-b-2 border-ink bg-paper/95">
        <div className="mx-auto flex h-16 max-w-6xl items-center justify-between gap-2 px-4 sm:px-5">
          <Link href="/" aria-label="Origin">
            <Brand />
          </Link>
          <nav className="flex shrink-0 items-center gap-2">
            <Link
              href="/settings"
              aria-label="الإعدادات"
              title="الإعدادات"
              className="grid h-9 w-9 place-items-center rounded-full border-2 border-ink bg-surface text-ink shadow-[2px_2px_0_var(--ink)] hover:bg-paper-2"
            >
              <Settings className="h-4 w-4" />
            </Link>
            {signedIn ? (
              <>
                <Link
                  href="/profile"
                  aria-label={t("nav.profile")}
                  className="grid h-9 w-9 place-items-center border-2 border-ink bg-surface text-ink shadow-[2px_2px_0_var(--ink)] hover:bg-paper-2"
                >
                  <UserRound className="h-4 w-4" />
                </Link>
                <Link
                  href="/dashboard"
                  className="inline-flex h-9 items-center border-2 border-ink bg-accent px-3 text-[12.5px] font-bold text-accent-fg shadow-[2px_2px_0_var(--ink)] transition-transform active:translate-x-[2px] active:translate-y-[2px] active:shadow-none"
                >
                  {t("landing.dashboard")}
                </Link>
              </>
            ) : (
              <>
                <Link
                  href="/auth"
                  className="px-2 py-2 text-[12.5px] font-bold text-ink-soft hover:text-accent"
                >
                  {t("auth.signin")}
                </Link>
                <Link
                  href="/onboarding"
                  className="inline-flex h-9 items-center border-2 border-ink bg-accent px-3 text-[12.5px] font-bold text-accent-fg shadow-[2px_2px_0_var(--ink)] transition-transform active:translate-x-[2px] active:translate-y-[2px] active:shadow-none"
                >
                  {t("landing.cta")}
                </Link>
              </>
            )}
          </nav>
        </div>
      </header>

      {/* Cover page: masthead, inked frame, one splash panel. */}
      <section className="relative overflow-hidden border-b-2 border-ink">
        <div
          aria-hidden
          className="speedlines pointer-events-none absolute inset-0 opacity-60"
        />
        <div className="relative mx-auto grid max-w-6xl gap-8 px-4 py-10 sm:px-5 md:grid-cols-[1.1fr_0.9fr] md:items-center md:py-16">
          <div className="min-w-0">
            <span className="inline-flex items-center gap-1.5 border-2 border-ink bg-surface px-2.5 py-1 text-[10.5px] font-bold uppercase tracking-[0.14em] text-ink shadow-[2px_2px_0_var(--ink)]">
              <Sparkles className="h-3 w-3 text-accent" />
              {t("landing.eyebrow")}
            </span>

            <h1 className="mt-4 font-manga text-[34px] leading-[1.25] tracking-tight text-ink sm:text-[44px] md:text-[50px]">
              {t("landing.title")}
            </h1>

            <div className="mt-3 flex items-center gap-2" aria-hidden>
              <span className="h-1 w-16 bg-accent" />
              <span className="h-1 w-6 bg-ink" />
              <span className="h-1 w-3 bg-ink/40" />
            </div>

            <p className="mt-4 max-w-xl text-[14px] leading-[1.95] text-ink-soft">
              {t("landing.subtitle")}
            </p>

            <div className="mt-6 flex flex-wrap items-center gap-2.5">
              {signedIn ? (
                <>
                  <Link
                    href="/dashboard"
                    className="inline-flex h-11 items-center gap-2 border-2 border-ink bg-accent px-4 text-[13.5px] font-bold text-accent-fg shadow-[3px_3px_0_var(--ink)] transition-transform active:translate-x-[2px] active:translate-y-[2px] active:shadow-none"
                  >
                    <PenTool className="h-4 w-4" />
                    {t("landing.enterStudio")}
                  </Link>
                  <Link
                    href="/dashboard"
                    className="inline-flex h-11 items-center border-2 border-ink bg-surface px-4 text-[13.5px] font-bold text-ink shadow-[3px_3px_0_var(--ink)] transition-transform active:translate-x-[2px] active:translate-y-[2px] active:shadow-none"
                  >
                    {t("landing.dashboard")}
                  </Link>
                </>
              ) : (
                <>
                  <Link
                    href="/onboarding"
                    className="inline-flex h-11 items-center gap-2 border-2 border-ink bg-accent px-4 text-[13.5px] font-bold text-accent-fg shadow-[3px_3px_0_var(--ink)] transition-transform active:translate-x-[2px] active:translate-y-[2px] active:shadow-none"
                  >
                    <PenTool className="h-4 w-4" />
                    {t("landing.cta")}
                  </Link>
                  <Link
                    href="/dashboard"
                    className="inline-flex h-11 items-center border-2 border-ink bg-surface px-4 text-[13.5px] font-bold text-ink shadow-[3px_3px_0_var(--ink)] transition-transform active:translate-x-[2px] active:translate-y-[2px] active:shadow-none"
                  >
                    {t("landing.secondary")}
                  </Link>
                </>
              )}
            </div>
          </div>

          {/* A real script panel in mixed Arabic/English, to show bidi rendering. */}
          <div className="manga-panel relative min-w-0 rotate-[-0.6deg] p-3 sm:p-4">
            <div className="flex items-center justify-between border-b-2 border-ink pb-2">
              <span className="badge-note bg-ink px-1.5 py-0.5 text-[9.5px] font-bold uppercase tracking-[0.16em] text-paper">
                PANEL 01
              </span>
              <span className="text-[10.5px] font-bold text-muted">
                مشهد ١ · مسودة
              </span>
            </div>
            <div className="mt-3 space-y-2.5">
              <p
                dir="auto"
                className="bidi border-2 border-ink bg-paper-2 px-2.5 py-2 text-[12.5px] leading-[1.9] text-ink-soft"
              >
                داخل غرفة الرادار، تبدو الشاشات وكأنها تتنفس. سلمى تعيد تشغيل
                التحليل للمرة الثالثة.
              </p>
              <div className="speech-bubble ms-auto max-w-[95%] px-3 py-2">
                <p dir="auto" className="bidi text-[12.5px] leading-[1.9]">
                  <span className="mb-1 inline-block bg-accent px-1 text-[10.5px] font-bold text-accent-fg">
                    القائد نادر
                  </span>
                  <br />
                  الفريق كله ينتظر تقريرك يا سلمى. قولي لي إنها قراءة خاطئة.
                </p>
              </div>
              <div className="speech-bubble me-auto max-w-[95%] px-3 py-2">
                <p dir="auto" className="bidi text-[12.5px] leading-[1.9]">
                  <span className="mb-1 inline-block border border-ink bg-paper-2 px-1 text-[10.5px] font-bold">
                    سلمى
                  </span>
                  <br />
                  القراءة صحيحة. It&apos;s not noise — it&apos;s a pattern.
                </p>
              </div>
            </div>
            <div className="mt-3 flex items-center justify-between border-t-2 border-ink pt-2 text-[10.5px] font-bold text-muted">
              <span>مسودة أولى · جاهزة للمراجعة</span>
              <span className="brand-latin text-ink">Origin</span>
            </div>
          </div>
        </div>
      </section>

      <section className="bg-paper">
        <div className="mx-auto max-w-6xl px-4 py-10 sm:px-5 sm:py-14">
          <h2 className="flex items-center gap-2 font-manga text-[18px] leading-tight text-ink">
            <span className="h-4 w-1.5 bg-accent" aria-hidden />
            {t("landing.how.title")}
          </h2>
          <div className="mt-5 grid gap-3.5 md:grid-cols-3">
            {features.map((feature, index) => {
              const Icon = feature.icon;
              return (
                <div key={feature.title} className="manga-panel-soft p-4">
                  <div className="flex items-center justify-between">
                    <span className="grid h-9 w-9 place-items-center border-2 border-ink bg-paper-2 text-accent">
                      <Icon className="h-4 w-4" />
                    </span>
                    <span className="brand-latin text-[11px] font-black text-muted/70">
                      0{index + 1}
                    </span>
                  </div>
                  <h3 className="mt-3 font-manga text-[16px] leading-tight">
                    {t(feature.title)}
                  </h3>
                  <p className="mt-1.5 text-[12.5px] leading-relaxed text-muted">
                    {t(feature.body)}
                  </p>
                </div>
              );
            })}
          </div>
        </div>
      </section>

      <footer className="border-t-2 border-ink">
        <div className="mx-auto flex max-w-6xl flex-col items-center justify-between gap-2 px-4 py-6 text-[11px] text-muted sm:flex-row sm:px-5">
          <span>{t("landing.footer")}</span>
          <span className="brand-latin font-bold text-ink/70">
            Origin · استوديو بناء العوالم
          </span>
        </div>
      </footer>
    </div>
  );
}
