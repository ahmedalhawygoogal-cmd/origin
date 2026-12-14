"use client";

import dynamic from "next/dynamic";
import { useCallback, useEffect, useMemo, useState } from "react";
import { useRouter } from "next/navigation";
import { ArrowLeft, Printer, Share2 } from "lucide-react";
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
 * - Inline Scenario reader inside StudioShell (Header 1 above, Header 2 card below)
 * - Standalone `/p/[projectId]/read` page (Header 2 card at top)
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
      window.removeEventListener("keydown", onKey);
    };
  }, [exitVariant, handleExit, mode, pageEntries.length, shareOpen]);

  const showExitButton = !readOnly && exitVariant !== "none";
  const showShareButton = !readOnly && Boolean(activeSceneForShare);

  return (
    <div
      className="print-sheet animate-fade-in w-full min-w-0 max-w-full overflow-x-hidden pb-6"
      dir="rtl"
    >
      {/* Header 2: Compact Reader Header Card flowing cleanly in document flow */}
      <section
        aria-label={project.title || t("script.readAll")}
        className="no-print mb-4 mt-1 rounded-2xl border border-ink/15 bg-surface p-3.5 shadow-sm sm:p-4 [html[data-style='comic']_&]:rounded-[6px] [html[data-style='comic']_&]:border-2 [html[data-style='comic']_&]:border-ink"
      >
        {/* Row 1: Project title & subtitle (right) + رجوع ← pill (left) */}
        <div className="flex items-start justify-between gap-3">
          <div className="min-w-0 flex-1">
            <h2
              dir="auto"
              className="bidi truncate font-manga text-[20px] leading-snug text-ink sm:text-[22px]"
            >
              {project.title || t("script.untitled")}
            </h2>
            <p className="mt-0.5 text-[12px] font-medium text-muted">
              {t("script.title")} · {scenes.length}
            </p>
          </div>

          {showExitButton ? (
            <button
              type="button"
              onClick={handleExit}
              aria-label={t("common.back")}
              className="inline-flex h-8 shrink-0 items-center gap-1.5 rounded-full border border-ink/20 bg-surface px-3 text-[12px] font-bold text-ink transition-colors hover:bg-paper-2 [html[data-style='comic']_&]:rounded-[6px] [html[data-style='comic']_&]:border-ink"
            >
              <span>{t("common.back")}</span>
              <ArrowLeft className="h-3.5 w-3.5 shrink-0" />
            </button>
          ) : null}
        </div>

        {/* Row 2: Equal-width PDF/Print + Share pills */}
        <div
          className={
            showShareButton
              ? "mt-3 grid grid-cols-2 gap-2"
              : "mt-3 grid grid-cols-1 gap-2"
          }
        >
          <button
            type="button"
            onClick={() => window.print()}
            className="inline-flex h-9 w-full min-w-0 items-center justify-center gap-1.5 rounded-full border border-ink/20 bg-surface px-2.5 text-[12px] font-bold text-ink transition-colors hover:bg-paper-2 [html[data-style='comic']_&]:rounded-[6px] [html[data-style='comic']_&]:border-ink"
          >
            <Printer className="h-3.5 w-3.5 shrink-0" />
            <span className="truncate">{t("print.button")}</span>
          </button>

          {showShareButton ? (
            <button
              type="button"
              onClick={() => setShareOpen(true)}
              className="inline-flex h-9 w-full min-w-0 items-center justify-center gap-1.5 rounded-full border border-ink/20 bg-surface px-2.5 text-[12px] font-bold text-ink transition-colors hover:bg-paper-2 [html[data-style='comic']_&]:rounded-[6px] [html[data-style='comic']_&]:border-ink"
            >
              <Share2 className="h-3.5 w-3.5 shrink-0" />
              <span className="truncate">{t("share.button")}</span>
            </button>
          ) : null}
        </div>

        {/* Row 3: 3-mode switcher (right) + الفقاعات toggle (left) */}
        <div className="mt-3 border-t border-ink/10 pt-2.5">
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
      </section>

      {/* Scene Content */}
      <div className="w-full min-w-0 max-w-full overflow-x-hidden">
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
                ? "animate-origin-enter min-w-0 space-y-8"
                : "animate-origin-enter min-w-0 space-y-2"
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
