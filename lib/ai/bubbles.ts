import type { Character, Scene } from "@/lib/data/types";
import { readSettings } from "@/lib/settings";
import { usesSupabase } from "@/lib/supabase/config";
import {
  AiClientError,
  isAbortError,
  newRequestId,
  type AiQuotaNotice,
} from "./client";
import type { BubbleKind } from "@/lib/manga/bubbles";

/**
 * The Arabic lines for the blank balloons the image model drew.
 *
 * The server composes the prompt and streams strict JSON; the browser parses it
 * and never invents a line. In preview mode the scene's own dialogue is reused,
 * so the overlay is testable with no keys.
 */

export interface BubbleDraft {
  kind: BubbleKind;
  speaker: string;
  text: string;
  /** Center of the balloon, in percent of the frame, when the model gave one. */
  x?: number;
  y?: number;
}

export interface BubbleLinesInput {
  projectId: string;
  sceneId: string;
  requestId: string;
  signal?: AbortSignal;
  mock: { scene: Scene; characters: Character[] };
}

export interface BubbleLinesResult {
  lines: BubbleDraft[];
  provider: string;
  quota?: AiQuotaNotice;
}

/** A balloon holds 2 to 6 words, never a sentence that covers the panel. */
const MAX_BUBBLE_WORDS = 6;
const MAX_BUBBLE_CHARS = 30;

/** A short Arabic word followed by a colon: the speaker name a model adds. */
const SPEAKER_PREFIX = /^\s*[\u0600-\u06FF]{2,20}\s*[:：]\s*/;

/**
 * Keeps a balloon line to spoken dialogue: no "أحمد:" prefix, no outer quotes,
 * no more than six words. An empty answer means the line is not usable.
 */
export function cleanBubbleText(value: string, speaker = ""): string {
  let text = value.trim();

  if (speaker) {
    const escaped = speaker.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
    text = text.replace(new RegExp(`^\\s*${escaped}\\s*[:：]\\s*`), "");
  }
  text = text.replace(SPEAKER_PREFIX, "");
  text = text.replace(/^[«"“'‘]+/, "").replace(/[»"”'’]+$/, "");
  text = text.split(/\s+/).filter(Boolean).slice(0, MAX_BUBBLE_WORDS).join(" ");
  text = text.slice(0, MAX_BUBBLE_CHARS).trim();
  return text.replace(/[،,؛;:.]+$/, "").trim();
}

/** Preview mode: the scene's own spoken lines only, never a narration box. */
function mockLines(scene: Scene): BubbleDraft[] {
  return scene.blocks
    .filter((block) => block.type === "dialogue" && block.text.trim())
    .slice(0, 3)
    .flatMap((block) => {
      const text = cleanBubbleText(block.text, block.speaker_name ?? "");
      if (!text) return [];
      return [
        {
          kind: "bubble" as const,
          speaker: (block.speaker_name ?? "").trim(),
          text,
        },
      ];
    });
}

/** Reads the JSON block out of a model answer that may be fenced or chatty. */
export function parseBubbleLines(raw: string): BubbleDraft[] {
  const start = raw.indexOf("{");
  const end = raw.lastIndexOf("}");
  if (start < 0 || end <= start) return [];

  let parsed: unknown;
  try {
    parsed = JSON.parse(raw.slice(start, end + 1));
  } catch {
    return [];
  }

  const items = (parsed as { bubbles?: unknown }).bubbles;
  if (!Array.isArray(items)) return [];

  return items
    .flatMap((item): BubbleDraft[] => {
      if (!item || typeof item !== "object") return [];
      const candidate = item as {
        kind?: unknown;
        speaker?: unknown;
        text?: unknown;
        x?: unknown;
        y?: unknown;
      };
      // Narration covers the art, so a caption is never accepted.
      if (candidate.kind === "caption") return [];
      const speaker =
        typeof candidate.speaker === "string" ? candidate.speaker.trim().slice(0, 80) : "";
      const raw = typeof candidate.text === "string" ? candidate.text : "";
      const text = cleanBubbleText(raw, speaker);
      if (!text) return [];
      const x =
        typeof candidate.x === "number" && Number.isFinite(candidate.x)
          ? Math.max(10, Math.min(90, candidate.x))
          : undefined;
      const y =
        typeof candidate.y === "number" && Number.isFinite(candidate.y)
          ? Math.max(10, Math.min(40, candidate.y))
          : undefined;
      return [
        {
          kind: "bubble" as const,
          speaker,
          text,
          ...(x !== undefined ? { x } : {}),
          ...(y !== undefined ? { y } : {}),
        },
      ];
    })
    .slice(0, 3);
}

export async function requestBubbleLines(
  input: BubbleLinesInput,
): Promise<BubbleLinesResult> {
  if (!usesSupabase) {
    return {
      lines: mockLines(input.mock.scene),
      provider: "mock-primary",
    };
  }

  const { aiLanguage } = readSettings();

  const response = await fetch("/api/ai/text", {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({
      projectId: input.projectId,
      sceneId: input.sceneId,
      task: "bubbles",
      aiLanguage,
      requestId: input.requestId || newRequestId(),
    }),
    signal: input.signal,
  }).catch((error: unknown) => {
    if (isAbortError(error)) throw error;
    throw new AiClientError("network", String(error));
  });

  if (!response.ok || !response.body) {
    const payload = (await response.json().catch(() => null)) as
      | { error?: string }
      | null;
    throw new AiClientError(
      payload?.error === "quota" ? "quota" : "server",
      `bubbles ${response.status}`,
    );
  }

  const reader = response.body.getReader();
  const decoder = new TextDecoder();
  let buffer = "";
  let full = "";
  let provider = "";
  let quota: AiQuotaNotice | undefined;

  const handle = (line: string) => {
    const trimmed = line.trim();
    if (!trimmed) return;
    let frame: Record<string, unknown>;
    try {
      frame = JSON.parse(trimmed) as Record<string, unknown>;
    } catch {
      return;
    }
    if (frame.type === "delta" && typeof frame.text === "string") {
      full += frame.text;
    } else if (frame.type === "done") {
      provider = typeof frame.provider === "string" ? frame.provider : provider;
      if (typeof frame.text === "string" && frame.text.trim()) full = frame.text;
      const notice = frame.quota as AiQuotaNotice | undefined;
      if (notice && typeof notice.charged === "boolean") quota = notice;
    } else if (frame.type === "error") {
      throw new AiClientError(
        frame.code === "quota" ? "quota" : "server",
        "bubbles failed",
        Boolean(frame.refunded),
      );
    }
  };

  try {
    while (true) {
      const { done, value } = await reader.read();
      if (done) break;
      buffer += decoder.decode(value, { stream: true });
      const lines = buffer.split("\n");
      buffer = lines.pop() ?? "";
      for (const line of lines) handle(line);
    }
    if (buffer.trim()) handle(buffer);
  } finally {
    reader.cancel().catch(() => {});
  }

  return { lines: parseBubbleLines(full), provider, quota };
}
