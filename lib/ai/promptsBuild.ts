import type {
  Block,
  CanonProposalItem,
  Character,
  Project,
  Scene,
} from "@/lib/data/types";
import type { AiMessage } from "./types";
import { buildMangaImagePrompt } from "./prompts/image";

/**
 * Prompt composition lives on the server, next to the keys. The browser sends
 * ids and a task; it never sends the World Bible, the style lock or the
 * transcript, so a user cannot rewrite the rules of the assistant by editing a
 * request body.
 */

/** The model marks optional canon updates with this line; the server strips it. */
export const CANON_MARKER = "<<<CANON>>>";

const LANGUAGE_RULES: Record<Project["language_mode"], string> = {
  ar: "اكتب بالعربية الفصحى الحديثة فقط.",
  en: "Write in English only.",
  mixed:
    "اكتب بالعربية، واسمح بمصطلحات إنجليزية داخل الحوار فقط عندما تكون طبيعية للشخصية (كما يفعل متحدث حقيقي). لا تترجم المصطلح ثم تكتب أصله بين قوسين.",
};

function canonBlock(project: Project): string {
  if (project.canon.length === 0) return "لا توجد حقائق مقررة بعد.";
  return project.canon
    .map((fact) => `- ${fact.key}: ${fact.value}`)
    .join("\n");
}

function characterBlock(characters: Character[]): string {
  if (characters.length === 0) return "لا توجد شخصيات معرّفة.";
  return characters
    .map((character) =>
      [
        `### ${character.name} (${character.role})`,
        character.bio ? `السيرة: ${character.bio}` : "",
        character.voice_card.style ? `الأسلوب: ${character.voice_card.style}` : "",
        character.voice_card.vocabulary
          ? `المفردات: ${character.voice_card.vocabulary}`
          : "",
        character.voice_card.tics ? `العلامة الصوتية: ${character.voice_card.tics}` : "",
      ]
        .filter(Boolean)
        .join("\n"),
    )
    .join("\n\n");
}

function sceneBlock(scene: Scene): string {
  const script = scene.blocks
    .map((block) => `[${block.type}] ${block.speaker_name ? `${block.speaker_name}: ` : ""}${block.text}`)
    .join("\n");

  return [
    `العنوان: ${scene.title || "(بلا عنوان)"}`,
    `الفكرة (beat): ${scene.beat || "(فارغة)"}`,
    scene.summary ? `الملخص: ${scene.summary}` : "",
    script ? `النص الحالي:\n${script}` : "النص الحالي: فارغ.",
  ]
    .filter(Boolean)
    .join("\n");
}

const SHARED_RULES = `أنت مساعد كتابة سيناريو داخل تطبيق يسمح للمستخدم بالكتابة اليدوية دائمًا.
قواعد صارمة:
1. لا تخترع حقائق تناقض "الكتاب المقدس" المرفق.
2. لا تكتب مشاهد أو حوارًا لشخصيات غير مذكورة.
3. لا تشرح ما تفعله، ولا تكتب مقدمات أو اعتذارات. أخرج النص المطلوب فقط.
4. أي معلومة جديدة تريد إضافتها إلى العالم تُقترح، لا تُفرض.`;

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
    SHARED_RULES,
    "",
    `المشروع: ${project.title}`,
    project.logline ? `اللوغلاين: ${project.logline}` : "",
    `النوع: ${project.genre} · النبرة: ${project.tone}`,
    LANGUAGE_RULES[project.language_mode],
    "",
    "## الكتاب المقدس (حقائق مقررة)",
    canonBlock(project),
    "",
    "## الشخصيات",
    characterBlock(characters),
    "",
    "## المشهد",
    sceneBlock(scene),
  ]
    .filter(Boolean)
    .join("\n");

  const taskInstruction =
    input.task === "block" && block
      ? [
          `اكتب بديلًا واحدًا لكتلة من نوع "${block.type}" في هذا المشهد.`,
          block.type === "dialogue" && block.speaker_name
            ? `المتحدث: ${block.speaker_name}.`
            : "",
          block.text ? `النص الحالي للكتلة: ${block.text}` : "",
          "أعد النص الجديد فقط، دون اسم المتحدث ودون علامات اقتباس خارجية إذا كانت الكتلة حوارًا.",
          "اجعل الطول قريبًا من الكتلة الحالية (± سطرين).",
        ]
      : [
          "اقترح تحسينًا للمشهد ككل: حافظ على بنيته وأحداثه، وقوِّ الحوار والوصف.",
        ];

  const content = [
    ...taskInstruction,
    input.instruction ? `توجيه المستخدم: ${input.instruction}` : "",
    input.withCanon ? canonProtocol(project, scene) : "",
  ]
    .filter(Boolean)
    .join("\n");

  return { system, messages: [{ role: "user", content }] };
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
  ].join("\n");
}

export interface SparkPromptInput {
  project: Project;
  characters: Character[];
}

/** One short creative spark a day: a hook, not a scene, and never canon changes. */
export function buildSparkPrompt(input: SparkPromptInput): {
  system: string;
  messages: AiMessage[];
} {
  const { project, characters } = input;

  const system = [
    SHARED_RULES,
    "",
    "أنت مساعد قصصي يعطي شرارة يومية قصيرة لكاتب سيناريو.",
    `المشروع: ${project.title}`,
    project.logline ? `اللوغلاين: ${project.logline}` : "",
    `النوع: ${project.genre} · النبرة: ${project.tone}`,
    LANGUAGE_RULES[project.language_mode],
    "",
    "## الكتاب المقدس (حقائق مقررة)",
    canonBlock(project),
    "",
    "## الشخصيات",
    characterBlock(characters),
  ]
    .filter(Boolean)
    .join("\n");

  const content = [
    "اكتب «شرارة اليوم»: فكرة أو التفافة حبكة واحدة، من سطرين إلى ثلاثة أسطر.",
    "اجعلها محددة وقابلة للكتابة في مشهد واحد، واربطها بحقيقة من الكتاب المقدس أو بشخصية.",
    "لا تكتب عنوانًا، ولا تشرح، ولا تقترح تعديلات على الكتاب المقدس.",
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

  const system = [
    SHARED_RULES,
    "",
    "أنت مشرف مشهد تفاعلي (عيش المشهد). المستخدم يلعب دور البطل.",
    `البطل يلعبه المستخدم واسمه: ${protagonistNames}.`,
    "قواعد إلزامية:",
    `- لا تكتب أبدًا حوارًا أو فعلًا أو قرارًا لـ ${protagonistNames}. لا تنطق بلسانه ولا تصف ما يفعله.`,
    "- صف فقط العالم، والمكان، وردود فعل الشخصيات الأخرى.",
    "- تحدث بصوت الشخصيات الأخرى فقط، وبأسلوبها من بطاقة الصوت.",
    "- لا تقرر نتيجة الصراع. اترك القرار للمستخدم.",
    "- اجعل الرد من ثلاث إلى ست جمل.",
    "",
    `المشروع: ${input.project.title}`,
    `المشهد: ${input.scene.title} — ${input.scene.beat}`,
    LANGUAGE_RULES[input.project.language_mode],
    "",
    "## الشخصيات",
    characterBlock(input.characters),
  ].join("\n");

  const history = input.transcript
    .slice(-8)
    .map((turn) =>
      turn.role === "user"
        ? `البطل: ${turn.text}`
        : `${turn.speaker_name ?? "المشرف"}: ${turn.text}`,
    )
    .join("\n");

  const content =
    input.mode === "open"
      ? "افتح المشهد الآن: صف اللحظة الأولى والضغط الموجود في المكان، دون أن تتحرك مكان البطل."
      : [
          history ? `ما جرى حتى الآن:\n${history}` : "",
          `آخر تصرف من البطل: ${input.message ?? ""}`,
          "تابع المشهد برد فعل العالم والشخصيات الأخرى فقط.",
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
    SHARED_RULES,
    "",
    `أنت ${character.name} في مشهد تفاعلي.`,
    character.bio ? `السيرة: ${character.bio}` : "",
    character.voice_card.style ? `الأسلوب: ${character.voice_card.style}` : "",
    character.voice_card.tics ? `العلامة الصوتية: ${character.voice_card.tics}` : "",
    "أخرج سطرًا واحدًا فقط بصوت الشخصية، بلا اسم، بلا وصف حركة طويل، بحد أقصى 30 كلمة.",
    `المشهد: ${scene.title} — ${scene.beat}`,
    LANGUAGE_RULES[project.language_mode],
  ]
    .filter(Boolean)
    .join("\n");

  const history = input.transcript
    .slice(-6)
    .map((turn) =>
      turn.role === "user" ? `البطل: ${turn.text}` : `${turn.speaker_name ?? "المشرف"}: ${turn.text}`,
    )
    .join("\n");

  return {
    system,
    messages: [{ role: "user", content: history || "ابدأ بجملة قصيرة تضع الضغط على البطل." }],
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
    SHARED_RULES,
    "",
    "أنت تكتب نص الفقاعات فوق لوحة مانجا مرسومة. الصورة فيها فقاعات فارغة، وأنت تكتب ما يُكتب داخلها بالعربية.",
    `المشروع: ${project.title}`,
    project.logline ? `اللوغلاين: ${project.logline}` : "",
    `النوع: ${project.genre} · النبرة: ${project.tone}`,
    LANGUAGE_RULES[project.language_mode],
    "",
    "## الشخصيات",
    characterBlock(characters),
    "",
    "## المشهد",
    sceneBlock(scene),
  ]
    .filter(Boolean)
    .join("\n");

  const content = [
    "اكتب من 3 إلى 5 فقاعات حوار قصيرة، وفقاعات تعليق سردي إن احتاج المشهد.",
    "قواعد:",
    "- كل نص جملة واحدة قصيرة: 90 حرفًا كحد أقصى. بلا مقدمات ولا شرح.",
    "- الحوار بصوت الشخصية وبأسلوبها من بطاقة الصوت، وبلا اسم المتحدث داخل النص.",
    'أخرج JSON فقط، بلا أي كلام قبله أو بعده، بهذا الشكل: {"bubbles":[{"kind":"bubble","speaker":"اسم الشخصية","text":"النص"},{"kind":"caption","text":"نص التعليق"}]}',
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
