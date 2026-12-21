import {
  getAgentConversation,
  listAgentConversations,
  type AgentConversationDetail,
} from "./client";
import type { AgentConversation } from "./types";

/**
 * Stale-while-revalidate cache for `/agent` conversation data.
 *
 * Memory holds the hot copy for instant tab switches; sessionStorage keeps a
 * bounded copy so a refresh paints the last opened threads immediately. Every
 * entry is keyed by `profileId::authEpoch` and verified on read, and
 * `clearAgentConversationCache()` drops memory, in-flight work and storage on
 * sign-out / account switch so one user's thread never reaches another.
 */

const STORAGE_PREFIX = "origin:agent:cache:";
const STORAGE_TTL_MS = 10 * 60 * 1000;
const MAX_DETAIL_ENTRIES = 4;
const MAX_DETAIL_CHARS = 240_000;

export function agentCacheScope(
  profileId: string | null | undefined,
  authEpoch: number,
): string {
  return `${profileId || "guest"}::${authEpoch}`;
}

interface DetailEnvelope {
  scope: string;
  at: number;
  detail: AgentConversationDetail;
}

interface ListEnvelope {
  scope: string;
  at: number;
  conversations: AgentConversation[];
}

const detailMemory = new Map<string, { at: number; detail: AgentConversationDetail }>();
const listMemory = new Map<string, { at: number; conversations: AgentConversation[] }>();
const detailInflight = new Map<
  string,
  { promise: Promise<AgentConversationDetail>; gen: number }
>();
let listInflight: { promise: Promise<AgentConversation[]>; gen: number } | null = null;
let activeScope: string | null = null;
let cacheGeneration = 0;

function getStorage(): Storage | null {
  if (typeof window === "undefined") return null;
  try {
    return window.sessionStorage;
  } catch {
    return null;
  }
}

function detailStorageKey(scope: string, id: string): string {
  return `${STORAGE_PREFIX}${scope}:detail:${id}`;
}

function listStorageKey(scope: string): string {
  return `${STORAGE_PREFIX}${scope}:list`;
}

function isDetail(value: unknown, id: string): value is AgentConversationDetail {
  if (!value || typeof value !== "object") return false;
  const candidate = value as Partial<AgentConversationDetail>;
  return Boolean(
    candidate.conversation &&
      typeof candidate.conversation.id === "string" &&
      candidate.conversation.id === id &&
      Array.isArray(candidate.messages) &&
      Array.isArray(candidate.cards),
  );
}

function isList(value: unknown): value is AgentConversation[] {
  return (
    Array.isArray(value) &&
    value.every(
      (item) =>
        item &&
        typeof item === "object" &&
        typeof (item as AgentConversation).id === "string",
    )
  );
}

/** The workspace sets the current hydrated scope; unfinished work for old scopes is dropped. */
export function setActiveAgentCacheScope(scope: string | null): void {
  activeScope = scope;
}

export function clearAgentConversationCache(): void {
  cacheGeneration += 1;
  activeScope = null;
  detailMemory.clear();
  listMemory.clear();
  detailInflight.clear();
  listInflight = null;
  const storage = getStorage();
  if (!storage) return;
  try {
    for (let i = storage.length - 1; i >= 0; i -= 1) {
      const key = storage.key(i);
      if (key && key.startsWith(STORAGE_PREFIX)) storage.removeItem(key);
    }
  } catch {
    // Blocked storage is fine; memory was already cleared.
  }
}

export function getConversationDetailCache(
  scope: string,
  id: string,
): AgentConversationDetail | null {
  const now = Date.now();
  const memKey = detailStorageKey(scope, id);
  const mem = detailMemory.get(memKey);
  if (mem && now - mem.at <= STORAGE_TTL_MS) return mem.detail;
  if (mem) detailMemory.delete(memKey);

  const storage = getStorage();
  if (!storage) return null;
  try {
    const raw = storage.getItem(memKey);
    if (!raw) return null;
    const parsed = JSON.parse(raw) as Partial<DetailEnvelope>;
    if (
      parsed.scope !== scope ||
      typeof parsed.at !== "number" ||
      now - parsed.at > STORAGE_TTL_MS ||
      !isDetail(parsed.detail, id)
    ) {
      storage.removeItem(memKey);
      return null;
    }
    detailMemory.set(memKey, { at: parsed.at, detail: parsed.detail });
    return parsed.detail;
  } catch {
    return null;
  }
}

function evictDetailStorage(keepKey: string): void {
  const storage = getStorage();
  if (!storage) return;
  try {
    const entries: Array<{ key: string; at: number }> = [];
    for (let i = 0; i < storage.length; i += 1) {
      const key = storage.key(i);
      if (!key || key === keepKey || !key.startsWith(STORAGE_PREFIX) || !key.includes(":detail:")) {
        continue;
      }
      let at = 0;
      try {
        const parsed = JSON.parse(storage.getItem(key) ?? "{}") as { at?: unknown };
        if (typeof parsed.at === "number") at = parsed.at;
      } catch {
        // Corrupt entry: evict it first.
      }
      entries.push({ key, at });
    }
    entries.sort((a, b) => a.at - b.at);
    const overflow = entries.length - (MAX_DETAIL_ENTRIES - 1);
    for (let i = 0; i < overflow; i += 1) storage.removeItem(entries[i].key);
  } catch {
    // Ignore storage enumeration errors.
  }
}

export function setConversationDetailCache(
  scope: string,
  detail: AgentConversationDetail,
): void {
  const key = detailStorageKey(scope, detail.conversation.id);
  const at = Date.now();
  detailMemory.set(key, { at, detail });
  const storage = getStorage();
  if (!storage) return;
  try {
    const serialized = JSON.stringify({ scope, at, detail } satisfies DetailEnvelope);
    // Skip huge transcripts so sessionStorage never fills up or throws.
    if (serialized.length > MAX_DETAIL_CHARS) return;
    evictDetailStorage(key);
    storage.setItem(key, serialized);
  } catch {
    // Quota or blocked storage: the memory copy still serves instant switches.
  }
}

export function invalidateConversationDetailCache(scope: string, id: string): void {
  const key = detailStorageKey(scope, id);
  detailMemory.delete(key);
  const storage = getStorage();
  try {
    storage?.removeItem(key);
  } catch {
    // Ignore blocked storage.
  }
}

export function getConversationListCache(scope: string): AgentConversation[] | null {
  const now = Date.now();
  const key = listStorageKey(scope);
  const mem = listMemory.get(key);
  if (mem && now - mem.at <= STORAGE_TTL_MS) return mem.conversations;
  if (mem) listMemory.delete(key);

  const storage = getStorage();
  if (!storage) return null;
  try {
    const raw = storage.getItem(key);
    if (!raw) return null;
    const parsed = JSON.parse(raw) as Partial<ListEnvelope>;
    if (
      parsed.scope !== scope ||
      typeof parsed.at !== "number" ||
      now - parsed.at > STORAGE_TTL_MS ||
      !isList(parsed.conversations)
    ) {
      storage.removeItem(key);
      return null;
    }
    listMemory.set(key, { at: parsed.at, conversations: parsed.conversations });
    return parsed.conversations;
  } catch {
    return null;
  }
}

export function setConversationListCache(
  scope: string,
  conversations: AgentConversation[],
): void {
  const key = listStorageKey(scope);
  const at = Date.now();
  listMemory.set(key, { at, conversations });
  const storage = getStorage();
  if (!storage) return;
  try {
    storage.setItem(
      key,
      JSON.stringify({ scope, at, conversations } satisfies ListEnvelope),
    );
  } catch {
    // Ignore quota or blocked storage.
  }
}

/**
 * Single-flight detail loader. Concurrent callers for the same conversation
 * share one request, and a fresh result refreshes the active cache silently.
 */
export function loadAgentConversationDetail(
  id: string,
): Promise<AgentConversationDetail> {
  const existing = detailInflight.get(id);
  if (existing && existing.gen === cacheGeneration) return existing.promise;

  const gen = cacheGeneration;
  const promise = getAgentConversation(id).then((detail) => {
    if (gen === cacheGeneration && activeScope) {
      setConversationDetailCache(activeScope, detail);
    }
    return detail;
  });
  const tracked = { promise, gen };
  detailInflight.set(id, tracked);
  void promise
    .finally(() => {
      if (detailInflight.get(id) === tracked) detailInflight.delete(id);
    })
    .catch(() => {});
  return promise;
}

/** Single-flight conversation list loader with silent cache refresh. */
export function loadAgentConversationList(): Promise<AgentConversation[]> {
  if (listInflight && listInflight.gen === cacheGeneration) {
    return listInflight.promise;
  }
  const gen = cacheGeneration;
  const promise = listAgentConversations().then((list) => {
    if (gen === cacheGeneration && activeScope) {
      setConversationListCache(activeScope, list);
    }
    return list;
  });
  const tracked = { promise, gen };
  listInflight = tracked;
  void promise
    .finally(() => {
      if (listInflight === tracked) listInflight = null;
    })
    .catch(() => {});
  return promise;
}
