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

/** Keeps every bubble safely inside the panel while it is dragged. */
export function clampPercent(value: number): number {
  return Math.max(10, Math.min(90, value));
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
/**
 * A brief line is spoken dialogue: two to six words, no speaker prefix and no
 * outer quotes. The same guard runs here so a chatty model cannot fill the art
 * with a paragraph.
 */
function briefLine(value: string, speaker: string): string {
  let text = value.trim();
  if (speaker && text.startsWith(`${speaker}:`)) text = text.slice(speaker.length + 1);
  if (speaker && text.startsWith(`${speaker}：`)) text = text.slice(speaker.length + 1);
  text = text.replace(/^[«"“'‘]+/, "").replace(/[»"”'’]+$/, "");
  text = text.split(/\s+/).filter(Boolean).slice(0, 6).join(" ");
  return text.slice(0, 30).trim();
}

export function bubblesFromBrief(
  items: Array<{ speaker?: string; text: string; x?: number; y?: number }>,
): MangaBubble[] {
  return items.slice(0, 3).map((item, index) => {
    const preset = POSITION_PRESETS[SPREAD_ORDER[index % SPREAD_ORDER.length]];
    const x = Math.max(10, Math.min(90, item.x ?? preset.x));
    const speaker = (item.speaker ?? "").trim().slice(0, 80);
    return {
      id:
        typeof crypto !== "undefined" && typeof crypto.randomUUID === "function"
          ? crypto.randomUUID()
          : `bubble-${Date.now()}-${index}`,
      kind: "bubble" as const,
      text: briefLine(item.text, speaker),
      speaker,
      // Outer corners only: keep faces and center artwork clear.
      x,
      y: Math.max(10, Math.min(34, item.y ?? preset.y)),
      fontSize: "md",
      width: "medium",
      tail: x >= 50 ? "left" : "right",
    };
  });
}

export function newBubble(kind: BubbleKind, index: number): MangaBubble {
  // Place new bubbles and captions in outer corners (x: 16 or 84, y: 30)
  // with the tail pointing inward toward the speaker in the center.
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
    tail: kind === "caption" ? "none" : preset.x >= 50 ? "left" : "right",
  };
}

/** Outer-corner order: top-left, top-right, bottom-left, bottom-right. */
const SPREAD_ORDER = [0, 2, 6, 8];

/** Outer-corner presets keeping center subjects unobstructed. */
export const POSITION_PRESETS: Array<{ x: number; y: number }> = [
  { x: 16, y: 30 },
  { x: 50, y: 24 },
  { x: 84, y: 30 },
  { x: 16, y: 52 },
  { x: 50, y: 50 },
  { x: 84, y: 52 },
  { x: 16, y: 74 },
  { x: 50, y: 76 },
  { x: 84, y: 74 },
];
