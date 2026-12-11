"use client";

import { useState } from "react";
import { Loader2, Sparkles, ThumbsDown, ThumbsUp, Wand2 } from "lucide-react";
import { t } from "@/lib/i18n";
import { projectCharacters, useStudio } from "@/lib/data";

/**
 * "شرارة اليوم": one free idea per Cairo day for the most recent universe.
 * The generator module is imported on click, so the card adds no page weight.
 */
export function DailySpark() {
  const { db, hydrated } = useStudio();
  const [spark, setSpark] = useState<string | null>(null);
  const [cached, setCached] = useState(false);
  const [busy, setBusy] = useState(false);
  const [failed, setFailed] = useState(false);
  const [feedback, setFeedback] = useState<"up" | "down" | null>(null);

  if (!hydrated || db.projects.length === 0) return null;

  const project = [...db.projects].sort((a, b) =>
    b.updated_at.localeCompare(a.updated_at),
  )[0];
  const characters = projectCharacters(db, project.id);

  async function reveal() {
    if (busy) return;
    setBusy(true);
    setFailed(false);
    try {
      const mod = await import("@/lib/ai/spark");
      const result = await mod.requestDailySpark({ project, characters });
      setSpark(result.spark);
      setCached(result.cached);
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
    <section className="relative mb-5 overflow-hidden rounded-2xl border border-ink/10 bg-surface">
      <span
        aria-hidden
        className="screentone-soft absolute inset-y-0 end-0 w-14 border-s-2 border-ink/20"
      />
      <div className="relative p-3.5 sm:p-4">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <h2 className="flex items-center gap-2 font-manga text-[17px] leading-tight">
            <span className="grid h-7 w-7 place-items-center rounded-full bg-accent text-accent-fg">
              <Sparkles className="h-4 w-4" />
            </span>
            {t("spark.title")}
          </h2>
          <span className="rounded-full border border-ink/12 bg-paper-2 px-2 py-0.5 text-[10px] font-bold text-muted">
            {t("spark.free")}
          </span>
        </div>

        <p className="mt-1 text-[11.5px] text-muted">
          {t("spark.subtitle")} · <span className="font-bold text-ink-soft">{project.title}</span>
        </p>

        {spark ? (
          <p
            dir="auto"
            className="bidi mt-2.5 whitespace-pre-line rounded-xl border-s-2 border-accent/70 bg-paper-2/70 px-3 py-2.5 text-[13px] leading-[1.95]"
          >
            {spark}
          </p>
        ) : (
          <p className="mt-2.5 rounded-xl border border-dashed border-ink/15 px-3 py-3 text-[12px] text-muted">
            {t("spark.empty")}
          </p>
        )}

        <div className="mt-2.5 flex flex-wrap items-center gap-2.5">
          <button
            type="button"
            onClick={reveal}
            disabled={busy}
            className="inline-flex h-8 items-center gap-1.5 rounded-full border border-ink/15 px-3 text-[12px] font-bold hover:border-ink/40 disabled:opacity-60"
          >
            {busy ? (
              <>
                <Loader2 className="h-3.5 w-3.5 animate-spin" />
                {t("spark.loading")}
              </>
            ) : (
              <>
                <Wand2 className="h-3.5 w-3.5 text-accent" />
                {spark ? t("spark.again") : t("spark.reveal")}
              </>
            )}
          </button>
          {cached ? (
            <span className="text-[10.5px] text-muted">{t("spark.cached")}</span>
          ) : null}
          {failed ? (
            <span className="text-[10.5px] font-bold text-danger">{t("spark.failed")}</span>
          ) : null}
          {spark ? (
            <div className="ms-auto flex items-center gap-1.5">
              {feedback ? (
                <span className="text-[10.5px] text-muted">{t("spark.thanks")}</span>
              ) : (
                <>
                  <button
                    type="button"
                    onClick={() => rate("up")}
                    className="inline-flex h-7 items-center gap-1 rounded-full border border-ink/12 px-2 text-[10.5px] font-bold hover:border-ink/35"
                  >
                    <ThumbsUp className="h-3 w-3" />
                    {t("spark.good")}
                  </button>
                  <button
                    type="button"
                    onClick={() => rate("down")}
                    className="inline-flex h-7 items-center gap-1 rounded-full border border-ink/12 px-2 text-[10.5px] font-bold hover:border-ink/35"
                  >
                    <ThumbsDown className="h-3 w-3" />
                    {t("spark.bad")}
                  </button>
                </>
              )}
            </div>
          ) : null}
        </div>
      </div>
    </section>
  );
}
