"use client";

import { useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { LogOut, Plus, Trash2 } from "lucide-react";
import { Brand } from "@/components/brand";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { ConfirmDialog } from "@/components/ui/confirm-dialog";
import { EmptyState } from "@/components/ui/empty-state";
import { MockPanel } from "@/components/studio/mock-panel";
import { formatRelative } from "@/lib/format";
import { t } from "@/lib/i18n";
import { usesSupabase } from "@/lib/supabase/config";
import { projectStats, useStudio } from "@/lib/data";

export default function DashboardPage() {
  const router = useRouter();
  const { db, hydrated, actions } = useStudio();
  const [pendingDelete, setPendingDelete] = useState<string | null>(null);

  return (
    <div className="min-h-dvh">
      <header className="border-b border-line/70">
        <div className="mx-auto flex h-16 max-w-6xl items-center justify-between px-5">
          <Link href="/" aria-label="Origin">
            <Brand />
          </Link>
          <div className="flex items-center gap-2">
            <div className="relative">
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
                className="grid h-9 w-9 place-items-center rounded-xl border border-line text-muted transition-colors hover:text-fg"
              >
                <LogOut className="h-4 w-4" />
              </button>
            ) : null}
            <Link
              href="/onboarding"
              className="inline-flex h-9 items-center gap-1.5 rounded-xl bg-accent px-3.5 text-[13px] font-medium text-accent-fg transition-colors hover:bg-[#f2c479]"
            >
              <Plus className="h-4 w-4" />
              {t("dashboard.new")}
            </Link>
          </div>
        </div>
      </header>

      <main className="mx-auto max-w-6xl px-5 py-10">
        <div className="mb-7">
          <h1 className="text-2xl font-semibold">{t("dashboard.title")}</h1>
          <p className="mt-1.5 text-[13px] text-muted">
            {t("dashboard.subtitle")}
          </p>
        </div>

        {!hydrated ? (
          <p className="py-16 text-center text-sm text-muted">
            {t("common.loading")}
          </p>
        ) : db.projects.length === 0 ? (
          <EmptyState
            title={t("dashboard.empty.title")}
            body={t("dashboard.empty.body")}
            action={
              <Link href="/onboarding">
                <Button variant="primary">{t("dashboard.empty.cta")}</Button>
              </Link>
            }
          />
        ) : (
          <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
            {db.projects.map((project) => {
              const stats = projectStats(db, project.id);
              const palette = project.style_lock.palette;
              return (
                <div
                  key={project.id}
                  className="group relative overflow-hidden rounded-2xl border border-line bg-surface transition-colors hover:border-line-strong"
                >
                  <div
                    className="h-24 w-full"
                    style={{
                      background: `linear-gradient(135deg, ${palette[0] ?? "#0b1220"} 0%, ${
                        palette[1] ?? "#e2574c"
                      } 60%, ${palette[2] ?? "#f0c27b"} 130%)`,
                    }}
                    aria-hidden
                  />
                  <div className="p-4">
                    <div className="flex items-start justify-between gap-2">
                      <Link
                        href={`/p/${project.id}/script`}
                        className="text-[15px] font-medium hover:text-accent"
                      >
                        {project.title}
                      </Link>
                      <Badge tone="muted">{project.genre}</Badge>
                    </div>
                    <p
                      dir="auto"
                      className="bidi mt-2 line-clamp-2 min-h-[2.6em] text-[12.5px] leading-relaxed text-muted"
                    >
                      {project.logline}
                    </p>
                    <div className="mt-3 flex items-center justify-between text-[11px] text-muted">
                      <span className="flex items-center gap-2">
                        <span>{t("dashboard.scenes", { count: stats.scenes })}</span>
                        <span className="text-line-strong">·</span>
                        <span>
                          {t("dashboard.characters", { count: stats.characters })}
                        </span>
                      </span>
                      <span>{formatRelative(project.updated_at)}</span>
                    </div>
                  </div>

                  <button
                    type="button"
                    onClick={() => setPendingDelete(project.id)}
                    aria-label={t("dashboard.delete")}
                    title={t("dashboard.delete")}
                    className="absolute end-2 top-2 rounded-lg border border-black/30 bg-black/40 p-1.5 text-white/70 opacity-0 backdrop-blur transition-opacity hover:text-white focus-visible:opacity-100 group-hover:opacity-100"
                  >
                    <Trash2 className="h-3.5 w-3.5" />
                  </button>
                </div>
              );
            })}
          </div>
        )}
      </main>

      <ConfirmDialog
        open={pendingDelete !== null}
        title={t("dashboard.delete")}
        body={t("dashboard.deleteConfirm")}
        confirmLabel={t("dashboard.delete")}
        onClose={() => setPendingDelete(null)}
        onConfirm={() => {
          if (pendingDelete) actions.deleteProject(pendingDelete);
        }}
      />
    </div>
  );
}
