/**
 * The only place that reads Supabase configuration. `NEXT_PUBLIC_*` values are
 * inlined at build time, so this module is safe in the browser, in route
 * handlers and in middleware.
 *
 * Set NEXT_PUBLIC_DATA_SOURCE=supabase to switch the whole app off mock data.
 */

export const supabaseUrl = process.env.NEXT_PUBLIC_SUPABASE_URL ?? "";
export const supabaseAnonKey = process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY ?? "";

export const isSupabaseConfigured =
  supabaseUrl.length > 0 && supabaseAnonKey.length > 0;

/** `mock` unless explicitly switched, so a missing env can never half-enable auth. */
export const dataSource: "mock" | "supabase" =
  process.env.NEXT_PUBLIC_DATA_SOURCE === "supabase" && isSupabaseConfigured
    ? "supabase"
    : "mock";

export const usesSupabase = dataSource === "supabase";

/** Throws a readable error instead of a cryptic SDK failure. */
export function assertSupabaseConfigured() {
  if (!isSupabaseConfigured) {
    throw new Error(
      "Supabase is not configured. Add NEXT_PUBLIC_SUPABASE_URL and NEXT_PUBLIC_SUPABASE_ANON_KEY to .env.local (see .env.example).",
    );
  }
}
