"use client";

import dynamic from "next/dynamic";
import { useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { LogOut, Plus, Trash2 } from "lucide-react";
import { Brand } from "@/components/brand";
import { AgentEntryButton } from "@/components/agent/agent-entry-button";
import { EmptyState } from "@/components/ui/empty-state";
import { DailySpark } from "@/components/studio/daily-spark";
import { useAppSettings } from "@/lib/settings";
import { MockPanel } from "@/components/studio/mock-panel";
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

  return (
    <div className="min-h-dvh">
      <header className="sticky top-0 z-30 border-b border-ink/10 bg-paper" dir="rtl">
        <div className="workspace-container mx-auto flex h-16 max-w-3xl items-center justify-between gap-1.5 px-3 sm:gap-2 sm:px-5">
          <div className="flex min-w-0 items-center gap-1.5 sm:gap-2">
            <span className="min-w-0 shrink-0" aria-label="Origin">
              <Brand withTagline={false} />
            </span>
            <AgentEntryButton />
          </div>

          <div className="flex min-w-0 shrink-0 items-center gap-1 sm:gap-1.5">
            <Link
              href="/"
              className="inline-flex h-8 shrink-0 items-center rounded-full border border-ink/15 px-2.5 text-[11.5px] font-bold transition-colors hover:border-ink/40 sm:h-9 sm:px-3 sm:text-[12.5px]"
            >
              {t("dashboard.home")}
            </Link>
            <div className="hidden shrink-0 sm:block">
              <MockPanel />
            </div>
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
                className="grid h-8 w-8 place-items-center rounded-full border border-ink/15 text-ink transition-colors hover:border-ink/40 sm:h-9 sm:w-9"
              >
                <LogOut className="h-4 w-4" />
              </button>
            ) : null}
            <Link
              href="/onboarding"
              className="inline-flex h-8 shrink-0 items-center gap-1 whitespace-nowrap rounded-full bg-accent px-2.5 text-[11.5px] font-bold text-accent-fg transition-opacity hover:opacity-90 sm:h-9 sm:gap-1.5 sm:px-3.5 sm:text-[12.5px]"
            >
              <Plus className="h-3.5 w-3.5 sm:h-4 sm:w-4" />
              <span>{t("dashboard.new")}</span>
            </Link>
          </div>
        </div>
      </header>

      <main className="workspace-container animate-fade-up mx-auto max-w-3xl px-3 pb-24 pt-6 sm:px-5 sm:pt-9">
        <div className="mb-6 flex flex-wrap items-end justify-between gap-2 px-1">
          <div className="min-w-0">
            <h1 className="font-manga text-[27px] leading-tight sm:text-[31px]">
              {t("dashboard.title")}
            </h1>
          </div>
          {hydrated && db.projects.length > 0 ? (
            <span className="rounded-full border border-ink/15 px-2.5 py-0.5 text-[11px] font-bold text-muted">
              {db.projects.length}
            </span>
          ) : null}
        </div>

        {settings.showDailySpark ? <DailySpark /> : null}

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
