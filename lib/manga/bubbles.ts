/**
 * Speech-bubble overlay data for one scene image.
 *
 * Bubbles are writer-owned annotation, not story data, so they live in
 * localStorage per image id: no migration, no write on every keystroke, and the
 * scene script stays the single source of truth for the text.
 */

export type BubbleKind = "bubble" | "caption";

export interface MangaBubble {
  id: string;
  kind: BubbleKind;
  /** Arabic line the writer sees and prints. */
  text: string;
  /** Optional name label drawn above a speech balloon. */
  speaker: string;
  /** Center of the bubble, in percent of the image box (0–100). */
  x: number;
  y: number;
}

const KEY_PREFIX = "origin:bubbles:";

export function bubbleStorageKey(imageId: string): string {
  return `${KEY_PREFIX}${imageId}`;
}

/** Keeps every bubble fully inside the panel while it is dragged. */
export function clampPercent(value: number): number {
  return Math.max(6, Math.min(94, value));
}

function isBubble(value: unknown): value is MangaBubble {
  if (!value || typeof value !== "object") return false;
  const raw = value as Partial<MangaBubble>;
  return (
    typeof raw.id === "string" &&
    (raw.kind === "bubble" || raw.kind === "caption") &&
    typeof raw.text === "string" &&
    typeof raw.x === "number" &&
    typeof raw.y === "number"
  );
}

export function loadBubbles(imageId: string): MangaBubble[] {
  if (typeof window === "undefined") return [];
  try {
    const raw = window.localStorage.getItem(bubbleStorageKey(imageId));
    if (!raw) return [];
    const parsed = JSON.parse(raw) as unknown;
    if (!Array.isArray(parsed)) return [];
    return parsed.filter(isBubble).map((bubble) => ({
      ...bubble,
      speaker: typeof bubble.speaker === "string" ? bubble.speaker : "",
      x: clampPercent(bubble.x),
      y: clampPercent(bubble.y),
    }));
  } catch {
    return [];
  }
}

export function saveBubbles(imageId: string, bubbles: MangaBubble[]): void {
  if (typeof window === "undefined") return;
  try {
    window.localStorage.setItem(bubbleStorageKey(imageId), JSON.stringify(bubbles));
  } catch {
    // A full or blocked storage must not break the editor.
  }
}

/**
 * Turns the balloons the visual director returned with a new panel into
 * overlay bubbles. It is the same data the AI fill button produces, so the
 * writer never waits for a second request: the lines arrive with the image.
 */
export function bubblesFromBrief(
  items: Array<{ speaker?: string; text: string; x?: number; y?: number }>,
): MangaBubble[] {
  return items.slice(0, 3).map((item, index) => {
    const preset = POSITION_PRESETS[SPREAD_ORDER[index % SPREAD_ORDER.length]];
    return {
      id:
        typeof crypto !== "undefined" && typeof crypto.randomUUID === "function"
          ? crypto.randomUUID()
          : `bubble-${Date.now()}-${index}`,
      kind: "bubble" as const,
      text: item.text.trim().slice(0, 90),
      speaker: (item.speaker ?? "").trim().slice(0, 80),
      // Upper corners only: the director is told to keep faces clear, and this
      // clamp keeps a stray value from landing in the middle of one.
      x: Math.max(16, Math.min(84, item.x ?? preset.x)),
      y: Math.max(10, Math.min(26, item.y ?? preset.y)),
    };
  });
}

export function newBubble(kind: BubbleKind, index: number): MangaBubble {
  // Fill the corners first: on a 375px screen two balloons on the same row
  // would overlap, so successive balloons alternate between opposite corners.
  const preset = POSITION_PRESETS[SPREAD_ORDER[index % SPREAD_ORDER.length]];
  return {
    id:
      typeof crypto !== "undefined" && typeof crypto.randomUUID === "function"
        ? crypto.randomUUID()
        : `bubble-${Date.now()}-${index}`,
    kind,
    text: "",
    speaker: "",
    x: preset.x,
    y: preset.y,
  };
}

/** Reading order: top-right corner, bottom-left, top-left, bottom-right, middle. */
const SPREAD_ORDER = [2, 6, 0, 8, 4];

/** Nine safe presets, kept away from the panel edges (row-major for the grid). */
export const POSITION_PRESETS: Array<{ x: number; y: number }> = [
  { x: 24, y: 20 },
  { x: 50, y: 20 },
  { x: 76, y: 20 },
  { x: 24, y: 50 },
  { x: 50, y: 50 },
  { x: 76, y: 50 },
  { x: 24, y: 80 },
  { x: 50, y: 80 },
  { x: 76, y: 80 },
];
