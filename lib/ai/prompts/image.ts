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

export const MAX_IMAGE_PROMPT = 1800;
const MAX_PROMPT = MAX_IMAGE_PROMPT;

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

/** Words that cannot end a complete visual sentence. */
const DANGLING_SENTENCE_WORDS = new Set([
  "a",
  "an",
  "the",
  "of",
  "to",
  "in",
  "on",
  "at",
  "for",
  "from",
  "by",
  "with",
  "through",
  "into",
  "onto",
  "over",
  "under",
  "near",
  "beside",
  "behind",
  "around",
  "across",
  "against",
  "between",
  "among",
  "and",
  "or",
  "but",
  "as",
  "while",
  "when",
  "that",
  "which",
  "who",
  "whose",
  "is",
  "are",
  "was",
  "were",
]);

function stripDanglingWords(value: string): string {
  const words = value.trim().split(/\s+/).filter(Boolean);
  while (words.length > 1) {
    const last = words[words.length - 1].toLowerCase().replace(/^[^a-z]+|[^a-z]+$/g, "");
    if (!DANGLING_SENTENCE_WORDS.has(last)) break;
    words.pop();
  }
  return words.join(" ").replace(/[,;:\-–—]+$/g, "").trim();
}

function endSentence(value: string): string {
  const clean = stripDanglingWords(value);
  if (!clean) return "";
  return /[.!?]["')\]]?$/.test(clean) ? clean : `${clean}.`;
}

/** Best complete cut when one sentence is longer than the whole budget. */
function clipLongSentence(value: string, max: number): string {
  const text = value.replace(/\s+/g, " ").trim();
  if (!text) return "";
  if (text.length <= max) return text;
  const head = text.slice(0, max + 1);

  const sentenceRe = /[.!?]["')\]]?(?=\s|$)/g;
  let lastSentenceEnd = -1;
  let match: RegExpExecArray | null;
  while ((match = sentenceRe.exec(head)) !== null) {
    lastSentenceEnd = match.index + match[0].length;
  }
  if (lastSentenceEnd >= Math.floor(max * 0.35)) {
    return head.slice(0, lastSentenceEnd).trim();
  }

  const clauseRe = /[;:,](?=\s)/g;
  let lastClauseEnd = -1;
  while ((match = clauseRe.exec(head)) !== null) {
    lastClauseEnd = match.index;
  }
  if (lastClauseEnd >= Math.floor(max * 0.45)) {
    return endSentence(head.slice(0, lastClauseEnd));
  }

  return endSentence(clipWords(text, max));
}

/**
 * Keeps whole sentences only. It never stops after a preposition or in the
 * middle of a sentence, so STORY and BEAT always describe a complete moment.
 */
export function clipCompleteSentences(value: string, max: number): string {
  const text = value.replace(/\s+/g, " ").trim();
  if (!text) return "";
  if (text.length <= max) return text;

  const sentences =
    text
      .match(/[^.!?]+[.!?]+["')\]]*(?=\s|$)|[^.!?]+$/g)
      ?.map((sentence) => sentence.trim())
      .filter(Boolean) ?? [text];

  let out = "";
  for (const sentence of sentences) {
    const next = out ? `${out} ${sentence}` : sentence;
    if (next.length <= max) {
      out = next;
      continue;
    }
    if (!out) return clipLongSentence(sentence, max);
    break;
  }
  return out || clipLongSentence(text, max);
}

/**
 * Caps a full prompt at a complete sentence or line boundary. The image models
 * have hard prompt limits; slicing the tail blindly used to cut CAST or BEAT.
 */
export function fitPromptToLimit(text: string, max: number = MAX_IMAGE_PROMPT): string {
  const clean = text.trim();
  if (clean.length <= max) return clean;
  const head = clean.slice(0, max + 1);

  const sentenceRe = /[.!?]["')\]]?(?=\s|$)/g;
  let lastSentenceEnd = -1;
  let match: RegExpExecArray | null;
  while ((match = sentenceRe.exec(head)) !== null) {
    lastSentenceEnd = match.index + match[0].length;
  }
  if (lastSentenceEnd >= Math.floor(max * 0.45)) {
    return head.slice(0, lastSentenceEnd).trim();
  }

  const newline = clean.lastIndexOf("\n", max);
  if (newline >= Math.floor(max * 0.45)) return clean.slice(0, newline).trim();

  return endSentence(clipWords(clean, max));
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

/** Fast image models merge looks when more than this many people are drawn. */
export const MAX_VISIBLE_CAST = 3;

function nameTokens(value: string): string[] {
  return normalizeArabic(value)
    .split(/[^a-zA-Z0-9\u0600-\u06FF]+/)
    .filter((token) => token.length >= 3);
}

function nameScore(haystack: string, tokens: Set<string>, name: string): number {
  if (!name) return 0;
  let score = haystack.includes(name) ? 2 : 0;
  for (const token of nameTokens(name)) {
    if (tokens.has(token)) score += 1;
  }
  return score;
}

/**
 * Characters physically visible in the drawn moment.
 *
 * Only non-dialogue action, the beat, the title and the summary are read.
 * A character who only has dialogue blocks (an off-screen voice, a caller, a
 * voice on the radio) is not drawn. A supporting character who acts in the
 * beat or an action line is matched by name and ranked ahead of a passing
 * mention. The result is capped so outfits, hair and beards stay separate.
 */
export function presentCharacters(scene: Scene, characters: Character[]): Character[] {
  const actionText = normalizeArabic(
    [
      scene.beat,
      ...scene.blocks
        .filter((block) => block.type === "action")
        .map((block) => block.text),
    ].join("\n"),
  );
  const contextText = normalizeArabic([scene.title, scene.summary].join("\n"));
  const actionTokens = new Set(nameTokens(actionText));
  const contextTokens = new Set(nameTokens(contextText));

  const ranked = characters
    .map((character, order) => {
      const name = normalizeArabic(character.name);
      const action = nameScore(actionText, actionTokens, name);
      const context = nameScore(contextText, contextTokens, name);
      return { character, order, score: action * 3 + context };
    })
    .filter((entry) => entry.score > 0)
    .sort((a, b) => b.score - a.score || a.order - b.order)
    .slice(0, MAX_VISIBLE_CAST)
    .sort((a, b) => a.order - b.order)
    .map((entry) => entry.character);

  if (ranked.length > 0) return ranked;

  // A scene with no action text yet still needs its lead in the frame.
  const lead = characters.find((character) => character.role === "protagonist");
  return lead ? [lead] : [];
}

const CAST_ROLE_LABEL: Record<CharacterRole, string> = {
  protagonist: "LEAD CHARACTER",
  antagonist: "ANTAGONIST",
  ally: "ALLY",
  mentor: "MENTOR",
  other: "SUPPORTING CHARACTER",
};

function isLatinName(name: string): boolean {
  return /^[A-Za-z][A-Za-z0-9' .-]{1,40}$/.test(name.trim());
}

/**
 * Stable English label for one visible character. A Latin name is kept with
 * its role; an Arabic name gets a clear role label with an ordinal when two
 * characters share a role, so CAST never falls back to "an ally".
 */
export function castLabel(character: Character, cast: Character[]): string {
  const peers = cast.filter((item) => item.role === character.role);
  const index = peers.findIndex((item) => item.id === character.id);
  const ordinal = peers.length > 1 && index >= 0 ? ` ${index + 1}` : "";
  const role = `${CAST_ROLE_LABEL[character.role] ?? "CHARACTER"}${ordinal}`;
  const latin = isLatinName(character.name) ? character.name.trim() : "";
  return latin ? `${latin.toUpperCase()} (${role})` : role;
}

function castBlock(castList: Character[], maxLook: number): string {
  return castList
    .map((character) => {
      // visual_tag is the batch-generated English look; appearance_prompt may
      // be Arabic and survives only when it already holds an English look.
      const tag = cleanVisualTag(englishOnly(character.visual_tag || ""));
      const look =
        cleanVisualTag(clipWords(tag, maxLook)) ||
        cleanVisualTag(clipWords(englishProse(character.appearance_prompt, 2), maxLook));
      const label = castLabel(character, castList);
      return look ? `${label}: ${look}` : label;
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
  "Manga print illustration: crisp ink, accurate anatomy, natural facing directions, clear prop placement, one key light, readable silhouette.";

const NEGATIVE_RULE =
  "Keep upper-left and upper-right corners empty for balloons; no speech bubbles, no text, no captions, no letters, no watermark, no logo, no border.";

type PromptSection = {
  key: string;
  label?: string;
  body: string;
  /** Lower numbers are shortened first; STORY/BEAT/CAST are last. */
  trimRank: number;
};

function sectionText(section: PromptSection): string {
  if (!section.label) return section.body;
  if (section.key === "cast") return `${section.label}:\n${section.body}`;
  return `${section.label}: ${section.body}`;
}

function joinSections(sections: PromptSection[]): string {
  return sections.map(sectionText).filter(Boolean).join("\n");
}

/** Shortens one non-scene section without touching STORY, BEAT or CAST. */
function trimOptionalSection(section: PromptSection, promptLength: number): boolean {
  const overflow = promptLength - MAX_PROMPT;
  if (overflow <= 0) return false;

  if (section.key === "script") {
    const lines = section.body.split("\n").filter(Boolean);
    if (lines.length > 1) {
      section.body = lines.slice(0, -1).join("\n");
      return true;
    }
    section.body = "";
    return true;
  }

  const nextBody = clipCompleteSentences(
    section.body,
    Math.max(24, section.body.length - overflow - 4),
  );
  if (!nextBody || nextBody === section.body) return false;
  section.body = nextBody;
  return true;
}

export function buildMangaImagePrompt(input: {
  project: Project;
  scene: Scene;
  characters: Character[];
}): string {
  const { project, scene, characters } = input;
  const castList = presentCharacters(scene, characters);
  // Share the cast budget fairly so every visible character stays in the prompt.
  const perLook =
    castList.length > 0
      ? Math.max(70, Math.min(180, Math.floor(380 / castList.length)))
      : 180;
  const cast = castBlock(castList, perLook);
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
        `${label}\\s*:\\s*([\\s\\S]*?)(?=\\s+(?:STORY|BEAT|SCRIPT BEATS|CAST|CAMERA|SHOT|ART STYLE|STYLE|PALETTE|AVOID|NEGATIVE)\\s*:|$)`,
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
  const storyFromBrief = clipCompleteSentences(
    briefLabel("STORY") || briefSentences[0] || "",
    260,
  );
  const beatFromBrief = clipCompleteSentences(
    briefLabel("BEAT") ||
      (briefSentences.length > 1 ? briefSentences.slice(1).join(". ") : ""),
    340,
  );

  // Scene prose is used when it is written in English. Arabic prose is not
  // stripped to fragments; the English cast looks and style carry the panel.
  const beatEn = clipCompleteSentences(englishProse(scene.beat, 1), 300);
  const summaryEn = clipCompleteSentences(englishProse(scene.summary, 2), 300);
  const firstBlockEn = clipCompleteSentences(
    scene.blocks.map((block) => englishProse(block.text, 2)).find(Boolean) || "",
    260,
  );
  const titleEn = clipCompleteSentences(englishProse(scene.title, 1), 180);
  const projectTitleEn = clipCompleteSentences(englishProse(project.title, 1), 180);
  const castHint = castList
    .map((character) => castLabel(character, castList))
    .filter(Boolean)
    .slice(0, 2)
    .join(" and ");
  const sceneFallback = castHint
    ? `The written scene moment with ${castHint}: camera on the action, natural facing directions, props in hand, setting around them.`
    : "The written scene moment: camera on the action, natural facing directions, props in hand, setting around them.";

  const storyLine = clipCompleteSentences(
    storyFromBrief || beatEn || summaryEn || firstBlockEn || titleEn || projectTitleEn || sceneFallback,
    260,
  );
  const beatLine = clipCompleteSentences(
    beatFromBrief || beatEn || summaryEn || firstBlockEn || storyLine,
    340,
  );

  // STORY, BEAT and CAST come first: diffusion models give the opening lines
  // the most attention. Layout and negative boilerplate is kept short at the end.
  const sections: PromptSection[] = [
    { key: "story", label: "STORY", body: storyLine, trimRank: 9 },
    { key: "beat", label: "BEAT", body: beatLine, trimRank: 8 },
    {
      key: "cast",
      label: "CAST (only these visible characters; keep each look separate)",
      body: cast || "no named character; draw the setting and the mood only",
      trimRank: 7,
    },
    ...(beats && beats !== `- ${beatLine}`
      ? [{ key: "script", label: "SCRIPT BEATS", body: beats, trimRank: 5 }]
      : []),
    {
      key: "art",
      label: "ART STYLE",
      body: `${styleDescriptor || "classic manga ink, mood set by the scene"}. ${ART_DIRECTION}`,
      trimRank: 4,
    },
    ...(palette ? [{ key: "palette", label: "PALETTE", body: palette, trimRank: 3 }] : []),
    ...(styleNegative
      ? [{ key: "styleAvoid", label: "STYLE AVOID", body: styleNegative, trimRank: 2 }]
      : []),
    { key: "avoid", body: `AVOID: ${NEGATIVE_RULE}`, trimRank: 1 },
  ];

  const isProtected = (section: PromptSection) =>
    section.key === "story" || section.key === "beat" || section.key === "cast";

  // Trim optional sections first. STORY and BEAT only lose a whole final
  // sentence when there is no other room; they are never cut mid-sentence.
  let prompt = joinSections(sections);
  let guard = 0;
  while (prompt.length > MAX_PROMPT && guard < 30) {
    guard += 1;
    const candidates = sections
      .filter((section) => section.body && section.trimRank > 0)
      .sort((a, b) => a.trimRank - b.trimRank || b.body.length - a.body.length);
    if (candidates.length === 0) break;

    let changed = false;
    for (const section of candidates) {
      if (section.key === "cast" && !changed) continue;
      if (trimOptionalSection(section, prompt.length)) {
        changed = true;
        break;
      }
    }
    if (!changed) {
      const shrinkable = sections
        .filter((section) => isProtected(section) && section.key !== "cast")
        .sort((a, b) => a.trimRank - b.trimRank);
      for (const section of shrinkable) {
        const overflow = prompt.length - MAX_PROMPT;
        const nextBody = clipCompleteSentences(
          section.body,
          Math.max(40, section.body.length - overflow - 4),
        );
        if (nextBody && nextBody !== section.body) {
          section.body = nextBody;
          changed = true;
          break;
        }
      }
    }
    if (!changed) {
      const castSection = sections.find((section) => section.key === "cast");
      if (castSection) {
        const lines = castSection.body.split("\n").filter(Boolean);
        const trimmedLines = lines.map((line) => clipWords(line, Math.max(48, line.length - 12)));
        const nextBody = trimmedLines.join("\n");
        if (nextBody && nextBody !== castSection.body) {
          castSection.body = nextBody;
          changed = true;
        }
      }
    }
    if (!changed) break;
    prompt = joinSections(sections);
  }

  // Safety net: strip Arabic line by line so labels and line breaks survive.
  const safe = hasArabic(prompt)
    ? prompt
        .split("\n")
        .map((line) => englishOnly(line))
        .filter(Boolean)
        .join("\n")
    : prompt;
  return safe.length > MAX_PROMPT ? fitPromptToLimit(safe, MAX_PROMPT) : safe;
}
