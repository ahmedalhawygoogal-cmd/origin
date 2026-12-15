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

/**
 * The model answers with strict JSON, but a model is never trusted with the
 * shape. Everything is rebuilt field by field here; a missing or wrong field
 * falls back to the writer's own answers instead of reaching the database.
 */

const BLOCK_TYPES: BlockType[] = ["action", "dialogue", "parenthetical", "transition"];
const ROLES: CharacterRole[] = ["protagonist", "antagonist", "ally", "mentor", "other"];
const HEX = /^#[0-9a-f]{3,8}$/i;

const asText = (value: unknown, max: number): string =>
  typeof value === "string" ? value.trim().slice(0, max) : "";

function asList(value: unknown): unknown[] {
  return Array.isArray(value) ? value : [];
}

/** Tolerates a fence or a short preface before the JSON object. */
export function parseProposalJson(raw: string): unknown {
  const withoutFence = raw.replace(/```(?:json)?/gi, "").trim();
  const start = withoutFence.indexOf("{");
  const end = withoutFence.lastIndexOf("}");
  if (start < 0 || end <= start) return null;
  try {
    return JSON.parse(withoutFence.slice(start, end + 1)) as unknown;
  } catch {
    return null;
  }
}

function asCharacters(value: unknown): ProposalCharacter[] {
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
        bio: asText(raw.bio, 600),
        voice_card: {
          style: asText(voice.style, 220),
          vocabulary: asText(voice.vocabulary, 220),
          tics: asText(voice.tics, 160),
        },
        appearance_prompt: asText(raw.appearance_prompt, 400),
      },
    ];
  });
}

function asBlocks(value: unknown): ProposalBlock[] {
  return asList(value).flatMap((item): ProposalBlock[] => {
    if (!item || typeof item !== "object") return [];
    const raw = item as Record<string, unknown>;
    const text = asText(raw.text, 900);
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
): OnboardingProposal | null {
  if (!raw || typeof raw !== "object") return null;
  const value = raw as Record<string, unknown>;
  const base = buildFallbackProposal(answers);

  const title = asText(value.title, 120) || base.title;
  const logline = asText(value.logline, 260) || base.logline;
  const summary = asText(value.summary, 1400) || base.summary;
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
    descriptor: asText(rawStyle.descriptor, 400) || base.style_lock.descriptor,
    negative: asText(rawStyle.negative, 400) || base.style_lock.negative,
  };

  const rules = asList(value.rules)
    .flatMap((item) => {
      if (!item || typeof item !== "object") return [];
      const raw = item as Record<string, unknown>;
      const key = asText(raw.key, 80);
      const rule = asText(raw.value, 500);
      return key && rule ? [{ key, value: rule }] : [];
    })
    .slice(0, 8);

  // Keep every named character the writer gave: room for 6, not 4.
  const characters = asCharacters(value.characters).slice(0, 6);
  if (characters.length < 2) return { ...base, style_lock, source: "ai" };

  const rawScene = (value.scene ?? {}) as Record<string, unknown>;
  const blocks = asBlocks(rawScene.blocks).slice(0, 14);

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
      title: asText(rawScene.title, 120) || "المشهد الأول",
      beat: asText(rawScene.beat, 400) || base.scene.beat,
      blocks: blocks.length > 0 ? blocks : base.scene.blocks,
    },
    source: "ai",
  };
}
