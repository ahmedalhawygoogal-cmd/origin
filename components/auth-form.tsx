"use client";

import { useEffect, useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import {
  ArrowLeft,
  ArrowRight,
  KeyRound,
  Loader2,
  Mail,
  Send,
} from "lucide-react";
import { Brand } from "@/components/brand";
import { Button } from "@/components/ui/button";
import { Field, inputClass } from "@/components/ui/field";
import {
  AuthError,
  resendSignupOtp,
  sendLoginOtp,
  signInWithPassword,
  signUpWithPassword,
  verifyEmailOtp,
  type EmailOtpType,
} from "@/lib/data/auth";
import { usesSupabase } from "@/lib/supabase/config";
import { t } from "@/lib/i18n";
import { cn } from "@/lib/utils";

type Mode = "signin" | "signup";
type Step = "form" | "otp";

const RESEND_SECONDS = 60;
const OTP_LENGTH = 6;

export function AuthForm({
  next,
  callbackError = false,
}: {
  /** Where to land after a successful sign-in (from middleware's ?next=). */
  next: string;
  /** The OAuth/magic-link callback failed, so the URL is not enough on its own. */
  callbackError?: boolean;
}) {
  const router = useRouter();
  const [mode, setMode] = useState<Mode>("signin");
  const [step, setStep] = useState<Step>("form");
  const [email, setEmail] = useState(usesSupabase ? "" : "demo@origin.studio");
  const [password, setPassword] = useState("");
  const [name, setName] = useState("");
  const [otp, setOtp] = useState("");
  const [otpType, setOtpType] = useState<EmailOtpType>("email");
  const [cooldown, setCooldown] = useState(0);
  const [error, setError] = useState<string | null>(
    callbackError ? t("auth.callbackError") : null,
  );
  const [notice, setNotice] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);

  // One resend cooldown tick per second while it is active.
  useEffect(() => {
    if (cooldown <= 0) return;
    const timer = window.setTimeout(() => {
      setCooldown((value) => (value <= 1 ? 0 : value - 1));
    }, 1000);
    return () => window.clearTimeout(timer);
  }, [cooldown]);

  function validEmail(): boolean {
    if (!email.includes("@")) {
      setError(t("auth.invalidEmail"));
      return false;
    }
    return true;
  }

  function goToOtp(type: EmailOtpType, message: string) {
    setOtpType(type);
    setOtp("");
    setStep("otp");
    setCooldown(RESEND_SECONDS);
    setError(null);
    setNotice(message);
  }

  function backToForm() {
    setStep("form");
    setOtp("");
    setError(null);
    setNotice(null);
  }

  async function submit(event: React.FormEvent) {
    event.preventDefault();
    if (!validEmail()) return;

    setError(null);
    setNotice(null);

    // Mock mode has no accounts: straight into the demo studio.
    if (!usesSupabase) {
      router.push("/onboarding");
      return;
    }

    if (password.length < 6) {
      setError(t("auth.passwordShort"));
      return;
    }

    setBusy(true);
    try {
      if (mode === "signup") {
        const result = await signUpWithPassword(
          email,
          password,
          name.trim() || email.split("@")[0],
        );
        if (result.needsEmailConfirmation) {
          goToOtp("signup", t("auth.otpSent", { email }));
          return;
        }
      } else {
        await signInWithPassword(email, password);
      }
      router.push(next);
      router.refresh();
    } catch (caught) {
      if (caught instanceof AuthError && caught.code === "email_not_confirmed") {
        // The account exists but was never verified: send a fresh code.
        try {
          await resendSignupOtp(email);
          goToOtp("signup", t("auth.emailNotConfirmed"));
        } catch (resent) {
          setError(resent instanceof Error ? resent.message : String(resent));
        }
      } else {
        setError(caught instanceof Error ? caught.message : String(caught));
      }
    } finally {
      setBusy(false);
    }
  }

  async function sendCode() {
    if (!validEmail()) return;
    setError(null);
    setNotice(null);

    if (!usesSupabase) {
      setNotice(t("auth.magicSent", { email }));
      return;
    }

    setBusy(true);
    try {
      await sendLoginOtp(email);
      goToOtp("email", t("auth.otpSentLogin"));
    } catch (caught) {
      setError(caught instanceof Error ? caught.message : String(caught));
    } finally {
      setBusy(false);
    }
  }

  async function resendCode() {
    if (cooldown > 0) return;
    setError(null);
    setNotice(null);
    setBusy(true);
    try {
      if (otpType === "signup") {
        await resendSignupOtp(email);
      } else {
        await sendLoginOtp(email);
      }
      setOtp("");
      setCooldown(RESEND_SECONDS);
      setNotice(t("auth.otpResent", { email }));
    } catch (caught) {
      setError(caught instanceof Error ? caught.message : String(caught));
    } finally {
      setBusy(false);
    }
  }

  async function verifyOtp(event: React.FormEvent) {
    event.preventDefault();
    if (otp.length !== OTP_LENGTH) {
      setError(t("auth.otpIncomplete"));
      return;
    }
    setError(null);
    setNotice(null);

    if (!usesSupabase) {
      router.push(next);
      return;
    }

    setBusy(true);
    try {
      await verifyEmailOtp(email, otp, otpType);
      setNotice(t("auth.verified"));
      router.push(next);
      router.refresh();
    } catch (caught) {
      setError(caught instanceof Error ? caught.message : String(caught));
    } finally {
      setBusy(false);
    }
  }

  const errorBox = error ? (
    <p
      dir="auto"
      role="alert"
      className="bidi rounded-xl border border-danger/30 bg-danger/10 px-3 py-2 text-[12px] font-semibold leading-relaxed text-danger"
    >
      {error}
    </p>
  ) : null;

  const noticeBox = notice ? (
    <p className="flex items-start gap-2 rounded-xl border border-success/30 bg-success/10 px-3 py-2.5 text-[12px] font-semibold leading-relaxed text-success">
      <Send className="mt-0.5 h-3.5 w-3.5 shrink-0" />
      <span className="bidi">{notice}</span>
    </p>
  ) : null;

  return (
    <div className="flex min-h-dvh flex-col bg-paper">
      <header className="border-b border-line bg-paper/95 backdrop-blur">
        <div className="mx-auto flex h-16 w-full max-w-6xl items-center justify-between gap-2 px-4 sm:px-5">
          <Link href="/" aria-label="Origin">
            <Brand />
          </Link>
          <Link
            href="/"
            aria-label={t("common.back")}
            title={t("common.back")}
            className="grid h-10 w-10 shrink-0 place-items-center rounded-full text-ink transition-colors hover:bg-paper-2 active:bg-paper-2/80"
          >
            <ArrowRight className="h-5 w-5" />
          </Link>
        </div>
      </header>

      <main className="mx-auto flex w-full max-w-md flex-1 flex-col justify-center px-4 pb-14 pt-6 sm:px-5">
        <div className="manga-panel p-5 sm:p-6">
          <div className="mb-4 flex items-center gap-2" aria-hidden>
            <span className="h-1 w-8 rounded-full bg-accent" />
            <span className="h-1 w-4 rounded-full bg-line" />
          </div>

          {step === "otp" ? (
            <>
              <span className="grid h-10 w-10 place-items-center rounded-full border border-line bg-paper-2 text-accent">
                <KeyRound className="h-4 w-4" />
              </span>
              <h1 className="mt-3 font-manga text-[24px] leading-tight text-ink">
                {t("auth.otpTitle")}
              </h1>
              <p className="mt-1.5 text-[12.5px] leading-relaxed text-muted">
                {t("auth.otpSubtitle", { email })}
              </p>

              <form onSubmit={verifyOtp} className="mt-5 space-y-3.5">
                <Field label={t("auth.otpLabel")} htmlFor="otp">
                  <input
                    id="otp"
                    name="otp"
                    type="text"
                    inputMode="numeric"
                    pattern="[0-9]*"
                    autoComplete="one-time-code"
                    maxLength={OTP_LENGTH}
                    dir="ltr"
                    autoFocus
                    value={otp}
                    onChange={(event) =>
                      setOtp(
                        event.target.value
                          .replace(/\D/g, "")
                          .slice(0, OTP_LENGTH),
                      )
                    }
                    onPaste={(event) => {
                      const pasted = event.clipboardData
                        .getData("text")
                        .replace(/\D/g, "")
                        .slice(0, OTP_LENGTH);
                      if (!pasted) return;
                      event.preventDefault();
                      setOtp(pasted);
                    }}
                    placeholder="000000"
                    className="ink-input h-14 w-full pl-[0.4em] text-center font-latin text-[26px] font-bold tracking-[0.4em] text-ink placeholder:text-muted/30"
                  />
                </Field>

                {errorBox}
                {noticeBox}

                <Button
                  type="submit"
                  variant="primary"
                  size="lg"
                  className="w-full"
                  disabled={busy || otp.length !== OTP_LENGTH}
                >
                  {busy ? (
                    <>
                      <Loader2 className="h-4 w-4 animate-spin" />
                      {t("auth.otpVerifying")}
                    </>
                  ) : (
                    <>
                      {t("auth.otpVerify")}
                      <ArrowLeft className="h-4 w-4" />
                    </>
                  )}
                </Button>
              </form>

              <div className="mt-3 flex items-center justify-between gap-2">
                <button
                  type="button"
                  onClick={backToForm}
                  disabled={busy}
                  className="inline-flex items-center gap-1.5 px-1 py-2 text-[12px] font-bold text-muted transition-colors hover:text-ink disabled:opacity-60"
                >
                  <ArrowRight className="h-3.5 w-3.5" />
                  {t("auth.otpBack")}
                </button>
                <button
                  type="button"
                  onClick={resendCode}
                  disabled={busy || cooldown > 0}
                  className="px-1 py-2 text-[12px] font-bold text-accent transition-opacity hover:opacity-80 disabled:cursor-not-allowed disabled:text-muted disabled:opacity-70"
                >
                  {cooldown > 0
                    ? t("auth.otpResendIn", { seconds: cooldown })
                    : t("auth.otpResend")}
                </button>
              </div>
            </>
          ) : (
            <>
              <h1 className="font-manga text-[24px] leading-tight text-ink">
                {t(mode === "signup" ? "auth.titleSignup" : "auth.title")}
              </h1>
              <p className="mt-1.5 text-[12.5px] leading-relaxed text-muted">
                {t(usesSupabase ? "auth.subtitle.supabase" : "auth.subtitle")}
              </p>

              <div className="mt-4 grid grid-cols-2 rounded-xl border border-line bg-paper-2 p-1">
                {(["signin", "signup"] as Mode[]).map((item) => (
                  <button
                    key={item}
                    type="button"
                    onClick={() => {
                      setMode(item);
                      setError(null);
                      setNotice(null);
                    }}
                    className={cn(
                      "rounded-lg px-3 py-2 text-[12.5px] font-bold transition-colors",
                      mode === item
                        ? "bg-surface text-ink shadow-xs"
                        : "text-muted hover:text-ink",
                    )}
                  >
                    {t(item === "signin" ? "auth.signin" : "auth.signup")}
                  </button>
                ))}
              </div>

              <form onSubmit={submit} className="mt-5 space-y-3.5">
                {mode === "signup" ? (
                  <Field label={t("auth.name")} htmlFor="name">
                    <input
                      id="name"
                      value={name}
                      onChange={(event) => setName(event.target.value)}
                      className={inputClass}
                      autoComplete="name"
                    />
                  </Field>
                ) : null}

                <Field label={t("auth.email")} htmlFor="email">
                  <input
                    id="email"
                    type="email"
                    dir="ltr"
                    value={email}
                    onChange={(event) => setEmail(event.target.value)}
                    className={cn(inputClass, "text-start")}
                    autoComplete="email"
                  />
                </Field>

                <Field label={t("auth.password")} htmlFor="password">
                  <input
                    id="password"
                    type="password"
                    dir="ltr"
                    value={password}
                    onChange={(event) => setPassword(event.target.value)}
                    className={cn(inputClass, "text-start")}
                    autoComplete={
                      mode === "signin" ? "current-password" : "new-password"
                    }
                  />
                </Field>

                {errorBox}
                {noticeBox}

                <Button
                  type="submit"
                  variant="primary"
                  size="lg"
                  className="w-full"
                  disabled={busy}
                >
                  {busy ? (
                    <>
                      <Loader2 className="h-4 w-4 animate-spin" />
                      {t("auth.working")}
                    </>
                  ) : (
                    <>
                      {t(mode === "signin" ? "auth.signinCta" : "auth.signupCta")}
                      <ArrowLeft className="h-4 w-4" />
                    </>
                  )}
                </Button>
              </form>

              <button
                type="button"
                onClick={sendCode}
                disabled={busy}
                className="mt-3 flex w-full items-center justify-center gap-2 rounded-xl border border-line bg-surface px-4 py-2.5 text-[12.5px] font-bold text-ink transition-colors hover:bg-paper-2 disabled:opacity-60"
              >
                <Mail className="h-3.5 w-3.5" />
                {t("auth.sendCode")}
              </button>

              {!usesSupabase ? (
                <p className="mt-4 border-t border-line pt-3 text-[11px] leading-relaxed text-muted">
                  {t("auth.mockNote")}
                </p>
              ) : null}
            </>
          )}
        </div>
      </main>
    </div>
  );
}
