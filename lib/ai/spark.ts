import { cairoDayKey } from "@/lib/format";
import { readSettings } from "@/lib/settings";
import { usesSupabase } from "@/lib/supabase/config";
import { fallbackSpark } from "./sparkFallback";
import { parseSparkIdea, sparkIdeaToJson, type SparkIdea } from "./sparkIdea";
import { isSparkStoryType, type SparkStoryType } from "./sparkType";

export type { SparkIdea } from "./sparkIdea";

export interface SparkResult {
  idea: SparkIdea;
  provider: string;
  /** True when this is the spark already stored for today. */
  cached: boolean;
}

const STORAGE_PREFIX = "origin:spark:";

function readLocal(key: string): string | null {
  if (typeof window === "undefined") return null;
  try {
    return window.localStorage.getItem(key);
  } catch {
    return null;
  }
}

function writeLocal(key: string, value: string) {
  if (typeof window === "undefined") return;
  try {
    window.localStorage.setItem(key, value);
  } catch {
    // A full or blocked storage must not break the card.
  }
}

/**
 * One free spark per Cairo day. Supabase mode asks the route, which stores the
 * day's row and never charges the text quota. Mock mode answers locally, so the
 * card works with no keys and no network.
 *
 * A stored card in the old long format is not a valid spark any more, so it is
 * ignored and replaced with a fresh structured one.
 *
 * `storyType` is the card's chip. A typed request is never served from the
 * day's stored card, because that card was invented for a different shape.
 */
export async function requestDailySpark(input: {
  genre: string;
  tone: string;
  /** Ask for a genuinely different spark, even inside the same day. */
  refresh?: boolean;
  /** `random` behaves exactly like no type at all. */
  storyType?: SparkStoryType | "random" | null;
}): Promise<SparkResult> {
  const day = cairoDayKey();
  const refresh = input.refresh === true;
  const storyType = isSparkStoryType(input.storyType) ? input.storyType : null;

  if (!usesSupabase) {
    const key = `${STORAGE_PREFIX}local:${day}${storyType ? `:${storyType}` : ""}`;
    const stored = parseSparkIdea(readLocal(key), { requireCurrent: true });
    if (stored && !refresh) return { idea: stored, provider: "local", cached: true };
    // The offline card rotates too, so "another one" is never the same idea.
    const variant = refresh ? Math.floor(Date.now() / 1000) % 97 : 0;
    const idea = fallbackSpark(day, variant, storyType);
    writeLocal(key, sparkIdeaToJson(idea));
    return { idea, provider: "local", cached: false };
  }

  const { aiLanguage } = readSettings();
  const response = await fetch("/api/ai/spark", {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({
      genre: input.genre,
      tone: input.tone,
      refresh,
      aiLanguage,
      ...(storyType ? { storyType } : {}),
    }),
    signal: AbortSignal.timeout(45_000),
  }).catch((error: unknown) => {
    throw new Error(`spark network: ${String(error)}`);
  });

  if (!response.ok) throw new Error(`spark ${response.status}`);

  const payload = (await response.json()) as {
    spark?: unknown;
    worldName?: unknown;
    heroName?: unknown;
    provider?: unknown;
    cached?: unknown;
  };

  const idea = parseSparkIdea(
    JSON.stringify({
      worldName: payload.worldName,
      heroName: payload.heroName,
      hook: payload.spark,
    }),
  );
  if (!idea) throw new Error("spark: empty answer");

  return {
    idea,
    provider: typeof payload.provider === "string" ? payload.provider : "ai",
    cached: Boolean(payload.cached),
  };
}

/**
 * One thumb on today's spark. It updates the writer's memory so tomorrow's
 * spark knows what landed. Best-effort: the card never waits or fails on it.
 */
export async function sendSparkFeedback(feedback: "up" | "down"): Promise<boolean> {
  if (!usesSupabase) return false;
  try {
    const response = await fetch("/api/ai/spark/feedback", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ feedback }),
      signal: AbortSignal.timeout(10_000),
    });
    return response.ok;
  } catch {
    return false;
  }
}
