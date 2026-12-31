/**
 * Published book snapshot: a small, safe JSON document per project that the
 * public `/book/[token]` reader can fetch without any access to private story
 * tables. Only selected scenes, their safe block fields, optional active image
 * URL/bubbles, and an optional reader poll are included.
 */

import type { MangaBubble } from "@/lib/manga/bubbles";
import type { Block, Scene, SceneImage } from "./types";

export type PublicBookMode = "novel" | "manga";
export const PUBLIC_BOOK_MODES: PublicBookMode[] = ["novel", "manga"];

export interface PublishedPoll {
  question: string;
  options: string[];
}

export interface PublishedChapter {
  id: string;
  title: string;
  blocks: Block[];
  order: number;
  imageUrl?: string;
  bubbles?: MangaBubble[];
  poll?: PublishedPoll;
}

export interface PublishedBook {
  token: string;
  title: string;
  authorName: string | null;
  defaultMode: PublicBookMode;
  chapters: PublishedChapter[];
  updatedAt: string | null;
}

export interface BookPollCount {
  chapterId: string;
  optionIndex: number;
  votes: number;
}

export interface BookProgress {
  chapterId: string;
  scrollY: number;
  updatedAt: number;
}

export interface PublishSceneInput {
  scene: Scene;
  image?: SceneImage | null;
  bubbles?: MangaBubble[] | null;
  poll?: PublishedPoll | null;
}

export interface BookErrorLike {
  code?: string | null;
  message?: string | null;
}

export const BOOK_MOCK_NOTE =
  "أنت في الوضع التجريبي (Mock). الروابط العامة الحقيقية تحتاج إلى إعداد Supabase، لذلك لن يُنشأ رابط يعمل للزوار.";
export const BOOK_BACKEND_MISSING_MESSAGE =
  "ميزة النشر العام غير مفعّلة بعد. شغّل ملف SQL الخاص بالقصة المنشورة ثم حاول مرة أخرى.";
export const BOOK_GENERIC_ERROR_MESSAGE = "تعذّر إكمال العملية. حاول مرة أخرى.";
export const BOOK_SESSION_MESSAGE = "انتهت جلستك. سجّل الدخول ثم حاول مرة أخرى.";
export const BOOK_POLL_UNAVAILABLE_MESSAGE = "التصويت غير متاح الآن. حاول لاحقًا.";
export const BOOK_POLL_GENERIC_ERROR_MESSAGE = "تعذّر حفظ التصويت. حاول مرة أخرى.";

const PROGRESS_PREFIX = "origin.book-progress.v1.";
const VOTER_PREFIX = "origin.book-voter.v1.";
const VOTE_PREFIX = "origin.book-vote.v1.";
export const BOOK_VOTE_EVENT = "origin:book-vote-changed";

const MAX_OPTIONS = 11;
const BLOCK_TYPES = new Set(["action", "dialogue", "parenthetical", "transition"]);
const BUBBLE_FONT_SIZES = new Set(["sm", "md", "lg"]);
const BUBBLE_WIDTHS = new Set(["narrow", "medium", "wide"]);
const BUBBLE_TAILS = new Set(["right", "left", "none", "bottom"]);

function asText(value: unknown, max = 400): string {
  return typeof value === "string" ? value.slice(0, max) : "";
}

function asBubbleText(value: unknown, max = 400): string {
  return typeof value === "string" ? value.slice(0, max).trim() : "";
}

export function sanitizeImageUrl(value: unknown): string | null {
  if (typeof value !== "string") return null;
  const url = value.trim();
  if (!url || url.length > 2000) return null;
  return /^(https?:\/\/|data:image\/)/i.test(url) ? url : null;
}

export function sanitizeBlocks(value: unknown): Block[] {
  if (!Array.isArray(value)) return [];
  return value.flatMap((item, index): Block[] => {
    if (!item || typeof item !== "object") return [];
    const raw = item as Record<string, unknown>;
    const rawType = typeof raw.type === "string" ? raw.type : "";
    if (!BLOCK_TYPES.has(rawType)) return [];
    const text = asText(raw.text, 12000);
    if (!text.trim()) return [];
    const block: Block = {
      id: asText(raw.id, 80).trim() || `block-${index + 1}`,
      type: rawType as Block["type"],
      text,
    };
    const speaker = asText(raw.speaker_name, 120).trim();
    if (speaker) block.speaker_name = speaker;
    const characterId = asText(raw.character_id, 80).trim();
    if (characterId) block.character_id = characterId;
    return [block];
  });
}

function clampBubblePercent(value: unknown): number {
  const n = typeof value === "number" ? value : Number(value);
  if (!Number.isFinite(n)) return 50;
  return Math.max(10, Math.min(90, Math.round(n * 10) / 10));
}

export function sanitizeBubbles(value: unknown): MangaBubble[] {
  if (!Array.isArray(value)) return [];
  return value.slice(0, 12).flatMap((item, index): MangaBubble[] => {
    if (!item || typeof item !== "object") return [];
    const raw = item as Record<string, unknown>;
    const text = asBubbleText(raw.text, 240);
    if (!text) return [];
    const bubble: MangaBubble = {
      id: asText(raw.id, 80).trim() || `bubble-${index + 1}`,
      kind: raw.kind === "caption" ? "caption" : "bubble",
      text,
      speaker: asText(raw.speaker, 80).trim(),
      x: clampBubblePercent(raw.x),
      y: clampBubblePercent(raw.y),
    };
    if (typeof raw.fontSize === "string" && BUBBLE_FONT_SIZES.has(raw.fontSize)) {
      bubble.fontSize = raw.fontSize as NonNullable<MangaBubble["fontSize"]>;
    }
    if (typeof raw.width === "string" && BUBBLE_WIDTHS.has(raw.width)) {
      bubble.width = raw.width as NonNullable<MangaBubble["width"]>;
    }
    if (typeof raw.tail === "string" && BUBBLE_TAILS.has(raw.tail)) {
      bubble.tail = raw.tail as NonNullable<MangaBubble["tail"]>;
    }
    if (bubble.kind === "caption") bubble.tail = "none";
    return [bubble];
  });
}

export function sanitizePoll(value: unknown): PublishedPoll | null {
  if (!value || typeof value !== "object") return null;
  const raw = value as Record<string, unknown>;
  const question = asText(raw.question, 200).trim();
  if (!question || !Array.isArray(raw.options)) return null;
  const options = raw.options
    .slice(0, MAX_OPTIONS)
    .map((option) => asText(option, 120).trim())
    .filter(Boolean);
  if (options.length < 2) return null;
  return { question, options };
}

export function sceneHasContent(scene: Pick<Scene, "blocks">): boolean {
  return scene.blocks.some((block) => block.text.trim().length > 0);
}

export function buildPublishedChapters(
  items: PublishSceneInput[],
): PublishedChapter[] {
  return [...items]
    .sort((a, b) => a.scene.order_index - b.scene.order_index)
    .map((item, index) => {
      const chapter: PublishedChapter = {
        id: item.scene.id,
        title: item.scene.title.trim() || `الفصل ${index + 1}`,
        blocks: sanitizeBlocks(item.scene.blocks),
        order: index + 1,
      };
      const imageUrl = sanitizeImageUrl(item.image?.url);
      if (imageUrl) {
        chapter.imageUrl = imageUrl;
        const bubbles = sanitizeBubbles(item.bubbles);
        if (bubbles.length > 0) chapter.bubbles = bubbles;
      }
      const poll = sanitizePoll(item.poll);
      if (poll) chapter.poll = poll;
      return chapter;
    });
}

export function normalizeChapters(value: unknown): PublishedChapter[] {
  if (!Array.isArray(value)) return [];
  return value
    .flatMap((item, index): PublishedChapter[] => {
      if (!item || typeof item !== "object") return [];
      const raw = item as Record<string, unknown>;
      const id = asText(raw.id, 120).trim() || `chapter-${index + 1}`;
      const title = asText(raw.title, 240).trim() || `الفصل ${index + 1}`;
      const rawOrder =
        typeof raw.order === "number" ? raw.order : Number(raw.order);
      const order = Number.isFinite(rawOrder) ? rawOrder : index + 1;
      const chapter: PublishedChapter = {
        id,
        title,
        order,
        blocks: sanitizeBlocks(raw.blocks),
      };
      const imageUrl = sanitizeImageUrl(raw.imageUrl);
      if (imageUrl) {
        chapter.imageUrl = imageUrl;
        const bubbles = sanitizeBubbles(raw.bubbles);
        if (bubbles.length > 0) chapter.bubbles = bubbles;
      }
      const poll = sanitizePoll(raw.poll);
      if (poll) chapter.poll = poll;
      return [chapter];
    })
    .sort((a, b) => a.order - b.order);
}

export function toPublishedBook(raw: unknown): PublishedBook | null {
  if (!raw || typeof raw !== "object") return null;
  const row = raw as Record<string, unknown>;
  const token = asText(row.token, 200).trim();
  if (!token) return null;
  return {
    token,
    title: asText(row.title, 240).trim() || "قصة بلا عنوان",
    authorName: asText(row.author_name, 160).trim() || null,
    defaultMode: row.default_mode === "manga" ? "manga" : "novel",
    chapters: normalizeChapters(row.chapters),
    updatedAt: typeof row.updated_at === "string" ? row.updated_at : null,
  };
}

export function newPublishedBookToken(): string {
  const webCrypto =
    typeof globalThis !== "undefined" ? globalThis.crypto : undefined;
  if (webCrypto && typeof webCrypto.getRandomValues === "function") {
    const bytes = new Uint8Array(16);
    webCrypto.getRandomValues(bytes);
    return Array.from(bytes, (byte) => byte.toString(16).padStart(2, "0")).join(
      "",
    );
  }
  if (webCrypto && typeof webCrypto.randomUUID === "function") {
    return webCrypto.randomUUID().replaceAll("-", "");
  }
  throw new Error("Secure random number generator is unavailable.");
}

/* ------------------------------------------------------------------ */
/* Reader-local progress and anonymous polls                           */
/* ------------------------------------------------------------------ */

export function loadBookProgress(token: string): BookProgress | null {
  if (typeof window === "undefined" || !token) return null;
  try {
    const raw = window.localStorage.getItem(`${PROGRESS_PREFIX}${token}`);
    if (!raw) return null;
    const parsed = JSON.parse(raw) as unknown;
    if (!parsed || typeof parsed !== "object") return null;
    const value = parsed as Partial<BookProgress>;
    if (typeof value.chapterId !== "string" || !value.chapterId) return null;
    const scrollY =
      typeof value.scrollY === "number" && Number.isFinite(value.scrollY)
        ? Math.max(0, value.scrollY)
        : 0;
    const updatedAt =
      typeof value.updatedAt === "number" && Number.isFinite(value.updatedAt)
        ? value.updatedAt
        : 0;
    return { chapterId: value.chapterId, scrollY, updatedAt };
  } catch {
    return null;
  }
}

export function saveBookProgress(token: string, progress: BookProgress): void {
  if (typeof window === "undefined" || !token) return;
  try {
    window.localStorage.setItem(
      `${PROGRESS_PREFIX}${token}`,
      JSON.stringify(progress),
    );
  } catch {
    // A full or blocked storage must never break reading.
  }
}

const memoryVoterKeys = new Map<string, string>();

function randomVoterKey(): string {
  const webCrypto =
    typeof globalThis !== "undefined" ? globalThis.crypto : undefined;
  if (webCrypto && typeof webCrypto.getRandomValues === "function") {
    const bytes = new Uint8Array(12);
    webCrypto.getRandomValues(bytes);
    return Array.from(bytes, (byte) => byte.toString(16).padStart(2, "0")).join(
      "",
    );
  }
  if (webCrypto && typeof webCrypto.randomUUID === "function") {
    return webCrypto.randomUUID().replaceAll("-", "").slice(0, 32);
  }
  return `${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 14)}`;
}

/** Anonymous browser key, stored once per token; never contains user data. */
export function getBookVoterKey(token: string): string {
  const storageKey = `${VOTER_PREFIX}${token}`;
  if (typeof window !== "undefined") {
    try {
      const existing = window.localStorage.getItem(storageKey);
      if (existing && existing.length >= 8 && existing.length <= 128) {
        return existing;
      }
      const generated = randomVoterKey();
      window.localStorage.setItem(storageKey, generated);
      return generated;
    } catch {
      // Fall through to the in-memory key below.
    }
  }
  const cached = memoryVoterKeys.get(token);
  if (cached) return cached;
  const generated = randomVoterKey();
  memoryVoterKeys.set(token, generated);
  return generated;
}

export function loadBookVotes(token: string): Record<string, number> {
  if (typeof window === "undefined" || !token) return {};
  try {
    const raw = window.localStorage.getItem(`${VOTE_PREFIX}${token}`);
    if (!raw) return {};
    const parsed = JSON.parse(raw) as unknown;
    if (!parsed || typeof parsed !== "object" || Array.isArray(parsed)) {
      return {};
    }
    const votes: Record<string, number> = {};
    for (const [chapterId, value] of Object.entries(
      parsed as Record<string, unknown>,
    )) {
      if (
        typeof value === "number" &&
        Number.isInteger(value) &&
        value >= 0 &&
        value <= 10
      ) {
        votes[chapterId] = value;
      }
    }
    return votes;
  } catch {
    return {};
  }
}

export function saveBookVote(
  token: string,
  chapterId: string,
  optionIndex: number,
): void {
  if (typeof window === "undefined" || !token || !chapterId) return;
  try {
    const current = loadBookVotes(token);
    current[chapterId] = optionIndex;
    window.localStorage.setItem(
      `${VOTE_PREFIX}${token}`,
      JSON.stringify(current),
    );
    window.dispatchEvent(new Event(BOOK_VOTE_EVENT));
  } catch {
    // Ignore storage failures; the server vote still succeeds.
  }
}

export function normalizePollCounts(value: unknown): BookPollCount[] {
  if (!Array.isArray(value)) return [];
  return value.flatMap((item): BookPollCount[] => {
    if (!item || typeof item !== "object") return [];
    const raw = item as Record<string, unknown>;
    const chapterId =
      typeof raw.chapter_id === "string"
        ? raw.chapter_id
        : typeof raw.chapterId === "string"
          ? raw.chapterId
          : "";
    const optionRaw =
      typeof raw.option_index === "number"
        ? raw.option_index
        : typeof raw.optionIndex === "number"
          ? raw.optionIndex
          : Number(raw.option_index ?? raw.optionIndex);
    const votesRaw = typeof raw.votes === "number" ? raw.votes : Number(raw.votes);
    if (!chapterId || !Number.isFinite(optionRaw) || !Number.isFinite(votesRaw)) {
      return [];
    }
    return [
      {
        chapterId,
        optionIndex: Math.max(0, Math.trunc(optionRaw)),
        votes: Math.max(0, Math.trunc(votesRaw)),
      },
    ];
  });
}

/* ------------------------------------------------------------------ */
/* Friendly error mapping                                              */
/* ------------------------------------------------------------------ */

const MISSING_BACKEND_CODES = new Set([
  "42P01",
  "42883",
  "PGRST202",
  "PGRST205",
]);

export function isMissingBookBackendError(
  error: BookErrorLike | null | undefined,
): boolean {
  if (!error) return false;
  const code = error.code ?? "";
  if (MISSING_BACKEND_CODES.has(code)) return true;
  const message = error.message ?? "";
  return (
    /(published_books|book_poll_votes|get_public_book|get_book_poll_counts|vote_book_poll)/i.test(
      message,
    ) && /(does not exist|schema cache|relation|function|could not find)/i.test(message)
  );
}

export function friendlyBookBackendError(
  error: BookErrorLike | null | undefined,
): string {
  if (isMissingBookBackendError(error)) return BOOK_BACKEND_MISSING_MESSAGE;
  return BOOK_GENERIC_ERROR_MESSAGE;
}

export function friendlyPollError(
  error: BookErrorLike | null | undefined,
): string {
  if (isMissingBookBackendError(error)) return BOOK_POLL_UNAVAILABLE_MESSAGE;
  const message = (error?.message ?? "").toLowerCase();
  if (message.includes("published book not found")) {
    return "هذه القصة لم تعد منشورة.";
  }
  if (
    message.includes("chapter has no poll") ||
    message.includes("chapter not found") ||
    message.includes("option out of range") ||
    message.includes("invalid")
  ) {
    return "التصويت غير متاح لهذا الفصل.";
  }
  return BOOK_POLL_GENERIC_ERROR_MESSAGE;
}
