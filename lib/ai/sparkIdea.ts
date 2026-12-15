/**
 * The shape of one «شرارة اليوم»: two compact labels and a short premise.
 *
 * The idea is new on purpose. It never reads the writer's project, so it can
 * never rephrase an existing story. The model returns strict JSON, the route
 * stores that JSON, and the card renders the three fields.
 *
 * Trimming never slices mid-word or mid-sentence: a long line stops at the last
 * complete sentence, or at the last full word when no sentence ends in range.
 */

export interface SparkIdea {
  /** A brand-new world name, two to four words. */
  worldName: string;
  /** A brand-new lead character name or axis. */
  heroName: string;
  /** Two or three complete lines, up to 120 characters each. */
  hook: string;
}

/** Bump when the stored shape or trimming changes, so old rows are replaced. */
const SPARK_VERSION = 2;

const SENTENCE_END = /[.!?؟…۔]/;

/**
 * Shortens text to at most `max` characters without cutting a word or a
 * sentence in half. Preference order: last sentence boundary, last space.
 * Returns "" when no complete word fits, so a caller never shows a fragment.
 */
function clipAtBoundary(value: string, max: number): string {
  const text = value.replace(/\s+/g, " ").trim();
  if (text.length <= max) return text;

  const windowText = text.slice(0, max);
  const floor = Math.floor(max / 2);
  for (let index = windowText.length - 1; index >= floor; index -= 1) {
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

/** Three lines at most, each a complete sentence inside the card's width. */
export const HOOK_MAX_LINES = 3;
export const HOOK_MAX_LINE_CHARS = 120;
export const HOOK_MAX_CHARS = HOOK_MAX_LINES * HOOK_MAX_LINE_CHARS;

export function trimHook(value: string): string {
  if (typeof value !== "string") return "";

  const lines = value
    .replace(/\r\n?/g, "\n")
    .split(/\n+/)
    .map((line) =>
      line
        .replace(/^\s*[-*•]\s*/, "")
        .replace(/\s+/g, " ")
        .trim(),
    )
    .filter(Boolean);

  // A model that wrote one paragraph with three sentences still gets three rows.
  if (lines.length === 1) {
    const sentences = lines[0].match(/[^.!?؟…۔]+[.!?؟…۔]+[»”)\]]?\s*/g);
    if (sentences && sentences.length >= 2) {
      return sentences
        .slice(0, HOOK_MAX_LINES)
        .map((sentence) => clipAtBoundary(sentence, HOOK_MAX_LINE_CHARS))
        .filter(Boolean)
        .join("\n");
    }
  }

  return lines
    .map((line) => clipAtBoundary(line, HOOK_MAX_LINE_CHARS))
    .filter(Boolean)
    .slice(0, HOOK_MAX_LINES)
    .join("\n");
}

/**
 * Reads a stored or generated spark.
 *
 * With `requireCurrent`, a row from an older shape is rejected. That is how a
 * stale cached card (for example an old hook cut mid-word) is invalidated and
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
