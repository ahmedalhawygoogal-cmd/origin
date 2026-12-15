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
 *
 * Every value here is filtered to English: the scene, the cast and the style
 * lock are Arabic in the database, and a raw Arabic line would reach the image
 * model unchanged. A field that is Arabic is left out whole instead of being
 * stripped into a stray English word, and no label is ever emitted empty.
 */

const MAX_PROMPT = 2000;

const ARABIC_RANGE =
  /[\u0600-\u06FF\u0750-\u077F\u08A0-\u08FF\uFB50-\uFDFF\uFE70-\uFEFF]/;

export function hasArabic(value: string): boolean {
  return ARABIC_RANGE.test(value);
}

/**
 * Drops Arabic runs and keeps the English words around them. Returns "" when
 * nothing readable would remain, so the caller can skip the line instead of
 * sending a row of punctuation to the model.
 */
export function englishOnly(value: string): string {
  if (!value) return "";
  const kept = value
    .replace(new RegExp(`${ARABIC_RANGE.source}+`, "g"), " ")
    .replace(/[«»“”„]/g, " ")
    .replace(/\s+/g, " ")
    .trim();
  return /[A-Za-z0-9]/.test(kept) ? kept : "";
}

/**
 * English text that was written in English, never a fragment left over after
 * Arabic is stripped. Returns "" for Arabic prose, or for a lone stray Latin
 * word (a name, a watermark, a leftover prop) with no readable phrase.
 */
export function englishProse(value: string, minWords = 2): string {
  if (!value) return "";
  const text = value.trim();
  // Mixed or Arabic text is skipped whole: stripping it produces fragments.
  if (hasArabic(text)) return "";
  const kept = englishOnly(text);
  if (!kept) return "";
  const words = kept.split(" ").filter((word) => /[A-Za-z]/.test(word));
  return words.length >= minWords ? kept : "";
}

/** Only the characters who actually appear in this scene, never the full cast. */
/** Cuts at a word boundary, never in the middle of a word. */
function clipWords(value: string, max: number): string {
  const text = value.trim();
  if (text.length <= max) return text;
  const cut = text.slice(0, max);
  const space = cut.lastIndexOf(" ");
  return (space > 0 ? cut.slice(0, space) : cut).replace(/[,;:.\-]+$/, "").trim();
}

/** Every character who speaks, acts or is named in this scene. */
function presentCharacters(scene: Scene, characters: Character[]): Character[] {
  const ids = new Set<string>();
  const names = new Set<string>();
  for (const block of scene.blocks) {
    if (block.character_id) ids.add(block.character_id);
    if (block.speaker_name) names.add(block.speaker_name.trim());
  }
  const haystack = [
    scene.title,
    scene.beat,
    scene.summary,
    ...scene.blocks.map((block) => block.text),
  ].join("\n");

  const present = characters.filter((character) => {
    const name = character.name.trim();
    return (
      ids.has(character.id) ||
      (name.length > 0 && names.has(name)) ||
      (name.length >= 3 && haystack.includes(name))
    );
  });
  if (present.length > 0) return present;

  // A scene with no dialogue yet still needs its lead in the frame.
  const lead = characters.find((character) => character.role === "protagonist");
  return lead ? [lead] : [];
}

function castBlock(scene: Scene, characters: Character[]): string {
  return presentCharacters(scene, characters)
    .map((character) => {
      // visual_tag is the batch-generated English look; appearance_prompt may
      // be Arabic and survives only when it already holds an English look.
      const look =
        clipWords(englishOnly(character.visual_tag || ""), 260) ||
        clipWords(englishProse(character.appearance_prompt, 2), 260);
      const name = englishOnly(character.name);
      if (!look && !name) return "";
      return look ? `${name || "the lead"}: ${look}` : name;
    })
    .filter(Boolean)
    .join("\n");
}

function scriptBeats(scene: Scene): string {
  return scene.blocks
    .slice(0, 14)
    .map((block) => {
      const text = clipWords(englishProse(block.text, 2), 160);
      if (!text) return "";
      if (block.type === "dialogue") {
        const speaker = englishOnly(block.speaker_name || "") || "a character";
        return `- speech from ${speaker}: ${text.slice(0, 140)}`;
      }
      if (block.type === "transition") return "";
      return `- ${text}`;
    })
    .filter(Boolean)
    .join("\n");
}

const CLEAR_SPACE_RULE = [
  "FRAME AND NEGATIVE SPACE (mandatory):",
  "Leave clear headroom and empty sky or background space in the upper left and the upper right corners, so speech balloons can be placed there later.",
  "Never place a face in either upper corner.",
  "Draw NO speech bubbles, NO dialogue boxes, NO empty balloons, NO caption boxes, NO letters, NO numbers, NO text of any language, NO watermark, NO signature and NO logo.",
  "Zero readable text anywhere in the picture.",
  "Clean borderless illustration only.",
].join(" ");

const ART_DIRECTION = [
  "Comic / manga illustration drawn for a printed page: crisp ink linework, hand-drawn shapes, confident tapered strokes, high contrast, print-ready finish.",
  "Camera and composition: a clear focal point with a readable silhouette, and real depth across foreground, midground and background.",
  "Cinematic lighting: one clear key light, a rim light on hair and shoulders, deep shadows, and atmosphere (dust, rain, smoke or haze) that separates the planes.",
  "Colour, lighting and pose follow the art style and the scene below: full colour for a colour style, black-and-white screentone for an ink style. Draw the pose that this beat needs, still or moving.",
  "Detailed expressive faces and accurate anatomy.",
].join(" ");

const NEGATIVE_RULE =
  "no speech bubbles, no dialogue boxes, no text, no letters, no numbers, no captions, no watermark, no signature, no logo, clean borderless illustration only";

export function buildMangaImagePrompt(input: {
  project: Project;
  scene: Scene;
  characters: Character[];
}): string {
  const { project, scene, characters } = input;
  const cast = castBlock(scene, characters);
  const beats = scriptBeats(scene);

  const palette = englishOnly(project.style_lock.palette.join(" "));
  // Prefer the generated English style tag; the Arabic descriptor is stripped.
  const styleDescriptor =
    clipWords(englishOnly(project.world_style_tag || ""), 320) ||
    clipWords(englishProse(project.style_lock.descriptor, 2), 320);
  const styleNegative = clipWords(englishProse(project.style_lock.negative, 2), 240);

  // A saved English visual brief describes this exact scene (setting, props,
  // action), so it is the best source for STORY/BEAT on a fallback draw.
  const brief = englishProse(scene.visual_brief || "", 3);
  const briefSentences = brief
    ? brief
        .split(/[.!?]+\s+/)
        .map((sentence) => sentence.trim())
        .filter(Boolean)
    : [];
  const storyFromBrief = briefSentences[0] ? clipWords(briefSentences[0], 220) : "";
  const beatFromBrief =
    briefSentences.length > 1
      ? clipWords(briefSentences.slice(1).join(". "), 420)
      : "";

  // Scene prose is used only when it is written in English. Arabic prose is not
  // stripped to fragments; the English cast looks and style carry the panel.
  const storyLine =
    storyFromBrief ||
    clipWords(englishProse(scene.title, 1), 160) ||
    clipWords(englishProse(project.title, 1), 160) ||
    `scene ${scene.order_index + 1} of the ${project.genre} ${project.tone} story`;
  const summaryLine = clipWords(englishProse(scene.summary, 2), 420);
  const beatLine =
    beatFromBrief ||
    clipWords(englishProse(scene.beat, 2), 420) ||
    summaryLine ||
    storyLine;

  const prompt = [
    ART_DIRECTION,
    "LAYOUT: one focused dramatic panel with a clear focal point and readable silhouette.",
    CLEAR_SPACE_RULE,
    `STORY: ${storyLine}`,
    summaryLine ? `SUMMARY: ${summaryLine}` : "",
    `BEAT: ${beatLine}`,
    `SCRIPT BEATS:\n${beats || `- ${beatLine}`}`,
    `CAST (draw each one with the exact outfit, colours and hair written here):\n${
      cast || "no named character; draw the setting and the mood only"
    }`,
    `ART STYLE: ${styleDescriptor || "classic comic ink, mood set by the scene"}`,
    palette ? `PALETTE: ${palette}` : "",
    styleNegative ? `AVOID: ${styleNegative}` : "",
    `AVOID: ${NEGATIVE_RULE}, any Arabic letters, any frame around the whole page, blurry linework.`,
  ]
    .filter(Boolean)
    .join("\n");

  const safe = hasArabic(prompt) ? englishOnly(prompt.replace(/\n/g, " . ")) : prompt;
  return safe.length > MAX_PROMPT ? safe.slice(0, MAX_PROMPT) : safe;
}
