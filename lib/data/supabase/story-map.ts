"use client";

import { getSupabaseBrowserClient } from "@/lib/supabase/client";
import { usesSupabase } from "@/lib/supabase/config";
import {
  normalizeStoryMap,
  type StoryMapData,
} from "../story-map";

/**
 * Story map mirror. The table is optional until the SQL migration is applied,
 * so every call fails soft and the component keeps working from localStorage.
 */
let remoteDisabled = false;
let warnedMissingTable = false;

interface SupabaseErrorLike {
  code?: string | null;
  message?: string | null;
}

function isMissingTableError(error: SupabaseErrorLike): boolean {
  const code = error.code ?? "";
  if (code === "42P01" || code === "PGRST205") return true;
  const message = error.message ?? "";
  return /story_maps/i.test(message) && /(does not exist|schema cache|relation)/i.test(message);
}

function disableRemote(): void {
  remoteDisabled = true;
  if (!warnedMissingTable) {
    warnedMissingTable = true;
    console.warn(
      "[origin] story_maps table is not available yet; the map is saved locally.",
    );
  }
}

export async function loadRemoteStoryMap(
  projectId: string,
): Promise<StoryMapData | null> {
  if (!usesSupabase || remoteDisabled) return null;
  try {
    const supabase = getSupabaseBrowserClient();
    const {
      data: { session },
    } = await supabase.auth.getSession();
    if (!session) return null;

    const { data, error } = await supabase
      .from("story_maps")
      .select("data")
      .eq("project_id", projectId)
      .maybeSingle();

    if (error) {
      if (isMissingTableError(error)) disableRemote();
      else console.warn("[origin] story map load failed:", error.message);
      return null;
    }
    if (!data) return null;
    return normalizeStoryMap((data as { data: unknown }).data);
  } catch (error) {
    console.warn(
      "[origin] story map load failed:",
      error instanceof Error ? error.message : error,
    );
    return null;
  }
}

export async function saveRemoteStoryMap(
  projectId: string,
  map: StoryMapData,
): Promise<boolean> {
  if (!usesSupabase || remoteDisabled) return false;
  try {
    const supabase = getSupabaseBrowserClient();
    const {
      data: { session },
    } = await supabase.auth.getSession();
    if (!session) return false;

    const { error } = await supabase
      .from("story_maps")
      .upsert({ project_id: projectId, data: map }, { onConflict: "project_id" });

    if (error) {
      if (isMissingTableError(error)) disableRemote();
      else console.warn("[origin] story map save failed:", error.message);
      return false;
    }
    return true;
  } catch (error) {
    console.warn(
      "[origin] story map save failed:",
      error instanceof Error ? error.message : error,
    );
    return false;
  }
}
