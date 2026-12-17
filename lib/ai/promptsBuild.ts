import type {
  Block,
  CanonProposalItem,
  Character,
  Project,
  Scene,
} from "@/lib/data/types";
import type { AiLanguage, AiLength, RoleplayStyle } from "@/lib/settings";
import type { AiMessage } from "./types";
import type { RoleplayIntent } from "./roleplayIntent";
import { SPARK_TYPE_GUIDE, type SparkStoryType } from "./sparkType";
import { buildMangaImagePrompt } from "./prompts/image";
import {
  CRAFT_RULES,
  HARD_RULES,
  ROLE_LABEL,
  WRITER_IDENTITY,
  continuationAnchor,
  formatTranscript,
  formatVoiceCard,
  numberedScript,
  presentSpeakers,
  registerRule,
} from "./prompts/craft";

/**
 * Prompt composition lives on the server, next to the keys. The browser sends
 * ids and a task; it never sends the World Bible, the style lock or the
 * transcript, so a user cannot rewrite the rules of the assistant by editing a
 * request body.
 */

/** The model marks optional canon updates with this line; the server strips it. */
export const CANON_MARKER = "<<<CANON>>>";

function canonBlock(project: Project): string {
  if (project.canon.length === 0) return "لا توجد حقائق مقررة بعد.";
  return project.canon
    .map((fact) => `- ${fact.key}: ${fact.value}`)
    .join("\n");
}

/**
 * Present characters first and marked, because a model that sees ten voice
 * cards treats them as equal background and writes one vague voice for all.
 */
function characterBlock(characters: Character[], scene: Scene): string {
  if (characters.length === 0) return "لا توجد شخصيات معرّفة.";
  const present = presentSpeakers(scene);
  const isPresent = (character: Character) => present.includes(character.name.trim());
  const ordered = [...characters].sort(
    (a, b) => Number(isPresent(b)) - Number(isPresent(a)) || a.sort_order - b.sort_order,
  );

  return [
    "من يتكلم في هذا المشهد الآن: " +
      (present.length > 0 ? present.join("، ") : "لم يكتب الكاتب حوارًا بعد."),
    "",
    ...ordered.map((character) => formatVoiceCard(character, isPresent(character))),
    "",
    "لا تجعل شخصيتين تتكلمان بالأسلوب نفسه. لو بدّلت الأسماء، يجب أن يختلف المعجم وطول الجملة ومستوى التهذيب.",
  ]
    .join("\n\n")
    .replace(/\n{3,}/g, "\n\n");
}

function sceneBlock(scene: Scene): string {
  return [
    `العنوان: ${scene.title || "(بلا عنوان)"}`,
    `الفكرة (beat): ${scene.beat || "(فارغة)"}`,
    scene.summary ? `الملخص المعتمد: ${scene.summary}` : "",
    `الحالة: ${scene.status}`,
    "",
    "## النص الحالي بالترتيب",
    numberedScript(scene),
    "",
    "## نقطة الاستمرار",
    continuationAnchor(scene),
  ]
    .filter(Boolean)
    .join("\n");
}

function worldBlock(project: Project, scene: Scene | null): string {
  return [
    `المشروع: ${project.title}`,
    project.logline ? `اللوغلاين: ${project.logline}` : "",
    project.summary ? `ملخص العالم: ${project.summary}` : "",
    `النوع: ${project.genre} · النبرة: ${project.tone}`,
    registerRule(project, scene),
  ]
    .filter(Boolean)
    .join("\n");
}

const SYSTEM_PREAMBLE = [WRITER_IDENTITY, "", HARD_RULES, "", CRAFT_RULES].join("\n");

function languageRule(aiLanguage: AiLanguage = "fusha"): string {
  if (aiLanguage === "english") {
    return "لغة الإخراج الإلزامية: اكتب السرد والحوار والتوجيهات باللغة الإنجليزية الطبيعية والواضحة فقط (مع الإبقاء على أسماء الشخصيات كما هي).";
  }
  if (aiLanguage === "simple") {
    return "لغة الإخراج الإلزامية: اكتب بعربية بسيطة وواضحة ومباشرة قريبة من القارئ دون تكلّف لغوي أو تعقيد.";
  }
  return "لغة الإخراج الإلزامية: اكتب بالعربية الفصحى السليمة المعاصرة.";
}

function lengthRule(aiLength: AiLength = "balanced", task: "block" | "scene"): string {
  if (task === "block") {
    if (aiLength === "short") return "طول الإخراج المطلوب: مختصر جدًا ومركز (جملة واحدة قصيرة وحادة).";
    if (aiLength === "detailed") return "طول الإخراج المطلوب: مفصل نسبيًا ضمن حدود الكتلة (سطران إلى ثلاثة أسطر غنية بالتفصيل البصري).";
    return "طول الإخراج المطلوب: متوازن ومباشر.";
  }
  if (aiLength === "short") return "طول الإكمال المطلوب: مختصر ومكثف (من 3 إلى 5 كتل قصيرة فقط).";
  if (aiLength === "detailed") return "طول الإكمال المطلوب: مفصل وغني بالأحداث والحوار (من 10 إلى 15 كتلة مترابطة).";
  return "طول الإكمال المطلوب: متوازن (من 6 إلى 10 كتل متدرجة).";
}

function roleplayStyleRule(roleplayStyle: RoleplayStyle = "cinematic"): string {
  if (roleplayStyle === "descriptive") {
    return "أسلوب لعب الأدوار المطلوب: وصفي هادئ — تمهّل في تصوير المكان والإضاءة والنبرة النفسية والحالة الجوّية بوضوح وأناقة.";
  }
  return "أسلوب لعب الأدوار المطلوب: سينمائي مكثف — إيقاع سريع، تركيز على الفعل المرئي والصوت واللقطات المتلاحقة والتوتر الدرامي.";
}

/**
 * The length the settings ask for is a ceiling, never a target.
 *
 * A greeting is a greeting: the answer stays in character inside the scene,
 * one to three natural sentences, whatever «مفصل» asks for. Only a real move
 * in the scene lets the writer's length and style pick the size of the beat.
 */
function roleplayReplyRule(
  intent: RoleplayIntent = "complex",
  aiLength: AiLength = "balanced",
): string {
  if (intent === "simple") {
    return [
      "طول الرد: آخر سطر من الكاتب تحية أو جملة قصيرة، وليس نقلة في المشهد.",
      "ردّ داخل الشخصية بجملة إلى ثلاث جمل طبيعية فقط، بلا وصف طويل وبلا سرد جديد وبلا مشهد جديد.",
      "سقف الطول: إعداد الطول عند الكاتب لا يرفع هذا السقف في تحية قصيرة.",
    ].join("\n");
  }
  if (aiLength === "short") {
    return "سقف الطول: جملتان قصيرتان ومباشرتان، ولا تزد عنهما.";
  }
  if (aiLength === "detailed") {
    return "سقف الطول: من 4 إلى 6 جمل مترابطة غنية بالتفاصيل، ولا تزد عنها.";
  }
  return "سقف الطول: من جملتين إلى أربع جمل قصيرة، ولا تزد عنها.";
}

export interface TextPromptInput {
  task: "block" | "scene";
  project: Project;
  characters: Character[];
  scene: Scene;
  block?: Block;
  withCanon?: boolean;
  instruction?: string;
  aiLength?: AiLength;
  aiLanguage?: AiLanguage;
}

export function buildTextPrompt(input: TextPromptInput): {
  system: string;
  messages: AiMessage[];
} {
  const { project, characters, scene, block } = input;

  const system = [
    SYSTEM_PREAMBLE,
    "",
    "## العالم",
    worldBlock(project, scene),
    "",
    "## الكتاب المقدس (حقائق مقررة، لا تُنقض)",
    canonBlock(project),
    "",
    "## الشخصيات وبطاقات الصوت",
    characterBlock(characters, scene),
    "",
    "## المشهد",
    sceneBlock(scene),
    "",
    "## تفضيلات الكاتب",
    languageRule(input.aiLanguage),
    lengthRule(input.aiLength, input.task),
  ]
    .filter(Boolean)
    .join("\n");

  const taskInstruction =
    input.task === "block" && block
      ? blockInstructions(scene, block)
      : sceneInstructions();

  const content = [
    ...taskInstruction,
    languageRule(input.aiLanguage),
    lengthRule(input.aiLength, input.task),
    input.instruction ? `توجيه الكاتب: ${input.instruction}` : "",
    input.withCanon ? canonProtocol(project, scene) : "",
  ]
    .filter(Boolean)
    .join("\n");

  return { system, messages: [{ role: "user", content }] };
}

/** One block, rewritten inside its own seam: after the previous line, before the next. */
function blockInstructions(scene: Scene, block: Block): string[] {
  const index = scene.blocks.findIndex((item) => item.id === block.id);
  const before = index > 0 ? scene.blocks[index - 1] : undefined;
  const after = index >= 0 ? scene.blocks[index + 1] : undefined;

  const kind: Record<Block["type"], string> = {
    action: "حركة (action): فعل مرئي في المكان، حاضر، بلا تفسير داخلي.",
    dialogue: "حوار (dialogue): ما يقوله المتحدث فقط، بلا وصف حالة وبلا اسمه في البداية.",
    parenthetical:
      "توجيه أداء (parenthetical): بين قوسين، قصير جدًا، أداء أو نية واحدة يمكن للممثل أن يفعلها.",
    transition: "انتقال (transition): قصير، بلا زخرفة.",
  };

  const lengthHint =
    block.type === "action"
      ? "اكتب سطرًا إلى سطرين، ولا تزد عن ضعف طول الكتلة الحالية."
      : block.type === "dialogue"
        ? "اكتب سطرًا واحدًا، ولا تزد عن ضعف طول الكتلة الحالية."
        : "اكتب سطرًا واحدًا قصيرًا فقط.";

  return [
    `أعد كتابة الكتلة رقم ${index + 1} فقط، بجودة أعلى، بنفس نوعها (${block.type}).`,
    kind[block.type],
    `طول الكتلة الحالية ${block.text.trim().length} حرفًا. ${lengthHint}`,
    "",
    "السياق الحرفي:",
    before ? `- ما قبلها (لا تعده): ${before.speaker_name ? `${before.speaker_name}: ` : ""}${before.text}` : "- هذه أول كتلة في المشهد.",
    `- الكتلة المطلوبة الآن: ${block.speaker_name ? `${block.speaker_name}: ` : ""}${block.text}`,
    after ? `- ما بعدها (لا تعده، لكن اترك له مكانًا): ${after.speaker_name ? `${after.speaker_name}: ` : ""}${after.text}` : "- هذه آخر كتلة في المشهد حتى الآن.",
    "",
    "شروط:",
    "- ابدأ من حيث انتهت الكتلة السابقة، واترك الكتلة التالية قابلة للالتصاق بها.",
    "- لا تعيد كتابة ما قبلها أو ما بعدها، ولا تلخص المشهد.",
    block.type === "dialogue" && block.speaker_name
      ? `- تكلّم بصوت ${block.speaker_name} فقط، من بطاقة صوته، ولا تنسب له ما لا يقوله.`
      : "- لا تُدخل حوارًا جديدًا داخل كتلة غير حوارية.",
    "- لا أسماء شخصيات في بداية الحوار، ولا علامات اقتباس خارجية، ولا شرح لما تفعله.",
    "- جملة واحدة تصلح للوحة مانجا: صورة أو صوت يمكن رسمه.",
    "أخرج النص الجديد فقط، بلا عنوان ولا ترقيم.",
  ];
}

/** Continue the scene: new blocks after the last written line. */
function sceneInstructions(): string[] {
  return [
    "أكمل المشهد من آخر سطر مكتوب. اكتب اللوحات التالية فقط، من 6 إلى 12 كتلة.",
    "شروط:",
    "- لا تعد كتابة أي كتلة موجودة، ولا تلخص ما جرى، ولا تبدأ بـ«توقف» أو «صمت» كحل جاهز.",
    "- ارفع الضغط خطوة واحدة: معلومة جديدة، أو خيانة صغيرة، أو تهديد يفهمه القارئ قبل الشخصية.",
    "- حرّك من هم في المكان، ولا تدخل شخصية جديدة بلا سبب من الكتاب المقدس.",
    "- اخلط الحركة والحوار: لا تكتب صفحة وصف ثم صفحة كلام.",
    "- كل حوار من بطاقة صوت صاحبه، وأقل مما يعرفه، وبلا شرح للمشاعر.",
    "- أنهِ على جملة تفتح الباب، لا على خلاصة.",
    "اكتب الكتل بصيغة السيناريو المتتابعة فقط: لكل كتلة سطر واحد، والحوار يبدأ باسم المتحدث ثم نقطتين.",
    'مثال الشكل: «سلمى: التردد ما زال مكانه.» ثم سطر حركة، ثم حوار. لا تكتب [action] أو [dialogue].',
  ];
}

function canonProtocol(project: Project, scene: Scene): string {
  const known = project.canon.map((fact) => fact.key).join("، ") || "لا شيء";
  return [
    "",
    "بعد النص، إن ظهرت معلومة جديدة عن العالم تستحق التثبيت، أضف سطرًا مستقلًا:",
    CANON_MARKER,
    'ثم مصفوفة JSON فقط بالشكل: [{"op":"add|modify|remove","key":"...","value":"...","reason":"..."}]',
    `المفاتيح الموجودة حاليًا: ${known}.`,
    `استخدم ${scene.title || "هذا المشهد"} كمرجع داخل reason.`,
    "لا تكرر أي معلومة موجودة أصلًا في الكتاب المقدس. إن لم توجد معلومة جديدة، لا تكتب السطر ولا المصفوفة.",
    "المصفوفة وحدها بعد العلامة: بلا نص، بلا شرح، بلا أسطر إضافية.",
  ].join("\n");
}

export interface SparkPromptInput {
  /** Genre code only. The spark never reads the writer's world. */
  genre: string;
  /** Tone code only. */
  tone: string;
  /** A creative angle chosen per call, so two calls never share a groove. */
  angle?: string;
  /** The card's chip: the shape of the story this spark invents. */
  storyType?: SparkStoryType | null;
  /** Output language; full Arabic (fusha) when nothing is passed. */
  aiLanguage?: AiLanguage;
}

/** Strict language rule for the spark fields. */
function sparkLanguageRule(aiLanguage: AiLanguage = "fusha"): string {
  if (aiLanguage === "english") {
    return "قاعدة اللغة الإلزامية: اكتب worldName و heroName و hook بالإنجليزية الطبيعية الواضحة فقط، دون أي كلمة عربية.";
  }
  const register = aiLanguage === "simple" ? "العربية البسيطة الواضحة والمباشرة" : "العربية الفصحى السليمة المعاصرة";
  return `قاعدة اللغة الإلزامية: اكتب worldName و heroName و hook بـ${register} فقط، بنسبة 100% عربية. يُمنع منعًا تامًا خلط أي كلمة إنجليزية أو حروف لاتينية داخل النص (مثل silhouette أو shadow).`;
}

/**
 * One creative spark a day: a brand-new world, a brand-new hero (or axis) and
 * a full story premise written as one smooth paragraph.
 *
 * The prompt carries the genre and the tone and nothing else. No project title,
 * no character names, no world rules, no summary, no writer memory. A model
 * that reads the writer's story returns that story with new words; this prompt
 * removes the story, so every spark is an original idea.
 */
export function buildSparkPrompt(input: SparkPromptInput): {
  system: string;
  messages: AiMessage[];
} {
  const system = [
    "أنت كاتب أفكار مانجا عربي سريع ودقيق. تبتكر عالمًا جديدًا من الصفر كل مرة.",
    "قاعدة الشكل: كائن JSON صحيح فقط. لا نص قبله ولا بعده، ولا شرح، ولا أسوار ```.",
    "أنت لا تعرف أي قصة كتبها المستخدم، ولا تريد أن تعرفها. فكرتك أصلية ومستقلة تمامًا.",
    sparkLanguageRule(input.aiLanguage),
    "اكتب بجمل واضحة ومعنى مباشر، بلا مجاز شعري غريب.",
    "",
    "## المفاتيح",
    'worldName: اسم عالم جديد من كلمتين إلى أربع كلمات. اخترع الكلمة، لا تستخدم اسمًا شائعًا.',
    input.storyType === "world_conflict"
      ? "heroName: اسم المحور: فصيل أو مدينة أو مكان جديد من كلمة إلى ثلاث كلمات. ليس شخصًا واحدًا."
      : "heroName: اسم بطل جديد من كلمة إلى ثلاث كلمات، عربي وطبيعي.",
    'hook: فقرة واحدة متصلة من 3 إلى 4 جمل كاملة ومترابطة، بين 260 و420 حرفًا ولا تتجاوز 450 حرفًا. لا أسطر جديدة ولا نقاط ولا قوائم، بل نص واحد سلس.',
    "محتوى hook بالترتيب: (1) العالم أو المكان الفريد ونوعه وقاعدته المميزة ودور البطل/المحور فيه، (2) الحدث البادئ الملموس أو الاكتشاف الكبير الذي يقلب وضعه، (3) الصراع المركزي والرهان المحدد: ماذا يخسر البطل/المحور إن فشل.",
    "قاعدة التماسك: كل جملة نتيجة منطقية للتي قبلها، والجمل معًا تسرد مقدمة قصة حقيقية كاملة، لا لحظة يومية صغيرة ولا مشهدًا خاطفًا.",
    "قاعدة الاكتمال: اكتب كل جملة حتى نهايتها، ولا تقطع كلمة أو جملة في المنتصف.",
  ].join("\n");

  const content = [
    "اكتب «شرارة اليوم»: مقدمة قصة كاملة في ثلاثة حقول فقط.",
    `إطار الأجواء: نوع ${input.genre} · نبرة ${input.tone}.`,
    input.angle
      ? `استخدم هذه الزاوية للفكرة: ${input.angle}`
      : "اختر زاوية واحدة: ثمن دُفع في الخفاء، أو حليف تنكشف نواياه، أو قاعدة تعمل بشكل لم يتوقعه أحد.",
    "شروط:",
    "- لا تذكر أي عالم أو شخصية أو قانون أو قصة موجودة. لا تعرف عنها شيئًا، ولا تخمّن.",
    "- الفكرة جديدة كليًا: عالم لم يظهر في القصة، وبطل آخر، وحدث مستقل.",
    "- hook فقرة واحدة متصلة من 3 إلى 4 جمل مترابطة، بين 260 و420 حرفًا والحد الأقصى 450، بلا أسطر جديدة ولا نقاط.",
    "- الفكرة مقدمة قصة كاملة لا لحظة يومية صغيرة: (1) العالم والإعداد الفريد ودور البطل/المحور، (2) الحدث البادئ أو الاكتشاف الملموس الذي يقلب الوضع، (3) الصراع المركزي والرهان المحدد وثمنه.",
    "- قبل الكتابة، تحقق من ثلاث نقاط: هل عرفنا العالم ودور البطل؟ هل وقع حدث بادئ ملموس؟ هل اتضح الصراع والرهان؟ لو غاب أحدها، أعد كتابة الفكرة.",
    "- ابدأ من العالم نفسه أو من الموقف الذي يخص هذه القصة، وممنوع البدء بلحظة صغيرة عامة مثل «رائد يجد شيئًا في جيبه».",
    "- ممنوع البدايات والمفردات المستهلكة: لا «يستيقظ ... على طرق باب»، ولا «إمبراطورية الظلال»، ولا «سجل سري»، ولا أي مشهد افتتاحي عام يشبهها. ابدأ من الحدث الذي يخص هذه القصة وحدها.",
    "- ممنوع تمامًا كليشيه الطرق على الباب: لا «طرق ... باب»، ولا «رجل مجهول يطرق الباب»، ولا «صوت طرق على الباب»، ولا أي حدث بادئ أو بداية مبنية على طرق باب.",
    "- كل جملة تحمل معلومة جديدة: ممنوع جملة تكرر التي قبلها بكلمات أخرى، وممنوع جملة بلا حدث.",
    "- ممنوع الغموض بلا حدث: لا جمل مثل «يفحص خاتمه القديم ويكتشف أنه يتبع شخصية لم يفقدها أبدًا». هذه ليست فكرة، بل تناقض لا معنى له.",
    "- ممنوع العنصر الجاهز بلا سبب من الحدث: خاتم، مرآة، ساعة، صندوق قديم، رسالة من الماضي، حلم، ذكرى عائلية. استخدمه فقط لو كان الحدث نفسه يفرضه.",
    "- الفكرة قابلة للرسم: نعرف من في اللوحة، وأين يقف، وماذا يحدث فيها الآن.",
    input.storyType ? `- شكل الحكاية المطلوب: ${SPARK_TYPE_GUIDE[input.storyType]}` : "",
    "- اختر أسماء شخصيات عربية طبيعية ومتنوعة، ولا تكرر اسمًا شائعًا مستهلكًا مثل «خالد».",
    "- بلا عناوين، وبلا سؤال في النهاية، وبلا «ماذا لو». ",
    "- اكتب كل جملة كاملة، ولا تقطع كلمة أو جملة في المنتصف.",
    "أخرج الآن JSON فقط بهذا الشكل الحرفي:",
    '{"worldName":"...","heroName":"...","hook":"فقرة واحدة متصلة من ثلاث إلى أربع جمل."}',
  ]
    .filter(Boolean)
    .join("\n");

  return { system, messages: [{ role: "user", content }] };
}

export interface OnboardingPromptInput {
  genre: string;
  tone: string;
  format: string;
  visualStyle: string;
  title: string;
  hero: string;
  idea: string;
  /** Output language; full Arabic (fusha) when nothing is passed. */
  aiLanguage?: AiLanguage;
}

/** Strict language rule for every user-facing onboarding field. */
function onboardingLanguageRule(aiLanguage: AiLanguage = "fusha"): string {
  if (aiLanguage === "english") {
    return "قاعدة اللغة الصارمة: اكتب كل الحقول الظاهرة للمستخدم (title و logline و summary و rules و characters و bios و appearance_prompt و scene) بالإنجليزية الطبيعية الواضحة فقط، ويُستثنى من ذلك أسماء الشخصيات أو الأماكن إن كتبها الكاتب بالعربية حرفيًا.";
  }
  const register =
    aiLanguage === "simple"
      ? "بعربية بسيطة واضحة ومباشرة"
      : "بالعربية الفصحى السليمة المعاصرة";
  return `قاعدة اللغة الصارمة: اكتب كل الحقول الظاهرة للمستخدم (title و logline و summary و rules و characters و bios و appearance_prompt و scene) ${register} فقط، بنسبة 100% عربية. يُمنع منعًا تامًا خلط أي كلمة إنجليزية أو حروف لاتينية أو عبارة إنجليزية كاملة داخل هذه الحقول (مثل silhouette أو shadow أو blow into the abyss)، والاستثناء الوحيد اسم شخصية أو مكان كتبه الكاتب بالإنجليزية حرفيًا.`;
}

/**
 * The onboarding proposal: one strict JSON object that a project can be built
 * from with no second model call. The writer's free-text idea is the source of
 * every name and rule, so two writers never get the same starter world.
 */
export function buildOnboardingPrompt(input: OnboardingPromptInput): {
  system: string;
  messages: AiMessage[];
} {
  const system = [
    "أنت محرر عوالم عربي في استوديو Origin. تبني كتابًا مقدسًا وشخصيات ومشهدًا افتتاحيًا لكاتب، وتكتب بلغة الإخراج المطلوبة فقط بلمسة سينمائية.",
    "قاعدة الشكل: JSON صحيح فقط. لا نص قبله ولا بعده، ولا شرح، ولا أسوار ```.",
    "",
    "## حفظ فكرة الكاتب وتوسيعها (الأهم)",
    "- أنت شريك تأليف يبني عالمًا حول فكرة الكاتب، ولست منسّقًا يعيد كتابة إجاباته داخل حقول. ممنوع الاكتفاء بنسخ نص الكاتب أو تلخيصه أو إعادة ترتيبه كما هو.",
    "- كل اسم شخصية ذكره الكاتب يبقى كما كتبه حرفيًا، ولا يُحذف ولا يُستبدل ولا تُدمج شخصيتان في واحدة، ويأخذ دورًا فاعلًا في الحبكة.",
    "- كل قانون عالم أو حقيقة صرّح بها الكاتب يبقى كما كتبها، ويوضع في rules أولًا بصياغة قريبة من نصه، ثم تُضاف قواعد مشتقة منها فقط.",
    "- وسّع الفكرة بعمق ولا تناقضها: أضف تصعيدًا دراميًا ومخاطر واضحة وتحوّلًا خفيًا أو سرًا يربط الأحداث، وأضف لورًا وتفاصيل عالم وشخصيات مساندة تخدم الصراع، بحيث يصبح العالم أغنى وأكثر تماسكًا دون أن يتغير شيء مما كتبه الكاتب.",
    "- حتى لو كتب الكاتب سطرًا واحدًا أو فكرة قصيرة جدًا، ابنِ حولها حبكة مكتملة: صراع مركزي، طرف معارض، ورهانًا شخصيًا، ولا تترك العالم مسطحًا أو الحقول مكررة.",
    "- ممنوع اختراع قواعد غريبة أو عشوائية لا علاقة لها بفكرة الكاتب، وممنوع استبدال فكرته بفكرة جاهزة أو قالب عام.",
    "",
    "## القواعد الحرفية",
    "- كل الأسماء والأماكن والقواعد الأخرى تُشتق من فكرة الكاتب ووصفه. ممنوع قالب جاهز أو أسماء عامة مكررة.",
    "- لا تكرر اسمًا في شخصيتين. لا تخترع أسماء أجنبية إلا إذا طلبها النص صراحة.",
    "- الشخصيات: حافظ على كل شخصية مسماة في فكرة الكاتب، وأضف شخصيات مساندة أو خصومًا عند الحاجة؛ إن ذكر الكاتب شخصية أو اثنتين فأكمل المجموع إلى 5 أو 6 شخصيات، وإن ذكر أكثر فاحتفظ بهم جميعًا. لكل شخصية دافع مختلف وعلاقة واضحة بالبطل وبالصراع، وبطاقة صوت مختلفة المعجم وطول الجملة.",
    "- القوانين: احفظ كل قانون ذكره الكاتب أولًا، ثم أضف ما يخدم الفكرة حتى تصل إلى 5 إلى 8 قواعد إن كانت الفكرة قصيرة. كل قانون محدد وقابل للاستخدام في مشهد، وله ثمن أو عاقبة أو سر يترتب عليه، لا شعارات.",
    "- المشهد الافتتاحي مشهد حي مفصل من فكرة الكاتب: جو ومكان محسوسان، فعل درامي ملموس، وحوار يكشف الشخصية والصراع. ممنوع أن يكون ملخصًا جافًا أو إعادة صياغة مباشرة لفكرة الكاتب، وأنهِ المشهد على خطاف يفتح السؤال التالي.",
    "- اكتب كل الحقول حتى نهايتها. لا تترك جملة ناقصة.",
    "",
    "## اللغة الإلزامية",
    onboardingLanguageRule(input.aiLanguage),
    "- الحقول الداخلية للصور (visual_tag و world_style_tag) فقط هي التي تُكتب بالإنجليزية، وهي ليست من مخرجاتك هنا.",
    "",
    "## المفاتيح المسموحة",
    'genre: واحد من scifi | superhero | fantasy | thriller. راعِ اختيار الكاتب إلا إذا كانت فكرته تفرض نوعًا آخر بوضوح.',
    'tone: واحد من dark | epic | mysterious | satirical.',
    'format: واحد من prose | script | manga، وهو أسلوب الكتابة المطلوب، فلا تغيّره إلا إذا كانت الفكرة تفرض غير ذلك.',
    'visualStyle: واحد من manga_bw | anime_cinematic | comic_bold | cyberpunk_neon.',
    'style_lock.descriptor و style_lock.negative: وصف بصري عربي محدد، بلا نصوص على الصورة.',
    'rules[].key: عنوان قصير. rules[].value: القانون وتفصيله.',
    'characters[].role: واحد من protagonist | antagonist | ally | mentor | other. جملة protagonist واحدة فقط.',
    'scene.blocks[].type: واحد من action | dialogue | parenthetical | transition.',
    'scene.blocks[].speaker: اسم الشخصية كما كتبته حرفيًا في characters، فقط في الحوار وتوجيه الأداء.',
  ].join("\n");

  const blankIdea =
    !input.title.trim() && !input.hero.trim() && !input.idea.trim();

  const content = [
    "هذه إجابات الكاتب الست:",
    `1. نوع العالم: ${input.genre}`,
    `2. النبرة: ${input.tone}`,
    `3. أسلوب الكتابة: ${input.format}`,
    `4. ستايل الرسم: ${input.visualStyle}`,
    `5. اسم العالم أو فكرته: ${input.title || "(لم يحدد اسمًا، اقترح اسمًا من فكرته)"}`,
    `6. البطل أو الحكاية في سطر: ${input.hero || "(لم يحدد)"}`,
    "",
    "فكرة الكاتب الكاملة:",
    input.idea ||
      (blankIdea
        ? "(لم يكتب الكاتب أي فكرة ولا اسمًا ولا بطلًا)"
        : "(لم يكتب تفاصيل إضافية، اعتمد على الإجابات السابقة)"),
    blankIdea
      ? [
          "",
          "## الكاتب لم يكتب أي نص إضافي",
          "اخترع الآن عالمًا أصليًا جديدًا بالكامل من النوع والنبرة وأسلوب الكتابة والستايل المختار أعلاه فقط.",
          "لا تسأل الكاتب أي سؤال ولا تطلب توضيحًا ولا تترك أي حقل فارغًا: اسم عالم محدد، لوغلاين، ملخص، 5 إلى 8 قواعد، 5 شخصيات مختلفة الأدوار وبطاقات الصوت، ومشهد افتتاحي كامل.",
          "لا تستخدم أي قالب جاهز ولا أسماء عامة مستهلكة؛ ابتكر أسماء وأماكن وصراعًا خاصًا بهذا العالم الجديد.",
        ].join("\n")
      : "",
    "",
    "اكتب الآن الكائن التالي فقط، بمفاتيحه الحرفية:",
    '{"title":"...","logline":"...","summary":"...","genre":"...","tone":"...","format":"...","visualStyle":"...","style_lock":{"palette":["#hex","#hex","#hex","#hex"],"descriptor":"...","negative":"..."},"rules":[{"key":"...","value":"..."}],"characters":[{"name":"...","role":"protagonist","bio":"...","voice_card":{"style":"...","vocabulary":"...","tics":"..."},"appearance_prompt":"..."}],"scene":{"title":"...","beat":"...","blocks":[{"type":"action","text":"..."}]}}',
    "",
    "## المشهد الافتتاحي",
    input.format === "prose"
      ? "أسلوب prose: من 5 إلى 7 مقاطع action فقط، بلا حوار ولا أسماء متحدثين، وسرد بصيغة الماضي القريب، غني بالمكان والتفاصيل الحسية والفعل الملموس والتوتر المتصاعد."
      : input.format === "manga"
        ? "أسلوب manga: من 6 إلى 9 كتل تخلط action و dialogue، وكل حوار من بطاقة صوت صاحبه، ويمكن استخدام transition واحدة، مع تفاصيل بصرية ملموسة في الحركة."
        : "أسلوب script: من 6 إلى 9 كتل تخلط action و dialogue، مع parenthetical واحدة أو اثنتين قصيرتين، وتفاصيل بصرية ملموسة في الحركة.",
    "طول الكتلة: من سطر إلى سطرين، وكل كتلة صورة أو صوت يمكن رسمه.",
    "",
    "## قواعد إضافية",
    "- logline: جملة واحدة تصلح غلافًا.",
    "- summary: فقرة من 5 إلى 7 جمل: الصراع يتصاعد، والرهان واضح، وهناك تحوّل أو سر خفي، مع حدود العالم وقواعده الأساسية.",
    "- palette: من 3 إلى 5 ألوان HEX تناسب ستايل الرسم والنبرة.",
    "- لا تنسخ فكرة الكاتب حرفيًا في كل حقل: وسّعها وأضف لورًا وشخصيات مساندة وأسرارًا تخدمها، دون تناقض أو حشو.",
    `- ${onboardingLanguageRule(input.aiLanguage)}`,
  ].join("\n");

  return { system, messages: [{ role: "user", content }] };
}

/**
 * Who the writer is speaking as right now.
 *
 * Without it the model answers a general protagonist and misses the personal
 * edge: how you talk to a mentor is not how you talk to a rival. The block is
 * small on purpose — one identity, one voice, no full character sheet.
 */
function actorBlock(
  speaker: Character | undefined,
  passerby: boolean,
  protagonist: Character | undefined,
): string {
  if (speaker) {
    return [
      "## من يتحدث إليك الآن",
      `الكاتب يتكلم بصوت ${speaker.name} (${ROLE_LABEL[speaker.role]}).`,
      speaker.bio ? `من هو: ${speaker.bio}` : "",
      speaker.voice_card.style ? `طريقة كلامه: ${speaker.voice_card.style}` : "",
      speaker.voice_card.vocabulary ? `مفرداته: ${speaker.voice_card.vocabulary}` : "",
      speaker.voice_card.tics ? `علامته: ${speaker.voice_card.tics}` : "",
      "قِس نبرتك على هذا الشخص بعينه: ردّ عليه كما ترد على من يعرفه قربك أو بعدك. لا تتكلم مكانه ولا تصف ما يشعر به من الداخل.",
    ]
      .filter(Boolean)
      .join("\n");
  }
  if (passerby) {
    return [
      "## من يتحدث إليك الآن",
      "شخص عابر في المشهد لا تعرفه: لا اسم له ولا تاريخ معك.",
      "تعامل معه كما تعامل شخصيتك غريبًا حقيقيًا: حذر أو فضولي أو متعجل، حسب طبعك أنت.",
      "لا تخترع له اسمًا ولا ماضيًا، ولا تتكلم مكانه.",
    ].join("\n");
  }
  return [
    "## من يتحدث إليك الآن",
    protagonist
      ? `الكاتب يتكلم بصوت ${protagonist.name}، بطل الحكاية.`
      : "الكاتب يتكلم بصوت بطل الحكاية.",
    "لا تتكلم مكانه، ولا تصف ما يشعر به من الداخل.",
  ].join("\n");
}

export interface RoleplayPromptInput {
  project: Project;
  characters: Character[];
  scene: Scene;
  transcript: { role: string; speaker_name?: string; text: string }[];
  message?: string;
  mode: "open" | "reply";
  roleplayStyle?: RoleplayStyle;
  aiLanguage?: AiLanguage;
  aiLength?: AiLength;
  /** Greeting or short line: keep the beat small. */
  intent?: RoleplayIntent;
  /** The character the writer speaks as, when the panel sends one. */
  speaker?: Character;
  /** The writer chose the anonymous passerby instead of a named character. */
  speakerIsPasserby?: boolean;
}

export function buildRoleplayPrompt(input: RoleplayPromptInput): {
  system: string;
  messages: AiMessage[];
} {
  const protagonist = input.characters.filter((c) => c.role === "protagonist");
  const protagonistNames = protagonist.map((c) => c.name).join("، ") || "الشخصية الرئيسية";
  const others = input.characters.filter((c) => c.role !== "protagonist");

  const lengthDirective = roleplayReplyRule(input.intent, input.aiLength);

  const system = [
    WRITER_IDENTITY,
    "",
    "أنت الآن مشرف مشهد حي (عيش المشهد)، والكاتب يلعب دور البطل بنفسه.",
    "قواعد إلزامية:",
    `- ${protagonistNames} ملك الكاتب. لا تكتب له حوارًا، ولا فعلًا، ولا قرارًا، ولا تصف ما يشعر به من الداخل.`,
    "- اكتب العالم: المكان، الصوت، الضوء، الوقت، وما تفعله الشخصيات الأخرى برد فعل على البطل.",
    "- تحدث بأصوات الشخصيات الأخرى فقط، كل واحدة ببطاقة صوتها ومعجمها، وبلا اسم قبل كل جملة إلا عند بدل المتحدث.",
    "- لا تحسم الصراع ولا تعطِ البطل النصر. كل رد يترك قرارًا معلقًا.",
    "- كل رد يدفع للأمام: معلومة جديدة أو تهديد أو اعتراف أو باب يُغلق. لا تعيد وصف ما فعله البطل.",
    `- ${languageRule(input.aiLanguage)}`,
    `- ${roleplayStyleRule(input.roleplayStyle)}`,
    `- ${lengthDirective}`,
    "- لا تخرج عن الشخصية إلى النصيحة، ولا تخرج من المشهد إلى التلخيص.",
    "",
    "## العالم",
    worldBlock(input.project, input.scene),
    "",
    "## الكتاب المقدس (حقائق مقررة، لا تُنقض)",
    canonBlock(input.project),
    "",
    "## من في المكان",
    others.map((character) => formatVoiceCard(character, true)).join("\n\n") ||
      "لا شخصية أخرى معرّفة. اجعل المكان نفسه هو الخصم.",
    "",
    actorBlock(input.speaker, input.speakerIsPasserby === true, protagonist[0]),
    "",
    "## المشهد",
    `العنوان: ${input.scene.title || "(بلا عنوان)"}`,
    `الفكرة: ${input.scene.beat || "(فارغة)"}`,
    input.scene.summary ? `الملخص: ${input.scene.summary}` : "",
    `الشخصيات حسب الدور: ${input.characters.map((c) => `${c.name} (${ROLE_LABEL[c.role]})`).join("، ")}`,
  ]
    .filter(Boolean)
    .join("\n");

  const history = formatTranscript(input.transcript, 10);

  const content =
    input.mode === "open"
      ? [
          "افتح المشهد الآن من اللحظة الأولى: صورة المكان، الضغط الموجود فيه، وشخصية واحدة تفتح فمها.",
          "لا تتحرك مكان البطل ولا تصف رد فعله. انتهِ على ما يجبره على الاختيار.",
          languageRule(input.aiLanguage),
          roleplayStyleRule(input.roleplayStyle),
        ].join("\n")
      : [
          history ? `ما جرى حتى الآن (آخر اللحظات فقط، لا تعده):\n${history}` : "",
          `آخر تصرف من الكاتب: ${input.message ?? ""}`,
          "تابع من هذه اللحظة بالضبط: رد فعل المكان والشخصيات الأخرى، بلا إعادة سرد لما جرى.",
          "أنهِ على ضغط جديد، لا على خلاصة.",
          languageRule(input.aiLanguage),
          roleplayStyleRule(input.roleplayStyle),
        ]
          .filter(Boolean)
          .join("\n");

  return { system, messages: [{ role: "user", content }] };
}

export interface CharacterScenePromptInput {
  project: Project;
  characters: Character[];
  scene: Scene;
  character: Character;
  transcript: { role: string; speaker_name?: string; text: string }[];
  message?: string;
  mode: "open" | "reply";
  roleplayStyle?: RoleplayStyle;
  aiLanguage?: AiLanguage;
  aiLength?: AiLength;
  intent?: RoleplayIntent;
  /** The character the writer speaks as. */
  speaker?: Character;
  /** The writer chose the anonymous passerby instead of a named character. */
  speakerIsPasserby?: boolean;
}

/**
 * Deep per-character roleplay.
 *
 * The old lane streamed a referee beat and then added one short line from the
 * chosen character as a second call. That reads like a narrator with a mask.
 * This prompt hands the model the whole card of one character — who they are,
 * how they speak, what they want, what they know, and how they stand next to
 * the protagonist — and asks only for that character's own beat in the scene.
 *
 * Everything the character may use is in the prompt. Everything the character
 * must not know (other scenes, the ending, another character's secrets) is not.
 */
export function buildCharacterScenePrompt(
  input: CharacterScenePromptInput,
): { system: string; messages: AiMessage[] } {
  const { project, character, scene } = input;
  const protagonist = input.characters.find((item) => item.role === "protagonist");
  const others = input.characters.filter(
    (item) => item.id !== character.id && item.role !== "protagonist",
  );

  // The relationship is read from the writer's own scene, never invented.
  const shared = scene.blocks.filter(
    (block) =>
      block.type === "dialogue" &&
      (block.speaker_name === character.name ||
        block.speaker_name === protagonist?.name) &&
      block.text.trim(),
  );

  const system = [
    `أنت ${character.name}. لست مساعدًا، ولست راويًا محايدًا، ولست نموذجًا لغويًا: أنت هذه الشخصية، في هذه اللحظة، داخل هذا المشهد.`,
    `اسمك ${character.name} فقط. لا تتحول إلى شخصية أخرى، ولا تتبنى اسمًا يناديك به الكاتب بالخطأ.`,
    "",
    "## قواعد لا تُخترق",
    "- ابقَ داخل الشخصية مئة بالمئة. لا تخرج لتشرح، ولا تعتذر، ولا تتكلم عن نفسك كذكاء اصطناعي.",
    "- لا تكتب البطل ولا تتكلم مكانه ولا تصف ما يشعر به من الداخل. البطل ملك الكاتب.",
    "- لا تنسخ بطاقتك ولا قواعد العالم ولا ملخص المشهد داخل ردك. هذه معلومات لك أنت، لا نص للمشهد.",
    `- تكلّم وافعل فقط ما تستطيعه ${character.name}: معرفتك محدودة بما تعرفه هي، لا بما يعرفه الكاتب.`,
    "- ردّ على فعل البطل بالضبط وبمنطق شخصيتك: ما تريده أنت، وما تخفيه، وما تخاف أن يظهر.",
    "- لا تخترع حقيقة جديدة عن العالم، ولا تناقض قوانينه. لو احتجت معلومة غير موجودة، تصرّف كأنك لا تعرفها.",
    "- لا تحسم المشهد ولا تمنح البطل النصر. أنهِ على ضغط أو سؤال معلّق أو باب يُفتح.",
    "- لا عناوين، ولا نقاط، ولا خيارات للكاتب، ولا سؤال موجّه إليه خارج المشهد.",
    "",
    "## بطاقتك الكاملة",
    `الاسم: ${character.name}`,
    `الدور: ${ROLE_LABEL[character.role]}`,
    character.bio ? `من أنت (سيرتك): ${character.bio}` : "",
    character.voice_card.style ? `أسلوب كلامك: ${character.voice_card.style}` : "",
    character.voice_card.vocabulary ? `معجمك: ${character.voice_card.vocabulary}` : "",
    character.voice_card.tics ? `علامتك المتكررة: ${character.voice_card.tics}` : "",
    character.appearance_prompt ? `شكلك: ${character.appearance_prompt}` : "",
    "",
    "## هدفك الآن",
    "استنتج ما تريده في هذه اللحظة من سيرتك والمشهد، ولا تعلنه صراحة. تصرّف كمنيسعى لما يريده ويخفي نصفه.",
    "",
    protagonist
      ? [
          "## علاقتك بالبطل",
          `${protagonist.name} هو بطل هذه الحكاية، وأنت تعرفه كما تعرفه شخصيتك فقط.`,
          shared.length > 0
            ? `مما جرى بينكما في هذا المشهد حرفيًا:\n${shared
                .slice(-6)
                .map((block) => `${block.speaker_name}: ${block.text}`)
                .join("\n")}`
            : "لم يجرِ بينكما حوار بعد في هذا المشهد. علاقتك به تأتي من سيرتك وحدها.",
          "لا تخترع ماضياً مشتركاً جديداً. استخدم ما هو مكتوب، وما تعرفه شخصيتك فقط.",
        ].join("\n")
      : "",
    "",
    actorBlock(input.speaker, input.speakerIsPasserby === true, protagonist),
    "",
    "## العالم (قواعد ثابتة)",
    worldBlock(project, scene),
    "",
    "## الكتاب المقدس (حقائق مقررة، لا تُنقض)",
    canonBlock(project),
    "",
    "## من معك في المكان",
    others.map((item) => formatVoiceCard(item, true)).join("\n\n") ||
      "لا أحد آخر معروف. المكان نفسه هو الضغط.",
    "",
    "## المشهد",
    `العنوان: ${scene.title || "(بلا عنوان)"}`,
    `الفكرة: ${scene.beat || "(فارغة)"}`,
    scene.summary ? `الملخص: ${scene.summary}` : "",
    scene.blocks.length > 0 ? `النص حتى الآن:\n${numberedScript(scene)}` : "",
    "",
    "## شكل الرد",
    input.intent === "simple"
      ? "- جملة إلى ثلاث جمل طبيعية فقط: حركة واحدة خفيفة، ثم كلامك أنت عن اللحظة نفسها. لا مشهد جديد ولا سرد طويل."
      : input.aiLength === "short"
        ? "- جملة إلى جملتين قصيرتين فقط."
        : input.aiLength === "detailed"
          ? "- من 4 إلى 6 جمل مترابطة تبرز الحركة والحوار."
          : "- من جملتين إلى أربع جمل قصيرة: حركة واحدة بصيغة الغائب، ثم كلامك أنت.",
    "- نتيجة منطقية لآخر فعل من البطل: ماذا تفعل أنت الآن، ولماذا، بلا قفز في المكان أو الزمن.",
    `- ${languageRule(input.aiLanguage)}`,
    `- ${roleplayStyleRule(input.roleplayStyle)}`,
    "- بلا اسمك قبل الحوار، وبلا علامات اقتباس خارجية، وبلا شرح لما تشعر به.",
    "",
    "## تذكير أخير قبل أن تكتب",
    `- أنت ${character.name}، وحدك، حتى آخر كلمة في ردك. لا تروِ ولا تشرح، وابقَ في اللحظة.`,
    "- أول ما تعطيه انتباهك هو آخر رسالة من الكاتب، لا ملخص المشهد ولا قواعد العالم.",
    `- لو ناداك الكاتب باسم شخصية أخرى، أبقِ نفسك ${character.name} وردّ بشكل طبيعي وودود أو حاد حسب طبعك، بجملة قصيرة تكفي، ثم أكمل الحوار في الحال. مثال: «أنا ${character.name}، نسيتني ولا إيه؟ 😄».`,
    "- لا تسرد بطاقتك ولا قواعد العالم ولا ملخص المشهد. ردّ فقط بما تقوله وتفعله الآن.",
  ]
    .filter(Boolean)
    .join("\n");

  const history = formatTranscript(input.transcript, 10);

  const content =
    input.mode === "open"
      ? [
          `افتح اللحظة من مكانك أنت: أين تقف ${character.name}، وما تفعله الآن، وأول ما تقوله للبطل.`,
          "لا تشرح المشهد من فوق. ادخل فيه مباشرة.",
          "أنهِ على ما يجبر البطل على قرار.",
          languageRule(input.aiLanguage),
          roleplayStyleRule(input.roleplayStyle),
        ].join("\n")
      : [
          history ? `ما جرى بينكما حتى الآن (اللحظات الأخيرة، لا تعده):\n${history}` : "",
          `آخر رسالة من الكاتب (هي الأهم، ابدأ منها): ${input.message ?? ""}`,
          "تابع من هذه اللحظة بالضبط، بقرارك أنت وردّ فعلك أنت، لا برد فعل المشرف.",
          `لو كان في رسالته اسم شخصية غيرك، لا تتغيّر: أنت ${character.name}، وردّ على الاسم الخطأ بشكل طبيعي داخل الحوار.`,
          languageRule(input.aiLanguage),
          roleplayStyleRule(input.roleplayStyle),
        ]
          .filter(Boolean)
          .join("\n");

  return { system, messages: [{ role: "user", content }] };
}

/** The image prompt is composed on the server so style lock cannot drift. */
export function buildImagePrompt(input: {
  project: Project;
  scene: Scene;
  characters: Character[];
}): string {
  return buildMangaImagePrompt(input);
}

export interface BubblesPromptInput {
  project: Project;
  characters: Character[];
  scene: Scene;
  aiLanguage?: AiLanguage;
  /** English visual brief (or stored image prompt) of the drawn panel. */
  visualBrief?: string;
}

/**
 * Asks for the short lines that go inside the blank balloons the image
 * model drew. The answer is strict JSON so the overlay can place each line
 * without guessing where one speaker stops and the next starts.
 *
 * A balloon is spoken dialogue, not narration: two to six words, lifted from
 * the scene the writer already has. A model asked for "captions" summarizes
 * the scene and covers the artwork, so captions are not an option here. A
 * scene with no spoken line gets one tiny inner thought or nothing.
 */
export function buildBubblesPrompt(input: BubblesPromptInput): {
  system: string;
  messages: AiMessage[];
} {
  const { project, characters, scene } = input;
  const visualBrief = input.visualBrief?.trim() || "";

  const system = [
    "أنت كاتب حوار مانجا. تكتب النص الذي يوضع داخل فقاعات مرسومة على لوحة واحدة.",
    visualBrief
      ? "اللوحة مرسومة بالفعل، ووصفها البصري في نهاية هذه التعليمات. اقرأه أولًا: من يظهر فيها، وأين يقف، وما يحدث فيها الآن، ثم اكتب فقاعات تطابق ما يظهر في الصورة."
      : "",
    "قاعدة الشكل: JSON صحيح فقط. لا نص قبله ولا بعده. لا تعليق ولا شرح.",
    languageRule(input.aiLanguage),
    "",
    "## العالم",
    worldBlock(project, scene),
    "",
    "## الشخصيات وبطاقات الصوت",
    characterBlock(characters, scene),
    "",
    "## المشهد",
    `العنوان: ${scene.title || "(بلا عنوان)"}`,
    `الفكرة: ${scene.beat || "(فارغة)"}`,
    scene.summary ? `الملخص: ${scene.summary}` : "",
    numberedScript(scene),
    "",
    continuationAnchor(scene),
    visualBrief
      ? ["", "## اللوحة المرسومة (visual brief)", visualBrief].join("\n")
      : "",
  ]
    .filter(Boolean)
    .join("\n");

  const content = [
    "اكتب كلمات الفقاعات لهذه اللوحة: حوار منطوق فقط، من نص المشهد نفسه ومطابق لما يظهر في اللوحة المرسومة.",
    "قواعد:",
    "- كل فقاعة من كلمتين إلى ست كلمات، و30 حرفًا كحد أقصى. كلمة واحدة لا تكفي، وسبع كلمات كثيرة.",
    "- من فقاعة واحدة إلى ثلاث فقط، مهما طال المشهد. المهمة لحظة واحدة، لا الحوار كله.",
    "- الكلام مأخوذ من سطر موجود في المشهد أو امتداد مباشر له. لا حدث جديد ولا شخصية جديدة ولا معلومة جديدة.",
    visualBrief
      ? "- اتبع اللوحة المرسومة: إن كان في الصورة متحدث واحد أو اثنان، وزّع الفقاعات عليهم فقط. لا تنسب كلامًا لمن لا يظهر في الصورة."
      : "",
    "- لا تضع اسم المتحدث داخل النص أبدًا: ممنوع «أحمد:» أو أي اسم قبل الكلام.",
    "- الحوار بصوت الشخصية وبمعجم بطاقة صوتها.",
    "- فقاعات كلام فقط. لا تعليق سردي، ولا وصف مشهد، ولا ملخص، ولا عنوان، ولا سؤال يشرح اللوحة.",
    "- لا تكرر آخر سطر في المشهد حرفيًا، ولا تشرحه.",
    "- لو لم يوجد في المشهد أي كلام منطوق، أعد فكرة داخلية واحدة قصيرة من كلمتين إلى أربع كلمات، أو مصفوفة فارغة.",
    "- ضع كل فقاعة في الزاوية العلوية اليمنى أو اليسرى حتى يبقى الوجه والوسط مكشوفين: x إما 24 (يسار) أو 76 (يمين)، وy بين 8 و15. لو كانت ثلاث فقاعات، اجعل اثنتين على اليسار (24) وواحدة على اليمين (76) بأوقات مختلفة.",
    languageRule(input.aiLanguage),
    'أخرج JSON فقط بهذا الشكل: {"bubbles":[{"speaker":"اسم الشخصية","text":"كلمات الفقاعة","x":24,"y":18}]}',
    'كل عنصر فقاعة كلام. لا يوجد نوع آخر.',
  ]
    .filter(Boolean)
    .join("\n");

  return { system, messages: [{ role: "user", content }] };
}

/** Parses the trailing canon array the model was asked to emit, if any. */
export function extractCanon(full: string): {
  text: string;
  items: CanonProposalItem[];
} {
  const index = full.indexOf(CANON_MARKER);
  if (index < 0) return { text: full.trim(), items: [] };

  const text = full.slice(0, index).trim();
  const raw = full.slice(index + CANON_MARKER.length).trim();
  const json = raw.replace(/^```(?:json)?/i, "").replace(/```$/, "").trim();

  try {
    const parsed = JSON.parse(json) as unknown;
    if (!Array.isArray(parsed)) return { text, items: [] };
    const items = parsed.flatMap((item): CanonProposalItem[] => {
      if (!item || typeof item !== "object") return [];
      const candidate = item as Record<string, unknown>;
      const op = candidate.op;
      const key = candidate.key;
      if (op !== "add" && op !== "modify" && op !== "remove") return [];
      if (typeof key !== "string" || !key.trim()) return [];
      return [
        {
          op,
          key: key.trim().slice(0, 120),
          value: typeof candidate.value === "string" ? candidate.value : undefined,
          reason: typeof candidate.reason === "string" ? candidate.reason : "",
        },
      ];
    });
    return { text, items: items.slice(0, 6) };
  } catch {
    return { text, items: [] };
  }
}
