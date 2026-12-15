import type { Character, CharacterRole, Project, Scene } from "@/lib/data/types";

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
const ARABIC_DIACRITICS = /[\u064B-\u065F\u0670\u0640]/g;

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

/** Cuts at a word boundary, never in the middle of a word. */
function clipWords(value: string, max: number): string {
  const text = value.trim();
  if (max <= 0) return "";
  if (text.length <= max) return text;
  const cut = text.slice(0, max);
  const space = cut.lastIndexOf(" ");
  return (space > 0 ? cut.slice(0, space) : cut).replace(/[,;:.\-]+$/, "").trim();
}

/**
 * Words that usually mean a visual tag was cut off mid-phrase. The old tag
 * generator stopped at a fixed word count, which could leave a dangling
 * modifier such as "small brass" instead of a complete look.
 */
const INCOMPLETE_TAG_ENDINGS = new Set([
  "a",
  "an",
  "the",
  "this",
  "that",
  "these",
  "those",
  "his",
  "her",
  "their",
  "its",
  "my",
  "your",
  "our",
  "and",
  "or",
  "but",
  "with",
  "without",
  "of",
  "in",
  "on",
  "at",
  "to",
  "for",
  "from",
  "by",
  "as",
  "into",
  "onto",
  "over",
  "under",
  "near",
  "beside",
  "behind",
  "through",
  "around",
  "across",
  "against",
  "between",
  "among",
  "like",
  "than",
  "while",
  "when",
  "wearing",
  "holding",
  "carrying",
  "has",
  "have",
  "had",
  "is",
  "are",
  "was",
  "were",
  "be",
  "being",
  "looks",
  "looking",
  "appears",
  "appearing",
  "seems",
  "seeming",
  "small",
  "large",
  "big",
  "little",
  "tiny",
  "huge",
  "tall",
  "short",
  "long",
  "thin",
  "thick",
  "young",
  "old",
  "slim",
  "muscular",
  "pale",
  "dark",
  "light",
  "fair",
  "tan",
  "black",
  "white",
  "red",
  "blue",
  "green",
  "yellow",
  "orange",
  "purple",
  "pink",
  "gray",
  "grey",
  "silver",
  "gold",
  "golden",
  "bronze",
  "brass",
  "copper",
  "steel",
  "iron",
  "leather",
  "silk",
  "cotton",
  "wool",
  "linen",
  "denim",
  "metal",
  "wooden",
  "glass",
  "plastic",
  "velvet",
  "satin",
  "fur",
  "striped",
  "plaid",
  "checkered",
  "patterned",
  "embroidered",
  "torn",
  "faded",
  "worn",
  "ragged",
]);

function tagWord(value: string): string {
  return value.toLowerCase().replace(/^[^a-z0-9]+|[^a-z0-9-]+$/g, "");
}

/** Removes a dangling modifier at the end of a visual tag. */
export function cleanVisualTag(value: string): string {
  if (!value) return "";
  const words = value.replace(/\s+/g, " ").trim().split(" ").filter(Boolean);
  while (words.length > 0) {
    const last = words[words.length - 1];
    const key = tagWord(last);
    if (!key || INCOMPLETE_TAG_ENDINGS.has(key) || /[-–—]$/.test(last)) {
      words.pop();
      continue;
    }
    break;
  }
  return words
    .join(" ")
    .replace(/^[,;:.\-–—]+|[,;:.\-–—]+$/g, "")
    .trim();
}

/** True when a cached tag ends mid-phrase or was cut by the old word cap. */
export function looksTruncatedVisualTag(value: string): boolean {
  const raw = value.replace(/\s+/g, " ").trim();
  if (!raw) return false;
  if (/[-–—,;:]$/.test(raw) || /(?:\.\.\.|…)$/.test(raw)) return true;
  const normalized = raw.replace(/^[,;:.\-–—]+|[,;:.\-–—]+$/g, "").trim();
  const cleaned = cleanVisualTag(normalized);
  if (!cleaned || cleaned !== normalized) return true;
  return cleaned.split(" ").filter(Boolean).length >= 20;
}

function normalizeArabic(value: string): string {
  return value
    .replace(ARABIC_DIACRITICS, "")
    .replace(/[أإآٱ]/g, "ا")
    .replace(/[ىئ]/g, "ي")
    .replace(/ة/g, "ه")
    .replace(/\s+/g, " ")
    .trim();
}

/** Every character who speaks, acts or is named in this scene. */
export function presentCharacters(scene: Scene, characters: Character[]): Character[] {
  const ids = new Set<string>();
  const names = new Set<string>();
  for (const block of scene.blocks) {
    if (block.character_id) ids.add(block.character_id);
    if (block.speaker_name) names.add(normalizeArabic(block.speaker_name));
  }
  // Only the visual beat and action lines count: a character who is only
  // named inside dialogue or mentioned off-screen must not be drawn.
  const visualText = scene.blocks
    .filter((block) => block.type !== "dialogue")
    .map((block) => block.text)
    .join("\n");
  const haystack = normalizeArabic(
    [scene.title, scene.beat, scene.summary, visualText].join("\n"),
  );

  const present = characters.filter((character) => {
    const name = normalizeArabic(character.name);
    if (!name) return false;
    if (ids.has(character.id) || names.has(name)) return true;
    if (haystack.includes(name)) return true;
    // A two-part name can appear by one part in the scene text.
    return name
      .split(" ")
      .filter((part) => part.length >= 3)
      .some((part) => haystack.includes(part));
  });
  if (present.length > 0) return present;

  // A scene with no dialogue yet still needs its lead in the frame.
  const lead = characters.find((character) => character.role === "protagonist");
  return lead ? [lead] : [];
}

const CAST_ROLE_LABEL: Record<CharacterRole, string> = {
  protagonist: "the protagonist",
  antagonist: "the antagonist",
  ally: "an ally",
  mentor: "the mentor",
  other: "a supporting character",
};

function castBlock(scene: Scene, characters: Character[], maxLook: number): string {
  return presentCharacters(scene, characters)
    .map((character) => {
      // visual_tag is the batch-generated English look; appearance_prompt may
      // be Arabic and survives only when it already holds an English look.
      const tag = cleanVisualTag(englishOnly(character.visual_tag || ""));
      const look =
        cleanVisualTag(clipWords(tag, maxLook)) ||
        cleanVisualTag(clipWords(englishProse(character.appearance_prompt, 2), maxLook));
      const name =
        englishOnly(character.name) || CAST_ROLE_LABEL[character.role] || "a character";
      if (!look && !name) return "";
      return look ? `${name}: ${look}` : name;
    })
    .filter(Boolean)
    .join("\n");
}

function scriptBeats(scene: Scene, maxChars: number): string {
  const lines: string[] = [];
  let used = 0;
  for (const block of scene.blocks.slice(0, 14)) {
    const text = clipWords(englishProse(block.text, 2), 110);
    if (!text) continue;
    let line = "";
    if (block.type === "dialogue") {
      const speaker = englishOnly(block.speaker_name || "") || "a character";
      line = `- speech from ${speaker}: ${text}`;
    } else if (block.type !== "transition") {
      line = `- ${text}`;
    }
    if (!line) continue;
    const remaining = maxChars - used;
    if (line.length > remaining) {
      if (remaining >= 32) {
        lines.push(clipWords(line, remaining));
      }
      break;
    }
    lines.push(line);
    used += line.length + 1;
  }
  return lines.join("\n");
}

const ART_DIRECTION =
  "Manga/comic print illustration: crisp ink linework, accurate anatomy, natural facing directions, expressive faces, one key light, readable silhouette, props placed exactly as written.";

const CLEAR_SPACE_RULE =
  "Leave empty space in the upper-left and upper-right corners for speech balloons; keep faces out of both corners. Draw no bubbles, boxes, letters, numbers, text, watermark, signature or logo.";

const NEGATIVE_RULE =
  "no speech bubbles, no dialogue boxes, no text, no letters, no numbers, no captions, no watermark, no signature, no logo, clean borderless illustration only";

export function buildMangaImagePrompt(input: {
  project: Project;
  scene: Scene;
  characters: Character[];
}): string {
  const { project, scene, characters } = input;
  const castList = presentCharacters(scene, characters);
  // Share the cast budget fairly so every character stays in the prompt.
  const perLook =
    castList.length > 0
      ? Math.max(55, Math.min(180, Math.floor(360 / castList.length)))
      : 180;
  const cast = castBlock(scene, characters, perLook);
  const beats = scriptBeats(scene, 180);

  const palette = clipWords(englishOnly(project.style_lock.palette.join(" ")), 55);
  // Prefer the generated English style tag; the Arabic descriptor is stripped.
  const styleDescriptor =
    clipWords(englishOnly(project.world_style_tag || ""), 90) ||
    clipWords(englishProse(project.style_lock.descriptor, 2), 90);
  const styleNegative = clipWords(englishProse(project.style_lock.negative, 2), 70);

  // A saved English visual brief describes this exact scene (setting, props,
  // action), so it is the best source for STORY/BEAT on a fallback draw.
  const brief = englishProse(scene.visual_brief || "", 3);
  const briefLabel = (label: string): string => {
    if (!brief) return "";
    const match = brief.match(
      new RegExp(
        `${label}\\s*:\\s*([\\s\\S]*?)(?=\\s+(?:STORY|BEAT|SCRIPT BEATS|CAST|ART STYLE|PALETTE|AVOID)\\s*:|$)`,
        "i",
      ),
    );
    return match?.[1]?.replace(/\s+/g, " ").trim() || "";
  };
  const briefSentences = brief
    ? brief
        .split(/[.!?]+(?:\s+|$)/)
        .map((sentence) => sentence.trim())
        .filter(Boolean)
    : [];
  const storyFromBrief = clipWords(
    briefLabel("STORY") || briefSentences[0] || "",
    110,
  );
  const beatFromBrief = clipWords(
    briefLabel("BEAT") ||
      (briefSentences.length > 1 ? briefSentences.slice(1).join(". ") : ""),
    170,
  );

  // Scene prose is used when it is written in English. Arabic prose is not
  // stripped to fragments; the English cast looks and style carry the panel.
  const beatEn = clipWords(englishProse(scene.beat, 1), 170);
  const summaryEn = clipWords(englishProse(scene.summary, 2), 170);
  const firstBlockEn = clipWords(
    scene.blocks.map((block) => englishProse(block.text, 2)).find(Boolean) || "",
    130,
  );
  const titleEn = clipWords(englishProse(scene.title, 1), 110);
  const projectTitleEn = clipWords(englishProse(project.title, 1), 110);
  const castHint = castList
    .map((character) => englishOnly(character.name))
    .filter(Boolean)
    .slice(0, 2)
    .join(" and ");
  const sceneFallback = castHint
    ? `The written scene moment with ${castHint}: camera on the action, natural facing directions, props in hand, setting around them.`
    : "The written scene moment: camera on the action, natural facing directions, props in hand, setting around them.";

  const storyLine = clipWords(
    storyFromBrief || beatEn || summaryEn || firstBlockEn || titleEn || projectTitleEn || sceneFallback,
    110,
  );
  const beatLine = clipWords(
    beatFromBrief || beatEn || summaryEn || firstBlockEn || storyLine,
    170,
  );

  // Trim the least important sections first; STORY, BEAT, SCRIPT BEATS and
  // CAST stay intact for as long as the prompt budget allows.
  const sections: { text: string; trimRank: number }[] = [
    { text: ART_DIRECTION, trimRank: 0 },
    {
      text: "LAYOUT: one focused panel, clear focal point, readable silhouette.",
      trimRank: 0,
    },
    { text: CLEAR_SPACE_RULE, trimRank: 0 },
    { text: `STORY: ${storyLine}`, trimRank: 7 },
    { text: `BEAT: ${beatLine}`, trimRank: 6 },
    { text: `SCRIPT BEATS:\n${beats || `- ${beatLine}`}`, trimRank: 5 },
    {
      text: `CAST (draw each one with the exact outfit, colours and hair written here):\n${
        cast || "no named character; draw the setting and the mood only"
      }`,
      trimRank: 0,
    },
    {
      text: `ART STYLE: ${styleDescriptor || "classic comic ink, mood set by the scene"}`,
      trimRank: 4,
    },
    ...(palette ? [{ text: `PALETTE: ${palette}`, trimRank: 3 }] : []),
    ...(styleNegative ? [{ text: `AVOID: ${styleNegative}`, trimRank: 2 }] : []),
    {
      text: `AVOID: ${NEGATIVE_RULE}, any Arabic letters, any frame around the whole page, blurry linework.`,
      trimRank: 1,
    },
  ];

  // Never slice the joined prompt blindly: that used to cut CAST mid-character.
  let prompt = sections.map((section) => section.text).join("\n");
  while (prompt.length > MAX_PROMPT) {
    const candidates = sections
      .map((section, index) => ({ index, section }))
      .filter(
        ({ section }) =>
          section.trimRank > 0 &&
          section.text.length > 32 &&
          !section.text.startsWith("CAST"),
      )
      .sort(
        (a, b) =>
          a.section.trimRank - b.section.trimRank ||
          b.section.text.length - a.section.text.length,
      );
    const target = candidates[0];
    if (!target) break;
    const overflow = prompt.length - MAX_PROMPT;
    const nextLength = Math.max(32, target.section.text.length - overflow - 4);
    const trimmed = clipWords(target.section.text, nextLength);
    if (!trimmed || trimmed === target.section.text) break;
    target.section.text = trimmed;
    prompt = sections.map((section) => section.text).join("\n");
  }

  // Safety net: strip Arabic line by line so labels and line breaks survive.
  const safe = hasArabic(prompt)
    ? prompt
        .split("\n")
        .map((line) => englishOnly(line))
        .filter(Boolean)
        .join("\n")
    : prompt;
  return safe.length > MAX_PROMPT ? safe.slice(0, MAX_PROMPT) : safe;
}
