"use client";

import { useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { ArrowLeft, Mail, Send } from "lucide-react";
import { Brand } from "@/components/brand";
import { Button } from "@/components/ui/button";
import { Field, inputClass } from "@/components/ui/field";
import { t } from "@/lib/i18n";
import { cn } from "@/lib/utils";

type Mode = "signin" | "signup";

export default function AuthPage() {
  const router = useRouter();
  const [mode, setMode] = useState<Mode>("signin");
  const [email, setEmail] = useState("demo@origin.studio");
  const [password, setPassword] = useState("");
  const [name, setName] = useState("");
  const [error, setError] = useState<string | null>(null);
  const [magicSent, setMagicSent] = useState(false);

  function submit(event: React.FormEvent) {
    event.preventDefault();
    if (!email.includes("@")) {
      setError(t("common.required"));
      return;
    }
    setError(null);
    router.push("/onboarding");
  }

  return (
    <div className="flex min-h-dvh flex-col">
      <header className="mx-auto flex h-16 w-full max-w-6xl items-center px-5">
        <Link href="/" aria-label="Origin">
          <Brand />
        </Link>
      </header>

      <main className="mx-auto flex w-full max-w-md flex-1 flex-col justify-center px-5 pb-16">
        <div className="rounded-2xl border border-line bg-surface p-6 shadow-2xl">
          <h1 className="text-xl font-semibold">{t("auth.title")}</h1>
          <p className="mt-1.5 text-[13px] leading-relaxed text-muted">
            {t("auth.subtitle")}
          </p>

          <div className="mt-5 grid grid-cols-2 gap-1 rounded-xl border border-line bg-surface-2 p-1">
            {(["signin", "signup"] as Mode[]).map((item) => (
              <button
                key={item}
                type="button"
                onClick={() => setMode(item)}
                className={cn(
                  "rounded-lg px-3 py-1.5 text-[13px] transition-colors",
                  mode === item
                    ? "bg-surface-3 text-fg"
                    : "text-muted hover:text-fg/80",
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

            {error ? (
              <p className="rounded-lg border border-[#452028] bg-[#241013] px-3 py-2 text-[12px] text-danger">
                {error}
              </p>
            ) : null}

            <Button type="submit" variant="primary" size="lg" className="w-full">
              {t(mode === "signin" ? "auth.signinCta" : "auth.signupCta")}
              <ArrowLeft className="h-4 w-4" />
            </Button>
          </form>

          <button
            type="button"
            onClick={() => setMagicSent(true)}
            className="mt-3 flex w-full items-center justify-center gap-2 rounded-xl border border-line px-4 py-2.5 text-[12.5px] text-muted transition-colors hover:text-fg"
          >
            <Mail className="h-3.5 w-3.5" />
            {t("auth.magic")}
          </button>

          {magicSent ? (
            <p className="mt-3 flex items-start gap-2 rounded-xl border border-[#1c4436] bg-[#0f241c] px-3 py-2.5 text-[12px] leading-relaxed text-success">
              <Send className="mt-0.5 h-3.5 w-3.5 shrink-0" />
              {t("auth.magicSent", { email })}
            </p>
          ) : null}

          <p className="mt-4 border-t border-line pt-3 text-[11px] leading-relaxed text-muted">
            {t("auth.mockNote")}
          </p>
        </div>
      </main>
    </div>
  );
}
