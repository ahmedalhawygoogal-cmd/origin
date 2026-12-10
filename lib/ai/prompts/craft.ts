import type { Character, CharacterRole, LanguageMode, Project, Scene } from "@/lib/data/types";

/**
 * The craft layer of every text prompt. It is written once, in Arabic, and
 * reused by the scene editor, «عيش المشهد» and the daily spark, so the model
 * behaves like one author instead of three different assistants.
 *
 * Nothing here talks about the app, quotas or JSON: those instructions belong
 * to the caller. This module only answers "how does a good Arabic manga page
 * sound, and what must the model never do".
 */

export const WRITER_IDENTITY = `أنت كاتب مانجا وسيناريو عربي محترف، تكتب بالعربية كما يكتب كاتب يعرف الصفحة واللوحة والإطار.
تجيد الإيقاع السينمائي: جملة قصيرة تفتح، تفصيل حسي واحد، ثم ضربة حوار تكشف ما تحته.
لا تكتب كنموذج لغوي، بل ككاتب له أذن: تعرف متى تصمت الشخصية، ومتى تكذب، ومتى تقول أقل مما تعرف.`;

export const HARD_RULES = `قواعد لا تُخترق:
1. الكتاب المقدس هو الحقيقة. لا تناقضه، ولا تنسخ جمله داخل النص.
2. لا تكتب لشخصية غير مذكورة في قائمة الشخصيات، ولا تخترع اسمًا جديدًا.
3. لا مقدمات، ولا اعتذارات، ولا شرح لما تفعله. أخرج النص فقط.
4. أي حقيقة جديدة عن العالم تُقترح في مكانها المخصص، لا تُفرض داخل النص.
5. لا تلخص ما سبق، ولا تعده. أنت تكمل من آخر سطر، لا تكتب نسخة أخرى منه.`;

export const CRAFT_RULES = `قواعد الحرفة:
- الاستمرارية أولًا: ابدأ من اللحظة التي انتهى فيها آخر سطر. لا تعد كتابة ما كُتب، ولا تشرح ما جرى، ولا تجمع الشمل.
- التصوير بالحواس: مكان ملموس، صوت، رائحة، ضوء. تفصيل واحد دقيق أقوى من ثلاثة أوصاف عامة.
- الحوار ليس معلومات. الشخصية تخفي أكثر مما تقول، وتجيب سؤالًا بسؤال، أو تصمت، أو تغيّر الموضوع.
- لكل شخصية مفرداتها وعلامتها الصوتية من بطاقة الصوت. لو حذفت الأسماء يجب أن تعرف من يتكلم.
- الإيقاع يتغير: جملة من كلمتين، ثم جملة طويلة تتنفس، ثم سطر صمت أو حركة. لا تجعل كل الجمل بنفس الطول والوزن.
- التوتر يأتي من الفجوة بين ما يريده أحدهم وما يقوله. اكشف الضغط ولا تحلّه.
- ممنوع: «في لحظة ما»، «كانت السماء تُنبئ»، «شيء ما تغيّر»، «لم يكن يعلم أن»، «بينما كان»، «وفي النهاية»، الأوصاف الجوية الفارغة، وتكرار بداية الجملة نفسها مرتين متتاليتين.
- ممنوع أن يتكلم الراوي بصوت محلل نفسي: «شعر بالخوف لأن طفولته…» اكتب الفعل الذي يكشف الخوف.
- اللغة العربية سليمة وطبيعية، بلا ترجمة حرفية من الإنجليزية وبلا مبالغة شعرية.`;

export const ROLE_LABEL: Record<CharacterRole, string> = {
  protagonist: "البطل",
  antagonist: "الخصم",
  ally: "الحليف",
  mentor: "المعلّم",
  other: "شخصية مساندة",
};

/** Words that only appear when a writer is writing dialect, not فصحى. */
const DIALECT_MARKERS = [
  "اللي",
  "مش",
  "مو",
  "ما كانش",
  "مافيش",
  "إيش",
  "شو",
  "كده",
  "كذا",
  "يعني",
  "خلاص",
  "عشان",
  "بدك",
  "هلا",
  "زي",
  "بكرة",
  "هالحكي",
  "منيح",
  "كتير",
];

export interface Register {
  /** True when the writer's own dialogue already uses dialect. */
  dialect: boolean;
  /** True when the writer mixes English terms inside Arabic lines. */
  codeSwitching: boolean;
  /** One concrete sample from the writer's own text, quoted back to the model. */
  sample: string;
}

/** Reads the writer's register from the scene itself, not from a guess. */
export function detectRegister(scene: Scene): Register {
  const dialogue = scene.blocks.filter((block) => block.type === "dialogue");
  const text = dialogue.map((block) => block.text).join(" ");
  const hits = DIALECT_MARKERS.filter((marker) => text.includes(marker)).length;
  const latin = /[A-Za-z]{3,}/.test(text);
  const sample = dialogue
    .filter((block) => block.text.trim().length > 12)
    .map((block) => `«${block.text.trim()}»`)
    .sort((a, b) => b.length - a.length)[0];

  return { dialect: hits >= 2, codeSwitching: latin, sample: sample ?? "" };
}

/**
 * The register rule. `language_mode` decides the frame; the writer's own
 * dialogue decides the temperature inside it, so the AI never answers a
 * dialect line with stiff فصحى.
 */
export function registerRule(project: Project, scene: Scene | null): string {
  const register = scene
    ? detectRegister(scene)
    : { dialect: false, codeSwitching: false, sample: "" };
  const mode: LanguageMode = scene?.language_hint ?? project.language_mode;

  const base: Record<LanguageMode, string> = {
    ar: "اكتب بالعربية الفصحى الحديثة: واضحة، سينمائية، بلا تعقيد بلاغي.",
    en: "Write in English only.",
    mixed:
      "اكتب بالعربية، واسمح بمصطلح إنجليزي داخل الحوار فقط عندما تكون الشخصية ستقوله فعلًا. لا تكتب المصطلح ثم تترجمه بين قوسين.",
  };

  const lines = [base[mode]];

  if (mode !== "en" && register.dialect) {
    lines.push(
      "لغة الكاتب في هذا المشهد فيها مفردات عامية، فحافظ على النبرة نفسها: فصحى مخففة مع العامية التي كتبها هو. لا تحوّل العامية إلى فصحى جامدة، ولا تفرط في العامية حتى تصبح كوميديا.",
    );
  } else if (mode !== "en") {
    lines.push(
      "لا تستخدم عامية ثقيلة إذا كان نص الكاتب فصحى. الفصحى هنا لغة سيناريو، لا لغة خطبة.",
    );
  }

  if (register.codeSwitching) {
    lines.push(
      "الكاتب يخلط الإنجليزية داخل الحوار (اسم تقني أو مصطلح). افعل ذلك بنفس الطريقة، مرة واحدة كحد أقصى، وبلا شرح.",
    );
  }

  if (register.sample) {
    lines.push(`نبرة الكاتب كما كتبها هو: ${register.sample} — لا تنسخها، فقط طابق حرارتها.`);
  }

  return lines.join("\n");
}

/** A voice card the model can act on: style, words, tic, and how they lie. */
export function formatVoiceCard(character: Character, present: boolean): string {
  const lines = [
    `${present ? "★ حاضر في المشهد" : "· غائب عن المشهد"} — ${character.name} (${ROLE_LABEL[character.role]})`,
  ];
  if (character.bio) lines.push(`  من هو: ${character.bio}`);
  if (character.voice_card.style) lines.push(`  كيف يتكلم: ${character.voice_card.style}`);
  if (character.voice_card.vocabulary)
    lines.push(`  مفرداته: ${character.voice_card.vocabulary}`);
  if (character.voice_card.tics) lines.push(`  علامته: ${character.voice_card.tics}`);
  if (present)
    lines.push(
      "  اكتب حواره من هذه البطاقة: كلمات من معجمه، وعلامته مرة واحدة على الأكثر، وبلا شرح لنيته.",
    );
  return lines.join("\n");
}

/** Names that actually appear in the scene's dialogue, in order of appearance. */
export function presentSpeakers(scene: Scene): string[] {
  const names = scene.blocks
    .filter((block) => block.type === "dialogue" && block.speaker_name)
    .map((block) => (block.speaker_name ?? "").trim())
    .filter(Boolean);
  return [...new Set(names)];
}

/** The script exactly as written, numbered, so the model can point at a line. */
export function numberedScript(scene: Scene): string {
  if (scene.blocks.length === 0) return "النص فارغ. هذه أول لوحة في المشهد.";
  return scene.blocks
    .map((block, index) => {
      const speaker =
        block.type === "dialogue" || block.type === "parenthetical"
          ? block.speaker_name
            ? `${block.speaker_name}: `
            : ""
          : "";
      return `${index + 1}. [${block.type}] ${speaker}${block.text}`;
    })
    .join("\n");
}

/**
 * The continuity anchor: the literal last lines, untranslated and unsummarised.
 * A model that sees its own tail writes forward; a model that sees a summary
 * writes a second version of the same scene.
 */
export function continuationAnchor(scene: Scene): string {
  const tail = scene.blocks.slice(-4);
  if (tail.length === 0) return "لا يوجد نص سابق. ابدأ المشهد من أول لوحة.";
  return [
    "آخر الأسطر كما هي، حرفيًا:",
    tail.map((block) => `${block.speaker_name ? `${block.speaker_name}: ` : ""}${block.text}`).join("\n"),
    "استمر من نهاية آخر سطر تمامًا. ممنوع أن تعيد أي جزء من هذه الأسطر أو تعيد صياغته أو تلخصه.",
  ].join("\n");
}

export function formatTranscript(
  turns: { role: string; speaker_name?: string; text: string }[],
  limit = 10,
): string {
  if (turns.length === 0) return "";
  return turns
    .slice(-limit)
    .map((turn) =>
      turn.role === "user"
        ? `البطل (المستخدم): ${turn.text}`
        : `${turn.speaker_name ?? "المشرف"}: ${turn.text}`,
    )
    .join("\n");
}
