"use client";

import { useState } from "react";
import Link from "next/link";
import { ArrowLeft, Loader2, Sparkles, ThumbsDown, ThumbsUp, Wand2 } from "lucide-react";
import { t } from "@/lib/i18n";
import { useStudio } from "@/lib/data";

/** The spark idea, as returned by the route. Kept local so the card is light. */
interface SparkIdea {
  worldName: string;
  heroName: string;
  hook: string;
}

/**
 * «شرارة اليوم»: one free, brand-new idea per Cairo day.
 *
 * The card is compact on purpose: two small badges (world and hero), a hook of
 * two lines at most, and two short actions. The generator module is imported on
 * click, so the card adds no page weight.
 */
export function DailySpark() {
  const { db, hydrated } = useStudio();
  const [idea, setIdea] = useState<SparkIdea | null>(null);
  const [busy, setBusy] = useState(false);
  const [failed, setFailed] = useState(false);
  const [feedback, setFeedback] = useState<"up" | "down" | null>(null);

  if (!hydrated || db.projects.length === 0) return null;

  const project = [...db.projects].sort((a, b) =>
    b.updated_at.localeCompare(a.updated_at),
  )[0];

  async function reveal() {
    if (busy) return;
    setBusy(true);
    setFailed(false);
    try {
      const mod = await import("@/lib/ai/spark");
      // The second click asks for a new spark, not the one already on screen.
      const result = await mod.requestDailySpark({
        genre: project.genre,
        tone: project.tone,
        refresh: idea !== null,
      });
      setIdea(result.idea);
      setFeedback(null);
    } catch {
      setFailed(true);
    } finally {
      setBusy(false);
    }
  }

  async function rate(value: "up" | "down") {
    setFeedback(value);
    const mod = await import("@/lib/ai/spark");
    await mod.sendSparkFeedback(value).catch(() => false);
  }

  return (
    <section className="mb-5 rounded-2xl border border-ink/10 bg-surface p-3.5 sm:p-4">
      <div className="flex items-center justify-between gap-2">
        <h2 className="flex items-center gap-2 font-manga text-[17px] leading-tight">
          <span className="grid h-7 w-7 place-items-center rounded-full bg-accent text-gold-bright [html[data-theme='dark']_&]:text-accent-fg">
            <Sparkles className="h-4 w-4" />
          </span>
          {t("spark.title")}
        </h2>
      </div>

      {idea ? (
        <div className="mt-2.5 space-y-2">
          <div className="flex flex-wrap items-center gap-1.5">
            <span className="inline-flex max-w-[52%] items-center gap-1 rounded-md border border-ink/15 bg-paper-2 px-2 py-0.5 text-[11px] font-bold">
              <span className="shrink-0 text-muted">{t("spark.world")}</span>
              <span dir="auto" className="truncate text-ink">
                {idea.worldName}
              </span>
            </span>
            <span className="inline-flex max-w-[40%] items-center gap-1 rounded-md border border-ink/15 bg-paper-2 px-2 py-0.5 text-[11px] font-bold">
              <span className="shrink-0 text-muted">{t("spark.hero")}</span>
              <span dir="auto" className="truncate text-ink">
                {idea.heroName}
              </span>
            </span>
          </div>

          <p
            dir="auto"
            className="bidi rounded-lg bg-paper-2/70 px-3 py-2 text-[13px] font-medium leading-relaxed text-ink"
          >
            {idea.hook.split("\n").map((line, index) => (
              <span key={index} className="block">
                {line}
              </span>
            ))}
          </p>
        </div>
      ) : (
        <p className="mt-2.5 text-[12px] text-muted">{t("spark.empty")}</p>
      )}

      <div className="mt-2.5 flex flex-wrap items-center gap-1.5">
        <button
          type="button"
          onClick={reveal}
          disabled={busy}
          className="inline-flex h-8 items-center gap-1.5 rounded-md border border-ink/20 bg-paper px-2.5 text-[11.5px] font-bold text-ink hover:border-ink/45 disabled:opacity-60"
        >
          {busy ? (
            <>
              <Loader2 className="h-3.5 w-3.5 animate-spin" />
              {t("spark.loading")}
            </>
          ) : (
            <>
              <Wand2 className="h-3.5 w-3.5" />
              {idea ? t("spark.again") : t("spark.reveal")}
            </>
          )}
        </button>

        {idea ? (
          <Link
            href={`/onboarding?world=${encodeURIComponent(idea.worldName)}&hero=${encodeURIComponent(idea.heroName)}`}
            className="inline-flex h-8 items-center gap-1.5 rounded-md bg-accent px-2.5 text-[11.5px] font-bold text-accent-fg hover:opacity-90"
          >
            {t("spark.startWorld")}
            <ArrowLeft className="h-3.5 w-3.5" />
          </Link>
        ) : null}

        {failed ? (
          <span className="text-[10.5px] font-bold text-danger">{t("spark.failed")}</span>
        ) : null}

        {idea ? (
          <div className="ms-auto flex items-center gap-1">
            {feedback ? (
              <span className="text-[10.5px] text-muted">{t("spark.thanks")}</span>
            ) : (
              <>
                <button
                  type="button"
                  onClick={() => rate("up")}
                  aria-label={t("spark.good")}
                  className="inline-flex h-7 w-7 items-center justify-center rounded-md border border-ink/12 text-muted hover:border-ink/35 hover:text-ink"
                >
                  <ThumbsUp className="h-3 w-3" />
                </button>
                <button
                  type="button"
                  onClick={() => rate("down")}
                  aria-label={t("spark.bad")}
                  className="inline-flex h-7 w-7 items-center justify-center rounded-md border border-ink/12 text-muted hover:border-ink/35 hover:text-ink"
                >
                  <ThumbsDown className="h-3 w-3" />
                </button>
              </>
            )}
          </div>
        ) : null}
      </div>
    </section>
  );
}
