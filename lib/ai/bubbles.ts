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

function mockLines(scene: Scene): BubbleDraft[] {
  const dialogue = scene.blocks
    .filter((block) => block.type === "dialogue" && block.text.trim())
    .slice(0, 3)
    .map((block) => ({
      kind: "bubble" as const,
      speaker: block.speaker_name ?? "",
      text: block.text.trim().slice(0, 90),
    }));

  if (dialogue.length > 0) return dialogue;

  const source = scene.summary || scene.beat || scene.title;
  if (!source) return [];
  const words = source.split(/\s+/).filter(Boolean);
  const lines: BubbleDraft[] = [];
  for (let index = 0; index < words.length && lines.length < 3; index += 12) {
    lines.push({
      kind: "caption",
      speaker: "",
      text: words.slice(index, index + 12).join(" ").slice(0, 90),
    });
  }
  return lines;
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

  return items.flatMap((item): BubbleDraft[] => {
    if (!item || typeof item !== "object") return [];
    const candidate = item as { kind?: unknown; speaker?: unknown; text?: unknown };
    const text = typeof candidate.text === "string" ? candidate.text.trim() : "";
    if (!text) return [];
    return [
      {
        kind: candidate.kind === "caption" ? "caption" : "bubble",
        speaker:
          candidate.kind === "caption"
            ? ""
            : typeof candidate.speaker === "string"
              ? candidate.speaker.trim()
              : "",
        text: text.slice(0, 90),
      },
    ];
  });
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
