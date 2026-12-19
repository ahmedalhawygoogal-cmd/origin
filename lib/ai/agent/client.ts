import type {
  AgentCard,
  AgentCardAction,
  AgentCardDecisionResponse,
  AgentConversation,
  AgentMode,
  AgentStep,
  AgentStoredMessage,
  AgentStreamFrame,
} from "./types";
import { agentErrorMessage } from "./messages";

/**
 * Typed browser helpers for the Origin Creative Story Agent API.
 * The upcoming UI imports these functions; no React or UI code lives here.
 */

export interface AgentChatRequest {
  message: string;
  conversationId?: string;
  projectId?: string | null;
  /** Active scene in the linked world; refreshed on every turn when present. */
  sceneId?: string | null;
  mode?: AgentMode;
  requestId?: string;
  /** Fallback language when the writer's latest message has no words. */
  aiLanguage?: string;
}

type DoneFrame = Extract<AgentStreamFrame, { type: "done" }>;
type ErrorFrame = Extract<AgentStreamFrame, { type: "error" }>;

export interface AgentChatHandlers {
  onFrame?: (frame: AgentStreamFrame) => void;
  onStep?: (step: Extract<AgentStreamFrame, { type: "step" }>["step"]) => void;
  onDelta?: (text: string) => void;
  onCard?: (card: AgentCard) => void;
  onDone?: (frame: DoneFrame) => void;
  onError?: (frame: ErrorFrame) => void;
  signal?: AbortSignal;
}

export interface AgentConversationDetail {
  conversation: AgentConversation;
  messages: AgentStoredMessage[];
  cards: AgentCard[];
}

export interface AgentRequestOptions {
  signal?: AbortSignal;
}

export class AgentClientError extends Error {
  readonly code: string;
  readonly status: number;
  readonly details?: unknown;

  constructor(code: string, status: number, message: string, details?: unknown) {
    super(message);
    this.name = "AgentClientError";
    this.code = code;
    this.status = status;
    this.details = details;
  }
}

const noStore = { cache: "no-store" as const };
const AGENT_STREAM_IDLE_TIMEOUT_MS = 30_000;

function isAbortError(error: unknown): boolean {
  return error instanceof Error && error.name === "AbortError";
}

function newRequestId(): string {
  if (typeof crypto !== "undefined" && typeof crypto.randomUUID === "function") {
    return crypto.randomUUID();
  }
  return `agent-${Date.now()}-${Math.random().toString(36).slice(2, 10)}`;
}

async function readError(
  response: Response,
): Promise<{ code: string; message: string; details?: unknown }> {
  let payload: unknown = null;
  try {
    payload = await response.json();
  } catch {
    // Non-JSON error body.
  }
  const record =
    payload && typeof payload === "object" && !Array.isArray(payload)
      ? (payload as Record<string, unknown>)
      : {};
  const rawCode = typeof record.error === "string" ? record.error : "http_error";
  const rawMessage =
    typeof record.message === "string" && record.message.trim()
      ? record.message.trim()
      : null;
  // Unknown error shapes still get a readable message instead of silence.
  const message =
    rawCode === "http_error" && rawMessage ? rawMessage : agentErrorMessage(rawCode);
  return { code: rawCode, message, details: payload ?? undefined };
}

function dispatchFrame(frame: AgentStreamFrame, handlers: AgentChatHandlers): void {
  handlers.onFrame?.(frame);
  if (frame.type === "step") handlers.onStep?.(frame.step);
  else if (frame.type === "delta") handlers.onDelta?.(frame.text);
  else if (frame.type === "card") handlers.onCard?.(frame.card);
  else if (frame.type === "done") handlers.onDone?.(frame);
  else if (frame.type === "error") handlers.onError?.(frame);
}

function parseFrame(line: string): AgentStreamFrame | null {
  if (!line.trim()) return null;
  try {
    const parsed = JSON.parse(line) as { type?: unknown };
    if (!parsed || typeof parsed !== "object" || typeof parsed.type !== "string") {
      return null;
    }
    return parsed as AgentStreamFrame;
  } catch {
    return null;
  }
}

/**
 * Stream one user turn from `POST /api/ai/agent/chat`.
 * Frames arrive in order: `step`, `delta`, `card`, `done`, `error`.
 * An `error` frame is delivered to `handlers.onError`; network and HTTP
 * failures throw `AgentClientError`. A stream that sends no chunk for 30 s is
 * cancelled. Active step pills are closed on error or abort so none stay
 * spinning.
 */
export async function streamAgentChat(
  request: AgentChatRequest,
  handlers: AgentChatHandlers = {},
): Promise<void> {
  const activeSteps = new Map<string, AgentStep>();
  let terminal = false;

  const settleActiveSteps = (status: "done" | "error"): void => {
    if (activeSteps.size === 0) return;
    const steps = [...activeSteps.values()];
    activeSteps.clear();
    for (const step of steps) {
      dispatchFrame({ type: "step", step: { ...step, status } }, handlers);
    }
  };

  const emitFrame = (frame: AgentStreamFrame): void => {
    if (frame.type === "step") {
      if (frame.step.status === "active") activeSteps.set(frame.step.id, frame.step);
      else activeSteps.delete(frame.step.id);
    } else if (frame.type === "error") {
      settleActiveSteps("error");
      terminal = true;
    } else if (frame.type === "done") {
      settleActiveSteps("done");
      terminal = true;
    }
    dispatchFrame(frame, handlers);
  };

  const controller = new AbortController();
  const external = handlers.signal;
  const onExternalAbort = () => controller.abort(external?.reason);
  if (external) {
    if (external.aborted) controller.abort(external.reason);
    else external.addEventListener("abort", onExternalAbort, { once: true });
  }

  let response: Response;
  try {
    response = await fetch("/api/ai/agent/chat", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        ...request,
        requestId: request.requestId ?? newRequestId(),
      }),
      cache: "no-store",
      signal: controller.signal,
    });
  } catch (error) {
    external?.removeEventListener("abort", onExternalAbort);
    throw error;
  }

  if (!response.ok) {
    external?.removeEventListener("abort", onExternalAbort);
    const failure = await readError(response);
    throw new AgentClientError(failure.code, response.status, failure.message, failure.details);
  }
  if (!response.body) {
    external?.removeEventListener("abort", onExternalAbort);
    throw new AgentClientError(
      "empty_stream",
      response.status,
      agentErrorMessage("empty_stream"),
    );
  }

  const reader = response.body.getReader();
  const decoder = new TextDecoder();
  let buffer = "";

  const readChunk = async () => {
    let timer: ReturnType<typeof setTimeout> | undefined;
    try {
      return await Promise.race([
        reader.read(),
        new Promise<never>((_, reject) => {
          timer = setTimeout(() => {
            reject(new AgentClientError("timeout", 408, agentErrorMessage("timeout")));
          }, AGENT_STREAM_IDLE_TIMEOUT_MS);
        }),
      ]);
    } finally {
      if (timer) clearTimeout(timer);
    }
  };

  try {
    while (true) {
      const { done, value } = await readChunk();
      if (done) break;
      buffer += decoder.decode(value, { stream: true });
      const lines = buffer.split("\n");
      buffer = lines.pop() ?? "";
      for (const line of lines) {
        const frame = parseFrame(line);
        if (frame) emitFrame(frame);
      }
    }
    buffer += decoder.decode();
    if (buffer.trim()) {
      const frame = parseFrame(buffer);
      if (frame) emitFrame(frame);
    }
    if (!terminal) {
      // The server closed the stream without `done` or `error`: never treat a
      // cut connection as a complete answer.
      throw new AgentClientError(
        "bad_response",
        response.status,
        agentErrorMessage("bad_response"),
      );
    }
  } catch (error) {
    controller.abort();
    reader.cancel().catch(() => {});
    const aborted = isAbortError(error) || Boolean(external?.aborted);
    // A user stop is not an error: close the spinner pills without red state.
    settleActiveSteps(aborted ? "done" : "error");
    if (error instanceof AgentClientError) throw error;
    if (aborted) throw error;
    throw new AgentClientError("network", 0, agentErrorMessage("network"));
  } finally {
    external?.removeEventListener("abort", onExternalAbort);
    try {
      reader.releaseLock();
    } catch {
      // Reader already released.
    }
  }
}

/** Approve or reject one pending card. Safe to call again on retry. */
export async function decideAgentCard(
  cardId: string,
  action: AgentCardAction,
  options: AgentRequestOptions = {},
): Promise<AgentCardDecisionResponse> {
  const response = await fetch(
    `/api/ai/agent/cards/${encodeURIComponent(cardId)}/decision`,
    {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ action }),
      ...noStore,
      signal: options.signal,
    },
  );
  if (!response.ok) {
    const failure = await readError(response);
    throw new AgentClientError(failure.code, response.status, failure.message, failure.details);
  }
  let payload: AgentCardDecisionResponse | null = null;
  try {
    payload = (await response.json()) as AgentCardDecisionResponse;
  } catch {
    payload = null;
  }
  if (!payload || !payload.card) {
    throw new AgentClientError(
      "bad_response",
      response.status,
      agentErrorMessage("bad_response"),
    );
  }
  return payload;
}

/** List the current user's conversations, newest first. */
export async function listAgentConversations(
  options: AgentRequestOptions = {},
): Promise<AgentConversation[]> {
  const response = await fetch("/api/ai/agent/conversations", {
    ...noStore,
    signal: options.signal,
  });
  if (!response.ok) {
    const failure = await readError(response);
    throw new AgentClientError(failure.code, response.status, failure.message, failure.details);
  }
  let payload: { conversations?: AgentConversation[] } | null = null;
  try {
    payload = (await response.json()) as { conversations?: AgentConversation[] };
  } catch {
    throw new AgentClientError(
      "bad_response",
      response.status,
      agentErrorMessage("bad_response"),
    );
  }
  if (!payload || !Array.isArray(payload.conversations)) {
    throw new AgentClientError(
      "bad_response",
      response.status,
      agentErrorMessage("bad_response"),
    );
  }
  return payload.conversations;
}

/** Load one conversation with its messages and cards. */
export async function getAgentConversation(
  conversationId: string,
  options: AgentRequestOptions = {},
): Promise<AgentConversationDetail> {
  const response = await fetch(
    `/api/ai/agent/conversations/${encodeURIComponent(conversationId)}`,
    { ...noStore, signal: options.signal },
  );
  if (!response.ok) {
    const failure = await readError(response);
    throw new AgentClientError(failure.code, response.status, failure.message, failure.details);
  }
  let payload: AgentConversationDetail | null = null;
  try {
    payload = (await response.json()) as AgentConversationDetail;
  } catch {
    throw new AgentClientError(
      "bad_response",
      response.status,
      agentErrorMessage("bad_response"),
    );
  }
  if (
    !payload ||
    !payload.conversation ||
    typeof payload.conversation.id !== "string" ||
    !Array.isArray(payload.messages) ||
    !Array.isArray(payload.cards)
  ) {
    throw new AgentClientError(
      "bad_response",
      response.status,
      agentErrorMessage("bad_response"),
    );
  }
  return payload;
}

/** Delete one conversation and its messages and cards. */
export async function deleteAgentConversation(
  conversationId: string,
  options: AgentRequestOptions = {},
): Promise<void> {
  const response = await fetch(
    `/api/ai/agent/conversations?id=${encodeURIComponent(conversationId)}`,
    { method: "DELETE", ...noStore, signal: options.signal },
  );
  if (!response.ok) {
    const failure = await readError(response);
    throw new AgentClientError(failure.code, response.status, failure.message, failure.details);
  }
}
