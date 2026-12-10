import type { Character, Project, Scene } from "@/lib/data/types";

/**
 * The Manga page prompt.
 *
 * The image model gets a full page brief — layout, cast, ink style — and one
 * hard rule: every speech balloon and caption box must stay completely blank.
 * Arabic is never drawn by the model, so it can never be mangled; the writer
 * places real Arabic text in the overlay afterwards.
 *
 * Flux rejects any field except `prompt` and stops at 2048 characters, so this
 * string is plain text and is hard-capped below that limit.
 */

const MAX_PROMPT = 2000;

/** One line per cast member, keyed by the name the writer uses. */
function castBlock(scene: Scene, characters: Character[]): string {
  const speakers = new Set(
    scene.blocks
      .filter((block) => block.type === "dialogue")
      .map((block) => block.character_id)
      .filter((id): id is string => Boolean(id)),
  );

  const rows = characters
    .filter((character) => speakers.has(character.id) || character.role === "protagonist")
    .slice(0, 4)
    .map((character) => {
      const look = character.appearance_prompt.slice(0, 220);
      const line = `${character.name}: ${look}`;
      return look ? line : character.name;
    })
    .filter(Boolean);

  return rows.join("\n");
}

function scriptBeats(scene: Scene): string {
  return scene.blocks
    .slice(0, 14)
    .map((block) => {
      if (block.type === "dialogue") {
        return `- speech from ${block.speaker_name || "a character"}: ${block.text.slice(0, 140)}`;
      }
      if (block.type === "transition") return "";
      return `- ${block.text.slice(0, 160)}`;
    })
    .filter(Boolean)
    .join("\n");
}

const BALLOON_RULE = [
  "SPEECH BALLOONS (mandatory and critical):",
  "Draw 2 to 4 large empty white speech balloons with clean black outlines and smooth tapered tails that point at the speaking characters, plus 1 empty white rectangular caption box in a top corner.",
  "Every balloon and the caption box must be COMPLETELY EMPTY inside: pure flat white.",
  "No text, no letters, no words, no numbers, no punctuation, no symbols, no pseudo-letters, no fake glyphs, no gibberish, no watermark, no signature, no logo, no captions drawn on the art.",
  "Leave generous white space inside each balloon so real Arabic lettering can be placed later.",
].join(" ");

export function buildMangaImagePrompt(input: {
  project: Project;
  scene: Scene;
  characters: Character[];
}): string {
  const { project, scene, characters } = input;
  const cast = castBlock(scene, characters);
  const beats = scriptBeats(scene);

  const prompt = [
    "Manga / comic page artwork, black ink linework, hand-drawn, screentone shading, high contrast, detailed faces, dynamic camera angle, dramatic cinematic lighting, clean panel border, print-ready.",
    "LAYOUT: a single dramatic widescreen splash panel with an inset close-up panel, strong diagonal composition, clear depth.",
    BALLOON_RULE,
    `STORY: ${(scene.title || project.title).slice(0, 160)}`,
    scene.summary ? `SUMMARY: ${scene.summary.slice(0, 420)}` : "",
    scene.beat ? `BEAT: ${scene.beat.slice(0, 420)}` : "",
    beats ? `SCRIPT BEATS:\n${beats}` : "",
    cast ? `CAST (keep their look consistent):\n${cast}` : "",
    `ART STYLE: ${project.style_lock.descriptor.slice(0, 320) || "classic manga ink"}`,
    project.style_lock.palette.length
      ? `PALETTE: ${project.style_lock.palette.join(" ")}`
      : "",
    project.style_lock.negative
      ? `AVOID: ${project.style_lock.negative.slice(0, 240)}`
      : "",
    "AVOID: any readable text, any Arabic letters, any Latin letters, any UI, any frame around the whole page, blurry linework.",
  ]
    .filter(Boolean)
    .join("\n");

  return prompt.length > MAX_PROMPT ? prompt.slice(0, MAX_PROMPT) : prompt;
}
