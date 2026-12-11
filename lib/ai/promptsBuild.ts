import type {
  Block,
  CanonProposalItem,
  Character,
  Project,
  Scene,
} from "@/lib/data/types";
import type { AiMessage } from "./types";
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

export interface TextPromptInput {
  task: "block" | "scene";
  project: Project;
  characters: Character[];
  scene: Scene;
  block?: Block;
  withCanon?: boolean;
  instruction?: string;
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
  ]
    .filter(Boolean)
    .join("\n");

  const taskInstruction =
    input.task === "block" && block
      ? blockInstructions(scene, block)
      : sceneInstructions();

  const content = [
    ...taskInstruction,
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
  project: Project;
  characters: Character[];
  /** The writer's own memory, already formatted as prompt lines. */
  writerMemory?: string;
}

/** One short creative spark a day: a hook, not a scene, and never canon changes. */
export function buildSparkPrompt(input: SparkPromptInput): {
  system: string;
  messages: AiMessage[];
} {
  const { project, characters } = input;

  const system = [
    WRITER_IDENTITY,
    "",
    HARD_RULES,
    "",
    "## العالم",
    worldBlock(project, null),
    "",
    "## الكتاب المقدس (حقائق مقررة)",
    canonBlock(project),
    "",
    "## الشخصيات",
    characters
      .map((character) => formatVoiceCard(character, false))
      .join("\n\n") || "لا توجد شخصيات معرّفة.",
    input.writerMemory ? `\n## ذاكرة الكاتب\n${input.writerMemory}` : "",
  ]
    .filter(Boolean)
    .join("\n");

  const protagonist = characters.find((character) => character.role === "protagonist");
  const canonKey = project.canon[0]?.key;

  const content = [
    "اكتب «شرارة اليوم»: التفافة جديدة لمشهد قادم، من ثلاثة إلى خمسة أسطر كاملة.",
    "هدفك أن تفاجئ الكاتب باحتمال لم يفكر فيه، لا أن تعيد صياغة ما كتبه.",
    "شروط:",
    "- افترض أن الكاتب يعرف الملخص واللوغلاين والكتاب المقدس. لا تلخصها، ولا تعيد صياغتها، ولا تبدأ بتعريف العالم.",
    "- اقترح التفافة أو مأزقًا أو مدخلًا لفصل جديد يغيّر اتجاه الحكاية، بحيث يصبح ما بعدها مختلفًا عما كان سيكون.",
    "- اختر زاوية جديدة: عاقبة تأتي من زمن آخر، أو ثمن دُفع في الخفاء، أو حليف تنكشف نواياه، أو قاعدة من الكتاب المقدس تعمل بشكل لم يتوقعه أحد.",
    "- لا تكرر حدثًا موجودًا في المشهد الافتتاحي ولا في الكتاب المقدس. استخدم القاعدة الثابتة كأرضية، ثم اكشف نتيجتها غير المتوقعة.",
    "- ابدأ بصورة أو فعل محدد في منتصف اللحظة، لا بفكرة مجردة ولا بمشهد تعريفي.",
    `- اجعل ${protagonist?.name ?? "بطل الحكاية"} في قلب الشرارة: هو من يرى أو يفعل أو يدفع الثمن.`,
    canonKey
      ? `- اربطها بحقيقة محددة من الكتاب المقدس: «${canonKey}».`
      : "- اربطها بقانون واحد من الكتاب المقدس، واستخدم اسمه كما هو مكتوب.",
    "- اذكر اسم شخصية واحدة على الأقل من الشخصيات المعرّفة، بالاسم الكامل كما هو.",
    input.writerMemory
      ? "- استخدم ذاكرة الكاتب (الأنواع والنبرات والشخصيات النشطة) كتوجيه للأجواء فقط، لا كموضوع تكرره."
      : "",
    "- اكتب الشرارة كاملة حتى نهايتها: جملة أخيرة مكتملة، لا تقطع النص في منتصف الجملة.",
    "- لا عنوان، ولا شرح، ولا اقتراح تعديل على الكتاب المقدس.",
    "- لا تكتب «ماذا لو»، ولا تسأل سؤالًا في النهاية.",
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
    "أنت محرر عوالم عربي في استوديو Origin. تبني كتابًا مقدسًا ومشهدًا افتتاحيًا لكاتب عربي، وتكتب بالعربية الفصحى الحديثة مع لمسة سينمائية.",
    "قاعدة الشكل: JSON صحيح فقط. لا نص قبله ولا بعده، ولا شرح، ولا أسوار ```.",
    "",
    "## القواعد الحرفية",
    "- كل الأسماء والأماكن والقواعد تُشتق من فكرة الكاتب ووصفه. ممنوع قالب جاهز أو أسماء عامة مكررة.",
    "- لا تكرر اسمًا في شخصيتين. لا تخترع أسماء أجنبية إلا إذا طلبها النص صراحة.",
    "- الشخصيات من 2 إلى 4، ولكل واحدة دور مختلف وبطاقة صوت مختلفة المعجم وطول الجملة.",
    "- القوانين من 3 إلى 5، وكل قانون محدد وقابل للاستخدام في مشهد، لا شعارات.",
    "- المشهد الافتتاحي يبدأ من فكرة الكاتب نفسها، ويصلح للكتابة في الأسلوب المطلوب.",
    "- اكتب كل الحقول حتى نهايتها. لا تترك جملة ناقصة.",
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
    input.idea || "(لم يكتب تفاصيل إضافية، اعتمد على الإجابات السابقة)",
    "",
    "اكتب الآن الكائن التالي فقط، بمفاتيحه الحرفية:",
    '{"title":"...","logline":"...","summary":"...","genre":"...","tone":"...","format":"...","visualStyle":"...","style_lock":{"palette":["#hex","#hex","#hex","#hex"],"descriptor":"...","negative":"..."},"rules":[{"key":"...","value":"..."}],"characters":[{"name":"...","role":"protagonist","bio":"...","voice_card":{"style":"...","vocabulary":"...","tics":"..."},"appearance_prompt":"..."}],"scene":{"title":"...","beat":"...","blocks":[{"type":"action","text":"..."}]}}',
    "",
    "## المشهد الافتتاحي",
    input.format === "prose"
      ? "أسلوب prose: من 4 إلى 6 مقاطع action فقط، بلا حوار ولا أسماء متحدثين، وسرد بصيغة الماضي القريب."
      : input.format === "manga"
        ? "أسلوب manga: من 5 إلى 8 كتل تخلط action و dialogue، وكل حوار من بطاقة صوت صاحبه، ويمكن استخدام transition واحدة."
        : "أسلوب script: من 5 إلى 8 كتل تخلط action و dialogue، مع parenthetical واحدة أو اثنتين قصيرتين.",
    "طول الكتلة: من سطر إلى سطرين، وكل كتلة صورة أو صوت يمكن رسمه.",
    "",
    "## قواعد إضافية",
    "- logline: جملة واحدة تصلح غلافًا.",
    "- summary: فقرة من 3 إلى 5 جمل عن الحبكة وحدود العالم.",
    "- palette: من 3 إلى 5 ألوان HEX تناسب ستايل الرسم والنبرة.",
    "- لا تنسخ فكرة الكاتب حرفيًا في كل حقل: وسّعها وأضف تفصيلًا واحدًا جديدًا على الأكثر.",
  ].join("\n");

  return { system, messages: [{ role: "user", content }] };
}

export interface RoleplayPromptInput {
  project: Project;
  characters: Character[];
  scene: Scene;
  transcript: { role: string; speaker_name?: string; text: string }[];
  message?: string;
  mode: "open" | "reply";
}

export function buildRoleplayPrompt(input: RoleplayPromptInput): {
  system: string;
  messages: AiMessage[];
} {
  const protagonist = input.characters.filter((c) => c.role === "protagonist");
  const protagonistNames = protagonist.map((c) => c.name).join("، ") || "الشخصية الرئيسية";
  const others = input.characters.filter((c) => c.role !== "protagonist");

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
    "- اكتب بحس سينمائي: تفصيل حسي واحد، ثم حوار، ثم صمت أو حركة. من 4 إلى 7 جمل، وبلا عناوين ولا نقاط.",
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
        ].join("\n")
      : [
          history ? `ما جرى حتى الآن (آخر اللحظات فقط، لا تعده):\n${history}` : "",
          `آخر تصرف من الكاتب: ${input.message ?? ""}`,
          "تابع من هذه اللحظة بالضبط: رد فعل المكان والشخصيات الأخرى، بلا إعادة سرد لما جرى.",
          "أنهِ على ضغط جديد، لا على خلاصة.",
        ]
          .filter(Boolean)
          .join("\n");

  return { system, messages: [{ role: "user", content }] };
}

export function buildCharacterLinePrompt(input: {
  project: Project;
  character: Character;
  scene: Scene;
  transcript: { role: string; speaker_name?: string; text: string }[];
}): { system: string; messages: AiMessage[] } {
  const { project, character, scene } = input;
  const system = [
    WRITER_IDENTITY,
    "",
    `أنت ${character.name} (${ROLE_LABEL[character.role]}) في مشهد حي.`,
    character.bio ? `من أنت: ${character.bio}` : "",
    formatVoiceCard(character, true),
    "",
    HARD_RULES,
    "",
    "## العالم",
    worldBlock(project, scene),
    "",
    "قواعد السطر:",
    "- سطر واحد فقط بصوتك، بلا اسم قبل الجملة، وبلا وصف حركة أكثر من ثلاث كلمات.",
    "- 30 كلمة كحد أقصى. جملة قصيرة أفضل من شرح.",
    "- قل أقل مما تعرف. لا تشرح المشاعر ولا تروي الماضي.",
    "- ردّ على ما قاله البطل بالضبط، لا على المشهد كله.",
  ]
    .filter(Boolean)
    .join("\n");

  const history = formatTranscript(input.transcript, 6);

  return {
    system,
    messages: [
      {
        role: "user",
        content: [
          history ? `ما جرى حتى الآن:\n${history}` : "",
          "قل سطرك الآن، بصوت الشخصية فقط. بلا اسم، بلا مقدمة.",
        ]
          .filter(Boolean)
          .join("\n"),
      },
    ],
  };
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
}

/**
 * Asks for the short Arabic lines that go inside the blank balloons the image
 * model drew. The answer is strict JSON so the overlay can place each line
 * without guessing where one speaker stops and the next starts.
 */
export function buildBubblesPrompt(input: BubblesPromptInput): {
  system: string;
  messages: AiMessage[];
} {
  const { project, characters, scene } = input;

  const system = [
    "أنت كاتب حوار مانجا عربي. تكتب النص الذي يوضع داخل فقاعات مرسومة على لوحة واحدة.",
    "قاعدة الشكل: JSON صحيح فقط. لا نص قبله ولا بعده. لا تعليق ولا شرح.",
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
  ]
    .filter(Boolean)
    .join("\n");

  const content = [
    "اكتب من 3 إلى 5 فقاعات حوار قصيرة، وفقاعة تعليق سردي واحدة إن احتاج المشهد.",
    "قواعد:",
    "- كل نص جملة واحدة: 90 حرفًا كحد أقصى. بلا مقدمات ولا شرح.",
    "- الحوار بصوت الشخصية من بطاقة صوتها، وبلا اسم المتحدث داخل النص.",
    "- الفقاعات تكمل آخر سطر في المشهد، ولا تعيده.",
    "- لا تكتب وصف مشهد داخل فقاعة الحوار.",
    'أخرج JSON فقط بهذا الشكل: {"bubbles":[{"kind":"bubble","speaker":"اسم الشخصية","text":"النص"},{"kind":"caption","text":"نص التعليق"}]}',
    'kind إما "bubble" (حوار) أو "caption" (تعليق سردي).',
  ].join("\n");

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
