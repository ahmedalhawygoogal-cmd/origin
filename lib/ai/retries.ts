/**
 * Free-retry bookkeeping, keyed by the client's `request_id`.
 *
 * The quota is consumed once per request id. If the request fails after the
 * user has already received part of the answer (or dies before finishing), a
 * retry with the same id is served without a second charge. The map is per
 * process and short lived: it protects a user from paying twice for one click,
 * not from a distributed attack — Supabase RLS and the quota RPC do that.
 */

type Status = "running" | "failed" | "done";

interface Entry {
  status: Status;
  attempts: number;
  updatedAt: number;
}

const TTL_MS = 30 * 60_000;
const entries = new Map<string, Entry>();

function prune(now: number) {
  if (entries.size < 500) return;
  for (const [id, entry] of entries) {
    if (now - entry.updatedAt > TTL_MS) entries.delete(id);
  }
}

/** True when this id already paid for a run that did not finish. */
export function isFreeRetry(requestId: string): boolean {
  const entry = entries.get(requestId);
  if (!entry) return false;
  if (Date.now() - entry.updatedAt > TTL_MS) {
    entries.delete(requestId);
    return false;
  }
  return entry.status === "failed";
}

export function markRunning(requestId: string) {
  const now = Date.now();
  prune(now);
  const entry = entries.get(requestId);
  entries.set(requestId, {
    status: "running",
    attempts: (entry?.attempts ?? 0) + 1,
    updatedAt: now,
  });
}

export function markFailed(requestId: string) {
  const entry = entries.get(requestId);
  entries.set(requestId, {
    status: "failed",
    attempts: entry?.attempts ?? 1,
    updatedAt: Date.now(),
  });
}

export function markDone(requestId: string) {
  const entry = entries.get(requestId);
  entries.set(requestId, {
    status: "done",
    attempts: entry?.attempts ?? 1,
    updatedAt: Date.now(),
  });
}
