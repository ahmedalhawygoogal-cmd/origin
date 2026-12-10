"use client";

import { useRef, useState } from "react";
import Link from "next/link";
import {
  ArrowLeft,
  BookOpen,
  FileText,
  ImageIcon,
  PenLine,
  Sparkles,
  UserRound,
} from "lucide-react";
import { Brand } from "@/components/brand";
import { Button } from "@/components/ui/button";
import { Field, inputClass, textareaClass } from "@/components/ui/field";
import { formatNumber } from "@/lib/format";
import { t } from "@/lib/i18n";
import { quotaFor, sceneWordCount, useStudio } from "@/lib/data";
import { cn } from "@/lib/utils";

function Stat({
  icon,
  value,
  label,
}: {
  icon: React.ReactNode;
  value: number;
  label: string;
}) {
  return (
    <div className="manga-panel-soft flex min-w-0 items-center gap-2.5 p-3">
      <span className="grid h-8 w-8 shrink-0 place-items-center border-2 border-ink bg-paper-2 text-ink">
        {icon}
      </span>
      <span className="min-w-0">
        <span className="brand-latin block text-[19px] font-black leading-none text-ink">
          {formatNumber(value)}
        </span>
        <span className="mt-1 block truncate text-[10.5px] font-bold text-muted">
          {label}
        </span>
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
      <div className="h-2 overflow-hidden border border-ink bg-paper-2">
        <div
          className={cn(
            "h-full",
            ratio >= 1 ? "bg-danger" : ratio > 0.7 ? "bg-warning" : "bg-accent-2",
          )}
          style={{ width: `${ratio * 100}%` }}
        />
      </div>
    </div>
  );
}

export default function ProfilePage() {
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
      <header className="sticky top-0 z-30 border-b-2 border-ink bg-paper">
        <div className="mx-auto flex h-16 max-w-3xl items-center justify-between gap-2 px-3 sm:px-5">
          <Link href="/dashboard" className="min-w-0" aria-label="Origin">
            <Brand />
          </Link>
          <Link
            href="/dashboard"
            className="inline-flex h-9 shrink-0 items-center gap-1.5 border-2 border-ink bg-surface px-2.5 text-[12px] font-bold shadow-[2px_2px_0_var(--ink)] hover:bg-paper-2"
          >
            {t("nav.backToDashboard")}
            <ArrowLeft className="h-3.5 w-3.5" />
          </Link>
        </div>
      </header>

      <main className="animate-fade-up mx-auto max-w-3xl space-y-4 px-3 py-7 sm:px-5 sm:py-10">
        <div className="flex items-center gap-2 border-b-2 border-ink pb-3">
          <span className="grid h-9 w-9 place-items-center border-2 border-ink bg-accent text-accent-fg shadow-[2px_2px_0_var(--ink)]">
            <UserRound className="h-4 w-4" />
          </span>
          <div className="min-w-0">
            <h1 className="font-manga text-[26px] leading-tight">{t("profile.title")}</h1>
            <p className="text-[12px] leading-relaxed text-muted">{t("profile.subtitle")}</p>
          </div>
        </div>

        <section className="manga-panel p-4 sm:p-5">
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
              <p className="flex flex-wrap items-center gap-1.5 border-t-2 border-ink/15 pt-3 text-[11.5px] text-muted">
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
                <span className="text-[11.5px] font-bold text-success">{t("profile.saved")}</span>
              ) : null}
            </div>
          </div>
        </section>

        <section className="manga-panel-soft p-4 sm:p-5">
          <h2 className="border-b-2 border-ink/15 pb-2 font-manga text-[17px] leading-tight">
            {t("profile.stats")}
          </h2>
          <div className="mt-3 grid gap-2.5 sm:grid-cols-3">
            <Stat
              icon={<BookOpen className="h-4 w-4" />}
              value={db.projects.length}
              label={t("profile.stat.worlds")}
            />
            <Stat
              icon={<FileText className="h-4 w-4" />}
              value={db.scenes.length}
              label={t("profile.stat.scenes")}
            />
            <Stat
              icon={<PenLine className="h-4 w-4" />}
              value={words}
              label={t("profile.stat.words")}
            />
          </div>
        </section>

        <section className="manga-panel-soft p-4 sm:p-5">
          <h2 className="border-b-2 border-ink/15 pb-2 font-manga text-[17px] leading-tight">
            {t("profile.quota")}
          </h2>
          <div className="mt-3 space-y-3">
            <Meter
              label={t("quota.text")}
              used={text.used}
              limit={text.limit}
              icon={<Sparkles className="h-3 w-3 text-accent-2" />}
            />
            <p className="text-[11px] text-muted">
              {t("profile.quotaText", { remaining: text.remaining, limit: text.limit })}
            </p>
            <Meter
              label={t("quota.image")}
              used={image.used}
              limit={image.limit}
              icon={<ImageIcon className="h-3 w-3 text-accent-2" />}
            />
            <p className="text-[11px] text-muted">
              {t("profile.quotaImage", { remaining: image.remaining, limit: image.limit })}
            </p>
          </div>
          <p className="mt-3 border-t-2 border-ink/15 pt-2.5 text-[10.5px] text-muted">
            {t("quota.reset")}
          </p>
        </section>
      </main>
    </div>
  );
}
