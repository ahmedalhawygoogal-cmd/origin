import type { Block, Character, Project, Scene } from "@/lib/data/types";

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
    full = `ينكسر الصمت على صوت بعيد، ثم يعود. ${
      beat || "المكان ينتظر قرارك"
    }. ${character ? `${character.name} يقيس المسافة بينك وبين الباب نظرة واحدة.` : ""}`;
  } else {
    full = "«قل ما عندك. لكن لا تتوقع أن يبقى هذا بيننا.»";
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

/** Deterministic prompt text so the image panel can show exactly what got sent. */
export function composeImagePrompt(
  scene: Scene,
  project: Project,
  characters: Character[],
): string {
  const cast = characters
    .filter((character) =>
      scene.blocks.some((block) => block.character_id === character.id),
    )
    .map((character) => character.appearance_prompt)
    .filter(Boolean);

  const action = scene.blocks
    .filter((block) => block.type === "action")
    .map((block) => block.text)
    .join(" ");

  return [
    scene.beat || scene.title,
    action ? `اللقطة: ${action}` : "",
    cast.length ? `الشخصيات: ${cast.join(" | ")}` : "",
    `الأسلوب: ${project.style_lock.descriptor}`,
    `لوحة الألوان: ${project.style_lock.palette.join(" ")}`,
    `تجنّب: ${project.style_lock.negative}`,
  ]
    .filter(Boolean)
    .join("\n");
}
