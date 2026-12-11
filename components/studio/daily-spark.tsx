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
    <section className="relative mb-5 overflow-hidden border-2 border-ink bg-surface shadow-[3px_3px_0_var(--ink)]">
      <span
        aria-hidden
        className="screentone-soft absolute inset-y-0 end-0 w-14 border-s-2 border-ink/20"
      />
      <div className="relative p-3.5 sm:p-4">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <h2 className="flex items-center gap-2 font-manga text-[17px] leading-tight">
            <span className="grid h-7 w-7 place-items-center border-2 border-ink bg-accent text-accent-fg">
              <Sparkles className="h-4 w-4" />
            </span>
            {t("spark.title")}
          </h2>
          <span className="border border-ink bg-paper-2 px-1.5 py-0.5 text-[10px] font-bold text-ink-soft">
            {t("spark.free")}
          </span>
        </div>

        <p className="mt-1 text-[11.5px] text-muted">
          {t("spark.subtitle")} · <span className="font-bold text-ink-soft">{project.title}</span>
        </p>

        {spark ? (
          <p
            dir="auto"
            className="bidi mt-2.5 whitespace-pre-line border-s-4 border-accent bg-paper-2 px-3 py-2.5 text-[13px] leading-[1.95]"
          >
            {spark}
          </p>
        ) : (
          <p className="mt-2.5 border-2 border-dashed border-ink/40 bg-paper px-3 py-3 text-[12px] text-muted">
            {t("spark.empty")}
          </p>
        )}

        <div className="mt-2.5 flex flex-wrap items-center gap-2.5">
          <button
            type="button"
            onClick={reveal}
            disabled={busy}
            className="inline-flex h-8 items-center gap-1.5 border-2 border-ink bg-surface px-2.5 text-[12px] font-bold shadow-[2px_2px_0_var(--ink)] hover:bg-surface-3 active:translate-x-[2px] active:translate-y-[2px] active:shadow-none disabled:opacity-60"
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
                    className="inline-flex h-7 items-center gap-1 border border-ink bg-surface px-1.5 text-[10.5px] font-bold hover:bg-paper-2"
                  >
                    <ThumbsUp className="h-3 w-3" />
                    {t("spark.good")}
                  </button>
                  <button
                    type="button"
                    onClick={() => rate("down")}
                    className="inline-flex h-7 items-center gap-1 border border-ink bg-surface px-1.5 text-[10.5px] font-bold hover:bg-paper-2"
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
