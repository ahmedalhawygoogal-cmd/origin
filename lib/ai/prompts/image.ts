import type { Character, Project, Scene } from "@/lib/data/types";

/**
 * The fallback manga panel prompt, used only when the visual director is not
 * configured or does not answer.
 *
 * The image model draws art and nothing else: no balloons, no caption boxes, no
 * letters. The Arabic dialogue lives in the overlay, so a drawn balloon would
 * sit empty under the real one. The model is asked for clear headroom in the
 * upper corners, which is where the overlay places the balloons.
 *
 * Flux rejects any field except `prompt` and stops at 2048 characters, so this
 * string is plain text and is hard-capped below that limit.
 */

const MAX_PROMPT = 2000;

/** Only the characters who actually appear in this scene, never the full cast. */
function castBlock(scene: Scene, characters: Character[]): string {
  const speakers = new Set<string>();
  const names = new Set<string>();
  for (const block of scene.blocks) {
    if (block.character_id) speakers.add(block.character_id);
    if (block.speaker_name) names.add(block.speaker_name.trim());
  }

  const present = characters.filter(
    (character) => speakers.has(character.id) || names.has(character.name.trim()),
  );
  const cast =
    present.length > 0
      ? present.slice(0, 4)
      : characters.filter((character) => character.role === "protagonist").slice(0, 1);

  return cast
    .map((character) => {
      const look = character.appearance_prompt.slice(0, 220);
      return look ? `${character.name}: ${look}` : character.name;
    })
    .filter(Boolean)
    .join("\n");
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

const CLEAR_SPACE_RULE = [
  "FRAME AND NEGATIVE SPACE (mandatory):",
  "Leave clear headroom and empty sky or background space in the upper left and the upper right corners, so speech balloons can be placed there later.",
  "Never place a face in either upper corner.",
  "Draw NO speech bubbles, NO dialogue boxes, NO empty balloons, NO caption boxes, NO letters, NO numbers, NO text of any language, NO watermark, NO signature and NO logo.",
  "Clean borderless illustration only.",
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
    "Manga / comic panel artwork, black ink linework, hand-drawn, screentone shading, high contrast, detailed faces, dynamic camera angle, dramatic cinematic lighting, print-ready.",
    "LAYOUT: one focused dramatic panel with a strong diagonal composition and clear depth.",
    CLEAR_SPACE_RULE,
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
    "AVOID: any readable text, any Arabic letters, any Latin letters, any empty balloon, any frame around the whole page, blurry linework.",
  ]
    .filter(Boolean)
    .join("\n");

  return prompt.length > MAX_PROMPT ? prompt.slice(0, MAX_PROMPT) : prompt;
}
