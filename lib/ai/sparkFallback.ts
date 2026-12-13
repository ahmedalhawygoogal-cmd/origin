import type { SparkIdea } from "./sparkIdea";

/**
 * The offline spark. It is deterministic for a given day, so the same card is
 * shown all day long without a network call or an AI provider.
 *
 * It invents a new world and a new hero from its own tables. It never reads the
 * writer's project, so even the offline card cannot copy an existing story.
 */

const WORLDS = [
  "مدينة الرمل المقلوب",
  "سوق النجوم الأخيرة",
  "حيّ الساعات الفارغة",
  "سجن الضوء الأبيض",
  "جزيرة الأسماء المسروقة",
  "محطة الريح السابعة",
] as const;

const HEROES = ["ليان", "سراج", "نُورا", "مازن", "هديل", "رامي"] as const;

const HOOKS: Array<[string, string]> = [
  ["في الصباح، يبيع البطل اسمه مقابل مفتاح صغير.", "وفي الليل يفتح المفتاح بابًا لا يعرفه أحد."],
  ["كل من ينام في هذا الحي يستيقظ بذكرى ليست له.", "البطل وحده يتذكر صاحبها الحقيقي."],
  ["قبل الغروب بساعة، يتوقف الزمن في السوق.", "وفي تلك الساعة يخبر البطل من يحب بالحقيقة."],
  ["تصل رسالة إلى البطل بخط يده، لكنها لم تُكتب بعد.", "وفي آخرها موعد لم يحضره أحد من قبل."],
  ["يفتح البطل دكانًا صغيرًا ويبيع الهدوء.", "أول زبون يطلب منه أن يبيع ذكرى أخيه."],
] as const;

function daySeed(day: string): number {
  let seed = 0;
  for (const char of day) seed = (seed * 31 + char.charCodeAt(0)) % 1_000_003;
  return seed;
}

/**
 * `variant` rotates world, hero and hook, so "another one" on the same day never
 * returns the exact card the writer just read.
 */
export function fallbackSpark(day: string, variant = 0): SparkIdea {
  const seed = daySeed(day) + variant * 7;
  const [first, second] = HOOKS[seed % HOOKS.length];
  return {
    worldName: WORLDS[seed % WORLDS.length],
    heroName: HEROES[(seed + variant) % HEROES.length],
    hook: `${first}\n${second}`,
  };
}
