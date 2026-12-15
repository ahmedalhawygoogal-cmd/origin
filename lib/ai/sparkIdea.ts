/**
 * The shape of one «شرارة اليوم»: two compact labels and a full story premise.
 *
 * The idea is new on purpose. It never reads the writer's project, so it can
 * never rephrase an existing story. The model returns strict JSON, the route
 * stores that JSON, and the card renders the three fields.
 *
 * The premise is one smooth paragraph of 3 to 4 connected sentences, up to
 * about 450 characters. Trimming never slices mid-word or mid-sentence: a long
 * paragraph stops at the last complete sentence, or at the last full word when
 * no sentence ends in range.
 */

export interface SparkIdea {
  /** A brand-new world name, two to four words. */
  worldName: string;
  /** A brand-new lead character name or axis. */
  heroName: string;
  /** One full-premise paragraph: 3 to 4 connected sentences, up to ~450 chars. */
  hook: string;
}

/** Bump when the stored shape or trimming changes, so old rows are replaced. */
const SPARK_VERSION = 4;

const SENTENCE_END = /[.!?؟…۔]/;

/**
 * Shortens text to at most `max` characters without cutting a word or a
 * sentence in half. Preference order: last sentence boundary anywhere in the
 * window, then the last full word. Returns "" when nothing fits, so a caller
 * never shows a fragment.
 */
function clipAtBoundary(value: string, max: number): string {
  const text = value.replace(/\s+/g, " ").trim();
  if (text.length <= max) return text;

  const windowText = text.slice(0, max);
  for (let index = windowText.length - 1; index >= 0; index -= 1) {
    if (SENTENCE_END.test(windowText[index])) {
      return windowText.slice(0, index + 1).trim();
    }
  }

  const space = windowText.lastIndexOf(" ");
  return space > 0 ? windowText.slice(0, space).trim() : "";
}

function clean(value: unknown, max: number): string {
  return typeof value === "string" ? clipAtBoundary(value, max) : "";
}

/** The premise ceiling: one smooth paragraph of 3 to 4 sentences. */
export const HOOK_MAX_CHARS = 450;

/**
 * Normalizes a model paragraph into one clean paragraph, then caps it at a
 * complete sentence boundary. The model is asked for one paragraph; stray
 * newlines or bullets from a chatty answer are flattened, not rendered as rows.
 */
export function trimHook(value: string): string {
  if (typeof value !== "string") return "";

  const paragraphs = value
    .replace(/\r\n?/g, "\n")
    .split(/\n+/)
    .map((line) =>
      line
        .replace(/^\s*[-*•]\s*/, "")
        .replace(/\s+/g, " ")
        .trim(),
    )
    .filter(Boolean);

  if (paragraphs.length === 0) return "";
  const paragraph = paragraphs.join(" ").replace(/\s+/g, " ").trim();
  return clipAtBoundary(paragraph, HOOK_MAX_CHARS);
}

/**
 * Reads a stored or generated spark.
 *
 * With `requireCurrent`, a row from an older shape is rejected. That is how a
 * stale cached card (for example an old dry two-line hook) is invalidated and
 * replaced by a fresh idea instead of being served again.
 */
export function parseSparkIdea(
  raw: string | null | undefined,
  options: { requireCurrent?: boolean } = {},
): SparkIdea | null {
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
  if (options.requireCurrent && record.v !== SPARK_VERSION) return null;

  const worldName = clean(record.worldName, 60);
  const heroName = clean(record.heroName, 60);
  const hook = trimHook(typeof record.hook === "string" ? record.hook : "");

  if (!worldName || !heroName || !hook) return null;
  return { worldName, heroName, hook };
}

export function sparkIdeaToJson(idea: SparkIdea): string {
  return JSON.stringify({ v: SPARK_VERSION, ...idea });
}

const LATIN_WORD = /[A-Za-z][A-Za-z0-9'’-]*/g;

/** True when text still holds any Latin/English letters. */
export function hasLatinText(value: string): boolean {
  return /[A-Za-z]/.test(value);
}

/** Removes stray English/Latin words and repairs the spacing around them. */
export function stripLatinWords(value: string): string {
  return value
    .replace(LATIN_WORD, " ")
    .replace(/\s+([،,.!?؛:؟…])/g, "$1")
    .replace(/([،,.!?؛:؟…])(?:\s*\1)+/g, "$1")
    .replace(/\s{2,}/g, " ")
    .trim();
}

/**
 * In Arabic modes, removes any stray ASCII/English word (like `imminent`)
 * from a generated or cached spark. Returns null when a required field would
 * become empty, so the route rejects the idea and regenerates it.
 */
export function sanitizeSparkIdea(
  idea: SparkIdea,
  aiLanguage: "fusha" | "simple" | "english",
): SparkIdea | null {
  if (aiLanguage === "english") return idea;
  const worldName = clean(stripLatinWords(idea.worldName), 60);
  const heroName = clean(stripLatinWords(idea.heroName), 60);
  const hook = trimHook(stripLatinWords(idea.hook));
  if (!worldName || !heroName || !hook) return null;
  if (hasLatinText(worldName) || hasLatinText(heroName) || hasLatinText(hook)) return null;
  return { worldName, heroName, hook };
}
