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
      // The second click asks for a new spark, not the one already on screen.
      const result = await mod.requestDailySpark({
        project,
        characters,
        refresh: spark !== null,
      });
      setSpark(result.spark);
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

      {spark ? (
        <p
          dir="auto"
          className="bidi mt-2.5 whitespace-pre-line rounded-xl bg-paper-2/70 px-3 py-2.5 text-[13px] leading-[1.95]"
        >
          {spark}
        </p>
      ) : (
        <p className="mt-2.5 text-[12px] text-muted">{t("spark.empty")}</p>
      )}

      <div className="mt-2.5 flex flex-wrap items-center gap-2">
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
              <Wand2 className="h-3.5 w-3.5 text-gold" />
              {spark ? t("spark.again") : t("spark.reveal")}
            </>
          )}
        </button>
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
    </section>
  );
}