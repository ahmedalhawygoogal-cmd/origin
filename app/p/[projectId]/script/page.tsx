"use client";

import dynamic from "next/dynamic";
import { use, useCallback, useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import {
  BookOpen,
  ChevronDown,
  ChevronUp,
  Plus,
  Printer,
  Trash2,
} from "lucide-react";
import { Button } from "@/components/ui/button";
import { EmptyState } from "@/components/ui/empty-state";
import { SceneStatusBadge } from "@/components/scene-status-badge";
import { formatRelative } from "@/lib/format";
import { t } from "@/lib/i18n";
import {
  getProject,
  projectScenes,
  sceneWordCount,
  useStudio,
} from "@/lib/data";

/* The print sheet and confirm dialog only mount on demand, keeping them out of
   the script route's first JS payload. */
const PrintSheet = dynamic(
  () => import("@/components/studio/print-sheet").then((mod) => mod.PrintSheet),
  { ssr: false },
);

const StoryReader = dynamic(
  () => import("@/components/studio/story-reader").then((mod) => mod.StoryReader),
  { ssr: false, loading: () => null },
);

const ConfirmDialog = dynamic(
  () => import("@/components/ui/confirm-dialog").then((mod) => mod.ConfirmDialog),
  { ssr: false, loading: () => null },
);

export default function ScriptPage({
  params,
}: {
  params: Promise<{ projectId: string }>;
}) {
  const { projectId } = use(params);
  const router = useRouter();
  const { db, hydrated, actions } = useStudio();
  const [pendingDelete, setPendingDelete] = useState<string | null>(null);
  const [printing, setPrinting] = useState(false);
  const [readingAll, setReadingAll] = useState(false);
  const closePrint = useCallback(() => setPrinting(false), []);
  const closeReader = useCallback(() => setReadingAll(false), []);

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

  const scenes = projectScenes(db, projectId);

  if (readingAll) {
    return (
      <StoryReader
        project={project}
        scenes={scenes}
        images={db.images}
        exitVariant="close"
        onClose={closeReader}
      />
    );
  }

  return (
    <div className="animate-fade-up pt-1 sm:pt-0" dir="rtl">
      <header className="mb-2 flex items-center justify-between gap-2 border-b border-ink/10 px-1 pb-3.5">
        <h1 className="shrink-0 font-manga text-[22px] leading-[1.35] sm:text-[26px]">
          {t("script.title")}
        </h1>
        <div className="flex shrink-0 items-center gap-1.5">
          <Button
            variant="primary"
            size="sm"
            className="h-8 px-2.5 text-[11.5px] sm:h-9 sm:px-3 sm:text-[12px]"
            onClick={() => {
              const id = actions.addScene(projectId);
              router.push(`/p/${projectId}/scene/${id}`);
            }}
          >
            <Plus className="h-3.5 w-3.5 shrink-0" />
            <span>{t("script.addScene")}</span>
          </Button>
          <Button
            variant="secondary"
            size="sm"
            className="h-8 px-2.5 text-[11.5px] sm:h-9 sm:px-3 sm:text-[12px]"
            onClick={() => setReadingAll(true)}
            disabled={scenes.length === 0}
          >
            <BookOpen className="h-3.5 w-3.5 shrink-0" />
            <span>{t("script.readAll")}</span>
          </Button>
          <Button
            variant="secondary"
            size="sm"
            aria-label={t("print.button")}
            title={t("print.button")}
            className="h-8 px-2.5 text-[11.5px] sm:h-9 sm:px-3 sm:text-[12px]"
            onClick={() => setPrinting(true)}
          >
            <Printer className="h-3.5 w-3.5 shrink-0" />
            <span className="sm:hidden">PDF</span>
            <span className="hidden sm:inline">{t("print.button")}</span>
          </Button>
        </div>
      </header>

      {scenes.length === 0 ? (
        <EmptyState
          title={t("script.empty.title")}
          body={t("script.empty.body")}
          action={
            <Button
              variant="primary"
              onClick={() => {
                const id = actions.addScene(projectId);
                router.push(`/p/${projectId}/scene/${id}`);
              }}
            >
              {t("script.empty.cta")}
            </Button>
          }
        />
      ) : (
        <ol className="space-y-2.5">
          {scenes.map((scene, index) => {
            const words = sceneWordCount(scene);
            return (
              <li
                key={scene.id}
                className="group overflow-hidden rounded-2xl border border-ink/12 bg-surface hover:border-ink/25"
              >
                <Link
                  href={`/p/${projectId}/scene/${scene.id}`}
                  className="block p-3.5 sm:p-4"
                >
                  <div className="flex items-center gap-2">
                    <span className="brand-latin shrink-0 rounded-full border border-ink/12 bg-paper-2 px-2 py-0.5 text-[10px] font-black text-muted">
                      {String(index + 1).padStart(2, "0")}
                    </span>
                    <span
                      dir="auto"
                      className="bidi min-w-0 flex-1 truncate font-manga text-[17px] leading-snug text-ink"
                    >
                      {scene.title || t("script.untitled")}
                    </span>
                    <span className="shrink-0">
                      <SceneStatusBadge status={scene.status} />
                    </span>
                  </div>
                  <p
                    dir="auto"
                    className="bidi mt-1.5 line-clamp-2 text-[12.5px] leading-relaxed text-muted"
                  >
                    {scene.beat || "—"}
                  </p>
                </Link>

                {/* Card footer: metadata on the right, reorder/delete controls aligned on the left */}
                <div className="flex items-center justify-between gap-2 border-t border-ink/8 bg-paper-2/40 px-3 py-1.5 sm:px-4">
                  <div className="flex min-w-0 flex-wrap items-center gap-1.5 text-[11px] font-bold text-muted">
                    <span>{t("script.wordCount", { count: words })}</span>
                    <span className="text-ink/20">·</span>
                    <span className="font-normal">
                      {formatRelative(scene.updated_at)}
                    </span>
                  </div>

                  <div className="flex shrink-0 items-center gap-0.5">
                    <button
                      type="button"
                      aria-label={t("script.moveUp")}
                      title={t("script.moveUp")}
                      onClick={() => actions.moveScene(scene.id, "up")}
                      disabled={index === 0}
                      className="grid h-8 w-8 place-items-center rounded-full text-muted transition-colors hover:bg-surface hover:text-ink disabled:opacity-30"
                    >
                      <ChevronUp className="h-4 w-4" />
                    </button>
                    <button
                      type="button"
                      aria-label={t("script.moveDown")}
                      title={t("script.moveDown")}
                      onClick={() => actions.moveScene(scene.id, "down")}
                      disabled={index === scenes.length - 1}
                      className="grid h-8 w-8 place-items-center rounded-full text-muted transition-colors hover:bg-surface hover:text-ink disabled:opacity-30"
                    >
                      <ChevronDown className="h-4 w-4" />
                    </button>
                    <button
                      type="button"
                      aria-label={t("scene.delete")}
                      title={t("scene.delete")}
                      onClick={() => setPendingDelete(scene.id)}
                      className="grid h-8 w-8 place-items-center rounded-full text-muted/70 transition-colors hover:bg-[#fdecef] hover:text-danger"
                    >
                      <Trash2 className="h-4 w-4" />
                    </button>
                  </div>
                </div>
              </li>
            );
          })}
        </ol>
      )}

      {pendingDelete !== null ? (
        <ConfirmDialog
          open={true}
          title={t("scene.delete")}
          body={t("scene.deleteConfirm")}
          onClose={() => setPendingDelete(null)}
          onConfirm={() => {
            if (pendingDelete) actions.deleteScene(pendingDelete);
          }}
        />
      ) : null}

      {printing ? (
        <PrintSheet
          project={project}
          scenes={scenes}
          images={db.images}
          onDone={closePrint}
        />
      ) : null}
    </div>
  );
}
