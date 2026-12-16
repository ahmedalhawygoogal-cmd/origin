import {
  isFormatKey,
  isGenreKey,
  isToneKey,
  isVisualKey,
  type OnboardingAnswers,
  type OnboardingProposal,
  type ProposalBlock,
  type ProposalCharacter,
} from "@/lib/data/starter";
import type { BlockType, CharacterRole } from "@/lib/data/types";
import type { AiLanguage } from "@/lib/settings";
import { parseLooseJson } from "@/lib/ai/jsonRepair";

/**
 * The model answers with strict JSON, but a model is never trusted with the
 * shape. Everything is rebuilt field by field here. A response that is missing
 * the core fields is rejected (null) so the route can return a clear error,
 * never a fake template world.
 */

const BLOCK_TYPES: BlockType[] = ["action", "dialogue", "parenthetical", "transition"];
const ROLES: CharacterRole[] = ["protagonist", "antagonist", "ally", "mentor", "other"];
const HEX = /^#[0-9a-f]{3,8}$/i;
const LATIN_RUN =
  /[A-Za-z][A-Za-z0-9'’\-]*(?:[ \t,;:/\\-]+[A-Za-z][A-Za-z0-9'’\-]*)*/g;

const DEFAULT_PALETTE = ["#0b1220", "#e9b45e", "#f4f5f9", "#232333"];

const VISUAL_DEFAULTS: Record<
  string,
  { palette: string[]; descriptor: string; negative: string }
> = {
  manga_bw: {
    palette: ["#0a0a0a", "#f5f5f5", "#9a9a9a", "#2a2a2a"],
    descriptor: "مانجا حبر أبيض وأسود، خطوط حادة، تباين عالٍ، بدون ألوان",
    negative: "ألوان، تدرجات، نصوص على الصورة",
  },
  anime_cinematic: {
    palette: DEFAULT_PALETTE,
    descriptor: "أنمي سينمائي ملون، إضاءة سينمائية، عمق ميداني ضحل، بدون نصوص",
    negative: "ألوان كرتونية، شعارات، نصوص على الصورة",
  },
  comic_bold: {
    palette: ["#120b1c", "#e2574c", "#f0c27b", "#2a1b3d"],
    descriptor: "كوميك أمريكي جريء، ألوان مشبعة، خطوط سميكة، بدون نصوص",
    negative: "واقعية مفرطة، ألوان باهتة، نصوص على الصورة",
  },
  cyberpunk_neon: {
    palette: ["#0a0a0c", "#ff2d95", "#00f0ff", "#1a1a2e"],
    descriptor: "سايبر بانك نيون، أضواء نيون، مطر، تباين عالٍ، بدون نصوص",
    negative: "ضوء نهار، ألوان طبيعية، نصوص على الصورة",
  },
};

const asText = (value: unknown, max: number): string =>
  typeof value === "string" ? value.trim().slice(0, max) : "";

function tidySpacing(value: string): string {
  return value
    .replace(/\s+([،,.;:!?؛؟…])/g, "$1")
    .replace(/([،,.;:!?؛؟…])(?:\s*\1)+/g, "$1")
    .replace(/[ \t]{2,}/g, " ")
    .replace(/\n{3,}/g, "\n\n")
    .trim();
}

/** Removes stray Latin/English words and phrases from an Arabic field. */
export function stripLatinFromArabic(value: string): string {
  if (!value) return "";
  return tidySpacing(value.replace(LATIN_RUN, " "));
}

function localizedText(value: unknown, max: number, arabicOnly: boolean): string {
  const raw = typeof value === "string" ? value.trim() : "";
  const cleaned = arabicOnly ? stripLatinFromArabic(raw) : raw;
  return cleaned.slice(0, max).trim();
}

function asList(value: unknown): unknown[] {
  return Array.isArray(value) ? value : [];
}

/**
 * Tolerates a fence, a short preface, unescaped Arabic quotes/newlines and a
 * response that was cut off before the closing brace.
 */
export function parseProposalJson(raw: string): unknown {
  return parseLooseJson(raw);
}

function asCharacters(value: unknown, arabicOnly: boolean): ProposalCharacter[] {
  return asList(value).flatMap((item): ProposalCharacter[] => {
    if (!item || typeof item !== "object") return [];
    const raw = item as Record<string, unknown>;
    const name = asText(raw.name, 60);
    if (!name) return [];
    const role = ROLES.includes(raw.role as CharacterRole)
      ? (raw.role as CharacterRole)
      : "other";
    const voice = (raw.voice_card ?? {}) as Record<string, unknown>;
    return [
      {
        name,
        role,
        bio: localizedText(raw.bio, 600, arabicOnly),
        voice_card: {
          style: localizedText(voice.style, 220, arabicOnly),
          vocabulary: localizedText(voice.vocabulary, 220, arabicOnly),
          tics: localizedText(voice.tics, 160, arabicOnly),
        },
        appearance_prompt: localizedText(raw.appearance_prompt, 400, arabicOnly),
      },
    ];
  });
}

function asBlocks(value: unknown, arabicOnly: boolean): ProposalBlock[] {
  return asList(value).flatMap((item): ProposalBlock[] => {
    if (!item || typeof item !== "object") return [];
    const raw = item as Record<string, unknown>;
    const text = localizedText(raw.text, 900, arabicOnly);
    if (!text) return [];
    const type = BLOCK_TYPES.includes(raw.type as BlockType)
      ? (raw.type as BlockType)
      : "action";
    const speaker = asText(raw.speaker, 60);
    return [{ type, text, ...(speaker ? { speaker } : {}) }];
  });
}

export function normalizeProposal(
  raw: unknown,
  answers: OnboardingAnswers,
  aiLanguage: AiLanguage = "fusha",
): OnboardingProposal | null {
  if (!raw || typeof raw !== "object") return null;
  const value = raw as Record<string, unknown>;
  const arabicOnly = aiLanguage !== "english";

  const logline = localizedText(value.logline, 260, arabicOnly);
  const summary = localizedText(value.summary, 1400, arabicOnly);
  if (!logline && !summary) return null;

  const title =
    localizedText(value.title, 120, arabicOnly) ||
    localizedText(answers.title, 120, arabicOnly) ||
    (arabicOnly ? "عالم جديد" : "New World");

  const genre = isGenreKey(String(value.genre))
    ? String(value.genre)
    : isGenreKey(answers.genre)
      ? answers.genre
      : "scifi";
  const tone = isToneKey(String(value.tone))
    ? String(value.tone)
    : isToneKey(answers.tone)
      ? answers.tone
      : "dark";
  const format = isFormatKey(String(value.format))
    ? String(value.format)
    : isFormatKey(answers.format)
      ? answers.format
      : "script";
  const visualStyle = isVisualKey(String(value.visualStyle))
    ? String(value.visualStyle)
    : isVisualKey(answers.visualStyle)
      ? answers.visualStyle
      : "anime_cinematic";

  const visual = VISUAL_DEFAULTS[visualStyle] ?? VISUAL_DEFAULTS.anime_cinematic;
  const rawStyle = (value.style_lock ?? {}) as Record<string, unknown>;
  const palette = asList(rawStyle.palette)
    .filter((color): color is string => typeof color === "string" && HEX.test(color.trim()))
    .map((color) => color.trim())
    .slice(0, 5);
  const style_lock = {
    palette: palette.length >= 2 ? palette : visual.palette,
    descriptor:
      localizedText(rawStyle.descriptor, 400, arabicOnly) || visual.descriptor,
    negative: localizedText(rawStyle.negative, 400, arabicOnly) || visual.negative,
  };

  const rules = asList(value.rules)
    .flatMap((item) => {
      if (!item || typeof item !== "object") return [];
      const rawRule = item as Record<string, unknown>;
      const key = localizedText(rawRule.key, 80, arabicOnly);
      const rule = localizedText(rawRule.value, 500, arabicOnly);
      return key && rule ? [{ key, value: rule }] : [];
    })
    .slice(0, 8);
  if (rules.length === 0) return null;

  const characters = asCharacters(value.characters, arabicOnly).slice(0, 6);
  if (characters.length === 0) return null;

  const rawScene = (value.scene ?? {}) as Record<string, unknown>;
  const beat = localizedText(rawScene.beat, 400, arabicOnly);
  const blocks = asBlocks(rawScene.blocks, arabicOnly).slice(0, 14);
  if (!beat || blocks.length === 0) return null;

  return {
    title,
    logline: logline || summary.slice(0, 260),
    summary: summary || logline,
    genre,
    tone,
    format,
    visualStyle,
    style_lock,
    rules,
    characters,
    scene: {
      title:
        localizedText(rawScene.title, 120, arabicOnly) ||
        (arabicOnly ? "المشهد الأول" : "Scene One"),
      beat,
      blocks,
    },
    source: "ai",
  };
}
