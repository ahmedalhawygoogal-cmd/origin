import { t } from "@/lib/i18n";
import { newId } from "./ids";
import type { Character, LanguageMode, Project, Scene } from "./types";

export interface OnboardingInput {
  genre: string;
  tone: string;
  format: string;
  visualStyle: string;
  hero: string;
  title?: string;
}

export interface StarterUniverse {
  project: Project;
  characters: Character[];
  scene: Scene;
}

const genreLabel = (genre: string) => {
  switch (genre) {
    case "superhero":
      return t("genre.superhero");
    case "fantasy":
      return t("genre.fantasy");
    case "thriller":
      return t("genre.thriller");
    default:
      return t("genre.scifi");
  }
};

const toneLabel = (tone: string) => {
  switch (tone) {
    case "epic":
      return t("tone.epic");
    case "mysterious":
      return t("tone.mysterious");
    case "satirical":
      return t("tone.satirical");
    default:
      return t("tone.dark");
  }
};

const formatLabel = (format: string) => {
  switch (format) {
    case "prose":
      return t("format.prose");
    case "manga":
      return t("format.manga");
    default:
      return t("format.script");
  }
};

const visualLabel = (visual: string) => {
  switch (visual) {
    case "manga_bw":
      return t("visual.manga_bw");
    case "comic_bold":
      return t("visual.comic_bold");
    case "cyberpunk_neon":
      return t("visual.cyberpunk_neon");
    default:
      return t("visual.anime_cinematic");
  }
};

const GENRE_NAMES: Record<string, { protagonist: string; foil: string }> = {
  scifi: { protagonist: "سلمى", foil: "القائد نادر" },
  superhero: { protagonist: "نور", foil: "الظل" },
  fantasy: { protagonist: "ليلى", foil: "الساحر" },
  thriller: { protagonist: "خالد", foil: "المجهول" },
};

const GENRE_OPENING: Record<string, string> = {
  scifi: "داخل غرفة الرادار، تبدو الشاشات وكأنها تتنفس. سلمى تعيد تشغيل التحليل للمرة الثالثة.",
  superhero: "فوق أسطح المدينة، الرياح تحمل أسرارًا لا تُقال. نور يلاحظ إشارة لم تكن موجودة بالأمس.",
  fantasy: "في غابة لا تظهر على أي خريطة، يفتح باب لم يكن موجودًا بالأمس. ليلى تخطو خطوتها الأولى.",
  thriller: "في زقاق ممطر، يجد خالد ظرفًا بلا اسم. لا أحد يجيب على الهاتف.",
};

const TONE_VOICE: Record<
  string,
  { style: string; vocabulary: string; tics: string }
> = {
  dark: {
    style: "جمل قصيرة، وقفة قبل الجملة الحاسمة.",
    vocabulary: "ظلام، صمت، ثمن، كذبة.",
    tics: "يعيد آخر كلمة من كلام الآخرين قبل أن يرد.",
  },
  epic: {
    style: "جمل طويلة ومتنامية، إيقاع متصاعد.",
    vocabulary: "مصير، مجد، سقوط، نهوض.",
    tics: "«هذا أكبر منا جميعًا.»",
  },
  mysterious: {
    style: "أسئلة أكثر من إجابات، إيقاع بطيء.",
    vocabulary: "ظل، إشارة، باب، صدى.",
    tics: "«أنا أطرح السؤال خطأ.»",
  },
  satirical: {
    style: "خفيف، ساخر.",
    vocabulary: "عبث، مفارقة، روتين، قناع.",
    tics: "«بالطبع. بالطبع كل شيء بخير.»",
  },
};

const PALETTES: Record<string, string[]> = {
  manga_bw: ["#0a0a0a", "#f5f5f5", "#9a9a9a", "#2a2a2a"],
  anime_cinematic: ["#0b1220", "#5b7cfa", "#e6f0ff", "#1b2436"],
  comic_bold: ["#120b1c", "#e2574c", "#f0c27b", "#2a1b3d"],
  cyberpunk_neon: ["#0a0a0c", "#ff2d95", "#00f0ff", "#1a1a2e"],
};

const DEFAULT_PALETTE = ["#0b1220", "#e9b45e", "#f4f5f9", "#232333"];

const VISUAL_STYLE: Record<
  string,
  { descriptor: string; negative: string; appearance: string }
> = {
  manga_bw: {
    descriptor:
      "مانجا حبر أبيض وأسود، خطوط حادة، تباين عالٍ، شاشة tone، بدون ألوان",
    negative: "ألوان، تدرجات، نصوص على الصورة، وجوه مبتسمة",
    appearance: "أبيض وأسود، خطوط حبر، تظليل شاشة، بدون ألوان",
  },
  anime_cinematic: {
    descriptor:
      "أنمي سينمائي ملون، إضاءة سينمائية، عمق ميداني ضحل، ملمس فيلم 35mm، بدون نصوص",
    negative: "ألوان كرتونية، شعارات، نصوص على الصورة، وجوه مبتسمة",
    appearance: "إضاءة سينمائية، ألوان محدودة، ملمس فيلم",
  },
  comic_bold: {
    descriptor:
      "كوميك أمريكي جريء، ألوان مشبعة، خطوط سميكة، ظلال حادة، بدون نصوص",
    negative: "واقعية مفرطة، ألوان باهتة، نصوص على الصورة",
    appearance: "خطوط سميكة، ألوان مشبعة، ظلال حادة",
  },
  cyberpunk_neon: {
    descriptor:
      "سايبر بانك نيون، أضواء نيون، مطر، تباين عالٍ، بدون نصوص",
    negative: "ضوء نهار، ألوان طبيعية، نصوص على الصورة",
    appearance: "أضواء نيون، مطر، تباين عالٍ",
  },
};

export function buildStarterUniverse(
  input: OnboardingInput,
  ownerId: string,
  languageMode: LanguageMode = "mixed",
): StarterUniverse {
  const now = new Date().toISOString();
  const projectId = newId("project");
  const genre = genreLabel(input.genre);
  const tone = toneLabel(input.tone);
  const format = formatLabel(input.format);
  const visual = visualLabel(input.visualStyle);
  const heroSketch = input.hero.trim();
  const title = input.title?.trim() || `${genre}: البداية`;

  const names = GENRE_NAMES[input.genre] ?? GENRE_NAMES.scifi;
  const toneVoice = TONE_VOICE[input.tone] ?? TONE_VOICE.dark;
  const visualStyle = VISUAL_STYLE[input.visualStyle] ?? VISUAL_STYLE.anime_cinematic;
  const opening = GENRE_OPENING[input.genre] ?? GENRE_OPENING.scifi;

  const project: Project = {
    id: projectId,
    owner_id: ownerId,
    title,
    logline: heroSketch || `${genre} عن شخص يكتشف أن عالمه أصغر مما ظن.`,
    genre: input.genre,
    tone: input.tone,
    language_mode: languageMode,
    canon: [
      {
        id: newId("fact"),
        key: "قانون العالم الأول",
        value: `لكل حدث في هذا العالم تكلفة واضحة، ولا شيء يُمنح مجانًا — بما في ذلك القوة. (${genre})`,
      },
      {
        id: newId("fact"),
        key: "ما لا يعرفه أحد",
        value: `هناك نسخة سابقة من هذا العالم، وقد فشلت. (${tone})`,
      },
      {
        id: newId("fact"),
        key: "النبرة",
        value: `حكاية ${genre} بنبرة ${tone}، بأسلوب ${format}، بستايل ${visual}. تنتهي بسؤال لا بإجابة.`,
      },
      {
        id: newId("fact"),
        key: "أسلوب الكتابة",
        value: `المشروع مهيأ لأسلوب «${format}»، والخط مختار تلقائيًا.`,
      },
    ],
    summary: heroSketch
      ? `${heroSketch} تبدأ الحكاية عند لحظة اكتشاف أن العالم ليس كما رُسم له، وأن الاختيار الأول سيكلّف أكثر مما يُحتمل.`
      : `حكاية ${genre} بنبرة ${tone}: شخص عادي يجد نفسه أمام باب لم يكن يفترض وجوده.`,
    style_lock: {
      palette: PALETTES[input.visualStyle] ?? DEFAULT_PALETTE,
      descriptor: visualStyle.descriptor,
      negative: visualStyle.negative,
    },
    created_at: now,
    updated_at: now,
  };

  const protagonist: Character = {
    id: newId("char"),
    project_id: projectId,
    name: names.protagonist,
    role: "protagonist",
    bio:
      heroSketch ||
      "شخص يثق بالتفاصيل الصغيرة أكثر من الخطابات الكبيرة، ويجد صعوبة في تجاهل التناقض.",
    voice_card: {
      style: toneVoice.style,
      vocabulary: toneVoice.vocabulary,
      tics: toneVoice.tics,
    },
    appearance_prompt: `${names.protagonist}، ${visualStyle.appearance}`,
    sort_order: 0,
  };

  const foil: Character = {
    id: newId("char"),
    project_id: projectId,
    name: names.foil,
    role: "antagonist",
    bio: "يؤمن أن النظام أهم من الحقيقة، ويقول ذلك بصدق تام.",
    voice_card: {
      style: "بطيء، رسمي، يترك صمتًا قبل الجملة الحاسمة.",
      vocabulary: "النظام، المسؤولية، الاستقرار.",
      tics: "«نحن لا نحمي أسرارًا، نحن نحمي الناس من الخوف.»",
    },
    appearance_prompt: `${names.foil}، ${visualStyle.appearance}`,
    sort_order: 1,
  };

  // Scene #1 blocks shaped by format.
  let blocks: Scene["blocks"];
  if (input.format === "prose") {
    blocks = [
      { id: newId("blk"), type: "action", text: opening },
      {
        id: newId("blk"),
        type: "action",
        text: `${names.protagonist} يلاحظ تفصيلًا لا يتناسب مع العالم الذي يظنه الجميع ثابتًا. ${heroSketch ? heroSketch : ""}`.trim(),
      },
      {
        id: newId("blk"),
        type: "action",
        text: `السؤال الذي لا يجرؤ أحد على طرحه: من غيّر هذا، ولماذا لا أحد يلاحظ؟`,
      },
    ];
  } else if (input.format === "manga") {
    blocks = [
      { id: newId("blk"), type: "action", text: opening },
      {
        id: newId("blk"),
        type: "dialogue",
        character_id: protagonist.id,
        speaker_name: protagonist.name,
        text: "من غيّر هذا؟ ولماذا لا أحد يلاحظ؟",
      },
      {
        id: newId("blk"),
        type: "dialogue",
        character_id: foil.id,
        speaker_name: foil.name,
        text: "أنت تطرح الأسئلة خطأ. اتبع النمط.",
      },
      { id: newId("blk"), type: "transition", text: "قطع إلى: ..." },
    ];
  } else {
    blocks = [
      { id: newId("blk"), type: "action", text: opening },
      {
        id: newId("blk"),
        type: "dialogue",
        character_id: protagonist.id,
        speaker_name: protagonist.name,
        text: "من غيّر هذا؟ ولماذا لا أحد يلاحظ؟",
      },
      {
        id: newId("blk"),
        type: "parenthetical",
        text: "(يقترب من الشاشة، صوت منخفض)",
      },
      {
        id: newId("blk"),
        type: "dialogue",
        character_id: foil.id,
        speaker_name: foil.name,
        text: "أنت تطرح الأسئلة خطأ. اتبع النمط.",
      },
    ];
  }

  const scene: Scene = {
    id: newId("scene"),
    project_id: projectId,
    order_index: 0,
    title: "المشهد الأول",
    beat: `${names.protagonist} يلاحظ تفصيلًا لا يتناسب مع العالم الذي يظنه الجميع ثابتًا.`,
    status: "beats",
    summary: "",
    language_hint: languageMode,
    updated_at: now,
    blocks,
  };

  return { project, characters: [protagonist, foil], scene };
}
