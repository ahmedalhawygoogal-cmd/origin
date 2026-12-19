"use client";

import { useRef, useState } from "react";
import { useRouter } from "next/navigation";
import Link from "next/link";
import { ArrowRight, ImageIcon, PenLine, Sparkles } from "lucide-react";
import { Brand } from "@/components/brand";
import { AgentEntryButton } from "@/components/agent/agent-entry-button";
import { Button } from "@/components/ui/button";
import { Field, inputClass, textareaClass } from "@/components/ui/field";
import { formatNumber } from "@/lib/format";
import { t } from "@/lib/i18n";
import { quotaFor, sceneWordCount, useStudio } from "@/lib/data";
import { cn } from "@/lib/utils";

function Stat({ value, label }: { value: number; label: string }) {
  return (
    <div className="min-w-0 rounded-xl border border-ink/10 bg-paper/50 px-3 py-2.5">
      <span className="brand-latin block text-[20px] font-black leading-none text-ink">
        {formatNumber(value)}
      </span>
      <span className="mt-1 block truncate text-[10.5px] font-bold text-muted">
        {label}
      </span>
    </div>
  );
}

function Meter({ label, used, limit, icon }: {
  label: string;
  used: number;
  limit: number;
  icon: React.ReactNode;
}) {
  const remaining = Math.max(0, limit - used);
  const ratio = Math.min(1, used / limit);
  return (
    <div>
      <div className="mb-1 flex items-center justify-between gap-2 text-[11.5px]">
        <span className="flex items-center gap-1 font-bold text-ink-soft">
          {icon}
          {label}
        </span>
        <span className="brand-latin font-bold tabular-nums text-ink">
          {remaining}/{limit}
        </span>
      </div>
      <div className="h-1.5 overflow-hidden rounded-full bg-paper-2">
        <div
          className={cn(
            "h-full rounded-full",
            ratio >= 1 ? "bg-danger" : ratio > 0.7 ? "bg-warning" : "bg-accent-2",
          )}
          style={{ width: `${ratio * 100}%` }}
        />
      </div>
    </div>
  );
}

export default function ProfilePage() {
  const router = useRouter();
  const { db, hydrated, actions } = useStudio();
  const nameRef = useRef<HTMLInputElement>(null);
  const bioRef = useRef<HTMLTextAreaElement>(null);
  const [saved, setSaved] = useState(false);

  if (!hydrated) {
    return <p className="py-20 text-center text-sm text-muted">{t("common.loading")}</p>;
  }

  const words = db.scenes.reduce((total, scene) => total + sceneWordCount(scene), 0);
  const text = quotaFor(db, "text");
  const image = quotaFor(db, "image");

  function save() {
    actions.updateProfile({
      display_name: nameRef.current?.value.trim() ?? db.profile.display_name,
      bio: bioRef.current?.value.trim() ?? db.profile.bio,
    });
    setSaved(true);
    window.setTimeout(() => setSaved(false), 1800);
  }

  return (
    <div className="min-h-dvh">
      <header className="sticky top-0 z-30 border-b border-ink/10 bg-paper" dir="rtl">
        <div className="mx-auto flex h-16 max-w-2xl items-center justify-between gap-2 px-3 sm:px-5">
          <div className="flex min-w-0 items-center gap-2">
            <Link href="/dashboard" className="min-w-0 shrink-0" aria-label="Origin">
              <Brand withTagline={false} />
            </Link>
            <AgentEntryButton />
          </div>
          <button
            type="button"
            onClick={() => {
              if (typeof window !== "undefined" && window.history.length > 1) {
                router.back();
              } else {
                router.push("/dashboard");
              }
            }}
            aria-label={t("common.back")}
            title={t("common.back")}
            className="grid h-10 w-10 shrink-0 place-items-center rounded-full text-ink-soft transition-colors hover:bg-paper-2 hover:text-ink active:bg-surface-3"
          >
            <ArrowRight className="h-5 w-5" />
          </button>
        </div>
      </header>

      <main className="animate-fade-up mx-auto max-w-2xl space-y-4 px-3 py-7 sm:px-5 sm:py-9">
        <div className="px-1">
          <h1 className="font-manga text-[27px] leading-tight">{t("profile.title")}</h1>
        </div>

        <section className="rounded-2xl border border-ink/10 bg-surface p-4 sm:p-5">
          <div className="space-y-3.5">
            <Field label={t("profile.penName")} htmlFor="display_name">
              <input
                id="display_name"
                ref={nameRef}
                dir="auto"
                defaultValue={db.profile.display_name}
                maxLength={80}
                className={cn(inputClass, "bidi text-[15px] font-bold")}
              />
            </Field>

            <Field label={t("profile.bio")} htmlFor="bio">
              <textarea
                id="bio"
                ref={bioRef}
                dir="auto"
                rows={3}
                maxLength={400}
                defaultValue={db.profile.bio}
                placeholder={t("profile.bioPlaceholder")}
                className={cn(textareaClass, "bidi")}
              />
            </Field>

            {db.profile.email ? (
              <p className="flex flex-wrap items-center gap-1.5 border-t border-ink/8 pt-3 text-[11.5px] text-muted">
                <span className="font-bold text-ink-soft">{t("profile.email")}</span>
                <span dir="ltr" className="brand-latin">
                  {db.profile.email}
                </span>
              </p>
            ) : null}

            <div className="flex flex-wrap items-center gap-2.5">
              <Button variant="primary" onClick={save}>
                <PenLine className="h-4 w-4" />
                {t("profile.save")}
              </Button>
              {saved ? (
                <span className="text-[11.5px] font-bold text-success">
                  {t("profile.saved")}
                </span>
              ) : null}
            </div>
          </div>
        </section>

        <section className="rounded-2xl border border-ink/10 bg-surface p-4 sm:p-5">
          <h2 className="text-[12px] font-bold text-muted">{t("profile.stats")}</h2>
          <div className="mt-2.5 grid grid-cols-3 gap-2">
            <Stat value={db.projects.length} label={t("profile.stat.worlds")} />
            <Stat value={db.scenes.length} label={t("profile.stat.scenes")} />
            <Stat value={words} label={t("profile.stat.words")} />
          </div>
        </section>

        <section className="rounded-2xl border border-ink/10 bg-surface p-4 sm:p-5">
          <h2 className="text-[12px] font-bold text-muted">{t("profile.quota")}</h2>
          <div className="mt-3 space-y-3">
            <Meter
              label={t("quota.text")}
              used={text.used}
              limit={text.limit}
              icon={<Sparkles className="h-3 w-3 text-accent-2" />}
            />
            <Meter
              label={t("quota.image")}
              used={image.used}
              limit={image.limit}
              icon={<ImageIcon className="h-3 w-3 text-accent-2" />}
            />
          </div>
          <p className="mt-3 border-t border-ink/8 pt-2.5 text-[10.5px] text-muted">
            {t("quota.reset")}
          </p>
        </section>
      </main>
    </div>
  );
}
