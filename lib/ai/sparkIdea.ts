/**
 * The shape of one «شرارة اليوم»: two compact labels and a short hook.
 *
 * The idea is new on purpose. It never reads the writer's project, so it can
 * never rephrase an existing story. The model returns strict JSON, the route
 * stores that JSON, and the card renders the three fields.
 */

export interface SparkIdea {
  /** A brand-new world name, two to four words. */
  worldName: string;
  /** A brand-new lead character name. */
  heroName: string;
  /** Two or three short lines, each under 90 characters. */
  hook: string;
}

function clean(value: unknown, max: number): string {
  return typeof value === "string" ? value.replace(/\s+/g, " ").trim().slice(0, max) : "";
}

/** Three lines at most, each on its own row and inside the card's width. */
export const HOOK_MAX_LINES = 3;
export const HOOK_MAX_LINE_CHARS = 90;

export function trimHook(value: string): string {
  return value
    .split(/\n+/)
    .map((line) => line.replace(/\s+/g, " ").trim().slice(0, HOOK_MAX_LINE_CHARS))
    .filter(Boolean)
    .slice(0, HOOK_MAX_LINES)
    .join("\n");
}

/**
 * Reads a stored or generated spark. Returns null for the old long-format
 * spark, which is exactly how a stale cached card is invalidated.
 */
export function parseSparkIdea(raw: string | null | undefined): SparkIdea | null {
  if (typeof raw !== "string") return null;
  const start = raw.indexOf("{");
  const end = raw.lastIndexOf("}");
  if (start < 0 || end <= start) return null;

  let parsed: unknown;
  try {
    parsed = JSON.parse(raw.slice(start, end + 1));
  } catch {
    return null;
  }
  if (!parsed || typeof parsed !== "object") return null;

  const record = parsed as Record<string, unknown>;
  const worldName = clean(record.worldName, 60);
  const heroName = clean(record.heroName, 60);
  const hook = trimHook(clean(record.hook, HOOK_MAX_LINES * HOOK_MAX_LINE_CHARS));

  if (!worldName || !heroName || !hook) return null;
  return { worldName, heroName, hook };
}

export function sparkIdeaToJson(idea: SparkIdea): string {
  return JSON.stringify(idea);
}
