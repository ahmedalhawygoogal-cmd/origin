"use client";

import { getSupabaseBrowserClient } from "@/lib/supabase/client";
import { t, type MessageKey } from "@/lib/i18n";

/**
 * Auth helpers used by /auth. They only exist in Supabase mode; in mock mode the
 * page keeps its Phase 1 behaviour and never calls these.
 */

export type EmailOtpType = "signup" | "email";

/** Error with the Supabase code kept, so the form can branch when needed. */
export class AuthError extends Error {
  code?: string;

  constructor(message: string, code?: string) {
    super(message);
    this.name = "AuthError";
    this.code = code;
  }
}

function mapAuthError(error: {
  message?: string;
  code?: string;
}): AuthError {
  const code = error.code ?? "";
  const message = error.message ?? "";
  const lower = message.toLowerCase();

  let key: MessageKey | null = null;
  if (code === "invalid_credentials" || lower.includes("invalid login credentials")) {
    key = "auth.invalidCredentials";
  } else if (code === "email_not_confirmed" || lower.includes("email not confirmed")) {
    key = "auth.emailNotConfirmed";
  } else if (
    code === "user_already_exists" ||
    lower.includes("already registered") ||
    lower.includes("already exists")
  ) {
    key = "auth.accountExists";
  } else if (
    code === "otp_expired" ||
    lower.includes("expired") ||
    lower.includes("invalid token") ||
    lower.includes("invalid otp")
  ) {
    key = "auth.otpInvalid";
  } else if (
    code === "over_email_send_rate_limit" ||
    code === "over_request_rate_limit" ||
    lower.includes("rate limit") ||
    lower.includes("security purposes")
  ) {
    key = "auth.rateLimited";
  }

  return new AuthError(key ? t(key) : message || t("auth.genericError"), code);
}

function callbackUrl(next = "/dashboard"): string {
  const origin = window.location.origin;
  return `${origin}/auth/callback?next=${encodeURIComponent(next)}`;
}

export async function signInWithPassword(email: string, password: string) {
  const supabase = getSupabaseBrowserClient();
  const { error } = await supabase.auth.signInWithPassword({ email, password });
  if (error) throw mapAuthError(error);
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
  if (error) throw mapAuthError(error);
  // Supabase hides existing emails by returning a user with no identities.
  if (
    data.user &&
    Array.isArray(data.user.identities) &&
    data.user.identities.length === 0
  ) {
    throw new AuthError(t("auth.accountExists"), "user_already_exists");
  }
  // With "Confirm email" enabled Supabase returns no session and sends an OTP.
  return { needsEmailConfirmation: data.session === null };
}

/** Sends a 6-digit code to an existing account. Unknown emails fail silently. */
export async function sendLoginOtp(email: string) {
  const supabase = getSupabaseBrowserClient();
  const { error } = await supabase.auth.signInWithOtp({
    email,
    options: { shouldCreateUser: false },
  });
  if (!error) return;
  const lower = (error.message ?? "").toLowerCase();
  if (error.code === "user_not_found" || lower.includes("signups not allowed")) {
    return;
  }
  throw mapAuthError(error);
}

/** Sends the signup confirmation code again for a pending email. */
export async function resendSignupOtp(email: string) {
  const supabase = getSupabaseBrowserClient();
  const { error } = await supabase.auth.resend({
    type: "signup",
    email,
    options: { emailRedirectTo: callbackUrl() },
  });
  if (error) throw mapAuthError(error);
}

/** Verifies the 6-digit code and writes the session cookies. */
export async function verifyEmailOtp(
  email: string,
  token: string,
  type: EmailOtpType,
) {
  const supabase = getSupabaseBrowserClient();
  const { data, error } = await supabase.auth.verifyOtp({
    email,
    token,
    type,
  });
  if (error) throw mapAuthError(error);
  if (!data.session) {
    throw new AuthError(t("auth.otpInvalid"), "otp_expired");
  }
}

export async function sendMagicLink(email: string) {
  const supabase = getSupabaseBrowserClient();
  const { error } = await supabase.auth.signInWithOtp({
    email,
    options: { emailRedirectTo: callbackUrl() },
  });
  if (error) throw mapAuthError(error);
}

export async function signOut() {
  const supabase = getSupabaseBrowserClient();
  const { error } = await supabase.auth.signOut();
  if (error) throw mapAuthError(error);
}
