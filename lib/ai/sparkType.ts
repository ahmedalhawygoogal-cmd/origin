/**
 * The kind of story a «شرارة اليوم» invents.
 *
 * The chips live on the card only: the type is a property of one request, not a
 * setting the writer must keep. A type is sent to the route, steers the prompt
 * and picks the offline card's own pool. With no type (or `random`) the card
 * behaves exactly as before: one stored idea per Cairo day.
 *
 * This module is imported by the browser bundle and by the route, so it holds
 * no server import and no key.
 */

export const SPARK_STORY_TYPES = [
  "hero_adventure",
  "mystery",
  "world_conflict",
  "drama_relations",
  "scifi_horror",
] as const;

export type SparkStoryType = (typeof SPARK_STORY_TYPES)[number];

const STORY_TYPE_SET = new Set<string>(SPARK_STORY_TYPES);

/** Validates a body value; anything unknown is dropped, never trusted. */
export function isSparkStoryType(value: unknown): value is SparkStoryType {
  return typeof value === "string" && STORY_TYPE_SET.has(value);
}

/** One line of direction per type. It steers the idea, not the world. */
export const SPARK_TYPE_GUIDE: Record<SparkStoryType, string> = {
  hero_adventure:
    "بطل واحد يواجه رحلة أو خطرًا، والرهان شخصي: ما يخسره يخصه وحده.",
  mystery:
    "لغز محدد ينتظر حلًا، ودليل واحد صغير يقلب فهم البطل لكل ما سبق.",
  world_conflict:
    "صراع بين قوتين أو عالمين، والمحور فصيل أو مدينة أو مكان، لا شخص واحد.",
  drama_relations:
    "علاقة إنسانية مضغوطة، وخيار صعب بين شخصين قريبين لا خيار سهل بينهما.",
  scifi_horror:
    "أفق تقني أو مجهول يخيف، والخوف من شيء لا يُفهم كاملًا ولا يُسمّى بسهولة.",
};

/** «صراع عالم» asks for an axis, so the card labels the second field «المحور». */
export function sparkHeroLabelKey(
  storyType: SparkStoryType | null | undefined,
): "spark.hero" | "spark.axis" {
  return storyType === "world_conflict" ? "spark.axis" : "spark.hero";
}
