"use client";

import dynamic from "next/dynamic";
import { use, useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { ChevronRight, Download, Loader2, Trash2 } from "lucide-react";
import { StudioTabs } from "@/components/studio/studio-shell";
import { Button } from "@/components/ui/button";
import { Field, inputClass, textareaClass } from "@/components/ui/field";

const ConfirmDialog = dynamic(
  () => import("@/components/ui/confirm-dialog").then((mod) => mod.ConfirmDialog),
  { ssr: false, loading: () => null },
);
import { t } from "@/lib/i18n";
import {
  QUOTA_LIMITS,
  getProject,
  projectCharacters,
  projectScenes,
  useStudio,
  type LanguageMode,
} from "@/lib/data";
import { cn } from "@/lib/utils";

const genres = ["scifi", "superhero", "fantasy", "thriller"] as const;
const tones = ["dark", "epic", "mysterious", "satirical"] as const;

function SettingsTextareaField({
  id,
  label,
  defaultValue,
  onBlur,
}: {
  id: string;
  label: string;
  defaultValue: string;
  onBlur: (value: string) => void;
}) {
  const [expanded, setExpanded] = useState(false);

  return (
    <div>
      <div className="mb-1.5 flex items-center justify-between gap-2">
        <label
          htmlFor={id}
          className="text-[11.5px] font-bold tracking-wide text-muted"
        >
          {label}
        </label>
        <button
          type="button"
          onClick={() => setExpanded((prev) => !prev)}
          className="rounded-full border border-ink/15 px-2 py-0.5 text-[10.5px] font-bold text-ink-soft transition-colors hover:border-ink/40 hover:text-ink"
        >
          {expanded ? "تصغير" : "توسيع"}
        </button>
      </div>
      <textarea
        id={id}
        dir="auto"
        defaultValue={defaultValue}
        onBlur={(event) => onBlur(event.target.value)}
        className={cn(
          textareaClass,
          "bidi resize-none overflow-y-auto px-3.5 py-2.5 text-sm leading-[1.75]",
          expanded ? "h-64" : "h-36",
        )}
      />
    </div>
  );
}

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
  const [backupBusy, setBackupBusy] = useState(false);
  const [backupDone, setBackupDone] = useState(false);
  const [jsonBusy, setJsonBusy] = useState(false);
  const [jsonDone, setJsonDone] = useState(false);

  if (!hydrated) {
    return <p className="py-20 text-center text-sm text-muted">{t("common.loading")}</p>;
  }

  const project = getProject(db, projectId);
  if (!project) {
    return (
      <p className="py-20 text-center text-sm text-muted">
        {t("script.untitled")} —{" "}
        <Link href="/dashboard" className="text-gold">
          {t("nav.backToDashboard")}
        </Link>
      </p>
    );
  }

  const flashSaved = () => {
    setSaved(true);
    window.setTimeout(() => setSaved(false), 1800);
  };

  return (
    <div className="animate-fade-up mx-auto w-full max-w-3xl space-y-4" dir="rtl">
      <header className="no-print sticky top-0 z-30 -mx-3 border-b border-line bg-paper/95 backdrop-blur-sm sm:-mx-4">
        <div className="flex h-14 items-center justify-between gap-2 px-2 sm:px-3">
          <div className="flex min-w-0 items-center gap-1">
            <Link
              href="/dashboard"
              prefetch
              aria-label="رجوع"
              title="رجوع"
              className="grid h-10 w-10 shrink-0 place-items-center rounded-full text-ink-soft outline-none transition-colors hover:bg-paper-2 hover:text-ink focus:outline-none focus-visible:outline-none active:bg-surface-3"
            >
              <ChevronRight strokeWidth={1.75} className="h-[22px] w-[22px] shrink-0" />
            </Link>
            <h1 className="truncate font-manga text-[19px] leading-tight text-ink sm:text-[21px]">
              {t("settings.title")}
            </h1>
          </div>
        </div>
        <StudioTabs projectId={projectId} active="settings" />
      </header>

      <section className="manga-panel p-4 sm:p-5">
        <h2 className="border-b border-ink/8 pb-2 font-manga text-[17px] leading-tight">
          {t("settings.general")}
        </h2>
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

          <SettingsTextareaField
            id="logline"
            label={t("settings.logline")}
            defaultValue={project.logline}
            onBlur={(logline) => {
              actions.updateProject(project.id, { logline });
              flashSaved();
            }}
          />

          <SettingsTextareaField
            id="summary"
            label={t("settings.summary")}
            defaultValue={project.summary}
            onBlur={(summary) => {
              actions.updateProject(project.id, { summary });
              flashSaved();
            }}
          />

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

      <section className="manga-panel p-4 sm:p-5">
        <h2 className="border-b border-ink/8 pb-2 font-manga text-[17px] leading-tight">
          {t("settings.style")}
        </h2>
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
                className="h-7 flex-1 rounded-md border border-ink/10"
                style={{ background: color }}
                title={color}
              />
            ))}
          </div>

          <SettingsTextareaField
            id="descriptor"
            label={t("settings.descriptor")}
            defaultValue={project.style_lock.descriptor}
            onBlur={(descriptor) => {
              actions.updateProjectStyle(project.id, { descriptor });
              flashSaved();
            }}
          />

          <SettingsTextareaField
            id="negative"
            label={t("settings.negative")}
            defaultValue={project.style_lock.negative}
            onBlur={(negative) => {
              actions.updateProjectStyle(project.id, { negative });
              flashSaved();
            }}
          />
        </div>
      </section>

      <section className="manga-panel-soft p-4 sm:p-5">
        <h2 className="border-b border-ink/8 pb-2 font-manga text-[17px] leading-tight">
          {t("settings.quota")}
        </h2>
        <p className="mt-2 text-[12.5px] leading-relaxed text-muted">
          {t("settings.quotaBody", {
            text: QUOTA_LIMITS.text,
            images: QUOTA_LIMITS.image,
          })}
        </p>
        <p className="mt-1.5 text-[11.5px] text-muted/80">{t("quota.manual")}</p>
      </section>

      <section className="manga-panel-soft p-4 sm:p-5">
        <h2 className="border-b border-ink/8 pb-2 font-manga text-[17px] leading-tight">
          {t("settings.backup")}
        </h2>
        <p className="mt-2 text-[12.5px] leading-relaxed text-muted">
          {t("settings.backupBody")}
        </p>
        <div className="mt-3 flex flex-wrap items-center gap-2.5">
          <Button
            variant="secondary"
            disabled={backupBusy}
            onClick={async () => {
              setBackupBusy(true);
              try {
                // The Markdown builder loads on click, not with the page.
                const { backupFilename, buildProjectMarkdown, downloadMarkdown } =
                  await import("@/lib/export/backup");
                downloadMarkdown(
                  backupFilename(),
                  buildProjectMarkdown({
                    project,
                    characters: projectCharacters(db, project.id),
                    scenes: projectScenes(db, project.id),
                  }),
                );
                setBackupDone(true);
                window.setTimeout(() => setBackupDone(false), 2200);
              } finally {
                setBackupBusy(false);
              }
            }}
          >
            {backupBusy ? (
              <Loader2 className="h-4 w-4 animate-spin" />
            ) : (
              <Download className="h-4 w-4" />
            )}
            {t("settings.backupCta")}
          </Button>
          {backupDone ? (
            <span className="text-[11.5px] font-bold text-success">
              {t("settings.backupDone")}
            </span>
          ) : null}
          <Button
            variant="secondary"
            disabled={jsonBusy}
            onClick={async () => {
              setJsonBusy(true);
              try {
                const { backupJsonFilename, buildProjectBackup, downloadJson } =
                  await import("@/lib/export/backup");
                downloadJson(
                  backupJsonFilename(),
                  buildProjectBackup({
                    project,
                    characters: projectCharacters(db, project.id),
                    scenes: projectScenes(db, project.id),
                    canonProposals: db.canonProposals.filter(
                      (item) => item.project_id === project.id,
                    ),
                    sceneProposals: db.sceneProposals.filter(
                      (item) => item.project_id === project.id,
                    ),
                    roleplaySessions: db.roleplaySessions.filter(
                      (item) => item.project_id === project.id,
                    ),
                    images: db.images.filter(
                      (item) => item.project_id === project.id,
                    ),
                  }),
                );
                setJsonDone(true);
                window.setTimeout(() => setJsonDone(false), 2200);
              } finally {
                setJsonBusy(false);
              }
            }}
          >
            {jsonBusy ? (
              <Loader2 className="h-4 w-4 animate-spin" />
            ) : (
              <Download className="h-4 w-4" />
            )}
            تصدير نسخة احتياطية (JSON)
          </Button>
          {jsonDone ? (
            <span className="text-[11.5px] font-bold text-success">
              تم تنزيل النسخة الاحتياطية (JSON).
            </span>
          ) : null}
        </div>
      </section>

      <section className="rounded-2xl border border-danger/20 bg-[#fdf0f2] p-4 sm:p-5">
        <h2 className="border-b border-danger/20 pb-2 font-manga text-[17px] leading-tight text-[#991b1b]">
          {t("settings.danger")}
        </h2>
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

      {confirmDelete ? (
        <ConfirmDialog
          open={true}
          title={t("dashboard.delete")}
          body={t("dashboard.deleteConfirm")}
          confirmLabel={t("dashboard.delete")}
          onClose={() => setConfirmDelete(false)}
          onConfirm={() => {
            actions.deleteProject(project.id);
            router.push("/dashboard");
          }}
        />
      ) : null}
    </div>
  );
}
