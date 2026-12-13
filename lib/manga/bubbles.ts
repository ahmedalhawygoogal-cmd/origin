/**
 * Speech-bubble overlay data for one scene image.
 *
 * Bubbles are writer-owned annotation, not story data, so they live in
 * localStorage per image id: no migration, no write on every keystroke, and the
 * scene script stays the single source of truth for the text.
 */

import { useSyncExternalStore } from "react";

export type BubbleKind = "bubble" | "caption";
export type BubbleFontSize = "sm" | "md" | "lg";
export type BubbleWidth = "narrow" | "medium" | "wide";
export type BubbleTailDirection = "right" | "left" | "none" | "bottom";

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
  fontSize?: BubbleFontSize;
  width?: BubbleWidth;
  tail?: BubbleTailDirection;
}

const KEY_PREFIX = "origin:bubbles:";
const CHANGE_EVENT = "origin:bubbles-changed";
const EMPTY_BUBBLES: MangaBubble[] = [];

const rawCache = new Map<string, string | null>();
const parsedCache = new Map<string, MangaBubble[]>();

export function bubbleStorageKey(imageId: string): string {
  return `${KEY_PREFIX}${imageId}`;
}

/** Keeps every bubble fully inside the panel while it is dragged. */
export function clampPercent(value: number): number {
  return Math.max(6, Math.min(94, value));
}

function normalizeFontSize(value: unknown): BubbleFontSize {
  if (value === "sm" || value === "lg" || value === "md") return value;
  return "md";
}

function normalizeWidth(value: unknown): BubbleWidth {
  if (value === "narrow" || value === "wide" || value === "medium") return value;
  return "medium";
}

function normalizeTail(value: unknown): BubbleTailDirection {
  if (value === "right" || value === "left" || value === "none" || value === "bottom") {
    return value;
  }
  return "right";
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
  if (typeof window === "undefined" || !imageId) return EMPTY_BUBBLES;
  try {
    const raw = window.localStorage.getItem(bubbleStorageKey(imageId));
    if (rawCache.get(imageId) === raw) {
      return parsedCache.get(imageId) ?? EMPTY_BUBBLES;
    }
    rawCache.set(imageId, raw);
    if (!raw) {
      parsedCache.set(imageId, EMPTY_BUBBLES);
      return EMPTY_BUBBLES;
    }
    const parsed = JSON.parse(raw) as unknown;
    if (!Array.isArray(parsed)) {
      parsedCache.set(imageId, EMPTY_BUBBLES);
      return EMPTY_BUBBLES;
    }
    const next = parsed.filter(isBubble).map((bubble) => ({
      ...bubble,
      speaker: typeof bubble.speaker === "string" ? bubble.speaker : "",
      x: clampPercent(bubble.x),
      y: clampPercent(bubble.y),
      fontSize: normalizeFontSize(bubble.fontSize),
      width: normalizeWidth(bubble.width),
      tail: bubble.kind === "caption" ? "none" : normalizeTail(bubble.tail),
    }));
    parsedCache.set(imageId, next);
    return next;
  } catch {
    return EMPTY_BUBBLES;
  }
}

export function saveBubbles(imageId: string, bubbles: MangaBubble[]): void {
  if (typeof window === "undefined" || !imageId) return;
  try {
    const serialized = JSON.stringify(bubbles);
    rawCache.set(imageId, serialized);
    parsedCache.set(imageId, bubbles);
    window.localStorage.setItem(bubbleStorageKey(imageId), serialized);
    window.dispatchEvent(new CustomEvent(CHANGE_EVENT, { detail: { imageId } }));
  } catch {
    // A full or blocked storage must not break the editor.
  }
}

function subscribeBubbles(imageId: string, onChange: () => void) {
  if (typeof window === "undefined") return () => {};
  const onCustom = (event: Event) => {
    const detail = (event as CustomEvent<{ imageId?: string }>).detail;
    if (!detail?.imageId || detail.imageId === imageId) onChange();
  };
  const onStorage = (event: StorageEvent) => {
    if (!event.key || event.key === bubbleStorageKey(imageId)) onChange();
  };
  window.addEventListener(CHANGE_EVENT, onCustom);
  window.addEventListener("storage", onStorage);
  return () => {
    window.removeEventListener(CHANGE_EVENT, onCustom);
    window.removeEventListener("storage", onStorage);
  };
}

/** Reactive, hydration-safe hook for reading saved bubbles for an image. */
export function useSavedBubbles(imageId: string | undefined): MangaBubble[] {
  return useSyncExternalStore(
    (onChange) => subscribeBubbles(imageId ?? "", onChange),
    () => (imageId ? loadBubbles(imageId) : EMPTY_BUBBLES),
    () => EMPTY_BUBBLES,
  );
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
    const x = Math.max(16, Math.min(84, item.x ?? preset.x));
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
      x,
      y: Math.max(10, Math.min(26, item.y ?? preset.y)),
      fontSize: "md",
      width: "medium",
      tail: x >= 50 ? "right" : "left",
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
    fontSize: "md",
    width: "medium",
    tail: kind === "caption" ? "none" : preset.x >= 50 ? "right" : "left",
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
