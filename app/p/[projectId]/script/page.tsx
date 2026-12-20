"use client";

import dynamic from "next/dynamic";
import { use, useCallback, useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import {
  BookOpen,
  ChevronDown,
  ChevronRight,
  ChevronUp,
  Plus,
  Printer,
  Trash2,
} from "lucide-react";
import { StudioTabs } from "@/components/studio/studio-shell";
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
  type Scene,
} from "@/lib/data";

/**
 * Extracts a calm ~140-character preview for scene cards.
 * Uses summary -> beat -> readable prose from the scene's blocks.
 */
function scenePreviewText(scene: Scene): string {
  const summary = scene.summary?.trim();
  if (summary) return summary;
  const beat = scene.beat?.trim();
  if (beat) return beat;

  const rawProse = (scene.blocks ?? [])
    .map((block) => {
      const text = block.text?.trim();
      if (!text) return "";
      if (block.type === "dialogue" && block.speaker_name?.trim()) {
        return `${block.speaker_name.trim()}: «${text}»`;
      }
      return text;
    })
    .filter(Boolean)
    .join(" ")
    .replace(/\s+/g, " ")
    .trim();

  if (!rawProse) return "—";
  if (rawProse.length <= 140) return rawProse;
  const sliced = rawProse.slice(0, 140);
  const lastSpace = sliced.lastIndexOf(" ");
  return `${(lastSpace > 90 ? sliced.slice(0, lastSpace) : sliced).trim()}…`;
}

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
    <div className="animate-fade-up" dir="rtl">
      <header className="no-print sticky top-0 z-30 -mx-3 mb-4 border-b border-line bg-paper/95 backdrop-blur-sm sm:-mx-4">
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
            <div className="min-w-0">
              <h1 className="truncate font-manga text-[19px] leading-tight text-ink sm:text-[21px]">
                {t("script.title")}
              </h1>
            </div>
          </div>

          <div className="flex shrink-0 items-center gap-1.5">
            <button
              type="button"
              onClick={() => setReadingAll(true)}
              disabled={scenes.length === 0}
              aria-label={t("script.readAll")}
              title={t("script.readAll")}
              className="inline-flex h-9 items-center gap-1.5 rounded-full border border-line bg-surface px-2.5 text-[12px] font-semibold text-ink transition-colors hover:bg-paper-2 disabled:opacity-40 sm:px-3"
            >
              <BookOpen className="h-3.5 w-3.5 shrink-0" />
              <span className="hidden sm:inline">{t("script.readAll")}</span>
            </button>
            <button
              type="button"
              onClick={() => setPrinting(true)}
              aria-label={t("print.button")}
              title={t("print.button")}
              className="grid h-9 w-9 place-items-center rounded-full border border-line bg-surface text-ink transition-colors hover:bg-paper-2 sm:w-auto sm:gap-1.5 sm:px-3 sm:inline-flex"
            >
              <Printer className="h-3.5 w-3.5 shrink-0" />
              <span className="hidden text-[12px] font-semibold sm:inline">PDF</span>
            </button>
            <Button
              variant="primary"
              size="sm"
              className="h-9 px-3 text-[12px]"
              onClick={() => {
                const id = actions.addScene(projectId);
                router.push(`/p/${projectId}/scene/${id}`);
              }}
            >
              <Plus className="h-3.5 w-3.5 shrink-0" />
              <span>{t("script.addScene")}</span>
            </Button>
          </div>
        </div>
        <StudioTabs projectId={projectId} active="script" />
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
            const preview = scenePreviewText(scene);
            return (
              <li
                key={scene.id}
                className="group overflow-hidden rounded-2xl border border-line bg-surface hover:border-ink/25"
              >
                <Link
                  href={`/p/${projectId}/scene/${scene.id}`}
                  className="block p-3.5 sm:p-4"
                >
                  <div className="flex items-center gap-2">
                    <span className="brand-latin shrink-0 rounded-full border border-line bg-paper-2 px-2 py-0.5 text-[10px] font-black text-muted">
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
                    {preview}
                  </p>
                </Link>

                {/* Card footer: metadata on the right, reorder/delete controls aligned on the left */}
                <div className="flex items-center justify-between gap-2 border-t border-line/70 bg-paper-2/40 px-3 py-1.5 sm:px-4">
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
