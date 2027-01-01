"use client";

import dynamic from "next/dynamic";
import { Suspense, useEffect, useRef, useState } from "react";
import Link from "next/link";
import { useRouter, useSearchParams } from "next/navigation";
import { ArrowLeft, ChevronRight, Loader2, RefreshCw, Sparkles } from "lucide-react";
import { Button } from "@/components/ui/button";
import { textareaClass, inputClass } from "@/components/ui/field";
import { Field } from "@/components/ui/field";
import { AutoTextarea } from "@/components/ui/auto-textarea";
import { t } from "@/lib/i18n";
import { readSettings } from "@/lib/settings";
import { useStudio } from "@/lib/data";
import type { OnboardingProposal } from "@/lib/data/starter";
import { cn } from "@/lib/utils";

const genres = ["scifi", "superhero", "fantasy", "thriller"] as const;
const tones = ["dark", "epic", "mysterious", "satirical"] as const;
const formats = ["prose", "script", "manga"] as const;
const visuals = [
  "manga_bw",
  "anime_cinematic",
  "comic_bold",
  "cyberpunk_neon",
] as const;

/* The approval panels are heavy JSX with no AI code; load them only when the
   proposal exists, so the six question screens stay light. */
const ProposalPreview = dynamic(
  () => import("@/components/onboarding/proposal-preview").then((mod) => mod.ProposalPreview),
  {
    ssr: false,
    loading: () => (
      <p className="manga-panel-flat px-4 py-10 text-center text-[12.5px] text-muted">
        {t("common.loading")}
      </p>
    ),
  },
);

function OnboardingContent() {
  const router = useRouter();
  const searchParams = useSearchParams();
  const { actions } = useStudio();
  const [step, setStep] = useState(0);
  const [genre, setGenre] = useState<string>("scifi");
  const [tone, setTone] = useState<string>("dark");
  const [format, setFormat] = useState<string>("script");
  const [visualStyle, setVisualStyle] = useState<string>("anime_cinematic");
  // A spark can hand over its new world and hero, so that button starts real.
  const [title, setTitle] = useState(searchParams.get("world") ?? "");
  const [hero, setHero] = useState(searchParams.get("hero") ?? "");
  const [idea, setIdea] = useState("");
  const [generating, setGenerating] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [proposal, setProposal] = useState<OnboardingProposal | null>(null);
  const [createdId, setCreatedId] = useState<string | null>(null);
  const [manual, setManual] = useState(false);
  // Every click owns its request; an older response never overwrites a newer one.
  const requestSeq = useRef(0);
  const abortRef = useRef<AbortController | null>(null);

  useEffect(() => {
    return () => {
      requestSeq.current += 1;
      abortRef.current?.abort();
      abortRef.current = null;
    };
  }, []);

  const total = 6;
  const answers = { genre, tone, format, visualStyle, title, hero, idea };
  const previewing = proposal !== null && step === total;

  async function generate() {
    const seq = ++requestSeq.current;
    abortRef.current?.abort();
    const controller = new AbortController();
    abortRef.current = controller;
    setGenerating(true);
    setError(null);
    try {
      const { aiLanguage } = readSettings();
      const timeout = AbortSignal.timeout(95_000);
      const response = await fetch("/api/ai/onboarding", {
        method: "POST",
        cache: "no-store",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ ...answers, aiLanguage }),
        signal: AbortSignal.any([controller.signal, timeout]),
      });
      const payload = (await response.json().catch(() => null)) as {
        proposal?: OnboardingProposal;
        message?: string;
      } | null;
      if (seq !== requestSeq.current) return;
      if (!response.ok || !payload?.proposal) {
        setError(payload?.message || t("onboarding.error"));
        return;
      }
      setProposal(payload.proposal);
      setStep(total);
    } catch (cause) {
      if (seq !== requestSeq.current) return;
      const aborted = cause instanceof DOMException && cause.name === "AbortError";
      if (aborted && controller.signal.aborted) return;
      setError(t("onboarding.error"));
    } finally {
      if (seq === requestSeq.current) setGenerating(false);
    }
  }

  function approve() {
    if (!proposal) return;
    const id = actions.createProjectFromProposal(proposal);
    setManual(false);
    setCreatedId(id);
  }

  function createManually() {
    abortRef.current?.abort();
    ++requestSeq.current;
    setGenerating(false);
    setError(null);
    const id = actions.createManualProject(answers);
    setManual(true);
    setCreatedId(id);
  }

  function exitOnboarding() {
    if (typeof window !== "undefined" && window.history.length > 1) {
      router.back();
    } else {
      router.push("/dashboard");
    }
  }

  if (createdId) {
    return (
      <div className="mx-auto flex min-h-dvh max-w-lg flex-col justify-center px-4 py-14 sm:px-5">
        <div className="manga-panel animate-fade-up p-6 text-center sm:p-7">
          <span className="mx-auto grid h-12 w-12 place-items-center rounded-2xl border border-line bg-accent text-accent-fg shadow-xs">
            <Sparkles className="h-5 w-5" />
          </span>
          <h1 className="mt-4 font-manga text-[24px] leading-tight">
            {t(manual ? "onboarding.result.manualTitle" : "onboarding.result.title")}
          </h1>
          <p className="mt-2 text-[13px] leading-relaxed text-muted">
            {t(manual ? "onboarding.result.manualBody" : "onboarding.result.body")}
          </p>
          <Button
            variant="primary"
            size="lg"
            className="mt-6 w-full"
            onClick={() => router.push(`/p/${createdId}/script`)}
          >
            {t("onboarding.enterStudio")}
            <ArrowLeft className="h-4 w-4" />
          </Button>
          <Link
            href="/dashboard"
            className="mt-3 block text-[12px] font-bold text-muted hover:text-ink"
          >
            {t("nav.backToDashboard")}
          </Link>
        </div>
      </div>
    );
  }

  return (
    <div className="mx-auto flex min-h-dvh max-w-xl flex-col px-4 py-6 sm:px-5 sm:py-8">
      <header className="flex h-14 items-center justify-between gap-2 border-b border-line">
        <div className="flex min-w-0 items-center gap-1">
          <Link
            href={previewing ? "/dashboard" : "/"}
            aria-label="رجوع"
            title="رجوع"
            className="grid h-10 w-10 shrink-0 place-items-center rounded-full text-ink-soft outline-none transition-colors hover:bg-paper-2 hover:text-ink focus:outline-none focus-visible:outline-none active:bg-surface-3"
          >
            <ChevronRight strokeWidth={1.75} className="h-[22px] w-[22px] shrink-0" />
          </Link>
          <span className="truncate font-manga text-[19px] leading-tight text-ink">
            عالم جديد
          </span>
        </div>
        {!previewing ? (
          <button
            type="button"
            onClick={() => {
              if (step < total - 1) {
                setStep(step + 1);
              } else {
                createManually();
              }
            }}
            className="inline-flex h-9 shrink-0 items-center gap-1.5 whitespace-nowrap rounded-full border border-line bg-surface px-3.5 text-[12px] font-bold leading-none text-ink transition-colors hover:border-ink/35"
          >
            <span>تخطي</span>
            <ArrowLeft className="h-3.5 w-3.5 shrink-0" />
          </button>
        ) : null}
      </header>

      <div className="mt-5">
        <div className="flex items-center gap-1.5">
          {Array.from({ length: total }).map((_, index) => (
            <span
              key={index}
              className={cn(
                "h-1.5 flex-1 rounded-full transition-colors",
                index <= step ? "bg-accent" : "bg-paper-2",
              )}
            />
          ))}
        </div>
        <p className="mt-2 text-[11px] font-bold text-muted">
          {t("onboarding.step", {
            current: Math.min(step + 1, total),
            total,
          })}
        </p>
      </div>

      <main className="flex flex-1 flex-col justify-center py-8">
        {step === 0 ? (
          <section className="animate-fade-up">
            <h1 className="font-manga text-[26px] leading-tight">
              {t("onboarding.q.genre")}
            </h1>
            <div className="mt-5 grid grid-cols-2 gap-2.5">
              {genres.map((item) => (
                <button
                  key={item}
                  type="button"
                  onClick={() => setGenre(item)}
                  aria-pressed={genre === item}
                  className={cn(
                    "min-w-0 rounded-2xl border px-3.5 py-5 text-start transition-colors",
                    genre === item
                      ? "border-accent bg-accent/12 text-ink shadow-xs"
                      : "border-line bg-surface text-ink hover:bg-paper-2",
                  )}
                >
                  <span className="font-manga text-[17px] leading-tight">
                    {t(`genre.${item}`)}
                  </span>
                </button>
              ))}
            </div>
          </section>
        ) : null}

        {step === 1 ? (
          <section className="animate-fade-up">
            <h1 className="font-manga text-[26px] leading-tight">
              {t("onboarding.q.tone")}
            </h1>
            <div className="mt-5 grid grid-cols-2 gap-2.5">
              {tones.map((item) => (
                <button
                  key={item}
                  type="button"
                  onClick={() => setTone(item)}
                  aria-pressed={tone === item}
                  className={cn(
                    "min-w-0 rounded-2xl border px-3.5 py-5 text-start transition-colors",
                    tone === item
                      ? "border-accent bg-accent/12 text-ink shadow-xs"
                      : "border-line bg-surface text-ink hover:bg-paper-2",
                  )}
                >
                  <span className="font-manga text-[17px] leading-tight">
                    {t(`tone.${item}`)}
                  </span>
                </button>
              ))}
            </div>
          </section>
        ) : null}

        {step === 2 ? (
          <section className="animate-fade-up">
            <h1 className="font-manga text-[26px] leading-tight">
              {t("onboarding.q.format")}
            </h1>
            <div className="mt-5 grid grid-cols-1 gap-2.5">
              {formats.map((item) => (
                <button
                  key={item}
                  type="button"
                  onClick={() => setFormat(item)}
                  aria-pressed={format === item}
                  className={cn(
                    "min-w-0 rounded-2xl border px-3.5 py-4 text-start transition-colors",
                    format === item
                      ? "border-accent bg-accent/12 text-ink shadow-xs"
                      : "border-line bg-surface text-ink hover:bg-paper-2",
                  )}
                >
                  <span className="font-manga text-[17px] leading-tight">
                    {t(`format.${item}`)}
                  </span>
                </button>
              ))}
            </div>
          </section>
        ) : null}

        {step === 3 ? (
          <section className="animate-fade-up">
            <h1 className="font-manga text-[26px] leading-tight">
              {t("onboarding.q.visual")}
            </h1>
            <div className="mt-5 grid grid-cols-2 gap-2.5">
              {visuals.map((item) => (
                <button
                  key={item}
                  type="button"
                  onClick={() => setVisualStyle(item)}
                  aria-pressed={visualStyle === item}
                  className={cn(
                    "min-w-0 rounded-2xl border px-3.5 py-5 text-start transition-colors",
                    visualStyle === item
                      ? "border-accent bg-accent/12 text-ink shadow-xs"
                      : "border-line bg-surface text-ink hover:bg-paper-2",
                  )}
                >
                  <span className="font-manga text-[15px] leading-tight">
                    {t(`visual.${item}`)}
                  </span>
                </button>
              ))}
            </div>
          </section>
        ) : null}

        {step === 4 ? (
          <section className="animate-fade-up">
            <h1 className="font-manga text-[26px] leading-tight">
              {t("onboarding.q.world")}
            </h1>
            <div className="mt-5 space-y-3.5">
              <Field label={t("settings.projectTitle")} htmlFor="title">
                <input
                  id="title"
                  dir="auto"
                  value={title}
                  onChange={(event) => setTitle(event.target.value)}
                  className={cn(inputClass, "bidi")}
                  placeholder={t("settings.projectTitle")}
                />
              </Field>
              <Field label={t("onboarding.q.hero")} htmlFor="hero">
                <AutoTextarea
                  id="hero"
                  dir="auto"
                  value={hero}
                  onChange={(event) => setHero(event.target.value)}
                  placeholder={t("onboarding.heroPlaceholder")}
                  rows={3}
                  className={cn(textareaClass, "bidi max-h-[40dvh] text-[14px]")}
                />
              </Field>
              <p className="text-[11px] text-muted">{t("common.optional")}</p>
            </div>
          </section>
        ) : null}

        {step === 5 ? (
          <section className="animate-fade-up">
            <h1 className="font-manga text-[23px] leading-snug sm:text-[26px]">
              {t("onboarding.q.idea")}
            </h1>
            <div className="mt-4">
              <AutoTextarea
                id="idea"
                dir="auto"
                value={idea}
                onChange={(event) => setIdea(event.target.value)}
                placeholder={t("onboarding.ideaPlaceholder")}
                rows={6}
                className={cn(
                  textareaClass,
                  "bidi max-h-[52dvh] min-h-[180px] text-[14px] leading-[1.95]",
                )}
              />
              <p className="mt-2 text-[11px] text-muted">{t("common.optional")}</p>
              {error ? (
                <p
                  role="alert"
                  className="mt-3 rounded-xl border border-danger/30 bg-danger/10 px-3 py-2 text-[12px] font-semibold leading-relaxed text-danger"
                >
                  {error}
                </p>
              ) : null}
            </div>
          </section>
        ) : null}

        {previewing && proposal ? (
          <section className="animate-fade-up space-y-3">
            <div>
              <h1 className="font-manga text-[24px] leading-tight">
                {t("onboarding.preview.title")}
              </h1>
              <p className="mt-1 text-[12px] leading-relaxed text-muted">
                {t("onboarding.preview.body")}
              </p>
            </div>

            {error ? (
              <p
                role="alert"
                className="rounded-xl border border-danger/30 bg-danger/10 px-3 py-2 text-[12px] font-semibold leading-relaxed text-danger"
              >
                {error}
              </p>
            ) : null}

            {generating ? (
              <p className="flex items-center justify-center gap-2 rounded-xl border border-line bg-paper-2 px-3 py-2 text-[12px] font-semibold text-muted">
                <Loader2 className="h-4 w-4 animate-spin" />
                {t("onboarding.generating")}
              </p>
            ) : null}

            <ProposalPreview proposal={proposal} />
          </section>
        ) : null}
      </main>

      <footer className="sticky bottom-0 -mx-4 mt-4 border-t border-line bg-paper/95 px-4 pb-[max(1rem,env(safe-area-inset-bottom))] pt-4 backdrop-blur sm:-mx-5 sm:px-5">
        {previewing && proposal ? (
          <div className="space-y-2.5">
            <Button variant="primary" size="lg" className="w-full" onClick={approve}>
              <Sparkles className="h-4 w-4" />
              {t("onboarding.approve")}
            </Button>
            <Button variant="secondary" size="lg" className="w-full" onClick={createManually}>
              {t("onboarding.manual")}
            </Button>
            <p className="text-center text-[10.5px] leading-relaxed text-muted">
              {t("onboarding.manualNote")}
            </p>
            <div className="flex items-center justify-between gap-2">
              <Button
                variant="outline"
                onClick={() => setStep(total - 1)}
                disabled={generating}
                className="min-w-0 flex-1"
              >
                {t("common.back")}
              </Button>
              <Button
                variant="outline"
                onClick={generate}
                className="min-w-0 flex-1"
              >
                {generating ? (
                  <Loader2 className="h-4 w-4 shrink-0 animate-spin" />
                ) : (
                  <RefreshCw className="h-3.5 w-3.5 shrink-0" />
                )}
                <span className="truncate">
                  {generating ? t("onboarding.generating") : t("onboarding.retry")}
                </span>
              </Button>
            </div>
          </div>
        ) : (
          <div className="flex items-center justify-between gap-3">
            <Button
              variant="outline"
              onClick={() => {
                if (step > 0) {
                  setStep(step - 1);
                } else {
                  exitOnboarding();
                }
              }}
              disabled={generating}
            >
              {t("common.back")}
            </Button>

            {step < total - 1 ? (
              <Button variant="primary" size="lg" onClick={() => setStep(step + 1)}>
                {t("common.continue")}
                <ArrowLeft className="h-4 w-4" />
              </Button>
            ) : (
              <Button
                variant="primary"
                size="lg"
                onClick={generate}
                disabled={generating}
              >
                {generating ? (
                  <>
                    <Loader2 className="h-4 w-4 animate-spin" />
                    {t("onboarding.generating")}
                  </>
                ) : (
                  <>
                    <Sparkles className="h-4 w-4" />
                    {t("onboarding.generate")}
                  </>
                )}
              </Button>
            )}
          </div>
        )}
      </footer>
    </div>
  );
}

export default function OnboardingPage() {
  return (
    <Suspense
      fallback={
        <div className="flex min-h-dvh items-center justify-center bg-paper text-sm text-muted">
          {t("common.loading")}
        </div>
      }
    >
      <OnboardingContent />
    </Suspense>
  );
}
