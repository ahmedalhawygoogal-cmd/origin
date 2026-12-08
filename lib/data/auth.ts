"use client";

import { getSupabaseBrowserClient } from "@/lib/supabase/client";

/**
 * Auth helpers used by /auth. They only exist in Supabase mode; in mock mode the
 * page keeps its Phase 1 behaviour and never calls these.
 */

function callbackUrl(next = "/dashboard"): string {
  const origin = window.location.origin;
  return `${origin}/auth/callback?next=${encodeURIComponent(next)}`;
}

export async function signInWithPassword(email: string, password: string) {
  const supabase = getSupabaseBrowserClient();
  const { error } = await supabase.auth.signInWithPassword({ email, password });
  if (error) throw new Error(error.message);
}

export async function signUpWithPassword(
  email: string,
  password: string,
  displayName: string,
) {
  const supabase = getSupabaseBrowserClient();
  const { data, error } = await supabase.auth.signUp({
    email,
    password,
    options: {
      data: { display_name: displayName },
      emailRedirectTo: callbackUrl(),
    },
  });
  if (error) throw new Error(error.message);
  // With "Confirm email" enabled Supabase returns no session and sends a link.
  return { needsEmailConfirmation: data.session === null };
}

export async function sendMagicLink(email: string) {
  const supabase = getSupabaseBrowserClient();
  const { error } = await supabase.auth.signInWithOtp({
    email,
    options: { emailRedirectTo: callbackUrl() },
  });
  if (error) throw new Error(error.message);
}

export async function signOut() {
  const supabase = getSupabaseBrowserClient();
  const { error } = await supabase.auth.signOut();
  if (error) throw new Error(error.message);
}
