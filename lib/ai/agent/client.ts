import type {
  AgentCard,
  AgentCardAction,
  AgentCardDecisionResponse,
  AgentConversation,
  AgentMode,
  AgentStoredMessage,
  AgentStreamFrame,
} from "./types";

/**
 * Typed browser helpers for the Origin Creative Story Agent API.
 * The upcoming UI imports these functions; no React or UI code lives here.
 */

export interface AgentChatRequest {
  message: string;
  conversationId?: string;
  projectId?: string | null;
  mode?: AgentMode;
  requestId?: string;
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
  const code = typeof record.error === "string" ? record.error : "http_error";
  const message =
    typeof record.message === "string" && record.message
      ? record.message
      : `Agent request failed with HTTP ${response.status}.`;
  return { code, message, details: payload ?? undefined };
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
 * failures throw `AgentClientError`.
 */
export async function streamAgentChat(
  request: AgentChatRequest,
  handlers: AgentChatHandlers = {},
): Promise<void> {
  const response = await fetch("/api/ai/agent/chat", {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({
      ...request,
      requestId: request.requestId ?? newRequestId(),
    }),
    cache: "no-store",
    signal: handlers.signal,
  });

  if (!response.ok) {
    const failure = await readError(response);
    throw new AgentClientError(failure.code, response.status, failure.message, failure.details);
  }
  if (!response.body) {
    throw new AgentClientError("empty_stream", response.status, "Agent stream had no body.");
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
        const frame = parseFrame(line);
        if (frame) dispatchFrame(frame, handlers);
      }
    }
    buffer += decoder.decode();
    if (buffer.trim()) {
      const frame = parseFrame(buffer);
      if (frame) dispatchFrame(frame, handlers);
    }
  } finally {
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
  const payload = (await response.json()) as AgentCardDecisionResponse;
  if (!payload || !payload.card) {
    throw new AgentClientError("bad_response", response.status, "Decision response had no card.");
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
  const payload = (await response.json()) as { conversations?: AgentConversation[] };
  return Array.isArray(payload.conversations) ? payload.conversations : [];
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
  return (await response.json()) as AgentConversationDetail;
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
