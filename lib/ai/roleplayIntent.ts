/**
 * How much room one roleplay turn needs.
 *
 * The writer often types a greeting or a short line («صباح الخير») and the
 * model answers with four descriptive paragraphs. That is not a broken model:
 * it is a prompt that always asks for the largest beat. This module reads the
 * line the writer typed and answers one question — is this a greeting, or a
 * deep move in the scene?
 *
 * The check is deterministic on purpose. A second model call would cost a
 * request and add latency to the cheapest turn of the day.
 */

export type RoleplayIntent = "simple" | "complex";

/** A short line at most; both limits must hold. */
export const SIMPLE_MAX_WORDS = 8;
export const SIMPLE_MAX_CHARS = 60;

/** Harakat, tatweel and the Quranic marks: they change the word count. */
const DIACRITICS = /[\u0610-\u061A\u064B-\u065F\u0670\u06D6-\u06ED\u0640]/g;

function normalize(text: string): string {
  return text
    .replace(DIACRITICS, "")
    .replace(/[إأآ]/g, "ا")
    .replace(/\s+/g, " ")
    .trim();
}

const QUESTION_MARK = /[?؟]/;

/**
 * A question word beats a greeting: «صباح الخير، كيف حالك؟» asks for an answer,
 * not for a nod. The word must stand alone, so «منى» never counts as «من».
 */
const QUESTION_WORD =
  /(?:^|\s)(?:هل|لماذا|ليش|كيف|ماذا|وش|ايش|ايض|متى|اين|من|مين|كم|اي)(?:\s|$)/;

const GREETING =
  /^(?:السلام عليكم|سلام|صباح الخير|صباح النور|مساء الخير|مساء النور|اهلا|اهلين|هلا|مرحبا|يا هلا|تحياتي|صباحو)/;

/**
 * `open` mode sends no message: the scene needs a full opening, so an empty
 * line is always `complex`.
 */
export function classifyRoleplayIntent(
  message: string | null | undefined,
): RoleplayIntent {
  const text = normalize(message ?? "");
  if (!text) return "complex";
  if (QUESTION_MARK.test(text) || QUESTION_WORD.test(text)) return "complex";

  const words = text.split(" ").filter(Boolean).length;
  if (GREETING.test(text) && words <= SIMPLE_MAX_WORDS + 2) return "simple";
  if (text.length <= SIMPLE_MAX_CHARS && words <= SIMPLE_MAX_WORDS) return "simple";
  return "complex";
}
