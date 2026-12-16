import type { SupabaseClient } from "@supabase/supabase-js";
import { cairoDayKey } from "@/lib/format";
import { getSupabaseBrowserClient } from "@/lib/supabase/client";
import type { MockDatabase } from "../seed";
import type { QuotaSurface } from "../types";
import type { RemoteAdapter } from "../remote";
import {
  canonProposalToRow,
  characterToRow,
  profileToRow,
  projectToRow,
  roleplaySessionToRow,
  sceneImageToRow,
  sceneProposalToRow,
  sceneToRow,
  toCanonProposal,
  toCharacter,
  toProfile,
  toProject,
  toRoleplaySession,
  toScene,
  toSceneImage,
  toSceneProposal,
  type CanonProposalRow,
  type CharacterRow,
  type ProfileRow,
  type ProjectRow,
  type RoleplaySessionRow,
  type SceneImageRow,
  type SceneProposalRow,
  type SceneRow,
} from "./rows";

const BUCKET = "scene-images";
const SIGNED_URL_TTL_SECONDS = 60 * 60;

interface QuotaRow {
  surface: QuotaSurface;
  used: number | string | null;
  quota_limit: number | string | null;
  resets_at: string | null;
}

/** Raised when the browser has no valid session; the UI sends the user to /auth. */
export class AuthRequiredError extends Error {
  constructor() {
    super("AUTH_REQUIRED");
    this.name = "AuthRequiredError";
  }
}

/**
 * True when a load failed only because no session exists yet (first mount, or the
 * moment between a signup redirect and the cookie being readable). This is a
 * pending state, not an error, so the UI must not show a sync banner for it.
 */
export function isAuthPendingError(error: unknown): boolean {
  if (error instanceof AuthRequiredError) return true;
  if (!(error instanceof Error)) return false;
  return (
    error.name === "AuthSessionMissingError" ||
    /auth session missing/i.test(error.message)
  );
}

function fail(context: string, error: { message: string } | null) {
  if (error) throw new Error(`${context}: ${error.message}`);
}

/**
 * Loads one user's whole studio in parallel. RLS already scopes every query to
 * the caller, so no owner filter is needed (and adding one by hand would make it
 * easy to leak a project id from the URL).
 */
export async function loadStudioFromSupabase(): Promise<MockDatabase> {
  const supabase = getSupabaseBrowserClient();

  // The id is only needed to read the caller's own profile row; RLS scopes every
  // query below, so a locally read session is enough and saves an auth round-trip
  // (middleware already validated the token on the document request).
  const {
    data: { session },
    error: userError,
  } = await supabase.auth.getSession();
  if (userError) {
    throw isAuthPendingError(userError)
      ? new AuthRequiredError()
      : new Error(userError.message);
  }
  const user = session?.user;
  if (!user) throw new AuthRequiredError();

  /** Scenes images and their signed URLs are one chained job, so signing starts
   * as soon as that query returns instead of after every other table. */
  async function loadImages() {
    const { data, error } = await supabase
      .from("scene_images")
      .select("*")
      .order("created_at", { ascending: false });
    fail("scene_images", error);
    const rows = (data ?? []) as SceneImageRow[];
    return { rows, signedUrls: await signSceneImages(supabase, rows) };
  }

  const [
    profileRes,
    projectsRes,
    charactersRes,
    scenesRes,
    canonRes,
    sceneProposalRes,
    roleplayRes,
    imageData,
    quotaRes,
  ] = await Promise.all([
    supabase.from("profiles").select("*").eq("id", user.id).maybeSingle(),
    supabase.from("projects").select("*").order("updated_at", { ascending: false }),
    supabase.from("characters").select("*").order("sort_order", { ascending: true }),
    supabase.from("scenes").select("*").order("order_index", { ascending: true }),
    supabase
      .from("canon_proposals")
      .select("*")
      .order("created_at", { ascending: false }),
    supabase
      .from("scene_proposals")
      .select("*")
      .order("created_at", { ascending: false }),
    supabase.from("roleplay_sessions").select("*"),
    loadImages(),
    supabase.rpc("quota_status"),
  ]);

  fail("profiles", profileRes.error);
  fail("projects", projectsRes.error);
  fail("characters", charactersRes.error);
  fail("scenes", scenesRes.error);
  fail("canon_proposals", canonRes.error);
  fail("scene_proposals", sceneProposalRes.error);
  fail("roleplay_sessions", roleplayRes.error);
  fail("quota_status", quotaRes.error);

  const images = imageData.rows;
  const signedUrls = imageData.signedUrls;

  const quota = { day: cairoDayKey(), text: 0, image: 0 };
  for (const row of (quotaRes.data ?? []) as QuotaRow[]) {
    if (row.surface === "text" || row.surface === "image") {
      quota[row.surface] = Number(row.used ?? 0);
    }
  }

  const profileRow = profileRes.data as ProfileRow | null;

  return {
    version: 1,
    profile: profileRow
      ? toProfile(profileRow)
      : {
          id: user.id,
          display_name: (user.user_metadata?.display_name as string) ?? "",
          bio: "",
          email: user.email ?? "",
          locale: "ar",
        },
    projects: ((projectsRes.data ?? []) as ProjectRow[]).map(toProject),
    characters: ((charactersRes.data ?? []) as CharacterRow[]).map(toCharacter),
    scenes: ((scenesRes.data ?? []) as SceneRow[]).map(toScene),
    canonProposals: ((canonRes.data ?? []) as CanonProposalRow[]).map(
      toCanonProposal,
    ),
    sceneProposals: ((sceneProposalRes.data ?? []) as SceneProposalRow[]).map(
      toSceneProposal,
    ),
    roleplaySessions: ((roleplayRes.data ?? []) as RoleplaySessionRow[]).map(
      toRoleplaySession,
    ),
    images: images.map((row) =>
      toSceneImage(row, row.storage_path ? signedUrls.get(row.storage_path) ?? null : null),
    ),
    quota,
    simulateFailure: false,
  };
}

/** Signed URLs are valid for an hour; nothing is ever served from a public bucket. */
async function signSceneImages(
  supabase: SupabaseClient,
  images: SceneImageRow[],
): Promise<Map<string, string>> {
  const paths = [
    ...new Set(
      images
        .map((image) => image.storage_path)
        .filter((path): path is string => Boolean(path)),
    ),
  ];
  const urls = new Map<string, string>();
  if (paths.length === 0) return urls;

  const { data, error } = await supabase.storage
    .from(BUCKET)
    .createSignedUrls(paths, SIGNED_URL_TTL_SECONDS);

  if (error) {
    // A missing signed URL must not break loading the script.
    console.warn("[origin] could not sign scene images", error.message);
    return urls;
  }

  for (const item of data ?? []) {
    if (item.signedUrl && item.path) urls.set(item.path, item.signedUrl);
  }
  return urls;
}

/* ------------------------------------------------------------------ */
/* Write mirror                                                        */
/* ------------------------------------------------------------------ */

type Collection = { id: string };

function diff<T extends Collection>(before: T[], after: T[]) {
  const beforeById = new Map(before.map((item) => [item.id, item]));
  const upserts: T[] = [];
  for (const item of after) {
    if (beforeById.get(item.id) !== item) upserts.push(item);
  }
  const afterIds = new Set(after.map((item) => item.id));
  const deletes = before.filter((item) => !afterIds.has(item.id)).map((item) => item.id);
  return { upserts, deletes };
}

/**
 * Mirrors an optimistic local transition to Postgres. The reducers create new
 * objects only for entities that actually changed, so reference equality is the
 * diff: no per-action bookkeeping, and no writes for untouched rows.
 *
 * Writes are fire-and-forget by design. The UI stays responsive and offline
 * tolerant; failures are logged with the table name so they are diagnosable.
 */
async function flush(supabase: SupabaseClient, prev: MockDatabase, next: MockDatabase) {
  async function upsert(table: string, rows: object[]) {
    if (rows.length === 0) return;
    const { error } = await supabase.from(table).upsert(rows, { onConflict: "id" });
    if (error) console.error(`[origin] ${table} upsert failed: ${error.message}`);
  }

  async function remove(table: string, ids: string[]) {
    if (ids.length === 0) return;
    const { error } = await supabase.from(table).delete().in("id", ids);
    if (error) console.error(`[origin] ${table} delete failed: ${error.message}`);
  }

  const projects = diff(prev.projects, next.projects);
  const characters = diff(prev.characters, next.characters);
  const scenes = diff(prev.scenes, next.scenes);
  const canon = diff(prev.canonProposals, next.canonProposals);
  const proposals = diff(prev.sceneProposals, next.sceneProposals);
  const roleplay = diff(prev.roleplaySessions, next.roleplaySessions);
  const images = diff(prev.images, next.images);

  // Stage 1: the profile row and projects are independent.
  const profileWrite = (async () => {
    if (prev.profile === next.profile) return;
    const { error } = await supabase
      .from("profiles")
      .update(profileToRow(next.profile))
      .eq("id", next.profile.id);
    if (error) console.error(`[origin] profiles update failed: ${error.message}`);
  })();
  await Promise.all([
    profileWrite,
    upsert("projects", projects.upserts.map(projectToRow)),
  ]);

  // Stage 2: characters and scenes only need their project to exist.
  await Promise.all([
    upsert("characters", characters.upserts.map(characterToRow)),
    upsert("scenes", scenes.upserts.map(sceneToRow)),
  ]);

  // Stage 3: proposals, roleplay sessions and images reference scenes.
  await Promise.all([
    upsert("canon_proposals", canon.upserts.map(canonProposalToRow)),
    upsert("scene_proposals", proposals.upserts.map(sceneProposalToRow)),
    upsert("roleplay_sessions", roleplay.upserts.map(roleplaySessionToRow)),
  ]);

  if (images.upserts.length > 0) {
    // `scene_images_one_active_idx` allows a single active row per scene, so the
    // previous one must be deactivated in its own statement before inserting.
    const sceneIds = [...new Set(images.upserts.map((image) => image.scene_id))];
    await Promise.all(
      sceneIds.map(async (sceneId) => {
        const { error } = await supabase
          .from("scene_images")
          .update({ is_active: false })
          .eq("scene_id", sceneId)
          .eq("is_active", true);
        if (error) {
          console.error(`[origin] scene_images deactivate failed: ${error.message}`);
        }
      }),
    );
    await upsert("scene_images", images.upserts.map(sceneImageToRow));
  }

  // Children before parents on the way out (the project delete would cascade
  // anyway; deleting children first keeps each statement small).
  await Promise.all([
    remove("scene_images", images.deletes),
    remove("roleplay_sessions", roleplay.deletes),
    remove("scene_proposals", proposals.deletes),
    remove("canon_proposals", canon.deletes),
  ]);
  await Promise.all([
    remove("scenes", scenes.deletes),
    remove("characters", characters.deletes),
  ]);
  await remove("projects", projects.deletes);
}

function firstRow(data: unknown) {
  return ((Array.isArray(data) ? data[0] : data) ?? null) as
    | { allowed?: boolean; used?: number | string; resets_at?: string }
    | null;
}

function asQuotaResult(data: unknown) {
  const row = firstRow(data);
  if (!row) return null;
  return {
    allowed: Boolean(row.allowed),
    used: Number(row.used ?? 0),
    resetsAt: row.resets_at ?? null,
  };
}

let writeQueue: Promise<void> = Promise.resolve();

export function createSupabaseRemote(): RemoteAdapter {
  return {
    mode: "supabase",

    load: loadStudioFromSupabase,

    onAuthChange(listener) {
      const supabase = getSupabaseBrowserClient();
      const { data } = supabase.auth.onAuthStateChange((_event, session) => {
        // Supabase warns about calling back into the client inside this callback,
        // so the listener runs on a later task.
        setTimeout(() => listener(Boolean(session)), 0);
      });
      return () => data.subscription.unsubscribe();
    },

    apply(prev, next) {
      const supabase = getSupabaseBrowserClient();
      // Two rapid edits must reach Postgres in order: otherwise the older write
      // can land last and overwrite the newer state. One queue keeps order.
      writeQueue = writeQueue
        .then(() => flush(supabase, prev, next))
        .catch((error: unknown) => {
          console.error("[origin] sync failed", error);
        });
    },

    async consumeQuota(surface) {
      const supabase = getSupabaseBrowserClient();
      const { data, error } = await supabase.rpc("consume_quota", {
        p_surface: surface,
      });
      if (error) throw new Error(error.message);
      return asQuotaResult(data);
    },

    async refundQuota(surface) {
      const supabase = getSupabaseBrowserClient();
      const { data, error } = await supabase.rpc("refund_quota", {
        p_surface: surface,
      });
      if (error) throw new Error(error.message);
      const row = firstRow(data);
      return row ? { used: Number(row.used ?? 0) } : null;
    },

    async signOut() {
      const supabase = getSupabaseBrowserClient();
      const { error } = await supabase.auth.signOut();
      if (error) throw new Error(error.message);
    },

    async discardSceneImage({ imageId, storagePath, restoreActiveId }) {
      const supabase = getSupabaseBrowserClient();
      const { error: delError } = await supabase
        .from("scene_images")
        .delete()
        .eq("id", imageId);
      if (delError) {
        console.error(`[origin] scene_images discard failed: ${delError.message}`);
      }
      // The storage cleanup and restoring the previous active row are independent.
      await Promise.all([
        storagePath
          ? supabase.storage.from(BUCKET).remove([storagePath])
          : Promise.resolve(null),
        restoreActiveId
          ? (async () => {
              const { error: restoreError } = await supabase
                .from("scene_images")
                .update({ is_active: true })
                .eq("id", restoreActiveId);
              if (restoreError) {
                console.error(`[origin] scene_images restore failed: ${restoreError.message}`);
              }
            })()
          : Promise.resolve(),
      ]);
    },
  };
}
