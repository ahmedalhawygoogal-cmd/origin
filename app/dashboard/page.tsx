"use client";

import dynamic from "next/dynamic";
import { useRef, useState, type ChangeEvent } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { ChevronRight, Loader2, LogOut, Plus, Trash2, Upload } from "lucide-react";
import { Button } from "@/components/ui/button";
import { EmptyState } from "@/components/ui/empty-state";
import { DailySpark } from "@/components/studio/daily-spark";
import { useAppSettings } from "@/lib/settings";
import { formatRelative } from "@/lib/format";
import { t } from "@/lib/i18n";
import { usesSupabase } from "@/lib/supabase/config";
import { projectStats, useStudio } from "@/lib/data";

const ConfirmDialog = dynamic(
  () => import("@/components/ui/confirm-dialog").then((mod) => mod.ConfirmDialog),
  { ssr: false, loading: () => null },
);

/* Calm shelves: quiet covers, a thin rule, and the numbers as plain text. */
export default function DashboardPage() {
  const router = useRouter();
  const { db, hydrated, actions } = useStudio();
  const { settings } = useAppSettings();
  const [pendingDelete, setPendingDelete] = useState<string | null>(null);
  const [importing, setImporting] = useState(false);
  const [importNotice, setImportNotice] = useState<{
    kind: "success" | "error";
    text: string;
  } | null>(null);
  const fileInputRef = useRef<HTMLInputElement>(null);

  const handleImportFile = async (event: ChangeEvent<HTMLInputElement>) => {
    const input = event.currentTarget;
    const file = input.files?.[0];
    input.value = "";
    if (!file) return;
    setImporting(true);
    setImportNotice(null);
    try {
      const { parseProjectBackup } = await import("@/lib/export/backup");
      const text = await file.text();
      const result = parseProjectBackup(text);
      if (!result.ok) {
        setImportNotice({ kind: "error", text: result.error });
        return;
      }
      actions.importProjectBackup(result.backup);
      setImportNotice({
        kind: "success",
        text: "تم استيراد المشروع كنسخة جديدة.",
      });
    } catch {
      setImportNotice({ kind: "error", text: "تعذّر قراءة الملف." });
    } finally {
      setImporting(false);
    }
  };

  return (
    <div className="min-h-dvh">
      <header className="sticky top-0 z-30 border-b border-line bg-paper/95 backdrop-blur-sm" dir="rtl">
        <div className="workspace-container mx-auto flex h-14 max-w-3xl items-center justify-between gap-2 px-2 sm:px-4">
          <div className="flex min-w-0 items-center gap-1">
            <Link
              href="/"
              prefetch
              aria-label="رجوع"
              title="رجوع"
              className="grid h-10 w-10 shrink-0 place-items-center rounded-full text-ink-soft outline-none transition-colors hover:bg-paper-2 hover:text-ink focus:outline-none focus-visible:outline-none active:bg-surface-3"
            >
              <ChevronRight strokeWidth={1.75} className="h-[22px] w-[22px] shrink-0" />
            </Link>
            <h1 className="truncate font-manga text-[20px] leading-tight text-ink sm:text-[22px]">
              {t("dashboard.title")}
            </h1>
            {hydrated && db.projects.length > 0 ? (
              <span className="shrink-0 rounded-full border border-line bg-surface px-2 py-0.5 text-[10.5px] font-bold text-muted tabular-nums">
                {db.projects.length}
              </span>
            ) : null}
          </div>

          <div className="flex shrink-0 items-center gap-1.5">
            {usesSupabase ? (
              <button
                type="button"
                aria-label={t("auth.signout")}
                title={t("auth.signout")}
                onClick={async () => {
                  await actions.signOut();
                  router.push("/auth");
                  router.refresh();
                }}
                className="grid h-9 w-9 place-items-center rounded-full text-ink-soft transition-colors hover:bg-paper-2 hover:text-ink"
              >
                <LogOut className="h-4 w-4" />
              </button>
            ) : null}
            <Link
              href="/onboarding"
              className="inline-flex h-9 shrink-0 items-center gap-1 whitespace-nowrap rounded-full bg-accent px-3 text-[12px] font-bold text-accent-fg transition-opacity hover:opacity-90 sm:gap-1.5 sm:px-3.5 sm:text-[12.5px]"
            >
              <Plus className="h-3.5 w-3.5 sm:h-4 sm:w-4" />
              <span>{t("dashboard.new")}</span>
            </Link>
          </div>
        </div>
      </header>

      <main className="workspace-container animate-fade-up mx-auto max-w-3xl px-3 pb-24 pt-5 sm:px-5 sm:pt-7">

        {settings.showDailySpark ? <DailySpark /> : null}

        {hydrated ? (
          <div className="mb-5 flex flex-wrap items-center gap-2.5">
            <Button
              variant="secondary"
              size="sm"
              disabled={importing}
              onClick={() => fileInputRef.current?.click()}
            >
              {importing ? (
                <Loader2 className="h-4 w-4 animate-spin" />
              ) : (
                <Upload className="h-4 w-4" />
              )}
              {importing ? "جارٍ الاستيراد…" : "استيراد نسخة احتياطية"}
            </Button>
            <input
              ref={fileInputRef}
              type="file"
              accept=".json,application/json"
              className="hidden"
              onChange={handleImportFile}
            />
            {importNotice ? (
              <p
                role={importNotice.kind === "error" ? "alert" : "status"}
                className={
                  importNotice.kind === "error"
                    ? "text-[11.5px] font-bold text-danger"
                    : "text-[11.5px] font-bold text-success"
                }
              >
                {importNotice.text}
              </p>
            ) : null}
          </div>
        ) : null}

        {!hydrated ? (
          <p className="py-16 text-center text-sm text-muted">
            {t("common.loading")}
          </p>
        ) : db.projects.length === 0 ? (
          <EmptyState
            title={t("dashboard.empty.title")}
            body={t("dashboard.empty.body")}
            action={
              <Link
                href="/onboarding"
                className="inline-flex h-10 items-center rounded-full bg-accent px-4 text-[13px] font-bold text-accent-fg"
              >
                {t("dashboard.empty.cta")}
              </Link>
            }
          />
        ) : (
          <div className="dashboard-projects-grid grid gap-4 sm:grid-cols-2">
            {db.projects.map((project, index) => {
              const stats = projectStats(db, project.id);
              const palette = project.style_lock.palette;
              return (
                <article
                  key={project.id}
                  role="link"
                  tabIndex={0}
                  onClick={() => router.push(`/p/${project.id}`)}
                  onKeyDown={(event) => {
                    if (event.key === "Enter" || event.key === " ") {
                      event.preventDefault();
                      router.push(`/p/${project.id}`);
                    }
                  }}
                  className="group relative flex min-w-0 cursor-pointer flex-col overflow-hidden rounded-2xl border border-ink/10 bg-surface hover:border-ink/30"
                >
                  <div className="relative">
                    <div
                      className="h-24 w-full"
                      style={{
                        background: `linear-gradient(135deg, ${
                          palette[0] ?? "#0b1220"
                        } 0%, ${palette[1] ?? "#e2574c"} 60%, ${
                          palette[2] ?? "#f0c27b"
                        } 130%)`,
                      }}
                      aria-hidden
                    />
                    <span className="brand-latin absolute start-3 top-3 rounded-full bg-paper/95 px-2 py-0.5 text-[10px] font-black text-ink">
                      VOL {String(index + 1).padStart(2, "0")}
                    </span>
                  </div>

                  <div className="flex min-w-0 flex-1 flex-col p-4">
                    <span
                      dir="auto"
                      className="bidi min-w-0 font-manga text-[18px] leading-tight"
                    >
                      {project.title}
                    </span>
                    <p
                      dir="auto"
                      className="bidi mt-1.5 line-clamp-2 min-h-[2.4em] text-[12px] leading-relaxed text-muted"
                    >
                      {project.logline}
                    </p>

                    <div className="mt-3 flex flex-wrap items-center gap-x-2 gap-y-1 border-t border-ink/8 pt-2.5 text-[10.5px] font-bold text-muted">
                      <span>{t("dashboard.scenes", { count: stats.scenes })}</span>
                      <span className="text-ink/20">·</span>
                      <span>
                        {t("dashboard.characters", { count: stats.characters })}
                      </span>
                      <span className="ms-auto font-normal">
                        {formatRelative(project.updated_at)}
                      </span>
                      <button
                        type="button"
                        onClick={(event) => {
                          event.preventDefault();
                          event.stopPropagation();
                          setPendingDelete(project.id);
                        }}
                        aria-label={t("dashboard.delete")}
                        title={t("dashboard.delete")}
                        className="grid h-6 w-6 shrink-0 place-items-center rounded-full text-muted/60 transition-colors hover:text-danger"
                      >
                        <Trash2 className="h-3.5 w-3.5" />
                      </button>
                    </div>
                  </div>
                </article>
              );
            })}
          </div>
        )}
      </main>

      {pendingDelete !== null ? (
        <ConfirmDialog
          open={true}
          title={t("dashboard.delete")}
          body={t("dashboard.deleteConfirm")}
          confirmLabel={t("dashboard.delete")}
          onClose={() => setPendingDelete(null)}
          onConfirm={() => {
            if (pendingDelete) actions.deleteProject(pendingDelete);
          }}
        />
      ) : null}
    </div>
  );
}
