/**
 * Local placeholder dialogue for the Mafia engine.
 * Stage 4 swaps this module for AI-generated lines; the engine only calls the
 * two functions exported here, so no game logic needs to change.
 */

const DIALOGUE_BY_PERSONA: Record<string, string[]> = {
  youssef: [
    "لو ركزنا في توقيت ردود {target}، هنلاقي إنه بيغيّر رأيه بسرعة غريبة. دي إشارة تستاهل نقف عندها.",
    "أنا مش ضد {target}، بس هدوءه وسط الزحمة دي مش مريحني خالص. مين شايف نفس اللي أنا شايفه؟",
    "اللعبة واضحة لو فكرنا بالمنطق: المافيا بتحاول توجه الشك بعيد عن {target} النهارده.",
  ],
  noura: [
    "خذوا نفس شوي، ما نبي نتسرع. بس ملاحظتي على {target} إنه ساكت أكثر من اللازم من أول الجولة.",
    "ترى التحليل الهادئ يوضح الصورة أكثر من الصراخ. {target} لازم يوضح موقفه بكل صراحة.",
    "أنا أميل إني أسمع من {target} قبل ما أصوّت، رده هو اللي بيحسم قراري.",
  ],
  tariq: [
    "خلّونا مباشرِين بلا لف ودوران: أنا شاك في {target} من أول لحظة. اللي عنده دليل يطلعه.",
    "الموضوع بسيط، يا إما {target} يشرح ليش دافع بهالحماس، يا إما صوتي عليه.",
    "ما رح أضيّع الجولة بتردد، حركة {target} كانت مكشوفة أكثر من اللازم.",
  ],
  maya: [
    "والله برافو يا {target}، الأداء المسرحي كان ممتاز بس ناقصه تصديق بسيط. خلينا نشوف دليلك!",
    "يا جماعة إذا {target} قروي بريء فأنا أميرة القلعة. راجعوا كلامه بهدوء شوي.",
    "ما أحلى البراءة المفاجئة عند {target} لما الكاميرا تيجي عليه. أنا بس عم راقب.",
  ],
  omar: [
    "أني مو دافع عن نفسي عبث، بس أستغرب الكل يتجاهل {target} ويدور حولي أني!",
    "ترى لو خرجتوني اليوم راح تندمون بكرا. ركزوا شويه ويّ {target} وشوفوا شلون يتكلم.",
    "والله كلامكم علي مو منطقي، أني شاك بـ {target} لأنه يتكلم بدون أي دليل حقيقي.",
  ],
  salma: [
    "مش مطمنة لأي اتهام سريع، بس ملاحظة إن {target} تجنّب يجاوب على السؤال الأساسي.",
    "خلّينا نحسبها بحذر قبل ما نغلط. سلوك {target} محتاج مراجعة بسيطة في هالجولة.",
    "ما بدي نظلم حدا، لكن لو صوتنا ضاع اليوم رح نخسر. شو رأيكم بكلام {target}؟",
  ],
  karim: [
    "هاد الشي كيبان ليا فيه تمويه، {target} كيهدر بزاف باش ما نركزوش على التفاصيل المهمة.",
    "ما كنحسش بالراحة مع {target} اليوم، كيبان لي كيدور الهضرة باش يربح الوقت.",
    "خليونا نشوفو واش {target} غادي يبقا ثابت على رأيو إلى ضغطنا عليه شوية.",
  ],
};

const GENERIC_LINES: string[] = [
  "أعتقد إن تصرفات {target} تستحق مراجعة قبل التصويت.",
  "كلام {target} فيه تناقض بسيط، خلونا نركز عليه.",
  "أنا لسه ما حسمت رأيي، بس {target} لازم يوضح موقفه.",
];

const LAST_WORDS_BY_PERSONA: Record<string, string> = {
  youssef: "تمام… احكموا بالمنطق بعدي. راجعوا مين دفع التصويت عليّ النهارده وهتعرفوا الحقيقة.",
  noura: "يعطيكم العافية… ما عندي شي أخبيه. انتبهوا للي ظل ساكت طول النقاش.",
  tariq: "براحتكم، القرار صار. بس تذكروا إني حذّرتكم وبتعرفوا قريباً إنكم غلطتوا.",
  maya: "أوكي… طلّعتوني ببساطة! بس بالله لا تعطوا المافيا الفوز على طبق من ذهب بعدي.",
  omar: "كلّتلكم لا تستعجلون… الله يعين القرية بعد ما يطلع الحقيقي يضحك عليكم.",
  salma: "ما كنت بدي يصير هيك، بس ديروا بالكم من التسرّع بالجولة الجاية.",
  karim: "مزيان، ماشي مشكل. غير ردوا البال مزيان للي بقى ساكت وهو كيتبع التيار.",
};

const GENERIC_LAST_WORDS = "حظاً موفقاً للجميع بعدي.";

const WHISPER_BY_PERSONA: Record<string, string> = {
  youssef: "اسمع، {target} بيشد الانتباه علينا النهارده. لو خلصنا عليه الليلة نبعد الشك عننا.",
  noura: "شرايك ناخد {target} الليلة؟ صوته عالي وبيجمع الناس علينا.",
  tariq: "خلينا نضرب {target} الليلة قبل ما يقلب الطاولة علينا.",
  maya: "بلا فلسفة، {target} صار خطر. خلص عليه الليلة.",
  omar: "أني أقول {target} هو اللي لازم يروح الليلة، كلامه صاير يهددنا.",
  salma: "شو رأيك بـ {target} الليلة؟ حاسّة إنه قريب يكتشفنا.",
  karim: "أنا شايف {target} هو الهدف المزيان الليلة، راه كيشد الشك لجهتنا.",
};

const GENERIC_WHISPER = "أنا أقترح {target} الليلة قبل ما يزيد الشك علينا.";

export type Rng = () => number;

function pickFrom<T>(list: readonly T[], rng: Rng): T | undefined {
  if (list.length === 0) return undefined;
  const index = Math.floor(rng() * list.length);
  return list[Math.min(list.length - 1, Math.max(0, index))];
}

/** Build one placeholder discussion line for an AI speaker. */
export function buildPlaceholderLine(
  speakerId: string,
  targetName: string,
  rng: Rng = Math.random,
): string {
  const pool = DIALOGUE_BY_PERSONA[speakerId] ?? GENERIC_LINES;
  const raw = pickFrom(pool, rng) ?? GENERIC_LINES[0];
  return raw.replaceAll("{target}", targetName);
}

/** Placeholder last-words line for a player eliminated by vote. */
export function getLastWordsText(player: { id: string; isHuman: boolean }): string {
  if (player.isHuman) {
    return "كان القرار قاسياً، أتمنى لأهل المدينة التوفيق في كشف الحقيقة.";
  }
  return LAST_WORDS_BY_PERSONA[player.id] ?? GENERIC_LAST_WORDS;
}

/** Private night whisper from the AI mafia teammate to the human mafia. */
export function buildPlaceholderWhisper(
  speakerId: string,
  targetName: string,
): string {
  const line = WHISPER_BY_PERSONA[speakerId] ?? GENERIC_WHISPER;
  return line.replaceAll("{target}", targetName);
}
