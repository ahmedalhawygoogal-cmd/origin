import { cairoDayKey } from "@/lib/format";
import type {
  CanonProposal,
  Character,
  Project,
  RoleplaySession,
  Scene,
  SceneImage,
  SceneProposal,
  Profile,
} from "./types";

export interface MockDatabase {
  version: 1;
  profile: Profile;
  projects: Project[];
  characters: Character[];
  scenes: Scene[];
  canonProposals: CanonProposal[];
  sceneProposals: SceneProposal[];
  roleplaySessions: RoleplaySession[];
  images: SceneImage[];
  quota: { day: string; text: number; image: number };
  /** Development switch: makes the mock AI fail so fallback states are testable. */
  simulateFailure: boolean;
}

export const DEMO_PROJECT_ID = "project-red-horizon";
export const STORAGE_KEY = "origin.mock.v1";

/** Reads the persisted studio, falling back to the seeded demo. */
export function loadDatabase(): MockDatabase {
  if (typeof window === "undefined") return seedDatabase();
  try {
    const raw = window.localStorage.getItem(STORAGE_KEY);
    if (!raw) return seedDatabase();
    const parsed = JSON.parse(raw) as MockDatabase;
    if (
      !parsed ||
      parsed.version !== 1 ||
      !parsed.profile ||
      typeof parsed.profile !== "object" ||
      !Array.isArray(parsed.projects) ||
      !Array.isArray(parsed.characters) ||
      !Array.isArray(parsed.scenes) ||
      !Array.isArray(parsed.images)
    ) {
      return seedDatabase();
    }
    return parsed;
  } catch {
    return seedDatabase();
  }
}

/**
 * A clock-free placeholder used as the provider's initial state. It exists so
 * the client tree can be prerendered without reading the current time
 * (Cache Components rejects that); real data is loaded on mount.
 */
export function emptyDatabase(): MockDatabase {
  return {
    version: 1,
    profile: {
      id: "user-demo",
      display_name: "",
      bio: "",
      email: "",
      locale: "ar",
    },
    projects: [],
    characters: [],
    scenes: [],
    canonProposals: [],
    sceneProposals: [],
    roleplaySessions: [],
    images: [],
    quota: { day: "", text: 0, image: 0 },
    simulateFailure: false,
  };
}

/**
 * The seeded studio. Deliberately covers every screen and edge case:
 * mixed-language dialogue, a beats-only scene, a pending canon proposal,
 * a pending text proposal, a locked scene, a scene with an image, a scene
 * without one, and a partly-used image quota.
 */
export function seedDatabase(): MockDatabase {
  const now = Date.now();
  const ago = (minutes: number) =>
    new Date(now - minutes * 60_000).toISOString();

  const project: Project = {
    id: DEMO_PROJECT_ID,
    owner_id: "user-demo",
    title: "أفق أحمر",
    logline:
      "مهندسة رادارات تكتشف أن مدينتها ليست مدينة، بل محطة مسجونة في مدار لا يعود.",
    genre: "sci-fi",
    tone: "dark",
    language_mode: "mixed",
    canon: [
      {
        id: "fact-1",
        key: "المدينة",
        value: "«نيو-بورسعيد» محطة مدارية بحجم مدينة، بُنيت قبل 140 عامًا ولا يعرف سكانها ذلك.",
      },
      {
        id: "fact-2",
        key: "قانون المدار",
        value: "لا يمكن مغادرة المحطة إلا بتصريح من المجلس، والتصاريح لا تُمنح.",
      },
      {
        id: "fact-3",
        key: "الرادار",
        value: "شبكة الرادار ليست للملاحة، بل لقياس انحراف المدار. الانحراف يزداد كل عام.",
      },
      {
        id: "fact-4",
        key: "الذاكرة",
        value: "كل ساكن يخضع لمسح ذاكرة كل عشر سنوات، ويُسمّى ذلك «التحديث الموسمي».",
      },
      {
        id: "fact-5",
        key: "اليونس",
        value: "يونس هو الشخص الوحيد الذي يحتفظ بأرشيف ورقي خارج الشبكة.",
      },
    ],
    summary:
      "سلمى، مهندسة رادار، تكتشف نمطًا ثابتًا في الضجيج. كلما اقتربت من الحقيقة، اقترب موعد «التحديث الموسمي». مع يونس والدكتورة هالة، تحاول إثبات أن المحطة تسقط قبل أن تنسى هي نفسها لماذا تبحث.",
    style_lock: {
      palette: ["#0b1220", "#e2574c", "#f0c27b", "#2a3a52"],
      descriptor:
        "نيون باهت، غبار معدني، إضاءة قمر صناعي من الأعلى، تشبع منخفض، عدسة عريضة 35mm",
      negative: "ألوان كرتونية، نصوص على الصورة، شعارات، وجوه مبتسمة",
    },
    created_at: ago(60 * 24 * 12),
    updated_at: ago(35),
  };

  const characters: Character[] = [
    {
      id: "char-salma",
      project_id: project.id,
      name: "سلمى عبد الرحمن",
      role: "protagonist",
      bio: "مهندسة رادار في الطابق 41. تثق بالأرقام أكثر من الناس، وتشكّ في كل سلطة تطلب منها ألا تسأل.",
      voice_card: {
        style: "جمل قصيرة، هادئة، تنتهي غالبًا بسؤال غير مطروح للآخرين.",
        vocabulary: "مصطلحات تقنية: تردد، طور، انحراف، إشارة.",
        tics: "«هذا لا يطابق البيانات.»",
      },
      appearance_prompt:
        "امرأة في الثلاثين، معطف تقني رمادي، شيب مبكر عند الصدغ، أثر ضوء شاشة أزرق على وجهها",
      sort_order: 0,
    },
    {
      id: "char-nader",
      project_id: project.id,
      name: "القائد نادر",
      role: "antagonist",
      bio: "يدير المجلس ويؤمن أن الاستقرار أهم من الحقيقة. يتحدث بصيغة «نحن» دائمًا.",
      voice_card: {
        style: "رسمي، بطيء، يترك صمتًا قبل الجملة الحاسمة.",
        vocabulary: "مصلحة الجميع، النظام، الهدوء، المسؤولية.",
        tics: "«نحن لا نحمي أسرارًا، نحن نحمي أنفسنا من الخوف.»",
      },
      appearance_prompt:
        "رجل في الخمسين، زي رسمي رمادي داكن بياقة عالية، وجهه نصفه في الظل",
      sort_order: 1,
    },
    {
      id: "char-younes",
      project_id: project.id,
      name: "يونس",
      role: "ally",
      bio: "فني صيانة وأرشيفي سري. يخلط الإنجليزية بالعربية حين يتوتر، ويخفي ذلك بمزحة.",
      voice_card: {
        style: "سريع، ساخر، يقاطع نفسه.",
        vocabulary: "لغة الشارع + مصطلحات إنجليزية: backup, offline, ghost signal.",
        tics: "«Trust me, لو كان عندي حل أسوأ كنت قلته.»",
      },
      appearance_prompt:
        "شاب نحيل، نظارة سميكة، سترة عمل مليئة بالبطاقات، ضوء أحمر خافت",
      sort_order: 2,
    },
    {
      id: "char-hala",
      project_id: project.id,
      name: "الدكتورة هالة",
      role: "mentor",
      bio: "عالمة نفس المحطة. تعرف عن «التحديث الموسمي» أكثر مما تعترف.",
      voice_card: {
        style: "تتحدث بجمل تامة، وتحوّل الأسئلة إلى أسئلة أخرى.",
        vocabulary: "ذاكرة، هوية، تكيّف، خوف.",
        tics: "«ماذا تتذكرين أنك نسيتِ؟»",
      },
      appearance_prompt:
        "امرأة ستينية، شعر أبيض مربوط، معطف طبي رمادي، خلفية أرشيف ورقي",
      sort_order: 3,
    },
    {
      id: "char-mariam",
      project_id: project.id,
      name: "مريم",
      role: "ally",
      bio: "أخت سلمى الصغرى، تعمل في الحضانة، وترفض تصديق أي شيء يهدم يومها العادي.",
      voice_card: {
        style: "دافئة، مباشرة، تستخدم الأمثال.",
        vocabulary: "بيت، أطفال، صبر، بكرة.",
        tics: "«اللي يخاف من الظل ما يوصلش للباب.»",
      },
      appearance_prompt:
        "شابة في العشرين، حجاب خفيف، ضوء نهار صناعي، خلفية ممر سكني",
      sort_order: 4,
    },
    {
      id: "char-saber",
      project_id: project.id,
      name: "العمّ صابر",
      role: "other",
      bio: "بائع شاي في الطابق صفر. يعرف كل شيء لأن لا أحد ينتبه إليه.",
      voice_card: {
        style: "حكيم بلا ادعاء، يتكلم وهو يصب الشاي.",
        vocabulary: "شاي، حكاية، ناس، وقت.",
        tics: "«الحقيقة زي الشاي، لو استعجلتها تحرقك.»",
      },
      appearance_prompt:
        "رجل سبعيني، طاقية صوف، عربة شاي معدنية، بخار يغطي وجهه",
      sort_order: 5,
    },
  ];

  const scenes: Scene[] = [
    {
      id: "scene-01",
      project_id: project.id,
      order_index: 0,
      title: "التردد الغريب",
      beat: "سلمى تكتشف نمطًا ثابتًا في ضجيج الرادار وسط تجاهل القيادة.",
      status: "script",
      summary: "سلمى تعرض قراءة الرادار على القائد نادر، ويونس يلمّح إلى أن المدينة قفص.",
      language_hint: "mixed",
      updated_at: ago(35),
      blocks: [
        {
          id: "blk-01-a",
          type: "action",
          text: "داخل غرفة الرادار، تبدو الشاشات وكأنها تتنفس. سلمى تعيد تشغيل التحليل للمرة الثالثة.",
        },
        {
          id: "blk-01-b",
          type: "dialogue",
          character_id: "char-nader",
          speaker_name: "القائد نادر",
          text: "الفريق كله ينتظر تقريرك يا سلمى. قولي لي إنها قراءة خاطئة.",
        },
        {
          id: "blk-01-c",
          type: "dialogue",
          character_id: "char-salma",
          speaker_name: "سلمى",
          text: "القراءة صحيحة. التردد لا يتحرك يا قائد. It's not noise — it's a pattern.",
        },
        {
          id: "blk-01-d",
          type: "parenthetical",
          character_id: "char-salma",
          speaker_name: "سلمى",
          text: "(بهدوء، وهي تدير الشاشة نحوه)",
        },
        {
          id: "blk-01-e",
          type: "action",
          text: "على الشاشة، موجة واحدة ثابتة، وتحتـها كلمة بالإنجليزية: DRIFT.",
        },
        {
          id: "blk-01-f",
          type: "dialogue",
          character_id: "char-younes",
          speaker_name: "يونس",
          text: "لو كانت محطة، ما كانتش في مدار. كانت في قفص.",
        },
      ],
    },
    {
      id: "scene-02",
      project_id: project.id,
      order_index: 1,
      title: "قاعة التحكم",
      beat: "نادر يعقد اجتماعًا لتهدئة الفريق، وسلمى تكتشف أن بياناتها حُذفت.",
      status: "draft",
      summary: "",
      language_hint: "ar",
      updated_at: ago(120),
      blocks: [
        {
          id: "blk-02-a",
          type: "action",
          text: "قاعة التحكم مكتظة. كل الكراسي تتجه نحو شاشة واحدة كبيرة.",
        },
        {
          id: "blk-02-b",
          type: "dialogue",
          character_id: "char-nader",
          speaker_name: "القائد نادر",
          text: "نحن لا نحمي أسرارًا. نحن نحمي أنفسنا من الخوف.",
        },
      ],
    },
    {
      id: "scene-03",
      project_id: project.id,
      order_index: 2,
      title: "الممر رقم 7",
      beat: "سلمى ويونس يعبران ممر الصيانة الممنوع للوصول إلى الأرشيف الورقي.",
      status: "beats",
      summary: "",
      language_hint: "ar",
      updated_at: ago(60 * 20),
      blocks: [],
    },
    {
      id: "scene-04",
      project_id: project.id,
      order_index: 3,
      title: "ما تحت الأرض",
      beat: "يصلان إلى الأرشيف، ويجدان خريطة تُظهر المحطة وهي تسقط منذ عشرين عامًا.",
      status: "script",
      summary:
        "سلمى ويونس يجدان خريطة مدار قديمة تُثبت أن الانحراف بدأ قبل ميلادها.",
      language_hint: "ar",
      updated_at: ago(60 * 30),
      blocks: [
        {
          id: "blk-04-a",
          type: "action",
          text: "غرفة الأرشيف أصغر من أن تكون سرًا. رفوف معدنية، صناديق ورقية، ورائحة عفن.",
        },
        {
          id: "blk-04-b",
          type: "dialogue",
          character_id: "char-younes",
          speaker_name: "يونس",
          text: "كل السجلات الرقمية بتقول إن المدار ثابت. الورق بيقول حاجة تانية خالص.",
        },
        {
          id: "blk-04-c",
          type: "action",
          text: "سلمى تفتح الخريطة. الخط الأحمر ينحرف ببطء، ثم يخرج عن الإطار.",
        },
      ],
    },
    {
      id: "scene-05",
      project_id: project.id,
      order_index: 4,
      title: "العودة",
      beat: "سلمى تقرر أن تنشر الحقيقة عبر شبكة الرادار نفسها.",
      status: "locked",
      summary: "قرار نهائي: استخدام الرادار لبثّ الخريطة لكل ساكن.",
      language_hint: "ar",
      updated_at: ago(60 * 40),
      blocks: [
        {
          id: "blk-05-a",
          type: "action",
          text: "قبل الفجر، غرفة الرادار فارغة إلا من سلمى.",
        },
        {
          id: "blk-05-b",
          type: "dialogue",
          character_id: "char-salma",
          speaker_name: "سلمى",
          text: "لو كانت هذه آخر مرة أتذكر فيها، أريدها أن تكون مرة أقول فيها الحقيقة.",
        },
      ],
    },
  ];

  const canonProposals: CanonProposal[] = [
    {
      id: "canon-prop-1",
      project_id: project.id,
      scene_id: "scene-04",
      created_at: ago(90),
      status: "pending",
      items: [
        {
          op: "modify",
          key: "الرادار",
          value:
            "شبكة الرادار ليست للملاحة، بل لقياس انحراف المدار. الخريطة الورقية تُظهر أن الانحراف بدأ قبل 20 عامًا، أي قبل أن تُخفيه القيادة.",
          reason:
            "المشهد يكشف أن الانحراف قديم، والحقيقة الحالية في الكتاب لا تذكر التاريخ.",
        },
        {
          op: "add",
          key: "الأرشيف الورقي",
          value:
            "أرشيف تحت الأرض يحتفظ بنسخ ورقية من خرائط المدار، خارج الشبكة، ويديره يونس.",
          reason: "المشهد يعتمد على مكان جديد يجب أن يصبح قانونًا في العالم.",
        },
      ],
    },
  ];

  const sceneProposals: SceneProposal[] = [
    {
      id: "edit-prop-1",
      project_id: project.id,
      scene_id: "scene-02",
      block_id: "blk-02-b",
      status: "pending",
      created_at: ago(50),
      proposed_text:
        "نحن لا نحمي أسرارًا. نحن نحمي أنفسنا من الخوف. والفرق بين الاثنين هو كل ما لدينا.",
    },
  ];

  const roleplaySessions: RoleplaySession[] = [
    {
      id: "rp-1",
      project_id: project.id,
      scene_id: "scene-01",
      created_at: ago(200),
      transcript: [
        {
          id: "turn-1",
          role: "user",
          text: "سلمى تترك الشاشة وتقترب من نادر خطوة واحدة فقط.",
          created_at: ago(199),
        },
        {
          id: "turn-2",
          role: "referee",
          text: "نادر لا يتراجع، لكن يده تبحث عن حافة الطاولة. خلفه، الشاشة الكبيرة تعرض نفس الموجة الثابتة.",
          created_at: ago(198),
        },
        {
          id: "turn-3",
          role: "character",
          character_id: "char-nader",
          speaker_name: "القائد نادر",
          text: "اخفضي صوت التحليل يا سلمى. الناس تسمع.",
          created_at: ago(197),
        },
        {
          id: "turn-4",
          role: "user",
          text: "«الناس تستحق تسمع» — سلمى ترفع الصوت عمدًا وتفتح قناة الاتصال الداخلي.",
          created_at: ago(196),
        },
      ],
    },
  ];

  const images: SceneImage[] = [
    {
      id: "img-1",
      project_id: project.id,
      scene_id: "scene-01",
      prompt:
        "امرأة في الثلاثين، معطف تقني رمادي، شيب مبكر عند الصدغ، تقف أمام جدار من شاشات رادار، موجة واحدة ثابتة على الشاشة، نيون باهت، غبار معدني، إضاءة قمر صناعي من الأعلى، تشبع منخفض، عدسة عريضة 35mm — لوحة: #0b1220 #e2574c #f0c27b #2a3a52",
      provider: "mock-cinematic",
      storage_path: null,
      url: null,
      style_lock_snapshot: project.style_lock,
      is_active: true,
      is_fallback: false,
      created_at: ago(180),
    },
  ];

  return {
    version: 1,
    profile: {
      id: "user-demo",
      display_name: "أحمد",
      bio: "كاتب خيال علمي عربي. أكتب عن مدن تُخفي نفسها، وأرسم مشاهدها قبل أن أكتبها.",
      email: "demo@origin.studio",
      locale: "ar",
    },
    projects: [project],
    characters,
    scenes,
    canonProposals,
    sceneProposals,
    roleplaySessions,
    images,
    quota: { day: cairoDayKey(), text: 12, image: 2 },
    simulateFailure: false,
  };
}
