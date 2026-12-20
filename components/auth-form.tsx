"use client";

import { useEffect, useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import {
  ArrowLeft,
  ChevronRight,
  Loader2,
  Mail,
  Send,
} from "lucide-react";
import { Brand } from "@/components/brand";
import { Button } from "@/components/ui/button";
import { Field, inputClass } from "@/components/ui/field";
import {
  AuthError,
  resendSignupConfirmation,
  sendMagicLink,
  signInWithPassword,
  signUpWithPassword,
} from "@/lib/data/auth";
import { usesSupabase } from "@/lib/supabase/config";
import { t } from "@/lib/i18n";
import { cn } from "@/lib/utils";

type Mode = "signin" | "signup";
type Step = "form" | "sent";
type SentKind = "signup" | "magic";

const RESEND_SECONDS = 60;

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
  const [sentKind, setSentKind] = useState<SentKind>("signup");
  const [email, setEmail] = useState(usesSupabase ? "" : "demo@origin.studio");
  const [password, setPassword] = useState("");
  const [name, setName] = useState("");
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

  function goToSent(kind: SentKind) {
    setSentKind(kind);
    setStep("sent");
    setCooldown(RESEND_SECONDS);
    setError(null);
    setNotice(null);
  }

  function backToForm() {
    setStep("form");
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
          next,
        );
        if (result.needsEmailConfirmation) {
          goToSent("signup");
          return;
        }
      } else {
        await signInWithPassword(email, password);
      }
      router.push(next);
      router.refresh();
    } catch (caught) {
      if (caught instanceof AuthError && caught.code === "email_not_confirmed") {
        // The account exists but was never verified: send a fresh link.
        try {
          await resendSignupConfirmation(email, next);
          goToSent("signup");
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

  async function sendMagic() {
    if (!validEmail()) return;
    setError(null);
    setNotice(null);

    if (!usesSupabase) {
      setNotice(t("auth.magicSent", { email }));
      return;
    }

    setBusy(true);
    try {
      await sendMagicLink(email, next);
      goToSent("magic");
    } catch (caught) {
      setError(caught instanceof Error ? caught.message : String(caught));
    } finally {
      setBusy(false);
    }
  }

  async function resendLink() {
    if (cooldown > 0) return;
    setError(null);
    setNotice(null);
    setBusy(true);
    try {
      if (sentKind === "signup") {
        await resendSignupConfirmation(email, next);
      } else {
        await sendMagicLink(email, next);
      }
      setCooldown(RESEND_SECONDS);
      setNotice(
        t(sentKind === "signup" ? "auth.confirmResent" : "auth.magicResent", {
          email,
        }),
      );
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
            aria-label="رجوع"
            title="رجوع"
            className="grid h-10 w-10 shrink-0 place-items-center rounded-full text-ink outline-none transition-colors hover:bg-paper-2 focus:outline-none focus-visible:outline-none active:bg-paper-2/80"
          >
            <ChevronRight strokeWidth={1.75} className="h-[22px] w-[22px] shrink-0" />
          </Link>
        </div>
      </header>

      <main className="mx-auto flex w-full max-w-md flex-1 flex-col justify-center px-4 pb-14 pt-6 sm:px-5">
        <div className="manga-panel p-5 sm:p-6">
          <div className="mb-4 flex items-center gap-2" aria-hidden>
            <span className="h-1 w-8 rounded-full bg-accent" />
            <span className="h-1 w-4 rounded-full bg-line" />
          </div>

          {step === "sent" ? (
            <>
              <span className="grid h-10 w-10 place-items-center rounded-full border border-line bg-paper-2 text-accent">
                <Mail className="h-4 w-4" />
              </span>
              <h1 className="mt-3 font-manga text-[24px] leading-tight text-ink">
                {t(
                  sentKind === "signup"
                    ? "auth.confirmationTitle"
                    : "auth.magicTitle",
                )}
              </h1>
              <p className="mt-1.5 text-[12.5px] leading-relaxed text-muted">
                {t(
                  sentKind === "signup"
                    ? "auth.confirmationBody"
                    : "auth.magicBody",
                  { email },
                )}
              </p>

              <div className="mt-5 space-y-3">
                {errorBox}
                {noticeBox}

                <Button
                  type="button"
                  variant="primary"
                  size="lg"
                  className="w-full"
                  onClick={resendLink}
                  disabled={busy || cooldown > 0}
                >
                  {busy ? (
                    <>
                      <Loader2 className="h-4 w-4 animate-spin" />
                      {t("auth.working")}
                    </>
                  ) : cooldown > 0 ? (
                    t("auth.linkResendIn", { seconds: cooldown })
                  ) : (
                    t(
                      sentKind === "signup"
                        ? "auth.confirmResend"
                        : "auth.magicResend",
                    )
                  )}
                </Button>
              </div>

              <button
                type="button"
                onClick={backToForm}
                disabled={busy}
                className="mt-3 inline-flex items-center gap-1.5 px-1 py-2 text-[12px] font-bold text-muted transition-colors hover:text-ink disabled:opacity-60"
              >
                <ChevronRight strokeWidth={1.75} className="h-4 w-4 shrink-0" />
                {t("auth.linkBack")}
              </button>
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
                onClick={sendMagic}
                disabled={busy}
                className="mt-3 flex w-full items-center justify-center gap-2 rounded-xl border border-line bg-surface px-4 py-2.5 text-[12.5px] font-bold text-ink transition-colors hover:bg-paper-2 disabled:opacity-60"
              >
                <Mail className="h-3.5 w-3.5" />
                {t("auth.sendMagic")}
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
