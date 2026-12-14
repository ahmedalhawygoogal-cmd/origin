"use client";

import dynamic from "next/dynamic";
import { useCallback, useEffect, useMemo, useState } from "react";
import { useRouter } from "next/navigation";
import { ArrowRight, Printer, Share2, X } from "lucide-react";
import { MangaReader, ReaderModeSwitcher } from "@/components/studio/manga-reader";
import type { Block, Project, Scene, SceneImage } from "@/lib/data";
import { t } from "@/lib/i18n";
import { useAppSettings, type MangaReaderMode } from "@/lib/settings";

const ShareSceneDialog = dynamic(
  () => import("@/components/studio/share-scene-dialog").then((mod) => mod.ShareSceneDialog),
  { ssr: false, loading: () => null },
);

export type StoryReaderExitVariant = "close" | "back" | "none";

interface PageEntry {
  key: string;
  scene: Scene;
  sceneNumber: number;
  image?: SceneImage;
  showImage: boolean;
  blocks: Block[];
}

/**
 * Unified reader shared across:
 * - Inline Scenario reader (`exitVariant="close"` -> `× إغلاق`)
 * - Full-story reader route `/p/[projectId]/read` (`exitVariant="back"` -> `رجوع →`)
 * - Optional read-only views (`exitVariant="none"`, `readOnly`)
 */
export function StoryReader({
  project,
  scenes,
  images,
  exitVariant = "close",
  onClose,
  onBack,
  readOnly = false,
}: {
  project: Project;
  scenes: Scene[];
  images: SceneImage[];
  exitVariant?: StoryReaderExitVariant;
  onClose?: () => void;
  onBack?: () => void;
  readOnly?: boolean;
}) {
  const router = useRouter();
  const { settings } = useAppSettings();
  const [modeOverride, setModeOverride] = useState<MangaReaderMode | null>(null);
  const [bubblesOverride, setBubblesOverride] = useState<boolean | null>(null);
  const [pageIndex, setPageIndex] = useState(0);
  const [shareOpen, setShareOpen] = useState(false);

  const mode = modeOverride ?? settings.mangaReaderMode;
  const showBubbles = bubblesOverride ?? settings.mangaAutoBubbles;

  const hasAnyImage = useMemo(
    () =>
      scenes.some((scene) =>
        images.some((item) => item.scene_id === scene.id && item.is_active),
      ),
    [images, scenes],
  );

  const pageEntries = useMemo<PageEntry[]>(() => {
    if (scenes.length === 0) return [];
    if (scenes.length === 1) {
      const scene = scenes[0];
      const sceneImage = images.find(
        (item) => item.scene_id === scene.id && item.is_active,
      );
      const sceneNumber = scene.order_index + 1;
      if (scene.blocks.length === 0) {
        return [
          {
            key: `${scene.id}-0`,
            scene,
            sceneNumber,
            image: sceneImage,
            showImage: true,
            blocks: [],
          },
        ];
      }
      const firstChunkSize = sceneImage ? 3 : 5;
      const chunks: PageEntry[] = [
        {
          key: `${scene.id}-0`,
          scene,
          sceneNumber,
          image: sceneImage,
          showImage: true,
          blocks: scene.blocks.slice(0, firstChunkSize),
        },
      ];
      for (let i = firstChunkSize; i < scene.blocks.length; i += 5) {
        chunks.push({
          key: `${scene.id}-${i}`,
          scene,
          sceneNumber,
          image: sceneImage,
          showImage: false,
          blocks: scene.blocks.slice(i, i + 5),
        });
      }
      return chunks;
    }

    return scenes.map((scene, index) => ({
      key: scene.id,
      scene,
      sceneNumber: index + 1,
      image: images.find((item) => item.scene_id === scene.id && item.is_active),
      showImage: true,
      blocks: scene.blocks,
    }));
  }, [images, scenes]);

  const safeIndex = Math.max(
    0,
    Math.min(pageIndex, Math.max(0, pageEntries.length - 1)),
  );
  const activeEntry = pageEntries[safeIndex];
  const activeSceneForShare =
    mode === "page" ? activeEntry?.scene : scenes[0];

  const handleBack = useCallback(() => {
    if (onBack) {
      onBack();
      return;
    }
    if (typeof window !== "undefined" && window.history.length > 1) {
      router.back();
      return;
    }
    router.push(`/p/${project.id}/script`);
  }, [onBack, project.id, router]);

  const handleExit = useCallback(() => {
    if (exitVariant === "close") {
      onClose?.();
    } else if (exitVariant === "back") {
      handleBack();
    }
  }, [exitVariant, handleBack, onClose]);

  useEffect(() => {
    const previous = document.body.style.overflow;
    document.body.style.overflow = "hidden";
    const onKey = (event: KeyboardEvent) => {
      if (event.key === "Escape" && !shareOpen && exitVariant !== "none") {
        handleExit();
      }
      if (mode === "page" && pageEntries.length > 0 && !shareOpen) {
        if (event.key === "ArrowLeft") {
          setPageIndex((prev) => Math.min(pageEntries.length - 1, prev + 1));
        } else if (event.key === "ArrowRight") {
          setPageIndex((prev) => Math.max(0, prev - 1));
        }
      }
    };
    window.addEventListener("keydown", onKey);
    return () => {
      document.body.style.overflow = previous;
      window.removeEventListener("keydown", onKey);
    };
  }, [exitVariant, handleExit, mode, pageEntries.length, shareOpen]);

  return (
    <div
      className="print-sheet animate-fade-in fixed inset-0 z-50 flex max-w-full flex-col overflow-x-hidden overflow-y-auto overscroll-contain bg-paper"
      dir="rtl"
      role="dialog"
      aria-modal="true"
      aria-label={project.title || t("script.readAll")}
    >
      <div className="no-print sticky top-0 z-20 w-full border-b border-ink/15 bg-paper/95 backdrop-blur-sm">
        <div className="mx-auto w-full max-w-3xl space-y-2 px-3 py-2.5 sm:px-5">
          <div className="flex min-w-0 flex-wrap items-center justify-between gap-2">
            <div className="flex min-w-0 flex-1 items-center gap-2">
              {exitVariant === "close" ? (
                <button
                  type="button"
                  onClick={handleExit}
                  aria-label={t("common.close")}
                  className="inline-flex h-8 shrink-0 items-center gap-1 rounded-full border border-ink/20 bg-surface px-2.5 text-[12px] font-bold text-ink transition-colors hover:bg-paper-2 [html[data-style='comic']_&]:rounded-[6px] [html[data-style='comic']_&]:border-ink"
                >
                  <X className="h-3.5 w-3.5 shrink-0" />
                  <span>{t("common.close")}</span>
                </button>
              ) : exitVariant === "back" ? (
                <button
                  type="button"
                  onClick={handleExit}
                  aria-label={t("common.back")}
                  className="inline-flex h-8 shrink-0 items-center gap-1 rounded-full border border-ink/20 bg-surface px-2.5 text-[12px] font-bold text-ink transition-colors hover:bg-paper-2 [html[data-style='comic']_&]:rounded-[6px] [html[data-style='comic']_&]:border-ink"
                >
                  <span>{t("common.back")}</span>
                  <ArrowRight className="h-3.5 w-3.5 shrink-0" />
                </button>
              ) : null}

              <div className="min-w-0 flex-1">
                <p
                  dir="auto"
                  className="bidi truncate font-manga text-[15px] leading-tight text-ink"
                >
                  {project.title || t("script.untitled")}
                </p>
                {scenes.length > 1 ? (
                  <p className="text-[10.5px] font-bold text-muted">
                    {t("script.title")} · {scenes.length}
                  </p>
                ) : null}
              </div>
            </div>

            <div className="flex shrink-0 flex-wrap items-center gap-1.5">
              <button
                type="button"
                onClick={() => window.print()}
                className="inline-flex h-8 shrink-0 items-center gap-1 rounded-full border border-ink/20 bg-surface px-2.5 text-[11.5px] font-bold text-ink transition-colors hover:bg-paper-2 [html[data-style='comic']_&]:rounded-[6px] [html[data-style='comic']_&]:border-ink"
              >
                <Printer className="h-3.5 w-3.5 shrink-0" />
                <span>{t("print.button")}</span>
              </button>

              {!readOnly && activeSceneForShare ? (
                <button
                  type="button"
                  onClick={() => setShareOpen(true)}
                  className="inline-flex h-8 shrink-0 items-center gap-1 rounded-full border border-ink/20 bg-surface px-2.5 text-[11.5px] font-bold text-ink transition-colors hover:bg-paper-2 [html[data-style='comic']_&]:rounded-[6px] [html[data-style='comic']_&]:border-ink"
                >
                  <Share2 className="h-3.5 w-3.5 shrink-0" />
                  <span>{t("share.button")}</span>
                </button>
              ) : null}
            </div>
          </div>

          <ReaderModeSwitcher
            mode={mode}
            onModeChange={(next) => {
              setModeOverride(next);
              setPageIndex(0);
            }}
            showBubbles={showBubbles}
            onToggleBubbles={() => setBubblesOverride(!showBubbles)}
            hasAnyImage={hasAnyImage}
          />
        </div>
      </div>

      <div className="mx-auto w-full min-w-0 max-w-3xl flex-1 overflow-x-hidden px-3 py-4 pb-[max(1.25rem,env(safe-area-inset-bottom))] sm:px-5 sm:py-6">
        {scenes.length === 0 ? (
          <p className="manga-panel-flat px-4 py-10 text-center text-[13px] text-muted">
            {t("reader.empty")}
          </p>
        ) : mode === "page" && activeEntry ? (
          <MangaReader
            key={activeEntry.key}
            sceneId={activeEntry.scene.id}
            title={activeEntry.scene.title || t("script.untitled")}
            beat={activeEntry.scene.beat}
            blocks={activeEntry.blocks}
            sceneNumber={activeEntry.sceneNumber}
            image={activeEntry.image}
            projectTitle={project.title}
            mode="page"
            showBubbles={showBubbles}
            showImage={activeEntry.showImage}
            hideToolbar
            pageCounter={`${safeIndex + 1} / ${pageEntries.length}`}
            pagination={{
              page: safeIndex + 1,
              total: pageEntries.length,
              onPrev: () => setPageIndex((prev) => Math.max(0, prev - 1)),
              onNext: () =>
                setPageIndex((prev) => Math.min(pageEntries.length - 1, prev + 1)),
            }}
          />
        ) : (
          <div
            key={`story-${mode}`}
            className={
              mode === "novel"
                ? "animate-fade-up min-w-0 space-y-8"
                : "animate-fade-up min-w-0 space-y-2"
            }
          >
            {scenes.map((scene, index) => {
              const image = images.find(
                (item) => item.scene_id === scene.id && item.is_active,
              );
              return (
                <div key={scene.id} className="min-w-0">
                  <MangaReader
                    sceneId={scene.id}
                    title={scene.title || t("script.untitled")}
                    beat={scene.beat}
                    blocks={scene.blocks}
                    sceneNumber={
                      scenes.length === 1 ? scene.order_index + 1 : index + 1
                    }
                    image={image}
                    projectTitle={project.title}
                    mode={mode}
                    showBubbles={showBubbles}
                    hideToolbar
                    hideFooter={index < scenes.length - 1}
                  />
                  {mode === "novel" && index < scenes.length - 1 ? (
                    <div
                      aria-hidden="true"
                      className="mt-6 flex items-center justify-center gap-2 text-accent/55"
                    >
                      <span className="h-px w-12 bg-ink/15" />
                      <span className="text-[11px]">✦ ✦ ✦</span>
                      <span className="h-px w-12 bg-ink/15" />
                    </div>
                  ) : null}
                </div>
              );
            })}
          </div>
        )}
      </div>

      {!readOnly && shareOpen && activeSceneForShare ? (
        <ShareSceneDialog
          open={shareOpen}
          scene={activeSceneForShare}
          onClose={() => setShareOpen(false)}
        />
      ) : null}
    </div>
  );
}
