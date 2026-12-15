import {
  buildFallbackProposal,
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
 * shape. Everything is rebuilt field by field here; a missing or wrong field
 * falls back to the writer's own answers instead of reaching the database.
 */

const BLOCK_TYPES: BlockType[] = ["action", "dialogue", "parenthetical", "transition"];
const ROLES: CharacterRole[] = ["protagonist", "antagonist", "ally", "mentor", "other"];
const HEX = /^#[0-9a-f]{3,8}$/i;
const LATIN_RUN =
  /[A-Za-z][A-Za-z0-9'’\-]*(?:[ \t,;:/\\-]+[A-Za-z][A-Za-z0-9'’\-]*)*/g;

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
  const base = buildFallbackProposal(answers);
  const arabicOnly = aiLanguage !== "english";

  const title =
    localizedText(value.title, 120, arabicOnly) ||
    localizedText(base.title, 120, arabicOnly) ||
    base.title;
  const logline =
    localizedText(value.logline, 260, arabicOnly) ||
    localizedText(base.logline, 260, arabicOnly) ||
    base.logline;
  const summary =
    localizedText(value.summary, 1400, arabicOnly) ||
    localizedText(base.summary, 1400, arabicOnly) ||
    base.summary;
  if (!logline && !summary) return null;

  const genre = isGenreKey(String(value.genre)) ? String(value.genre) : base.genre;
  const tone = isToneKey(String(value.tone)) ? String(value.tone) : base.tone;
  const format = isFormatKey(String(value.format)) ? String(value.format) : base.format;
  const visualStyle = isVisualKey(String(value.visualStyle))
    ? String(value.visualStyle)
    : base.visualStyle;

  const rawStyle = (value.style_lock ?? {}) as Record<string, unknown>;
  const palette = asList(rawStyle.palette)
    .filter((color): color is string => typeof color === "string" && HEX.test(color.trim()))
    .map((color) => color.trim())
    .slice(0, 5);
  const style_lock = {
    palette: palette.length >= 2 ? palette : base.style_lock.palette,
    descriptor:
      localizedText(rawStyle.descriptor, 400, arabicOnly) || base.style_lock.descriptor,
    negative: localizedText(rawStyle.negative, 400, arabicOnly) || base.style_lock.negative,
  };

  const rules = asList(value.rules)
    .flatMap((item) => {
      if (!item || typeof item !== "object") return [];
      const raw = item as Record<string, unknown>;
      const key = localizedText(raw.key, 80, arabicOnly);
      const rule = localizedText(raw.value, 500, arabicOnly);
      return key && rule ? [{ key, value: rule }] : [];
    })
    .slice(0, 8);

  // Keep every named character the writer gave: room for 6, not 4.
  const characters = asCharacters(value.characters, arabicOnly).slice(0, 6);
  if (characters.length < 2) return { ...base, style_lock, source: "ai" };

  const rawScene = (value.scene ?? {}) as Record<string, unknown>;
  const blocks = asBlocks(rawScene.blocks, arabicOnly).slice(0, 14);

  return {
    title,
    logline,
    summary,
    genre,
    tone,
    format,
    visualStyle,
    style_lock,
    rules: rules.length >= 2 ? rules : base.rules,
    characters,
    scene: {
      title: localizedText(rawScene.title, 120, arabicOnly) || "المشهد الأول",
      beat: localizedText(rawScene.beat, 400, arabicOnly) || base.scene.beat,
      blocks: blocks.length > 0 ? blocks : base.scene.blocks,
    },
    source: "ai",
  };
}
