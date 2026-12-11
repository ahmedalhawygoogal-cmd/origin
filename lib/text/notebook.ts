import type { Block, Character } from "@/lib/data/types";

/**
 * The notebook is one plain page. These helpers translate between that page
 * and the scene's blocks, so typing saves the same rows the script has always
 * used: `Name: line` is dialogue, `(beat)` is a parenthetical, everything else
 * is narration.
 */

export interface NotebookLine {
  type: Block["type"];
  text: string;
  characterId?: string;
  speakerName?: string;
}

const DIALOGUE = /^\s*([^:：\n]{1,40}?)\s*[:：]\s*(.+)$/;

function normalize(text: string): string {
  return text.replace(/\s*\n+\s*/g, " ").trim();
}

export function serializeNotebook(
  blocks: Block[],
  characters: Character[],
): string {
  const byId = new Map(characters.map((character) => [character.id, character.name]));
  return blocks
    .map((block) => {
      const text = normalize(block.text);
      if (!text) return "";
      if (block.type === "dialogue") {
        const name = block.speaker_name || byId.get(block.character_id ?? "") || "";
        return name ? `${name}: ${text}` : text;
      }
      if (block.type === "parenthetical") {
        return text.startsWith("(") ? text : `(${text})`;
      }
      return text;
    })
    .filter(Boolean)
    .join("\n\n");
}

export function parseNotebook(text: string, characters: Character[]): NotebookLine[] {
  const lines: NotebookLine[] = [];

  for (const raw of text.split("\n")) {
    const line = raw.trim();
    if (!line) continue;

    const match = line.match(DIALOGUE);
    if (match) {
      const name = match[1].trim();
      const said = match[2].trim();
      const character = characters.find(
        (item) => item.name.trim() === name || item.name.includes(name),
      );
      // A known character, or a single short word, is a speaker. A sentence
      // that happens to contain a colon stays narration.
      if (character || name.split(/\s+/).length === 1) {
        lines.push({
          type: "dialogue",
          text: said,
          characterId: character?.id,
          speakerName: character?.name ?? name,
        });
        continue;
      }
    }

    if (/^\(.+\)$/.test(line)) {
      lines.push({ type: "parenthetical", text: line.slice(1, -1).trim() });
      continue;
    }

    lines.push({ type: "action", text: line });
  }

  return lines;
}

/** Reuses existing block ids in order, so autosave keeps the same rows. */
export function buildBlocks(lines: NotebookLine[], existing: Block[]): Block[] {
  return lines.map((line, index) => {
    const previous = existing[index];
    return {
      id:
        previous?.id ??
        (typeof crypto !== "undefined" && "randomUUID" in crypto
          ? crypto.randomUUID()
          : `blk-${Date.now()}-${index}`),
      type: line.type,
      text: line.text,
      character_id: line.characterId,
      speaker_name: line.speakerName,
    };
  });
}

export function sameBlocks(a: Block[], b: Block[]): boolean {
  if (a.length !== b.length) return false;
  return a.every((block, index) => {
    const other = b[index];
    return (
      block.type === other.type &&
      block.text === other.text &&
      block.character_id === other.character_id &&
      block.speaker_name === other.speaker_name
    );
  });
}
