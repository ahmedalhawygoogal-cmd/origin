"use client";

import { useState } from "react";
import Link from "next/link";
import {
  ArrowLeft,
  Loader2,
  RefreshCw,
  Sparkles,
  ThumbsDown,
  ThumbsUp,
  Wand2,
} from "lucide-react";
import { t, type MessageKey } from "@/lib/i18n";
import { useStudio } from "@/lib/data";
import type { SparkStoryType } from "@/lib/ai/sparkType";
import { cn } from "@/lib/utils";

/** The spark idea, as returned by the route. Kept local so the card is light. */
interface SparkIdea {
  worldName: string;
  heroName: string;
  hook: string;
}

/** The card's chips: one shape per idea, `random` keeps the day's stored card. */
const TYPE_CHIPS: { value: SparkStoryType | "random"; label: MessageKey }[] = [
  { value: "random", label: "spark.type.random" },
  { value: "hero_adventure", label: "spark.type.hero_adventure" },
  { value: "mystery", label: "spark.type.mystery" },
  { value: "world_conflict", label: "spark.type.world_conflict" },
  { value: "drama_relations", label: "spark.type.drama_relations" },
  { value: "scifi_horror", label: "spark.type.scifi_horror" },
];

/**
 * «شرارة اليوم»: one free, brand-new idea per Cairo day.
 *
 * Refined editorial card on the dashboard with a single-line scrollable type
 * strip, clear world title + warm-gold axis/hero pill, cream inset hook box,
 * and a full-width primary gold CTA.
 */
export function DailySpark() {
  const { db, hydrated } = useStudio();
  const [idea, setIdea] = useState<SparkIdea | null>(null);
  const [busy, setBusy] = useState(false);
  const [failed, setFailed] = useState(false);
  const [feedback, setFeedback] = useState<"up" | "down" | null>(null);
  const [storyType, setStoryType] = useState<SparkStoryType | "random">("random");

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
        storyType: storyType === "random" ? null : storyType,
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

  const roleLabel = t(storyType === "world_conflict" ? "spark.axis" : "spark.hero");

  return (
    <section
      dir="rtl"
      className="mb-6 rounded-2xl border border-ink/12 bg-surface p-4 shadow-sm sm:p-5 [html[data-style='comic']_&]:rounded-[6px] [html[data-style='comic']_&]:border-2 [html[data-style='comic']_&]:border-ink"
    >
      {/* 1. Balanced RTL Card Header */}
      <div className="flex items-center justify-between gap-2">
        <h2 className="flex min-w-0 items-center gap-2 font-manga text-[18px] leading-tight text-ink">
          <span className="grid h-7 w-7 shrink-0 place-items-center rounded-full bg-accent/15 text-accent">
            <Sparkles className="h-3.5 w-3.5" />
          </span>
          <span className="truncate">{t("spark.title")}</span>
        </h2>

        <button
          type="button"
          onClick={reveal}
          disabled={busy}
          className="inline-flex h-8 shrink-0 items-center gap-1.5 whitespace-nowrap rounded-full border border-ink/15 bg-paper px-3 text-[11.5px] font-bold text-ink transition-colors hover:border-ink/35 hover:bg-paper-2 disabled:opacity-55 [html[data-style='comic']_&]:rounded-[6px]"
        >
          <RefreshCw className={cn("h-3 w-3 shrink-0", busy && "animate-spin")} />
          <span>{t("spark.again")}</span>
        </button>
      </div>

      {/* 2. Single-row Horizontal Scrollable Story-Type Chips */}
      <div
        className="no-scrollbar mt-3 flex items-center gap-1.5 overflow-x-auto pb-1"
        role="group"
        aria-label={t("spark.typeLabel")}
      >
        {TYPE_CHIPS.map((chip) => {
          const active = storyType === chip.value;
          return (
            <button
              key={chip.value}
              type="button"
              aria-pressed={active}
              onClick={() => {
                setStoryType(chip.value);
                // The old card belongs to another shape: ask again.
                setIdea(null);
                setFailed(false);
              }}
              className={cn(
                "inline-flex h-7 shrink-0 items-center whitespace-nowrap rounded-full border px-3 text-[11.5px] font-bold transition-colors [html[data-style='comic']_&]:rounded-[6px]",
                active
                  ? "border-accent bg-accent text-accent-fg"
                  : "border-ink/12 bg-paper text-muted hover:border-ink/30 hover:text-ink",
              )}
            >
              {t(chip.label)}
            </button>
          );
        })}
      </div>

      {/* 3. Editorial Story Premise / Loading Skeleton / Inviting Empty State */}
      {busy ? (
        <div
          className="mt-3 space-y-2.5 animate-pulse"
          aria-live="polite"
          aria-label={t("spark.loading")}
        >
          <div className="space-y-1.5">
            <div className="h-5 w-44 rounded-lg bg-ink/10" />
            <div className="h-6 w-28 rounded-full bg-accent/20" />
          </div>
          <div className="space-y-2 rounded-xl border border-black/5 bg-[#faf7f2] p-3.5 [html[data-theme='dark']_&]:border-ink/10 [html[data-theme='dark']_&]:bg-paper-2/70">
            <div className="h-3.5 w-full rounded bg-ink/10" />
            <div className="h-3.5 w-5/6 rounded bg-ink/10" />
          </div>
        </div>
      ) : idea ? (
        <div className="animate-fade-in mt-3 space-y-2.5">
          <div className="flex flex-wrap items-start justify-between gap-2">
            <div className="min-w-0 space-y-1.5">
              <h3
                dir="auto"
                className="bidi text-[17px] font-bold leading-snug text-ink sm:text-[18px]"
              >
                {idea.worldName}
              </h3>

              <div className="inline-flex max-w-full items-center gap-1.5 rounded-full border border-accent/25 bg-accent/10 px-2.5 py-0.5 text-[11.5px] font-bold text-ink [html[data-theme='dark']_&]:bg-accent/15">
                <span className="shrink-0 text-accent">{roleLabel}:</span>
                <span dir="auto" className="truncate text-ink">
                  {idea.heroName}
                </span>
              </div>
            </div>

            <div className="flex shrink-0 items-center gap-1 pt-0.5">
              {feedback ? (
                <span className="rounded-full bg-paper-2 px-2 py-0.5 text-[10.5px] font-medium text-muted">
                  {t("spark.thanks")}
                </span>
              ) : (
                <>
                  <button
                    type="button"
                    onClick={() => rate("up")}
                    aria-label={t("spark.good")}
                    title={t("spark.good")}
                    className="grid h-7 w-7 place-items-center rounded-full border border-ink/12 bg-paper text-muted transition-colors hover:border-ink/35 hover:text-ink"
                  >
                    <ThumbsUp className="h-3 w-3" />
                  </button>
                  <button
                    type="button"
                    onClick={() => rate("down")}
                    aria-label={t("spark.bad")}
                    title={t("spark.bad")}
                    className="grid h-7 w-7 place-items-center rounded-full border border-ink/12 bg-paper text-muted transition-colors hover:border-ink/35 hover:text-ink"
                  >
                    <ThumbsDown className="h-3 w-3" />
                  </button>
                </>
              )}
            </div>
          </div>

          <div className="rounded-xl border border-black/5 bg-[#faf7f2] p-3.5 [html[data-theme='dark']_&]:border-ink/10 [html[data-theme='dark']_&]:bg-paper-2/70">
            <p
              dir="auto"
              className="bidi space-y-1.5 text-[14.5px] font-medium leading-[1.75] text-ink"
            >
              {idea.hook.split("\n").map((line, index) => (
                <span key={index} className="block">
                  {line}
                </span>
              ))}
            </p>
          </div>
        </div>
      ) : (
        <div className="mt-3 rounded-xl border border-black/5 bg-[#faf7f2] p-3.5 [html[data-theme='dark']_&]:border-ink/10 [html[data-theme='dark']_&]:bg-paper-2/70">
          <p className="text-[13px] leading-[1.7] text-muted">{t("spark.empty")}</p>
        </div>
      )}

      {failed ? (
        <p className="mt-2 text-[11.5px] font-bold text-danger" role="status">
          {t("spark.failed")}
        </p>
      ) : null}

      {/* 4. Full-width Primary Gold CTA */}
      <div className="mt-3.5">
        {idea ? (
          <Link
            href={`/onboarding?world=${encodeURIComponent(idea.worldName)}&hero=${encodeURIComponent(idea.heroName)}`}
            className="inline-flex h-10 w-full items-center justify-center gap-2 rounded-xl bg-accent px-4 text-[13px] font-bold text-accent-fg shadow-xs transition-opacity hover:opacity-90 [html[data-style='comic']_&]:rounded-[6px]"
          >
            <span>{t("spark.startWorld")}</span>
            <ArrowLeft className="h-4 w-4 shrink-0" />
          </Link>
        ) : (
          <button
            type="button"
            onClick={reveal}
            disabled={busy}
            className="inline-flex h-10 w-full items-center justify-center gap-2 rounded-xl bg-accent px-4 text-[13px] font-bold text-accent-fg shadow-xs transition-opacity hover:opacity-90 disabled:opacity-60 [html[data-style='comic']_&]:rounded-[6px]"
          >
            {busy ? (
              <>
                <Loader2 className="h-4 w-4 shrink-0 animate-spin" />
                <span>{t("spark.loading")}</span>
              </>
            ) : (
              <>
                <Wand2 className="h-4 w-4 shrink-0" />
                <span>{t("spark.reveal")}</span>
              </>
            )}
          </button>
        )}
      </div>
    </section>
  );
}
