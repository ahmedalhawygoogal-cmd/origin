import { t } from "@/lib/i18n";
import { newId } from "./ids";
import type {
  BlockType,
  Character,
  CharacterRole,
  LanguageMode,
  Project,
  Scene,
  StyleLock,
  VoiceCard,
} from "./types";

export interface OnboardingInput {
  genre: string;
  tone: string;
  format: string;
  visualStyle: string;
  hero: string;
  title?: string;
  idea?: string;
}

/** The six answers the writer gives before the AI proposal is generated. */
export interface OnboardingAnswers {
  genre: string;
  tone: string;
  format: string;
  visualStyle: string;
  title: string;
  hero: string;
  idea: string;
}

export interface ProposalCharacter {
  name: string;
  role: CharacterRole;
  bio: string;
  voice_card: VoiceCard;
  appearance_prompt: string;
}

export interface ProposalBlock {
  type: BlockType;
  /** Character name; mapped to an id when the universe is built. */
  speaker?: string;
  text: string;
}

/**
 * What the AI proposes and the writer approves. Everything a project needs is
 * here, so approving the proposal needs no second model call.
 */
export interface OnboardingProposal {
  title: string;
  logline: string;
  summary: string;
  genre: string;
  tone: string;
  format: string;
  visualStyle: string;
  style_lock: StyleLock;
  rules: { key: string; value: string }[];
  characters: ProposalCharacter[];
  scene: { title: string; beat: string; blocks: ProposalBlock[] };
  /** "fallback" means the AI was unavailable and the answers built it. */
  source: "ai" | "fallback";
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

const GENRE_KEYS = ["scifi", "superhero", "fantasy", "thriller"];
const TONE_KEYS = ["dark", "epic", "mysterious", "satirical"];
const FORMAT_KEYS = ["prose", "script", "manga"];
const VISUAL_KEYS = ["manga_bw", "anime_cinematic", "comic_bold", "cyberpunk_neon"];

export function isGenreKey(value: string) {
  return GENRE_KEYS.includes(value);
}
export function isToneKey(value: string) {
  return TONE_KEYS.includes(value);
}
export function isFormatKey(value: string) {
  return FORMAT_KEYS.includes(value);
}
export function isVisualKey(value: string) {
  return VISUAL_KEYS.includes(value);
}

const NAME_POOLS: Record<string, string[]> = {
  scifi: ["سلمى", "نادر", "يونس", "هالة", "مراد", "سناء"],
  superhero: ["نور", "الظل", "رشا", "كمال", "صفا", "برهان"],
  fantasy: ["ليلى", "الساحر", "تيم", "زين", "فريدة", "حارث"],
  thriller: ["خالد", "المجهول", "نجاة", "سيف", "عايدة", "منصور"],
};

function seedOf(text: string): number {
  let seed = 7;
  for (const char of text) seed = (seed * 31 + char.charCodeAt(0)) % 1_000_003;
  return seed;
}

function pick<T>(items: T[], seed: number): T {
  return items[seed % items.length];
}

/** Uses the writer's own hero name when the idea states it ("اسمه سليم"). */
function statedName(text: string): string | null {
  const match = text.match(
    /(?:اسمه|اسمها|يدعى|تدعى|يُدعى)\s+([\u0600-\u06FF]{2,20})/,
  );
  return match ? match[1].replace(/[،.:؛]$/, "") : null;
}

function excerpt(text: string, max: number): string {
  const clean = text.replace(/\s+/g, " ").trim();
  return clean.length > max ? `${clean.slice(0, max).trim()}…` : clean;
}

/**
 * The offline proposal. It never invents generic copy: every field is built from
 * the six answers, and the names/roles rotate with the story idea, so two
 * writers who describe different stories never get the same world.
 */
export function buildFallbackProposal(answers: OnboardingAnswers): OnboardingProposal {
  const genre = isGenreKey(answers.genre) ? answers.genre : "scifi";
  const tone = isToneKey(answers.tone) ? answers.tone : "dark";
  const format = isFormatKey(answers.format) ? answers.format : "script";
  const visualStyle = isVisualKey(answers.visualStyle) ? answers.visualStyle : "anime_cinematic";
  const seed = seedOf(`${answers.idea}|${answers.hero}|${answers.title}|${genre}|${tone}`);
  const pool = NAME_POOLS[genre] ?? NAME_POOLS.scifi;
  const ownName = statedName(answers.idea) ?? statedName(answers.hero);
  const names = [0, 1, 2, 3].map((offset) => pick(pool, seed + offset * 7));
  const uniqueNames = [...new Set(names)].filter((name) => name !== ownName);
  const roster = uniqueNames.slice(0, 2);
  const [heroName, rivalName, thirdName] = [
    ownName ?? roster[0] ?? "البطل",
    roster[0] ?? "الخصم",
    roster[1] ?? "الحليف",
  ];

  const heroSketch = answers.hero.trim() || excerpt(answers.idea, 160);
  const idea = answers.idea.trim();
  const genreText = genreLabel(genre);
  const toneText = toneLabel(tone);
  const visualStyleLock = VISUAL_STYLE[visualStyle] ?? VISUAL_STYLE.anime_cinematic;
  const title = answers.title.trim() || `${heroName} و${genreText}`;

  return {
    title,
    logline: excerpt(heroSketch, 180),
    summary: [
      `${excerpt(idea, 320)}`,
      `تبدأ الحكاية عند ${heroName}، وتنتهي عند لحظة لا يعود فيها شيء كما كان.`,
    ]
      .filter(Boolean)
      .join(" "),
    genre,
    tone,
    format,
    visualStyle,
    style_lock: {
      palette: PALETTES[visualStyle] ?? DEFAULT_PALETTE,
      descriptor: `${visualStyleLock.descriptor} — ${genreText} بنبرة ${toneText}`,
      negative: visualStyleLock.negative,
    },
    rules: [
      {
        key: "قانون العالم",
        value: `لا يحدث شيء في هذا العالم بلا ثمن. الثمن هو ما يجعل ${heroName} لا يعود كما كان.`,
      },
      {
        key: "ما يخفيه الجميع",
        value: `${excerpt(idea, 220) || "هناك جزء من الحكاية لا يعرفه أحد، ومن يعرفه يدفع ليبقى صامتًا."}`,
      },
      {
        key: "حدود القوة",
        value: `كل قدرة أو سلطة في هذا العالم لها حد مكتوب مسبقًا، ويُكشف الحد عادة في أسوأ لحظة. (${toneText})`,
      },
      {
        key: "صراع الشخصيات",
        value: `${heroName} يريد الحقيقة، و${rivalName} يريد الاستقرار. الاثنان على حق، وهذا سبب الصراع.`,
      },
    ],
    characters: [
      {
        name: heroName,
        role: "protagonist",
        bio: excerpt(heroSketch || idea, 240) || "شخص يتقدّم سؤالًا واحدًا في كل مرة، ويؤمن أن التفاصيل الصغيرة لا تكذب.",
        voice_card: TONE_VOICE[tone] ?? TONE_VOICE.dark,
        appearance_prompt: `${heroName}، ${visualStyleLock.appearance}`,
      },
      {
        name: rivalName,
        role: "antagonist",
        bio: `يظن أن ${heroName} سيحرق العالم ليصفّي حسابًا قديمًا، ولا يثق في أي تغيير يأتي من الأسفل.`,
        voice_card: {
          style: "بطيء، محسوب، يجيب على سؤال بسؤال أوضح منه.",
          vocabulary: "النظام، الثمن، الهدوء، المسؤولية.",
          tics: "«الطريق الذي تريده يمر بيّ أولًا.»",
        },
        appearance_prompt: `${rivalName}، ${visualStyleLock.appearance}`,
      },
      {
        name: thirdName,
        role: "ally",
        bio: `يعرف ${heroName} من قبل أن تبدأ الحكاية، ويساعده بشرط واحد: ألا يكذب عليه أبدًا.`,
        voice_card: {
          style: "سريع، ساخر، يقطع نفسه ليصحّح معلومة.",
          vocabulary: "حكاية، طريق، دليل، مخاطرة.",
          tics: "«ده مش اللي حصل، بس قريب.»",
        },
        appearance_prompt: `${thirdName}، ${visualStyleLock.appearance}`,
      },
    ],
    scene: {
      title: "المشهد الأول",
      beat: `${heroName} يجد أول دليل على أن ما ظنه ثابتًا ليس ثابتًا، والقرار الأول يكلّف أكثر مما توقع.`,
      blocks: fallbackBlocks(format, heroName, rivalName, idea),
    },
    source: "fallback",
  };
}

function fallbackBlocks(
  format: string,
  heroName: string,
  rivalName: string,
  idea: string,
): ProposalBlock[] {
  const opening = `لحظة صغيرة تفتح الحكاية: ${excerpt(idea, 140) || "شيء واحد في مكان مألوف يبدو خارج مكانه"}.`;
  if (format === "prose") {
    return [
      { type: "action", text: opening },
      { type: "action", text: `${heroName} يتوقف عند التفصيل الوحيد الذي لا ينطبق على أي تفسير.` },
      { type: "action", text: `السؤال الذي يفتح المشهد: من حرّك هذا، ولماذا لا يبدو أن أحدًا لاحظ؟` },
    ];
  }
  if (format === "manga") {
    return [
      { type: "action", text: opening },
      { type: "dialogue", speaker: heroName, text: "القراءة غلط. لازم أتأكد بنفسي." },
      { type: "dialogue", speaker: rivalName, text: "متلمسش حاجة مش بتاعتك." },
      { type: "action", text: `${heroName} يترك المكان قبل أن يجيبه أحد.` },
    ];
  }
  return [
    { type: "action", text: opening },
    { type: "dialogue", speaker: heroName, text: "إحنا بنبص على الحاجة الغلط." },
    { type: "parenthetical", text: "(بهدوء، وهو يقترب من مصدر الضوء)" },
    { type: "dialogue", speaker: rivalName, text: "لو كملت طريقك ده، هتحتاج حد ينقذك. وأنا مش هكون موجود." },
  ];
}

/** Turns an approved proposal into the exact shape the store already knows. */
export function buildUniverseFromProposal(
  proposal: OnboardingProposal,
  ownerId: string,
  languageMode: LanguageMode = "mixed",
): StarterUniverse {
  const now = new Date().toISOString();
  const projectId = newId("project");

  const project: Project = {
    id: projectId,
    owner_id: ownerId,
    title: proposal.title,
    logline: proposal.logline,
    genre: proposal.genre,
    tone: proposal.tone,
    language_mode: languageMode,
    canon: proposal.rules.map((rule) => ({
      id: newId("fact"),
      key: rule.key,
      value: rule.value,
    })),
    summary: proposal.summary,
    style_lock: proposal.style_lock,
    created_at: now,
    updated_at: now,
  };

  const characters: Character[] = proposal.characters.map((character, index) => ({
    id: newId("char"),
    project_id: projectId,
    name: character.name,
    role: character.role,
    bio: character.bio,
    voice_card: character.voice_card,
    appearance_prompt: character.appearance_prompt,
    sort_order: index,
  }));

  const byName = new Map(characters.map((character) => [character.name.trim(), character]));
  const blocks = proposal.scene.blocks.map((block) => {
    const speaker = block.speaker ? byName.get(block.speaker.trim()) : undefined;
    return {
      id: newId("blk"),
      type: block.type,
      text: block.text,
      ...(block.speaker ? { speaker_name: block.speaker } : {}),
      ...(speaker ? { character_id: speaker.id } : {}),
    };
  });

  const scene: Scene = {
    id: newId("scene"),
    project_id: projectId,
    order_index: 0,
    title: proposal.scene.title || "المشهد الأول",
    beat: proposal.scene.beat,
    status: blocks.length > 0 ? "draft" : "beats",
    summary: "",
    language_hint: languageMode,
    updated_at: now,
    blocks,
  };

  return { project, characters, scene };
}

/**
 * The manual path: the writer keeps their own choices, but no rules, characters
 * or AI scene text are written for them.
 */
export function buildManualUniverse(
  input: OnboardingInput,
  ownerId: string,
  languageMode: LanguageMode = "mixed",
): StarterUniverse {
  const now = new Date().toISOString();
  const projectId = newId("project");
  const genre = genreLabel(input.genre);
  const visual = VISUAL_STYLE[input.visualStyle] ?? VISUAL_STYLE.anime_cinematic;
  const heroSketch = input.hero.trim();
  const title = input.title?.trim() || `${genre}: البداية`;

  const project: Project = {
    id: projectId,
    owner_id: ownerId,
    title,
    logline: heroSketch,
    genre: input.genre,
    tone: input.tone,
    language_mode: languageMode,
    canon: [],
    summary: "",
    style_lock: {
      palette: PALETTES[input.visualStyle] ?? DEFAULT_PALETTE,
      descriptor: visual.descriptor,
      negative: visual.negative,
    },
    created_at: now,
    updated_at: now,
  };

  const scene: Scene = {
    id: newId("scene"),
    project_id: projectId,
    order_index: 0,
    title: "المشهد الأول",
    beat: excerpt(heroSketch || input.idea?.trim() || "", 240),
    status: "beats",
    summary: "",
    language_hint: languageMode,
    updated_at: now,
    blocks: [],
  };

  return { project, characters: [], scene };
}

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
