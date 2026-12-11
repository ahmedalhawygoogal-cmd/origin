"use client";

import { useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { BookOpen, House, LogOut, Plus, Trash2, UserRound, Users } from "lucide-react";
import { Brand } from "@/components/brand";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { ConfirmDialog } from "@/components/ui/confirm-dialog";
import { EmptyState } from "@/components/ui/empty-state";
import { DailySpark } from "@/components/studio/daily-spark";
import { MockPanel } from "@/components/studio/mock-panel";
import { formatRelative } from "@/lib/format";
import { t } from "@/lib/i18n";
import { usesSupabase } from "@/lib/supabase/config";
import { projectStats, useStudio } from "@/lib/data";

/* Manga volume covers: a numbered spine, an inked cover crop, ink badges. */
export default function DashboardPage() {
  const router = useRouter();
  const { db, hydrated, actions } = useStudio();
  const [pendingDelete, setPendingDelete] = useState<string | null>(null);

  return (
    <div className="min-h-dvh">
      <header className="sticky top-0 z-30 border-b-2 border-ink bg-paper">
        <div className="mx-auto flex h-16 max-w-6xl items-center justify-between gap-2 px-3 sm:px-5">
          {/* The logo is a mark now, not a link: home has its own button. */}
          <div className="min-w-0">
            <Brand withTagline={false} />
          </div>
          <div className="flex shrink-0 items-center gap-2">
            {/* The demo switcher is a desktop aid; on a phone the header keeps
                home, profile, sign-out and the new-project button. */}
            <div className="relative hidden sm:block">
              <MockPanel />
            </div>
            <Link
              href="/"
              className="inline-flex h-9 items-center gap-1.5 border-2 border-ink bg-surface px-2 text-[12px] font-bold text-ink shadow-[2px_2px_0_var(--ink)] hover:bg-paper-2 active:translate-x-[2px] active:translate-y-[2px] active:shadow-none"
            >
              <House className="h-4 w-4" />
              <span>{t("dashboard.home")}</span>
            </Link>
            <Link
              href="/profile"
              aria-label={t("nav.profile")}
              title={t("nav.profile")}
              className="grid h-9 w-9 shrink-0 place-items-center border-2 border-ink bg-surface text-ink shadow-[2px_2px_0_var(--ink)] hover:bg-paper-2"
            >
              <UserRound className="h-4 w-4" />
            </Link>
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
                className="grid h-9 w-9 place-items-center border-2 border-ink bg-surface text-ink shadow-[2px_2px_0_var(--ink)] hover:bg-paper-2"
              >
                <LogOut className="h-4 w-4" />
              </button>
            ) : null}
            <Link
              href="/onboarding"
              className="inline-flex h-9 items-center gap-1.5 border-2 border-ink bg-accent px-3 text-[12.5px] font-bold text-accent-fg shadow-[2px_2px_0_var(--ink)] active:translate-x-[2px] active:translate-y-[2px] active:shadow-none"
            >
              <Plus className="h-4 w-4" />
              <span>{t("dashboard.new")}</span>
            </Link>
          </div>
        </div>
      </header>

      <main className="mx-auto max-w-6xl px-3 py-7 sm:px-5 sm:py-10">
        <div className="mb-6 flex flex-wrap items-end justify-between gap-3 border-b-2 border-ink pb-3">
          <div className="min-w-0">
            <h1 className="font-manga text-[26px] leading-tight sm:text-[30px]">
              {t("dashboard.title")}
            </h1>
            <p className="mt-1 text-[12.5px] leading-relaxed text-muted">
              {t("dashboard.subtitle")}
            </p>
          </div>
          {hydrated && db.projects.length > 0 ? (
            <Badge tone="muted">{db.projects.length}</Badge>
          ) : null}
        </div>

        <DailySpark />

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
                  className="manga-panel group relative flex min-w-0 flex-col overflow-hidden cursor-pointer transition-transform hover:-translate-y-0.5"
                >
                  <div className="relative">
                    <div
                      className="h-24 w-full border-b-2 border-ink"
                      style={{
                        background: `linear-gradient(135deg, ${
                          palette[0] ?? "#0b1220"
                        } 0%, ${palette[1] ?? "#e2574c"} 60%, ${
                          palette[2] ?? "#f0c27b"
                        } 130%)`,
                      }}
                      aria-hidden
                    />
                    <span className="absolute start-0 top-0 flex items-baseline gap-1 border-e-2 border-b-2 border-ink bg-surface px-2 py-1">
                      <span className="brand-latin text-[9px] font-black text-muted">
                        VOL
                      </span>
                      <span className="text-[13px] font-black leading-none text-ink">
                        {String(index + 1).padStart(2, "0")}
                      </span>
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
                      className="absolute end-2 top-2 grid h-7 w-7 place-items-center border-2 border-ink bg-surface/90 text-ink opacity-100 transition-opacity hover:bg-[#fee2e2] sm:opacity-0 sm:group-hover:opacity-100 sm:focus-visible:opacity-100"
                    >
                      <Trash2 className="h-3.5 w-3.5" />
                    </button>
                  </div>

                  <div className="flex min-w-0 flex-1 flex-col p-3.5">
                    <div className="flex items-start justify-between gap-2">
                      <span
                        dir="auto"
                        className="bidi min-w-0 font-manga text-[17px] leading-tight group-hover:text-accent"
                      >
                        {project.title}
                      </span>
                      <Badge tone="info">{project.genre}</Badge>
                    </div>
                    <p
                      dir="auto"
                      className="bidi mt-1.5 line-clamp-2 min-h-[2.4em] text-[12px] leading-relaxed text-muted"
                    >
                      {project.logline}
                    </p>

                    <div className="mt-3 flex flex-wrap items-center gap-1.5 border-t-2 border-ink/10 pt-2.5 text-[10.5px] font-bold text-ink-soft">
                      <span className="inline-flex items-center gap-1 border border-ink/30 bg-paper-2 px-1.5 py-0.5">
                        <BookOpen className="h-3 w-3" />
                        {t("dashboard.scenes", { count: stats.scenes })}
                      </span>
                      <span className="inline-flex items-center gap-1 border border-ink/30 bg-paper-2 px-1.5 py-0.5">
                        <Users className="h-3 w-3" />
                        {t("dashboard.characters", { count: stats.characters })}
                      </span>
                      <span className="ms-auto font-normal text-muted">
                        {formatRelative(project.updated_at)}
                      </span>
                    </div>
                  </div>
                </article>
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
