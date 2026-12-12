/* eslint-disable @next/next/no-img-element */
"use client";

import { useEffect, useState } from "react";
import Link from "next/link";
import {
  ArrowLeft,
  BookOpen,
  ChevronDown,
  ImageIcon,
  MessagesSquare,
  PenTool,
  Settings,
  Sparkles,
  UserRound,
} from "lucide-react";
import { usesSupabase } from "@/lib/supabase/config";
import { getSupabaseBrowserClient } from "@/lib/supabase/client";
import { Brand } from "@/components/brand";
import { t } from "@/lib/i18n";
import { cn } from "@/lib/utils";

type TrackSlug = "bible" | "roleplay" | "visual";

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
      "مرجع واحد يحفظ قوانين عالمك وصفات شخصياتك كي لا تتناقض الأحداث أبدًا.",
  },
  {
    slug: "roleplay",
    icon: MessagesSquare,
    title: "landing.feature2.title",
    body: "landing.feature2.body",
    explanation:
      "أنت تحرك Avatar فقط، والذكاء الاصطناعي يدير العالم وينطق بلسان Victor ثم تحفظ الحوار.",
  },
  {
    slug: "visual",
    icon: ImageIcon,
    title: "landing.feature3.title",
    body: "landing.feature3.body",
    explanation:
      "ارسم المشهد بنفس هوية عالمك البصرية وأضف فقاعات عربية واضحة جاهزة للتنزيل.",
  },
];

export default function LandingPage() {
  const [signedIn, setSignedIn] = useState(false);
  const [expandedTrack, setExpandedTrack] = useState<TrackSlug | null>(null);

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
                  className="px-2 py-2 text-[12.5px] font-bold text-ink-soft hover:text-gold"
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

      {/* Cover page: masthead, inked frame, one vivid Arabic manga scene panel. */}
      <section className="relative overflow-hidden border-b-2 border-ink">
        <div
          aria-hidden
          className="speedlines pointer-events-none absolute inset-0 opacity-60"
        />
        <div className="relative mx-auto grid max-w-6xl gap-8 px-4 py-10 sm:px-5 md:grid-cols-[1.1fr_0.9fr] md:items-center md:py-16">
          <div className="min-w-0">
            <span className="inline-flex items-center gap-1.5 border-2 border-ink bg-surface px-2.5 py-1 text-[10.5px] font-bold uppercase tracking-[0.14em] text-ink shadow-[2px_2px_0_var(--ink)]">
              <Sparkles className="h-3 w-3 text-gold" />
              {t("landing.eyebrow")}
            </span>

            <h1 className="mt-4 font-manga text-[34px] leading-[1.25] tracking-tight text-ink sm:text-[44px] md:text-[50px]">
              {t("landing.title")}
            </h1>

            <div className="mt-3 flex items-center gap-2" aria-hidden>
              <span className="h-1 w-16 bg-gold" />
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
                    <PenTool className="h-4 w-4 text-gold-bright [html[data-theme='dark']_&]:text-accent-fg" />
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
                    <PenTool className="h-4 w-4 text-gold-bright [html[data-theme='dark']_&]:text-accent-fg" />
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

          {/* Vivid atmospheric Arabic manga scene preview */}
          <div className="manga-panel relative min-w-0 rotate-[-0.6deg] p-3 sm:p-4">
            <div className="flex items-center justify-between border-b-2 border-ink pb-2">
              <span className="badge-note bg-[#1C1917] px-2 py-0.5 text-[9.5px] font-bold uppercase tracking-[0.16em] text-[#C99A4E]">
                PANEL 01
              </span>
              <span className="text-[10.5px] font-bold text-muted">
                مشهد ١ · الصخرة المنعزلة
              </span>
            </div>
            <div className="mt-3 space-y-2.5">
              <p
                dir="rtl"
                className="border-2 border-ink bg-paper-2 px-3 py-2 text-[12.5px] leading-[1.9] text-ink-soft"
              >
                يتشقق الصخر تحت قدمي «Victor» والظلال السوداء تلتفّ حول ذراعيه،
                بينما يرفع «Avatar» يده فتشتعل شرارة برقٍ وماء في الهواء.
              </p>
              <div className="speech-bubble ms-auto max-w-[95%] px-3 py-2">
                <p dir="rtl" className="text-[12.5px] leading-[1.9] text-ink">
                  <span className="mb-1 inline-block rounded border-b-2 border-gold bg-[#1C1917] px-2 py-0.5 text-[10.5px] font-bold text-[#FAF7F0]">
                    Victor
                  </span>
                  <br />
                  كفّ عن الاختباء خلف القناع! الليلة ستدفع ثمن وقوفك في طريقي.
                </p>
              </div>
              <div className="speech-bubble me-auto max-w-[95%] px-3 py-2">
                <p dir="rtl" className="text-[12.5px] leading-[1.9] text-ink">
                  <span className="mb-1 inline-block rounded border border-gold/55 bg-gold/15 px-2 py-0.5 text-[10.5px] font-bold text-ink">
                    Avatar
                  </span>
                  <br />
                  تقدّم خطوة أخرى إذن... ولنرَ إن كانت ظلالك تصمد أمام العناصر الثمانية.
                </p>
              </div>
            </div>
            <div className="mt-3 flex items-center justify-between border-t-2 border-ink pt-2 text-[10.5px] font-bold text-muted">
              <span>حوار ونص متناسق · جاهز للرسم</span>
              <span className="brand-latin text-ink">Origin</span>
            </div>
          </div>
        </div>
      </section>

      <section className="bg-paper">
        <div className="mx-auto max-w-6xl px-4 py-10 sm:px-5 sm:py-14">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <h2 className="flex items-center gap-2 font-manga text-[18px] leading-tight text-ink">
              <span className="h-4 w-1.5 bg-gold" aria-hidden />
              {t("landing.how.title")}
            </h2>
            <Link
              href="/guide"
              className="inline-flex items-center gap-1.5 text-[12px] font-bold text-gold hover:underline"
            >
              <span>الدليل التفاعلي الكامل</span>
              <ArrowLeft className="h-3.5 w-3.5" />
            </Link>
          </div>

          <div className="mt-5 grid gap-3.5 md:grid-cols-3 md:items-start">
            {features.map((feature, index) => {
              const Icon = feature.icon;
              const isOpen = expandedTrack === feature.slug;
              return (
                <div
                  key={feature.slug}
                  className={cn(
                    "manga-panel-soft overflow-hidden",
                    isOpen && "border-gold/70 shadow-[0_6px_22px_-14px_rgba(28,25,23,0.45)]",
                  )}
                >
                  <button
                    type="button"
                    aria-expanded={isOpen}
                    onClick={() =>
                      setExpandedTrack((current) =>
                        current === feature.slug ? null : feature.slug,
                      )
                    }
                    className="w-full p-4 text-right hover:bg-paper-2/45"
                  >
                    <div className="flex items-center justify-between">
                      <span
                        className={cn(
                          "grid h-9 w-9 place-items-center border-2 border-ink",
                          isOpen
                            ? "bg-accent text-accent-fg"
                            : "bg-paper-2 text-accent",
                        )}
                      >
                        <Icon className="h-4 w-4" />
                      </span>
                      <div className="flex items-center gap-2">
                        <span className="brand-latin text-[11px] font-black text-muted/70">
                          0{index + 1}
                        </span>
                        <ChevronDown
                          className={cn(
                            "h-4 w-4 text-muted transition-transform duration-200",
                            isOpen && "rotate-180 text-accent",
                          )}
                        />
                      </div>
                    </div>
                    <h3 className="mt-3 font-manga text-[16px] leading-tight text-ink">
                      {t(feature.title)}
                    </h3>
                    <p className="mt-1.5 text-[12.5px] leading-relaxed text-muted">
                      {t(feature.body)}
                    </p>
                  </button>

                  {isOpen ? (
                    <div className="animate-fade-up border-t border-ink/10 bg-paper/65 px-4 pb-4 pt-3">
                      <p className="text-[12.5px] leading-[1.85] text-ink-soft">
                        {feature.explanation}
                      </p>

                      {feature.slug === "bible" ? (
                        <div className="mt-3 space-y-2 rounded-xl border border-accent/30 bg-surface p-3">
                          <div className="rounded-lg border border-ink/10 bg-paper px-2.5 py-2">
                            <span className="block text-[10px] font-bold text-accent">
                              قانون العالم
                            </span>
                            <p className="mt-0.5 text-[11.5px] font-medium leading-relaxed text-ink">
                              «لا يوجد سحر في هذا العالم — القوة تعتمد على العناصر الطبيعية الثمانية فقط (الماء، الصخر، النار، الهواء، البرق، الجليد، المعدن، والظلال).»
                            </p>
                          </div>
                          <div className="rounded-lg border border-ink/10 bg-paper px-2.5 py-2">
                            <span className="brand-latin block text-[10.5px] font-black text-accent">
                              بطاقة الشخصية · Avatar
                            </span>
                            <p className="mt-0.5 text-[11.5px] leading-relaxed text-ink-soft">
                              «Avatar: هادئ، يتحكم بالعناصر الثمانية، يرتدي قناعاً داكناً ودرعاً أخضر وطوبياً — لا يتراجع أثناء المواجهة.»
                            </p>
                          </div>
                        </div>
                      ) : null}

                      {feature.slug === "roleplay" ? (
                        <div className="mt-3 space-y-2 rounded-xl border border-accent/30 bg-surface p-3">
                          <div className="ms-auto max-w-[92%] rounded-xl bg-accent px-2.5 py-2 text-accent-fg">
                            <span className="brand-latin block text-[9.5px] font-bold opacity-90">
                              Avatar (أنت)
                            </span>
                            <p className="mt-0.5 text-[11.5px] leading-relaxed">
                              أثبت قدمي على الصخرة وأشعل النار والماء في كفّي.
                            </p>
                          </div>
                          <div className="me-auto max-w-[92%] rounded-xl border border-ink/15 bg-paper px-2.5 py-2 text-ink">
                            <span className="brand-latin block text-[9.5px] font-black text-accent">
                              المشرف · Victor
                            </span>
                            <p className="mt-0.5 text-[11.5px] leading-relaxed text-ink-soft">
                              تلتف الظلال المشتعلة حول ذراعيه: «كفّ عن الاختباء خلف القناع!»
                            </p>
                          </div>
                        </div>
                      ) : null}

                      {feature.slug === "visual" ? (
                        <div className="mt-3 rounded-xl border border-accent/30 bg-surface p-2.5">
                          <img
                            src="/guide-manga-panel.jpg"
                            alt="مثال لوحة المشهد"
                            className="w-full rounded-xl object-cover"
                          />
                          <p className="mt-2 text-center text-[11.5px] font-medium text-muted">
                            لوحة مواجهة Avatar و Victor جاهزة لوضع فقاعات الحوار وحفظها كصورة PNG.
                          </p>
                        </div>
                      ) : null}

                      <Link
                        href={`/guide?tab=${feature.slug}`}
                        className="mt-3 inline-flex w-full items-center justify-center gap-2 rounded-xl bg-accent px-3.5 py-2.5 text-[12px] font-bold text-accent-fg transition-opacity hover:opacity-90"
                      >
                        <Sparkles className="h-3.5 w-3.5" />
                        <span>افتح التوتوريال التفاعلي</span>
                        <ArrowLeft className="h-3.5 w-3.5" />
                      </Link>
                    </div>
                  ) : null}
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
