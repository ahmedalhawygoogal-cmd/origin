import Link from "next/link";
import { BookOpen, ImageIcon, MessagesSquare, Sparkles } from "lucide-react";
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
  return (
    <div className="min-h-dvh">
      <header className="border-b border-line/70">
        <div className="mx-auto flex h-16 max-w-6xl items-center justify-between px-5">
          <Brand />
          <nav className="flex items-center gap-2">
            <Link
              href="/auth"
              className="rounded-lg px-3 py-2 text-[13px] text-muted transition-colors hover:text-fg"
            >
              {t("auth.signin")}
            </Link>
            <Link
              href="/onboarding"
              className="rounded-xl bg-accent px-4 py-2 text-[13px] font-medium text-accent-fg transition-colors hover:bg-[#f2c479]"
            >
              {t("landing.cta")}
            </Link>
          </nav>
        </div>
      </header>

      <section className="relative overflow-hidden">
        <div
          aria-hidden
          className="pointer-events-none absolute inset-0 bg-[radial-gradient(60%_50%_at_75%_0%,rgba(233,180,94,0.12),transparent_70%)]"
        />
        <div className="relative mx-auto grid max-w-6xl gap-12 px-5 py-16 md:grid-cols-[1.15fr_0.85fr] md:items-center md:py-24">
          <div>
            <span className="inline-flex items-center gap-1.5 rounded-full border border-line bg-surface px-3 py-1 text-[11.5px] text-muted">
              <Sparkles className="h-3 w-3 text-accent" />
              {t("landing.eyebrow")}
            </span>
            <h1 className="mt-5 text-[30px] font-semibold leading-[1.35] tracking-tight text-fg sm:text-[40px] md:text-[46px]">
              {t("landing.title")}
            </h1>
            <p className="mt-5 max-w-xl text-[14.5px] leading-[1.9] text-muted">
              {t("landing.subtitle")}
            </p>
            <div className="mt-7 flex flex-wrap items-center gap-3">
              <Link
                href="/onboarding"
                className="inline-flex h-11 items-center rounded-xl bg-accent px-5 text-sm font-medium text-accent-fg transition-colors hover:bg-[#f2c479]"
              >
                {t("landing.cta")}
              </Link>
              <Link
                href="/dashboard"
                className="inline-flex h-11 items-center rounded-xl border border-line-strong px-5 text-sm text-fg transition-colors hover:bg-surface-2"
              >
                {t("landing.secondary")}
              </Link>
            </div>
          </div>

          {/* A real script card, in mixed Arabic/English, to show bidi rendering. */}
          <div className="relative">
            <div className="absolute -inset-4 rounded-3xl bg-accent/5 blur-2xl" aria-hidden />
            <div className="relative rounded-2xl border border-line bg-surface/90 p-5 shadow-2xl backdrop-blur">
              <div className="mb-4 flex items-center justify-between">
                <span className="text-[11px] uppercase tracking-wide text-muted">
                  مشهد ١ · مسودة
                </span>
                <span className="rounded-full border border-line px-2 py-0.5 text-[10px] text-muted">
                  DRIFT
                </span>
              </div>
              <div className="space-y-3.5 text-[13.5px] leading-[1.85]">
                <p dir="auto" className="bidi text-muted">
                  داخل غرفة الرادار، تبدو الشاشات وكأنها تتنفس. سلمى تعيد تشغيل
                  التحليل للمرة الثالثة.
                </p>
                <p dir="auto" className="bidi">
                  <span className="text-accent">القائد نادر:</span> الفريق كله
                  ينتظر تقريرك يا سلمى. قولي لي إنها قراءة خاطئة.
                </p>
                <p dir="auto" className="bidi">
                  <span className="text-accent">سلمى:</span> القراءة صحيحة. It&apos;s
                  not noise — it&apos;s a pattern.
                </p>
              </div>
              <div className="mt-5 flex items-center justify-between border-t border-line pt-3 text-[11px] text-muted">
                <span>مسودة أولى · جاهزة للمراجعة</span>
                <span className="brand-latin">Origin</span>
              </div>
            </div>
          </div>
        </div>
      </section>

      <section className="border-y border-line/70 bg-surface/30">
        <div className="mx-auto max-w-6xl px-5 py-14">
          <h2 className="text-[13px] font-medium tracking-wide text-muted">
            {t("landing.how.title")}
          </h2>
          <div className="mt-6 grid gap-4 md:grid-cols-3">
            {features.map((feature) => {
              const Icon = feature.icon;
              return (
                <div
                  key={feature.title}
                  className="rounded-2xl border border-line bg-surface p-5"
                >
                  <span className="grid h-9 w-9 place-items-center rounded-xl border border-line-strong bg-surface-2 text-accent">
                    <Icon className="h-4 w-4" />
                  </span>
                  <h3 className="mt-4 text-[15px] font-medium">
                    {t(feature.title)}
                  </h3>
                  <p className="mt-2 text-[13px] leading-relaxed text-muted">
                    {t(feature.body)}
                  </p>
                </div>
              );
            })}
          </div>
        </div>
      </section>

      <footer className="mx-auto flex max-w-6xl flex-col items-center justify-between gap-3 px-5 py-8 text-[11.5px] text-muted sm:flex-row">
        <span>{t("landing.footer")}</span>
        <span className="brand-latin text-muted/70">Origin · استوديو بناء العوالم</span>
      </footer>
    </div>
  );
}
