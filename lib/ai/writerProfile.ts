import type { SupabaseClient } from "@supabase/supabase-js";

/**
 * The writer's memory, one row per user and readable only by that user (RLS on
 * `writer_profiles`). It is a hint for prompts, never a source of truth: a
 * missing table or a failed read must leave every AI route working.
 */

export interface WriterProfile {
  preferred_genres: string[];
  preferred_tones: string[];
  active_characters: string[];
  spark_liked: number;
  spark_disliked: number;
  spark_note: string;
}

interface WriterProfileRow {
  preferred_genres?: unknown;
  preferred_tones?: unknown;
  active_characters?: unknown;
  spark_liked?: unknown;
  spark_disliked?: unknown;
  spark_note?: unknown;
}

function asNames(value: unknown, max = 12): string[] {
  if (!Array.isArray(value)) return [];
  return value
    .filter((item): item is string => typeof item === "string" && item.trim().length > 0)
    .map((item) => item.trim().slice(0, 60))
    .slice(0, max);
}

function asRow(value: unknown): WriterProfileRow | null {
  if (!value || typeof value !== "object") return null;
  return value as WriterProfileRow;
}

function toProfile(row: WriterProfileRow): WriterProfile {
  return {
    preferred_genres: asNames(row.preferred_genres, 4),
    preferred_tones: asNames(row.preferred_tones, 4),
    active_characters: asNames(row.active_characters),
    spark_liked: Number(row.spark_liked ?? 0) || 0,
    spark_disliked: Number(row.spark_disliked ?? 0) || 0,
    spark_note: typeof row.spark_note === "string" ? row.spark_note.slice(0, 500) : "",
  };
}

export async function loadWriterProfile(
  supabase: SupabaseClient,
  userId: string,
): Promise<WriterProfile | null> {
  const { data, error } = await supabase
    .from("writer_profiles")
    .select("*")
    .eq("user_id", userId)
    .maybeSingle();

  if (error) {
    // Not migrated yet: the routes keep working without memory.
    console.warn(`[origin] writer_profiles read failed: ${error.message}`);
    return null;
  }
  const row = asRow(data);
  return row ? toProfile(row) : null;
}

async function merge(
  supabase: SupabaseClient,
  userId: string,
  patch: Record<string, unknown>,
) {
  const { error } = await supabase
    .from("writer_profiles")
    .upsert({ user_id: userId, ...patch }, { onConflict: "user_id" });
  if (error) console.warn(`[origin] writer_profiles write failed: ${error.message}`);
}

/** Remembers the two choices that say the most about a writer. */
export async function recordOnboardingPreferences(
  supabase: SupabaseClient,
  userId: string,
  input: { genre: string; tone: string },
) {
  const current = await loadWriterProfile(supabase, userId);
  const genres = [input.genre, ...(current?.preferred_genres ?? [])]
    .filter(Boolean)
    .slice(0, 4);
  const tones = [input.tone, ...(current?.preferred_tones ?? [])]
    .filter(Boolean)
    .slice(0, 4);
  await merge(supabase, userId, {
    preferred_genres: [...new Set(genres)],
    preferred_tones: [...new Set(tones)],
  });
}

/** Keeps the cast of the project the writer is actually working in. */
export async function recordActiveCharacters(
  supabase: SupabaseClient,
  userId: string,
  names: string[],
) {
  const clean = [...new Set(names.map((name) => name.trim()).filter(Boolean))].slice(0, 12);
  if (clean.length === 0) return;
  await merge(supabase, userId, { active_characters: clean });
}

export async function recordSparkFeedback(
  supabase: SupabaseClient,
  userId: string,
  input: { feedback: "up" | "down"; note?: string },
) {
  const current = await loadWriterProfile(supabase, userId);
  await merge(supabase, userId, {
    spark_liked: (current?.spark_liked ?? 0) + (input.feedback === "up" ? 1 : 0),
    spark_disliked: (current?.spark_disliked ?? 0) + (input.feedback === "down" ? 1 : 0),
    ...(input.note ? { spark_note: input.note.slice(0, 500) } : {}),
  });
}

/** The compact line a prompt gets; empty when there is nothing to say yet. */
export function describeWriterProfile(profile: WriterProfile | null): string {
  if (!profile) return "";
  const lines: string[] = [];
  if (profile.preferred_genres.length > 0) {
    lines.push(`أنواع يفضلها الكاتب: ${profile.preferred_genres.join("، ")}.`);
  }
  if (profile.preferred_tones.length > 0) {
    lines.push(`نبرات يفضلها: ${profile.preferred_tones.join("، ")}.`);
  }
  if (profile.active_characters.length > 0) {
    lines.push(`شخصياته النشطة: ${profile.active_characters.join("، ")}.`);
  }
  if (profile.spark_liked > profile.spark_disliked) {
    lines.push("الشرارات السابقة التي أعجبته كانت ملموسة وقريبة من شخصياته.");
  } else if (profile.spark_disliked > profile.spark_liked) {
    lines.push("تجنّب الفكرة العامة: الشرارات السابقة بدت بعيدة عن نصه.");
  }
  return lines.join("\n");
}
