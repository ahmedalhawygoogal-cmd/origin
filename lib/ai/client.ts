import type {
  Block,
  CanonProposalItem,
  Character,
  Project,
  RoleplayTurn,
  Scene,
  SceneImage,
} from "@/lib/data/types";
import { usesSupabase } from "@/lib/supabase/config";
import {
  DEFAULT_ASPECT_RATIO,
  type SceneAspectRatio,
} from "@/lib/ai/image/aspect";
import {
  readSettings,
  type AiLanguage,
  type AiLength,
  type RoleplayStyle,
} from "@/lib/settings";
import {
  MOCK_IMAGE_PROVIDER,
  MOCK_TEXT_PROVIDERS,
  composeImagePrompt,
  streamMockText,
} from "./mockClient";

/**
 * The single AI entry point for the UI.
 *
 * mock mode     -> the deterministic local client, so the app works with no keys
 * supabase mode -> /api/ai/{text,roleplay,image}, where prompts, quotas and
 *                  provider keys live on the server
 *
 * Screens call this module and never care which mode is active.
 */

export type AiErrorCode =
  | "quota"
  | "unauthenticated"
  | "not_found"
  | "no_provider"
  | "rate_limit"
  | "auth"
  | "timeout"
  | "server"
  | "bad_output"
  | "network";

export class AiClientError extends Error {
  readonly code: AiErrorCode;
  readonly refunded: boolean;

  constructor(code: AiErrorCode, message: string, refunded = false) {
    super(message);
    this.name = "AiClientError";
    this.code = code;
    this.refunded = refunded;
  }
}

export interface AiQuotaNotice {
  surface: "text" | "image";
  charged: boolean;
  /** Server-authoritative counter after this request, when it charged. */
  used?: number;
}

export interface AiTextResult {
  provider: string;
  text: string;
  switched: boolean;
  canon?: { id: string; items: CanonProposalItem[] };
  quota?: AiQuotaNotice;
}

export interface AiTextInput {
  projectId: string;
  sceneId: string;
  task: "block" | "scene";
  blockId?: string;
  withCanon?: boolean;
  instruction?: string;
  aiLength?: AiLength;
  aiLanguage?: AiLanguage;
  requestId: string;
  signal?: AbortSignal;
  onDelta?: (text: string) => void;
  /** Only read in mock mode. */
  mock: {
    project: Project;
    scene: Scene;
    characters: Character[];
    block?: Block;
    simulateFailure?: boolean;
  };
}

export async function streamAiText(input: AiTextInput): Promise<AiTextResult> {
  const settings = readSettings();
  const aiLength = input.aiLength ?? settings.aiLength;
  const aiLanguage = input.aiLanguage ?? settings.aiLanguage;

  if (!usesSupabase) {
    const result = await streamMockText(
      "block",
      {
        project: input.mock.project,
        scene: input.mock.scene,
        characters: input.mock.characters,
        block: input.mock.block,
        aiLength,
        aiLanguage,
      },
      (chunk) => input.onDelta?.(chunk),
      { signal: input.signal, simulateFailure: input.mock.simulateFailure },
    );
    return {
      provider: result.provider,
      text: result.text,
      switched: result.provider !== MOCK_TEXT_PROVIDERS[0],
    };
  }

  let result: AiTextResult | null = null;

  await postNdjson(
    "/api/ai/text",
    {
      projectId: input.projectId,
      sceneId: input.sceneId,
      task: input.task,
      blockId: input.blockId,
      withCanon: input.withCanon,
      instruction: input.instruction,
      aiLength,
      aiLanguage,
      requestId: input.requestId,
    },
    input.signal,
    (frame) => {
      switch (frame.type) {
        case "delta":
          if (typeof frame.text === "string") input.onDelta?.(frame.text);
          break;
        case "done":
          result = {
            provider: String(frame.provider ?? ""),
            text: String(frame.text ?? ""),
            switched: Boolean(frame.switched),
            canon: isCanon(frame.canon) ? frame.canon : undefined,
            quota: isQuotaNotice(frame.quota) ? frame.quota : undefined,
          };
          break;
        case "error":
          throw new AiClientError(
            normalizeCode(frame.code),
            "ai stream failed",
            Boolean(frame.refunded),
          );
        default:
          break;
      }
    },
  );

  if (!result) throw new AiClientError("server", "the stream ended without a result");
  return result;
}

export interface AiRoleplayTurn {
  role: "referee" | "character";
  characterId?: string;
  speakerName?: string;
  text: string;
}

export interface AiRoleplayInput {
  projectId: string;
  sceneId: string;
  message?: string;
  mode: "open" | "reply";
  requestId: string;
  /** `"narrator"` or a character id from the project's Bible. */
  targetCharacterId?: string;
  /** The character the writer speaks as; `"passerby"` is the nameless extra. */
  speakerCharacterId?: string;
  roleplayStyle?: RoleplayStyle;
  aiLanguage?: AiLanguage;
  aiLength?: AiLength;
  signal?: AbortSignal;
  /** Earlier turns of this thread, so the speaker continues instead of restarting. */
  transcript?: { role: string; speakerName?: string; text: string }[];
  /** `role` is who is talking right now: the referee or the chosen character. */
  onDelta?: (text: string, role: "referee" | "character") => void;
  onTurn?: (turn: AiRoleplayTurn) => void;
  mock: {
    project: Project;
    scene: Scene;
    characters: Character[];
    speaker?: Character;
    simulateFailure?: boolean;
  };
}

export interface AiRoleplayResult {
  provider: string;
  quota?: AiQuotaNotice;
}

export async function streamAiRoleplay(
  input: AiRoleplayInput,
): Promise<AiRoleplayResult> {
  const settings = readSettings();
  const roleplayStyle = input.roleplayStyle ?? settings.roleplayStyle;
  const aiLanguage = input.aiLanguage ?? settings.aiLanguage;
  const aiLength = input.aiLength ?? settings.aiLength;

  if (!usesSupabase) {
    const referee = await streamMockText(
      "roleplay",
      {
        project: input.mock.project,
        scene: input.mock.scene,
        characters: input.mock.characters,
        speaker: input.mock.speaker,
        roleplayStyle,
        aiLanguage,
        aiLength,
      },
      (chunk) => input.onDelta?.(chunk, "referee"),
      { signal: input.signal, simulateFailure: input.mock.simulateFailure },
    );
    input.onTurn?.({ role: "referee", text: referee.text });

    if (input.mode === "reply" && input.mock.speaker) {
      const line = await streamMockText(
        "character",
        {
          project: input.mock.project,
          scene: input.mock.scene,
          characters: input.mock.characters,
          speaker: input.mock.speaker,
          roleplayStyle,
          aiLanguage,
          aiLength,
        },
        () => {},
        { signal: input.signal, simulateFailure: input.mock.simulateFailure },
      );
      input.onTurn?.({
        role: "character",
        characterId: input.mock.speaker.id,
        speakerName: input.mock.speaker.name,
        text: line.text,
      });
    }

    return { provider: referee.provider };
  }

  let result: AiRoleplayResult | null = null;

  await postNdjson(
    "/api/ai/roleplay",
    {
      projectId: input.projectId,
      sceneId: input.sceneId,
      message: input.message,
      mode: input.mode,
      requestId: input.requestId,
      targetCharacterId: input.targetCharacterId,
      speakerCharacterId: input.speakerCharacterId,
      roleplayStyle,
      aiLanguage,
      aiLength,
      transcript: input.transcript?.slice(-12).map((turn) => ({
        role: turn.role,
        speaker_name: turn.speakerName,
        text: turn.text,
      })),
    },
    input.signal,
    (frame) => {
      switch (frame.type) {
        case "delta":
          if (typeof frame.text === "string") {
            input.onDelta?.(frame.text, frame.role === "character" ? "character" : "referee");
          }
          break;
        case "turn":
          if (typeof frame.text === "string") {
            input.onTurn?.({
              role: frame.role === "referee" ? "referee" : "character",
              characterId:
                typeof frame.character_id === "string" ? frame.character_id : undefined,
              speakerName:
                typeof frame.speaker_name === "string" ? frame.speaker_name : undefined,
              text: frame.text,
            });
          }
          break;
        case "done":
          result = {
            provider: String(frame.provider ?? ""),
            quota: isQuotaNotice(frame.quota) ? frame.quota : undefined,
          };
          break;
        case "error":
          throw new AiClientError(
            normalizeCode(frame.code),
            "roleplay failed",
            Boolean(frame.refunded),
          );
        default:
          break;
      }
    },
  );

  return result ?? { provider: "" };
}

export interface AiHandwritingInput {
  projectId: string;
  sceneId: string;
  image: string;
  signal?: AbortSignal;
}

/** Reads an inked notebook page through Gemini vision on the server. */
export async function transcribeHandwriting(
  input: AiHandwritingInput,
): Promise<{ text: string; quota?: AiQuotaNotice }> {
  if (!usesSupabase) {
    throw new AiClientError("no_provider", "handwriting needs the server");
  }

  const response = await fetch("/api/ai/handwriting", {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({
      projectId: input.projectId,
      sceneId: input.sceneId,
      image: input.image,
    }),
    signal: requestSignal(input.signal, 60_000),
  }).catch((error: unknown) => {
    throw requestError(error);
  });

  const payload = (await response.json().catch(() => null)) as
    | { text?: string; error?: string; message?: string; quota?: AiQuotaNotice }
    | null;

  if (!response.ok) {
    throw new AiClientError(
      normalizeCode(payload?.error),
      payload?.message ?? `handwriting ${response.status}`,
    );
  }

  return {
    text: String(payload?.text ?? ""),
    quota: isQuotaNotice(payload?.quota) ? payload.quota : undefined,
  };
}

/** One balloon the server-placed overlay can draw without another click. */
export interface AiSceneBubble {
  speaker: string;
  text: string;
  x: number;
  y: number;
}

export type ImageAspectRatio = SceneAspectRatio;

export interface AiImageResult {
  fallback: boolean;
  prompt: string;
  provider: string;
  image: SceneImage | null;
  /** Dialogue the visual director read out of the active scene. */
  bubbles: AiSceneBubble[];
  aspectRatio: ImageAspectRatio;
  quota?: AiQuotaNotice;
}

export interface AiImageInput {
  projectId: string;
  sceneId: string;
  requestId: string;
  aspectRatio?: ImageAspectRatio;
  /** Reuse the stored prompt and seed; only the camera composition changes. */
  redraw?: boolean;
  signal?: AbortSignal;
  mock: {
    project: Project;
    scene: Scene;
    characters: Character[];
  };
}

export async function requestSceneImage(input: AiImageInput): Promise<AiImageResult> {
  const aspectRatio = input.aspectRatio ?? DEFAULT_ASPECT_RATIO;

  if (!usesSupabase) {
    return {
      fallback: false,
      prompt: composeImagePrompt(
        input.mock.scene,
        input.mock.project,
        input.mock.characters,
      ),
      provider: MOCK_IMAGE_PROVIDER,
      image: null,
      bubbles: [],
      aspectRatio,
    };
  }

  const response = await fetch("/api/ai/image", {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({
      projectId: input.projectId,
      sceneId: input.sceneId,
      requestId: input.requestId,
      aspectRatio,
      ...(input.redraw ? { redraw: true } : {}),
    }),
    signal: requestSignal(input.signal, 135_000),
  }).catch((error: unknown) => {
    throw requestError(error);
  });

  if (!response.ok) {
    const payload = (await response.json().catch(() => null)) as
      | { error?: string }
      | null;
    throw new AiClientError(normalizeCode(payload?.error), `image ${response.status}`);
  }

  const payload = (await response.json()) as {
    fallback: boolean;
    prompt: string;
    provider: string;
    image?: SceneImage | null;
    bubbles?: unknown;
    aspectRatio?: unknown;
    quota?: AiQuotaNotice;
  };

  return {
    fallback: payload.fallback,
    prompt: payload.prompt,
    provider: payload.provider,
    image: payload.image ?? null,
    bubbles: isSceneBubbles(payload.bubbles) ? payload.bubbles : [],
    aspectRatio:
      typeof payload.aspectRatio === "string"
        ? (payload.aspectRatio as SceneAspectRatio)
        : aspectRatio,
    quota: isQuotaNotice(payload.quota) ? payload.quota : undefined,
  };
}

function isSceneBubbles(value: unknown): value is AiSceneBubble[] {
  if (!Array.isArray(value)) return false;
  return value.every((item) => {
    if (!item || typeof item !== "object") return false;
    const bubble = item as { text?: unknown; x?: unknown; y?: unknown };
    return (
      typeof bubble.text === "string" &&
      typeof bubble.x === "number" &&
      typeof bubble.y === "number"
    );
  });
}

/* ------------------------------------------------------------------ */
/* NDJSON reader                                                       */
/* ------------------------------------------------------------------ */

type Frame = Record<string, unknown>;

async function postNdjson(
  url: string,
  body: unknown,
  signal: AbortSignal | undefined,
  onFrame: (frame: Frame) => void,
): Promise<void> {
  let response: Response;
  try {
    response = await fetch(url, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify(body),
      signal: requestSignal(signal, 90_000),
    });
  } catch (error) {
    throw requestError(error);
  }

  if (!response.ok || !response.body) {
    const payload = (await response.json().catch(() => null)) as
      | { error?: string; message?: string }
      | null;
    throw new AiClientError(
      normalizeCode(payload?.error ?? `status_${response.status}`),
      payload?.message ?? `status ${response.status}`,
    );
  }

  const reader = response.body.getReader();
  const decoder = new TextDecoder();
  let buffer = "";

  try {
    while (true) {
      const { done, value } = await reader.read();
      if (done) break;
      buffer += decoder.decode(value, { stream: true });

      const lines = buffer.split("\n");
      buffer = lines.pop() ?? "";

      for (const line of lines) {
        const trimmed = line.trim();
        if (!trimmed) continue;
        onFrame(JSON.parse(trimmed) as Frame);
      }
    }
    if (buffer.trim()) onFrame(JSON.parse(buffer.trim()) as Frame);
  } catch (error) {
    if (isAbortError(error)) throw error;
    if (isTimeoutError(error)) throw new AiClientError("timeout", "request timed out");
    if (error instanceof AiClientError) throw error;
    throw new AiClientError("server", String(error));
  } finally {
    reader.cancel().catch(() => {});
  }
}

/** Adds a hard deadline, so a stalled request can never leave a button loading. */
export function requestSignal(
  signal: AbortSignal | undefined,
  timeoutMs: number,
): AbortSignal {
  const timeout = AbortSignal.timeout(timeoutMs);
  return signal ? AbortSignal.any([signal, timeout]) : timeout;
}

/** Maps a failed fetch to a client error; a user abort stays an abort. */
export function requestError(error: unknown): unknown {
  if (isAbortError(error)) return error;
  if (isTimeoutError(error)) return new AiClientError("timeout", "request timed out");
  return new AiClientError("network", String(error));
}

function isTimeoutError(error: unknown): boolean {
  return error instanceof DOMException && error.name === "TimeoutError";
}

function normalizeCode(value: unknown): AiErrorCode {
  switch (value) {
    case "quota":
    case "unauthenticated":
    case "not_found":
    case "no_provider":
    case "rate_limit":
    case "auth":
    case "timeout":
    case "server":
    case "bad_output":
    case "network":
      return value;
    default:
      return "server";
  }
}

function isQuotaNotice(value: unknown): value is AiQuotaNotice {
  if (!value || typeof value !== "object") return false;
  const notice = value as { surface?: unknown; charged?: unknown; used?: unknown };
  return (
    (notice.surface === "text" || notice.surface === "image") &&
    typeof notice.charged === "boolean"
  );
}

function isCanon(
  value: unknown,
): value is { id: string; items: CanonProposalItem[] } {
  if (!value || typeof value !== "object") return false;
  const canon = value as { id?: unknown; items?: unknown };
  return typeof canon.id === "string" && Array.isArray(canon.items);
}

export function isAbortError(error: unknown): boolean {
  return error instanceof DOMException && error.name === "AbortError";
}

export function newRequestId(): string {
  if (typeof crypto !== "undefined" && typeof crypto.randomUUID === "function") {
    return crypto.randomUUID();
  }
  return `req-${Date.now()}-${Math.random().toString(36).slice(2, 10)}`;
}

/** Turns a client error into the notice the panels already know how to show. */
export function noticeForError(error: unknown): "quota" | "failed" {
  if (error instanceof AiClientError && (error.code === "quota" || error.code === "rate_limit")) {
    return "quota";
  }
  return "failed";
}

export type { RoleplayTurn };
