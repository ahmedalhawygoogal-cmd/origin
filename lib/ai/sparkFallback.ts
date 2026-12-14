import type { SparkIdea } from "./sparkIdea";
import type { SparkStoryType } from "./sparkType";

/**
 * The offline spark. It is deterministic for a given day, so the same card is
 * shown all day long without a network call or an AI provider.
 *
 * It invents a new world and a new hero from its own tables. It never reads the
 * writer's project, so even the offline card cannot copy an existing story.
 *
 * A chosen story type gets its own pool, so the offline card still answers in
 * the shape the writer asked for. «صراع عالم» lists an axis (a faction or a
 * place) in `heroName`, not a single person.
 */

interface SparkPool {
  worlds: readonly string[];
  /** A hero, or an axis for «صراع عالم». */
  heroes: readonly string[];
  hooks: readonly (readonly [string, string])[];
}

const DEFAULT_POOL: SparkPool = {
  worlds: [
    "مدينة الرمل المقلوب",
    "سوق النجوم الأخيرة",
    "حيّ الساعات الفارغة",
    "سجن الضوء الأبيض",
    "جزيرة الأسماء المسروقة",
    "محطة الريح السابعة",
  ],
  heroes: ["ليان", "سراج", "نُورا", "مازن", "هديل", "رامي"],
  hooks: [
    ["في الصباح، يبيع البطل اسمه مقابل مفتاح صغير.", "وفي الليل يفتح المفتاح بابًا لا يعرفه أحد."],
    ["كل من ينام في هذا الحي يستيقظ بذكرى ليست له.", "البطل وحده يتذكر صاحبها الحقيقي."],
    ["قبل الغروب بساعة، يتوقف الزمن في السوق.", "وفي تلك الساعة يخبر البطل من يحب بالحقيقة."],
    ["تصل رسالة إلى البطل بخط يده، لكنها لم تُكتب بعد.", "وفي آخرها موعد لم يحضره أحد من قبل."],
    ["يفتح البطل دكانًا صغيرًا ويبيع الهدوء.", "أول زبون يطلب منه أن يبيع ذكرى أخيه."],
  ],
};

const TYPE_POOLS: Record<SparkStoryType, SparkPool> = {
  hero_adventure: {
    worlds: ["طريق الملاح الأخير", "ممر الجبال المعلقة", "بحر الأقفال المكسورة"],
    heroes: ["جابر", "سلمى", "تيم"],
    hooks: [
      ["يوقّع البطل عقدًا ليعبر الطريق قبل الشتاء.", "العقد يمنعه من العودة إن لم يصل وحده."],
      ["يعثر البطل على خريطة نصفها محروق.", "النصف الآخر مرسوم بماء على جدار بيته."],
      ["حارس البوابة يعرف البطل، ويطلب منه اسمًا قديمًا.", "البطل لا يتذكر أنه حمله يومًا."],
    ],
  },
  mystery: {
    worlds: ["بيت الأسئلة الخمسة", "مكتبة بلا فهرس", "حارة الشهود الصامتين"],
    heroes: ["نادين", "فارس", "سليم"],
    hooks: [
      ["كل شاهد في الحارة يروي الحادثة نفسها بكلمات مختلفة.", "والكلمات كلها من كتاب واحد."],
      ["يعود مفتاح مفقود إلى جيب البطل.", "وصاحبه مات منذ عشر سنوات."],
      ["يصل تقرير الشرطة قبل وقوع الجريمة.", "وفيه توقيع البطل في الأسفل."],
    ],
  },
  world_conflict: {
    worlds: ["سهل بين سدّين", "مدينة الحدّ الرمادي", "مضيق الحلف المكسور"],
    // The axis is a faction or a place, never one person.
    heroes: ["حلف النهر الشمالي", "مجلس السدّ الأخير", "حرّاس الممر الشرقي"],
    hooks: [
      ["توقف القمح عن العبور من نصف الأرض إلى نصفها.", "وكل فريق يتهم الآخر بسرقة الماء."],
      ["توقّع الحلفاء معاهدة سلام في الصباح.", "وفي المساء أُغلق الممر الوحيد بينهم."],
      ["يقسم مجلس المدينة أرضًا لا يملكها أحد.", "والسكان الأصليون لم يُدعوا إلى القاعة."],
    ],
  },
  drama_relations: {
    worlds: ["عشاء في الطابق الأخير", "شقة الستائر المغلقة", "مقهى الأعياد المتأخرة"],
    heroes: ["مي", "حسن", "ريم"],
    hooks: [
      ["يدعو البطل أخته إلى عشاء ليعتذر.", "وهي تحمل في حقيبتها وثيقة تُنهي الأمر."],
      ["يعود صديق قديم ويطلب خدمة واحدة صغيرة.", "والخدمة تخص شخصًا حضر العشاء معهما."],
      ["يخفي البطل خبر ترقية عن أمه.", "وهي تعرف منذ أسبوع وتنتظر أن يقول."],
    ],
  },
  scifi_horror: {
    worlds: ["محطة الصدى البطيء", "مستعمرة الذاكرة المستعارة", "معمل الليل الأخير"],
    heroes: ["جومانا", "عياد", "نورس"],
    hooks: [
      ["يستقبل المعمل آخر إشارة من طاقم رحل قبل عشرين سنة.", "والإشارة تخاطب البطل بالاسم."],
      ["يفتح البطل بوابة الحفظ فيجد نسخة منه تنام.", "وتستيقظ قبل أن يقرر ماذا يفعل."],
      ["يُعاد تشغيل النظام بعد إغلاقه.", "ويطلب من الجميع إجراء فحص يتخطى من مات."],
    ],
  },
};

function daySeed(day: string): number {
  let seed = 0;
  for (const char of day) seed = (seed * 31 + char.charCodeAt(0)) % 1_000_003;
  return seed;
}

/**
 * `variant` rotates world, hero and hook, so "another one" on the same day never
 * returns the exact card the writer just read.
 */
export function fallbackSpark(
  day: string,
  variant = 0,
  storyType: SparkStoryType | null = null,
): SparkIdea {
  const pool = storyType ? TYPE_POOLS[storyType] : DEFAULT_POOL;
  const seed = daySeed(day) + variant * 7 + (storyType ? storyType.length : 0);
  const [first, second] = pool.hooks[seed % pool.hooks.length];
  return {
    worldName: pool.worlds[seed % pool.worlds.length],
    heroName: pool.heroes[(seed + variant) % pool.heroes.length],
    hook: `${first}\n${second}`,
  };
}
