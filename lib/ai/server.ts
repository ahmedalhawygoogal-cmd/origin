import { createClient } from "@supabase/supabase-js";
import type { SupabaseClient } from "@supabase/supabase-js";
import type { User } from "@supabase/supabase-js";
import { after } from "next/server";
import { getSupabaseServerClient } from "@/lib/supabase/server";
import { isSupabaseConfigured, supabaseUrl } from "@/lib/supabase/config";
import {
  toCharacter,
  toProject,
  toScene,
  type CharacterRow,
  type ProjectRow,
  type SceneRow,
} from "@/lib/data/supabase/rows";
import type { Character, Project, QuotaSurface, Scene } from "@/lib/data/types";
import { consoleAiEvent, type AiEventSink } from "./events";

/**
 * Everything the AI routes need from Supabase, in one place. Every function
 * uses the caller's own session, so RLS — not application code — decides which
 * project and scene a request may touch.
 */

export interface AuthContext {
  supabase: SupabaseClient;
  user: User;
}

export async function authenticate(): Promise<AuthContext | null> {
  if (!isSupabaseConfigured) return null;
  try {
    const supabase = await getSupabaseServerClient();
    const {
      data: { user },
      error,
    } = await supabase.auth.getUser();
    if (error || !user) return null;
    return { supabase, user };
  } catch {
    return null;
  }
}

/**
 * Starts the session lookup without awaiting it, so routes can run their
 * RLS-scoped table queries in parallel with `auth.getUser()` instead of
 * paying two sequential round trips. Callers must still await `user` and
 * return 401 before using any query result.
 */
export interface PendingAuth {
  supabase: SupabaseClient;
  user: Promise<User | null>;
}

export async function beginAuthenticate(): Promise<PendingAuth | null> {
  if (!isSupabaseConfigured) return null;
  try {
    const supabase = await getSupabaseServerClient();
    const user = supabase.auth
      .getUser()
      .then(({ data, error }) => (error ? null : data.user))
      .catch(() => null);
    return { supabase, user };
  } catch {
    return null;
  }
}

export interface StudioContext {
  project: Project;
  scene: Scene;
  characters: Character[];
}

/**
 * Loads exactly what a prompt needs. A missing project and someone else's
 * project are the same answer (null), so the route cannot be used to probe for
 * ids that exist.
 */
export async function loadStudioContext(
  supabase: SupabaseClient,
  projectId: string,
  sceneId: string,
): Promise<StudioContext | null> {
  const [projectRes, sceneRes, charactersRes] = await Promise.all([
    supabase.from("projects").select("*").eq("id", projectId).maybeSingle(),
    supabase.from("scenes").select("*").eq("id", sceneId).maybeSingle(),
    supabase.from("characters").select("*").eq("project_id", projectId).order("sort_order"),
  ]);

  if (projectRes.error || sceneRes.error || charactersRes.error) return null;
  if (!projectRes.data || !sceneRes.data) return null;

  const scene = toScene(sceneRes.data as SceneRow);
  if (scene.project_id !== projectId) return null;

  return {
    project: toProject(projectRes.data as ProjectRow),
    scene,
    characters: ((charactersRes.data ?? []) as CharacterRow[]).map(toCharacter),
  };
}

export interface QuotaState {
  allowed: boolean;
  used: number;
  limit: number;
}

interface QuotaRow {
  allowed?: boolean;
  used?: number | string | null;
  quota_limit?: number | string | null;
}

function firstQuotaRow(data: unknown): QuotaRow | null {
  const row = Array.isArray(data) ? data[0] : data;
  return (row ?? null) as QuotaRow | null;
}

export async function consumeQuota(
  supabase: SupabaseClient,
  surface: QuotaSurface,
): Promise<QuotaState> {
  const { data, error } = await supabase.rpc("consume_quota", { p_surface: surface });
  if (error) throw new Error(error.message);
  const row = firstQuotaRow(data);
  return {
    allowed: Boolean(row?.allowed),
    used: Number(row?.used ?? 0),
    limit: Number(row?.quota_limit ?? 0),
  };
}

/**
 * Quota check that never throws: a database error becomes a clean 503 instead
 * of an unhandled route error.
 */
export async function tryConsumeQuota(
  supabase: SupabaseClient,
  surface: QuotaSurface,
): Promise<QuotaState | null> {
  try {
    return await consumeQuota(supabase, surface);
  } catch (error) {
    console.error(
      `[origin] consume_quota failed: ${error instanceof Error ? error.message : String(error)}`,
    );
    return null;
  }
}

export async function refundQuota(
  userId: string,
  surface: QuotaSurface,
): Promise<void> {
  const serviceKey = process.env.SUPABASE_SERVICE_ROLE_KEY;
  if (!isSupabaseConfigured || !serviceKey || !userId) {
    console.warn("[origin] refund_quota skipped: SUPABASE_SERVICE_ROLE_KEY is not configured");
    return;
  }
  try {
    const admin = createClient(supabaseUrl, serviceKey, {
      auth: { persistSession: false, autoRefreshToken: false },
    });
    const { error } = await admin.rpc("refund_quota_for_user", {
      p_user_id: userId,
      p_surface: surface,
    });
    if (error) console.error(`[origin] refund_quota failed: ${error.message}`);
  } catch (error) {
    console.error(
      `[origin] refund_quota failed: ${error instanceof Error ? error.message : String(error)}`,
    );
  }
}

/** Schedules a non-blocking task after the response, with an inline fallback. */
export function scheduleAfter(task: () => Promise<void>): void {
  try {
    after(task);
  } catch (error) {
    console.warn(`[origin] after() task ran inline: ${String(error)}`);
    void task().catch(() => {});
  }
}

/**
 * Writes one ai_events row with the user's own session (the table has an
 * insert-own policy). Failure to log must never fail the request, so this is
 * always best-effort and the console sink stays the source of truth in dev.
 */
export function createEventSink(supabase: SupabaseClient, userId: string): AiEventSink {
  return (event) => {
    consoleAiEvent(event);
    scheduleAfter(async () => {
      try {
        const { error } = await supabase.from("ai_events").insert({
          user_id: userId,
          request_id: event.requestId,
          surface: event.surface,
          provider: event.provider,
          outcome: event.outcome,
          category: event.category ?? null,
          latency_ms: event.latencyMs,
          meta: { ...(event.meta ?? {}), attempt: event.attempt ?? 1 },
        });
        if (error) console.warn(`[origin] ai_events insert failed: ${error.message}`);
      } catch (error) {
        console.warn(`[origin] ai_events insert failed: ${String(error)}`);
      }
    });
  };
}

export function jsonError(
  code: string,
  status: number,
  extra: Record<string, unknown> = {},
): Response {
  return new Response(JSON.stringify({ error: code, ...extra }), {
    status,
    headers: { "Content-Type": "application/json", "Cache-Control": "no-store" },
  });
}

export async function readJson<T>(request: Request): Promise<T | null> {
  try {
    return (await request.json()) as T;
  } catch {
    return null;
  }
}

/** A request id is client-generated; bound its size before it reaches a table. */
export function safeRequestId(value: unknown): string {
  if (typeof value === "string" && /^[A-Za-z0-9_-]{8,80}$/.test(value)) return value;
  return crypto.randomUUID();
}
