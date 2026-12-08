import { t } from "@/lib/i18n";
import { newId } from "./ids";
import type { Character, LanguageMode, Project, Scene } from "./types";

export interface OnboardingInput {
  genre: string;
  tone: string;
  hero: string;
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
    case "hopeful":
      return t("tone.hopeful");
    case "satirical":
      return t("tone.satirical");
    default:
      return t("tone.dark");
  }
};

const PALETTES: Record<string, string[]> = {
  "sci-fi": ["#0b1220", "#5b7cfa", "#e6f0ff", "#1b2436"],
  superhero: ["#120b1c", "#e2574c", "#f0c27b", "#2a1b3d"],
  fantasy: ["#101a14", "#c9a227", "#e8e1cf", "#26332a"],
  thriller: ["#0a0a0c", "#b23a3a", "#d9d9d9", "#1a1a1f"],
};

const DEFAULT_PALETTE = ["#0b1220", "#e9b45e", "#f4f5f9", "#232333"];

export function buildStarterUniverse(
  input: OnboardingInput,
  ownerId: string,
  languageMode: LanguageMode = "mixed",
): StarterUniverse {
  const now = new Date().toISOString();
  const projectId = newId("project");
  const genre = genreLabel(input.genre);
  const tone = toneLabel(input.tone);
  const heroSketch = input.hero.trim();

  const project: Project = {
    id: projectId,
    owner_id: ownerId,
    title: `${genre}: البداية`,
    logline: heroSketch || `${genre} عن شخص يكتشف أن عالمه أصغر مما ظن.`,
    genre: input.genre,
    tone: input.tone,
    language_mode: languageMode,
    canon: [
      {
        id: newId("fact"),
        key: "قانون العالم الأول",
        value:
          "لكل حدث في هذا العالم تكلفة واضحة، ولا شيء يُمنح مجانًا — بما في ذلك القوة.",
      },
      {
        id: newId("fact"),
        key: "ما لا يعرفه أحد",
        value: "هناك نسخة سابقة من هذا العالم، وقد فشلت.",
      },
      {
        id: newId("fact"),
        key: "النبرة",
        value: `حكاية ${genre} بنبرة ${tone}، تنتهي بسؤال لا بإجابة.`,
      },
    ],
    summary: heroSketch
      ? `${heroSketch} تبدأ الحكاية عند لحظة اكتشاف أن العالم ليس كما رُسم له، وأن الاختيار الأول سيكلّف أكثر مما يُحتمل.`
      : `حكاية ${genre} بنبرة ${tone}: شخص عادي يجد نفسه أمام باب لم يكن يفترض وجوده.`,
    style_lock: {
      palette: PALETTES[input.genre] ?? DEFAULT_PALETTE,
      descriptor:
        "إضاءة سينمائية، عمق ميداني ضحل، ألوان محدودة، ملمس فيلم 35mm، بدون نصوص",
      negative: "ألوان كرتونية، شعارات، نصوص على الصورة، وجوه مبتسمة",
    },
    created_at: now,
    updated_at: now,
  };

  const protagonist: Character = {
    id: newId("char"),
    project_id: projectId,
    name: "البطل",
    role: "protagonist",
    bio:
      heroSketch ||
      "شخص يثق بالتفاصيل الصغيرة أكثر من الخطابات الكبيرة، ويجد صعوبة في تجاهل التناقض.",
    voice_card: {
      style: "جمل قصيرة، يسأل أكثر مما يجيب.",
      vocabulary: "كلمات ملموسة: باب، ضوء، صوت، أثر.",
      tics: "يعيد الجملة الأخيرة من كلام الآخرين قبل أن يرد.",
    },
    appearance_prompt:
      "شخص في الثلاثين، ملابس عملية بسيطة، ضوء جانبي بارد، خلفية ضبابية",
    sort_order: 0,
  };

  const foil: Character = {
    id: newId("char"),
    project_id: projectId,
    name: "الخصم",
    role: "antagonist",
    bio: "يؤمن أن النظام أهم من الحقيقة، ويقول ذلك بصدق تام.",
    voice_card: {
      style: "بطيء، رسمي، يترك صمتًا قبل الجملة الحاسمة.",
      vocabulary: "النظام، المسؤولية، الاستقرار.",
      tics: "«نحن لا نحمي أسرارًا، نحن نحمي الناس من الخوف.»",
    },
    appearance_prompt:
      "شخص في الخمسين، زي رسمي داكن، نصف وجهه في الظل، خلفية معمارية حادة",
    sort_order: 1,
  };

  const scene: Scene = {
    id: newId("scene"),
    project_id: projectId,
    order_index: 0,
    title: "المشهد الأول",
    beat: "البطل يلاحظ تفصيلًا لا يتناسب مع العالم الذي يظنه الجميع ثابتًا.",
    status: "beats",
    summary: "",
    language_hint: languageMode,
    updated_at: now,
    blocks: [
      {
        id: newId("blk"),
        type: "action",
        text: "المكان مألوف، لكن الضوء ليس في موضعه المعتاد.",
      },
      {
        id: newId("blk"),
        type: "dialogue",
        character_id: protagonist.id,
        speaker_name: protagonist.name,
        text: "من غيّر هذا؟ ولماذا لا أحد يلاحظ؟",
      },
    ],
  };

  return { project, characters: [protagonist, foil], scene };
}
