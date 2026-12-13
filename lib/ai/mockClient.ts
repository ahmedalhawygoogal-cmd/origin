import type { Block, Character, Project, Scene } from "@/lib/data/types";
import { buildMangaImagePrompt } from "./prompts/image";

export const MOCK_TEXT_PROVIDERS = ["mock-primary", "mock-secondary"] as const;
export const MOCK_IMAGE_PROVIDER = "mock-cinematic";

const sleep = (ms: number) => new Promise((resolve) => setTimeout(resolve, ms));

function abortError() {
  return new DOMException("Aborted", "AbortError");
}

function pick<T>(items: T[], seed: number): T {
  return items[Math.abs(seed) % items.length];
}

function cleanTic(tic: string | undefined): string {
  return (tic ?? "").replace(/[«»"]/g, "").trim();
}

function draftBlockText(
  block: Block,
  scene: Scene,
  characters: Character[],
): string {
  const seed = block.text.length + scene.title.length + scene.order_index;
  const character = characters.find((c) => c.id === block.character_id);
  const name = block.speaker_name || character?.name || "الشخصية";
  const beat = scene.beat || scene.title || "هذه اللحظة";

  switch (block.type) {
    case "dialogue": {
      const tic = cleanTic(character?.voice_card.tics);
      const lines = [
        `«لو كان ما رأيناه صحيحًا، فكل شيء بعد الآن سيتغير.»`,
        `«أنا لا أطلب إذنًا. أطلب دقيقة واحدة قبل أن تقرر.»`,
        `«${tic || "لا شيء هنا بالصدفة."} — وأريد أن تفهم أنني لا أمزح.»`,
      ];
      const line = pick(lines, seed);
      return `${name}: ${line}`.replace(`${name}: `, "");
    }
    case "parenthetical":
      return pick(
        [
          "(بهدوء، وهي تنظر إلى الباب لا إليه)",
          "(صوتها ينخفض درجة واحدة)",
          "(تتوقف قبل أن تكمل الجملة)",
        ],
        seed,
      );
    case "transition":
      return pick(["قطع إلى:", "في الخارج — ليل:", "بعد ساعات:"], seed);
    default: {
      const beats = [
        `الضوء يتحرك أولًا، ثم الصوت. ${beat}`,
        `لا أحد يتحرك. على الشاشة، التفصيل الصغير الذي لا ينتمي إلى مكانه.`,
        `الهواء بارد أكثر مما ينبغي، والخطوة الأولى تُسمع مرتين.`,
      ];
      return pick(beats, seed);
    }
  }
}

export interface MockTextContext {
  scene?: Scene;
  project?: Project;
  characters?: Character[];
  block?: Block;
  speaker?: Character;
  aiLength?: "short" | "balanced" | "detailed";
  roleplayStyle?: "cinematic" | "descriptive";
  aiLanguage?: "fusha" | "simple" | "english";
}

export type MockTask = "block" | "roleplay" | "character";

export interface MockTextResult {
  provider: string;
  text: string;
}

/**
 * Streams a canned-but-plausible response word by word, so the streaming UI,
 * the abort path and the provider-fallback UI are all real in Phase 1.
 * `simulateFailure` forces the first provider to fail before its first token,
 * which is the only point where the router is allowed to switch providers.
 */
export async function streamMockText(
  task: MockTask,
  context: MockTextContext,
  onChunk: (chunk: string) => void,
  options: { signal?: AbortSignal; simulateFailure?: boolean } = {},
): Promise<MockTextResult> {
  const providers = options.simulateFailure
    ? [MOCK_TEXT_PROVIDERS[1]]
    : [MOCK_TEXT_PROVIDERS[0]];

  const lang = context.aiLanguage ?? "fusha";
  const length = context.aiLength ?? "balanced";
  const style = context.roleplayStyle ?? "cinematic";

  let full = "";
  if (task === "block" && context.block && context.scene) {
    full = draftBlockText(
      context.block,
      context.scene,
      context.characters ?? [],
    );
  } else if (task === "roleplay" && context.scene) {
    const character = context.speaker;
    const beat = context.scene.beat || context.scene.title;
    if (lang === "english") {
      full =
        style === "descriptive"
          ? `The room settles into a heavy stillness as distant shadows shift across the floor. ${
              beat || "Every detail waits on your next move"
            }.${character ? ` ${character.name} studies your stance quietly before reacting.` : ""}`
          : `Silence cracks under a sharp echo. ${
              beat || "Time is running out"
            }!${character ? ` ${character.name} locks eyes with you and steps closer.` : ""}`;
    } else if (style === "descriptive") {
      full = `يسكن المكان للحظة، وتتحرك الظلال ببطء على الجدار بينما تتضح ملامح التفاصيل الصغيرة حولك. ${
        beat || "الهدوء يسبق القرار"
      }. ${character ? `${character.name} يتأمل موقفك بهدوء قبل أن يتحرك.` : ""}`;
    } else {
      full = `ينكسر الصمت على صوت حاد ومفاجئ. ${
        beat || "المكان ينتظر قرارك الآن"
      }. ${character ? `${character.name} يقيس المسافة بينك وبين الباب بنظرة خاطفة.` : ""}`;
    }
  } else if (task === "character") {
    if (lang === "english") {
      full = "Say what you came to say, and do not expect mercy.";
    } else if (lang === "simple") {
      full = "احكِ اللي عندك بسرعة، بس لا تتوقع إني أوافق بسهولة.";
    } else {
      full = "«قل ما عندك. لكن لا تتوقع أن يبقى هذا بيننا.»";
    }
  } else {
    if (lang === "english") {
      const base =
        "The air tightens as a sudden shadow cuts across the stone floor. Nobody speaks first, yet every hand moves closer to the edge.";
      full =
        length === "short"
          ? "A sharp shadow cuts across the stone floor."
          : length === "detailed"
            ? `${base} Dust rises in the narrow beam of moonlight while footsteps echo outside the doorway, forcing a split-second choice.`
            : base;
    } else if (lang === "simple") {
      const base =
        "الهواء صار أثقل، والكل يتبادل نظرات سريعة قبل ما يبدأ الكلام. خطوة واحدة غلط الحين بتغيّر كل المشهد.";
      full =
        length === "short"
          ? "ساد صمت ثقيل، والكل ينتظر الحركة الجاية."
          : length === "detailed"
            ? `${base} الضوء الخافت يكشف ملامح التوتر على الوجوه، وصوت الريح برا المكان يزيد الإحساس إن اللحظة الحاسمة قربت.`
            : base;
    } else {
      const base =
        "يتبدّل إيقاع المكان فجأة، وتلتف الأنظار نحو حافة الظلّ قبل أن ينطق أحد بكلمة. كل ثانية تمرّ تضع الثمن على الطاولة.";
      full =
        length === "short"
          ? "يتصلّب الصمت في المكان بانتظار الخطوة التالية."
          : length === "detailed"
            ? `${base} ينساب الضوء البارد عبر الشقوق الحجرية كاشفًا ارتباكًا خفيًا في الوقفة، بينما تقترب الخطوات من الخارج ببطء محسوب.`
            : base;
    }
  }

  const chunks = full.match(/\S+\s*/g) ?? [full];

  for (const chunk of chunks) {
    if (options.signal?.aborted) throw abortError();
    await sleep(18 + Math.floor(Math.random() * 26));
    if (options.signal?.aborted) throw abortError();
    onChunk(chunk);
  }

  return { provider: providers[0], text: full };
}

/**
 * The exact text the image route sends, composed with the same builder, so the
 * panel's preview is never a different prompt from the one that was used.
 */
export function composeImagePrompt(
  scene: Scene,
  project: Project,
  characters: Character[],
): string {
  return buildMangaImagePrompt({ project, scene, characters });
}
