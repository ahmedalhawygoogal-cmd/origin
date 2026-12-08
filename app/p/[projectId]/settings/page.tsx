"use client";

import { use, useState } from "react";
import { useRouter } from "next/navigation";
import { Trash2 } from "lucide-react";
import { Button } from "@/components/ui/button";
import { ConfirmDialog } from "@/components/ui/confirm-dialog";
import { Field, inputClass, textareaClass } from "@/components/ui/field";
import { t } from "@/lib/i18n";
import { QUOTA_LIMITS, getProject, useStudio, type LanguageMode } from "@/lib/data";
import { cn } from "@/lib/utils";

const genres = ["scifi", "superhero", "fantasy", "thriller"] as const;
const tones = ["dark", "epic", "hopeful", "satirical"] as const;

export default function SettingsPage({
  params,
}: {
  params: Promise<{ projectId: string }>;
}) {
  const { projectId } = use(params);
  const router = useRouter();
  const { db, hydrated, actions } = useStudio();
  const [confirmDelete, setConfirmDelete] = useState(false);
  const [saved, setSaved] = useState(false);

  if (!hydrated) {
    return <p className="py-20 text-center text-sm text-muted">{t("common.loading")}</p>;
  }

  const project = getProject(db, projectId);
  if (!project) return null;

  const flashSaved = () => {
    setSaved(true);
    window.setTimeout(() => setSaved(false), 1800);
  };

  return (
    <div className="animate-fade-up mx-auto max-w-3xl space-y-6">
      <header>
        <h1 className="text-2xl font-semibold">{t("settings.title")}</h1>
        <p className="mt-1.5 text-[13px] text-muted">{t("settings.subtitle")}</p>
      </header>

      <section className="rounded-2xl border border-line bg-surface p-5">
        <h2 className="text-[14px] font-medium">{t("settings.general")}</h2>
        <div className="mt-4 space-y-3.5">
          <Field label={t("settings.projectTitle")} htmlFor="title">
            <input
              id="title"
              dir="auto"
              defaultValue={project.title}
              onBlur={(event) => {
                actions.updateProject(project.id, { title: event.target.value });
                flashSaved();
              }}
              className={cn(inputClass, "bidi")}
            />
          </Field>

          <Field label={t("settings.logline")} htmlFor="logline">
            <textarea
              id="logline"
              dir="auto"
              rows={2}
              defaultValue={project.logline}
              onBlur={(event) => {
                actions.updateProject(project.id, { logline: event.target.value });
                flashSaved();
              }}
              className={cn(textareaClass, "bidi")}
            />
          </Field>

          <Field label={t("settings.summary")} htmlFor="summary">
            <textarea
              id="summary"
              dir="auto"
              rows={3}
              defaultValue={project.summary}
              onBlur={(event) => {
                actions.updateProject(project.id, { summary: event.target.value });
                flashSaved();
              }}
              className={cn(textareaClass, "bidi")}
            />
          </Field>

          <div className="grid gap-3 sm:grid-cols-2">
            <Field label={t("settings.genre")} htmlFor="genre">
              <select
                id="genre"
                defaultValue={project.genre}
                onChange={(event) => {
                  actions.updateProject(project.id, { genre: event.target.value });
                  flashSaved();
                }}
                className={inputClass}
              >
                {genres.map((genre) => (
                  <option key={genre} value={genre}>
                    {t(`genre.${genre}`)}
                  </option>
                ))}
              </select>
            </Field>
            <Field label={t("settings.tone")} htmlFor="tone">
              <select
                id="tone"
                defaultValue={project.tone}
                onChange={(event) => {
                  actions.updateProject(project.id, { tone: event.target.value });
                  flashSaved();
                }}
                className={inputClass}
              >
                {tones.map((tone) => (
                  <option key={tone} value={tone}>
                    {t(`tone.${tone}`)}
                  </option>
                ))}
              </select>
            </Field>
          </div>

          <Field label={t("settings.language")} htmlFor="language">
            <select
              id="language"
              defaultValue={project.language_mode}
              onChange={(event) => {
                actions.updateProject(project.id, {
                  language_mode: event.target.value as LanguageMode,
                });
                flashSaved();
              }}
              className={inputClass}
            >
              <option value="ar">{t("settings.language.ar")}</option>
              <option value="en">{t("settings.language.en")}</option>
              <option value="mixed">{t("settings.language.mixed")}</option>
            </select>
          </Field>
        </div>
        {saved ? (
          <p className="mt-3 text-[11.5px] text-success">{t("settings.saved")}</p>
        ) : null}
      </section>

      <section className="rounded-2xl border border-line bg-surface p-5">
        <h2 className="text-[14px] font-medium">{t("settings.style")}</h2>
        <div className="mt-4 space-y-3.5">
          <Field label={t("settings.palette")} hint={t("settings.paletteHint")} htmlFor="palette">
            <input
              id="palette"
              dir="ltr"
              defaultValue={project.style_lock.palette.join(", ")}
              onBlur={(event) => {
                const palette = event.target.value
                  .split(",")
                  .map((color) => color.trim())
                  .filter(Boolean);
                actions.updateProjectStyle(project.id, {
                  palette: palette.length > 0 ? palette : project.style_lock.palette,
                });
                flashSaved();
              }}
              className={cn(inputClass, "text-start font-mono text-[12px]")}
            />
          </Field>

          <div className="flex gap-1.5">
            {project.style_lock.palette.map((color) => (
              <span
                key={color}
                className="h-6 flex-1 rounded-md border border-white/10"
                style={{ background: color }}
                title={color}
              />
            ))}
          </div>

          <Field label={t("settings.descriptor")} htmlFor="descriptor">
            <textarea
              id="descriptor"
              dir="auto"
              rows={2}
              defaultValue={project.style_lock.descriptor}
              onBlur={(event) => {
                actions.updateProjectStyle(project.id, {
                  descriptor: event.target.value,
                });
                flashSaved();
              }}
              className={cn(textareaClass, "bidi")}
            />
          </Field>

          <Field label={t("settings.negative")} htmlFor="negative">
            <textarea
              id="negative"
              dir="auto"
              rows={2}
              defaultValue={project.style_lock.negative}
              onBlur={(event) => {
                actions.updateProjectStyle(project.id, {
                  negative: event.target.value,
                });
                flashSaved();
              }}
              className={cn(textareaClass, "bidi")}
            />
          </Field>
        </div>
      </section>

      <section className="rounded-2xl border border-line bg-surface p-5">
        <h2 className="text-[14px] font-medium">{t("settings.quota")}</h2>
        <p className="mt-2 text-[12.5px] leading-relaxed text-muted">
          {t("settings.quotaBody", {
            text: QUOTA_LIMITS.text,
            images: QUOTA_LIMITS.image,
          })}
        </p>
        <p className="mt-1.5 text-[11.5px] text-muted/80">{t("quota.manual")}</p>
      </section>

      <section className="rounded-2xl border border-[#3a2329] bg-[#120c0e] p-5">
        <h2 className="text-[14px] font-medium text-danger">{t("settings.danger")}</h2>
        <p className="mt-1.5 text-[12px] text-muted">{t("dashboard.deleteConfirm")}</p>
        <Button
          variant="danger"
          className="mt-3"
          onClick={() => setConfirmDelete(true)}
        >
          <Trash2 className="h-4 w-4" />
          {t("settings.deleteProject")}
        </Button>
      </section>

      <ConfirmDialog
        open={confirmDelete}
        title={t("dashboard.delete")}
        body={t("dashboard.deleteConfirm")}
        confirmLabel={t("dashboard.delete")}
        onClose={() => setConfirmDelete(false)}
        onConfirm={() => {
          actions.deleteProject(project.id);
          router.push("/dashboard");
        }}
      />
    </div>
  );
}
