"use client";

import dynamic from "next/dynamic";
import { useCallback, useEffect, useMemo, useState } from "react";
import { useRouter } from "next/navigation";
import { ChevronRight, Maximize2, Minimize2, Printer, Share2 } from "lucide-react";
import { MangaReader, ReaderModeSwitcher } from "@/components/studio/manga-reader";
import { NarrationBar } from "@/components/studio/narration-bar";
import type { Block, Project, Scene, SceneImage } from "@/lib/data";
import { t } from "@/lib/i18n";
import { useAppSettings, type MangaReaderMode } from "@/lib/settings";
import { cn } from "@/lib/utils";

const ShareSceneDialog = dynamic(
  () => import("@/components/studio/share-scene-dialog").then((mod) => mod.ShareSceneDialog),
  { ssr: false, loading: () => null },
);

const PublishBookDialog = dynamic(
  () => import("@/components/studio/publish-book-dialog").then((mod) => mod.PublishBookDialog),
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
 * Unified distraction-free reader shared across:
 * - Standalone `/p/[projectId]/read` page
 * - Inline full-screen Scenario & single-scene reader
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
  showPublishButton = false,
}: {
  project: Project;
  scenes: Scene[];
  images: SceneImage[];
  exitVariant?: StoryReaderExitVariant;
  onClose?: () => void;
  onBack?: () => void;
  readOnly?: boolean;
  showPublishButton?: boolean;
}) {
  const router = useRouter();
  const { settings } = useAppSettings();
  const [modeOverride, setModeOverride] = useState<MangaReaderMode | null>(null);
  const [bubblesOverride, setBubblesOverride] = useState<boolean | null>(null);
  const [pageIndex, setPageIndex] = useState(0);
  const [shareOpen, setShareOpen] = useState(false);
  const [publishOpen, setPublishOpen] = useState(false);
  const [focusMode, setFocusMode] = useState(false);

  const mode = modeOverride ?? settings.mangaReaderMode;
  const showBubbles = bubblesOverride ?? settings.mangaAutoBubbles;

  // Sync Focus Reading Mode to <html> so the global floating AI pocket hides smoothly.
  useEffect(() => {
    const root = document.documentElement;
    if (focusMode) {
      root.dataset.readerFocus = "true";
    } else {
      delete root.dataset.readerFocus;
    }
    return () => {
      delete root.dataset.readerFocus;
    };
  }, [focusMode]);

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

  const narrationBlocks = useMemo(() => {
    if (mode === "page") return activeEntry?.blocks ?? [];
    return scenes.flatMap((scene) => scene.blocks);
  }, [activeEntry, mode, scenes]);
  const narrationKey =
    mode === "page"
      ? `page-${activeEntry?.key ?? "empty"}`
      : `${mode}-${scenes.map((scene) => scene.id).join("-")}`;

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
      if (event.key === "Escape" && !shareOpen && !publishOpen) {
        if (focusMode) {
          setFocusMode(false);
          return;
        }
        if (exitVariant !== "none") {
          handleExit();
        }
      }
      if (mode === "page" && pageEntries.length > 0 && !shareOpen && !publishOpen) {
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
  }, [exitVariant, focusMode, handleExit, mode, pageEntries.length, publishOpen, shareOpen]);

  const handleStoryTap = useCallback(
    (event: React.MouseEvent<HTMLDivElement>) => {
      if (!focusMode) return;
      const target = event.target as HTMLElement | null;
      if (!target) return;
      if (target.closest("button, a, input, textarea, select, [role='button']")) {
        return;
      }
      const selection = window.getSelection();
      if (selection && selection.toString().trim().length > 0) {
        return;
      }
      setFocusMode(false);
    },
    [focusMode],
  );

  const showExitButton = !readOnly && exitVariant !== "none";
  // Full-story reader (standalone /read or reading all scenes) publishes the
  // whole book; the single-scene reader keeps the old scene share dialog.
  const isFullStoryReader = showPublishButton || scenes.length > 1;
  const shareLabel = isFullStoryReader ? "نشر القصة" : t("share.button");
  const showShareButton =
    !readOnly && (isFullStoryReader ? scenes.length > 0 : Boolean(activeSceneForShare));
  const readerHeading =
    scenes.length === 1
      ? scenes[0].title || project.title || t("script.untitled")
      : project.title || t("script.untitled");

  const isOverlay = exitVariant === "close";

  return (
    <div
      className={cn(
        "print-sheet animate-fade-in w-full min-w-0 max-w-full overflow-x-hidden",
        isOverlay && "fixed inset-0 z-40 overflow-y-auto bg-paper",
        focusMode
          ? "min-h-dvh bg-paper pb-12 pt-[max(1rem,env(safe-area-inset-top))]"
          : "pb-20",
      )}
      dir="rtl"
    >
      {/* Floating minimal exit pill visible only in Focus Reading Mode */}
      {focusMode ? (
        <button
          type="button"
          onClick={() => setFocusMode(false)}
          aria-label="إظهار أدوات القراءة"
          title="إظهار أدوات القراءة"
          className="no-print fixed start-3 top-[max(0.75rem,env(safe-area-inset-top))] z-50 inline-flex h-9 w-9 items-center justify-center rounded-full border border-line/80 bg-surface/75 text-ink-soft shadow-sm backdrop-blur-md transition-opacity hover:bg-surface hover:text-ink"
        >
          <Minimize2 className="h-4 w-4" />
        </button>
      ) : null}

      {/* Single slim sticky reader bar */}
      {!focusMode ? (
        <header
          aria-label={readerHeading}
          className="no-print sticky top-0 z-30 border-b border-line bg-paper/95 backdrop-blur-sm"
        >
          <div className="mx-auto max-w-4xl px-2 sm:px-3">
            <div className="flex h-13 items-center justify-between gap-2">
              <div className="flex min-w-0 items-center gap-1">
                {showExitButton ? (
                  <button
                    type="button"
                    onClick={handleExit}
                    aria-label="رجوع"
                    title="رجوع"
                    className="grid h-10 w-10 shrink-0 place-items-center rounded-full text-ink-soft outline-none transition-colors hover:bg-paper-2 hover:text-ink focus:outline-none focus-visible:outline-none active:bg-surface-3"
                  >
                    <ChevronRight strokeWidth={1.75} className="h-[22px] w-[22px] shrink-0" />
                  </button>
                ) : null}
                <h2
                  dir="auto"
                  className="bidi truncate font-manga text-[17px] leading-tight text-ink sm:text-[19px]"
                >
                  {readerHeading}
                </h2>
              </div>

              <div className="flex shrink-0 items-center gap-0.5 sm:gap-1">
                {showPublishButton ? (
                  <button
                    type="button"
                    onClick={() => setPublishOpen(true)}
                    aria-label="نشر القصة"
                    title="نشر القصة"
                    className="inline-flex h-8 shrink-0 items-center gap-1 rounded-full border border-accent/35 bg-accent/10 px-2.5 text-[11.5px] font-bold text-ink transition-colors hover:bg-accent/15 sm:px-3"
                  >
                    <Share2 className="h-3.5 w-3.5 shrink-0 text-accent" />
                    <span className="whitespace-nowrap">نشر القصة</span>
                  </button>
                ) : null}

                <button
                  type="button"
                  onClick={() => window.print()}
                  aria-label={t("print.button")}
                  title={t("print.button")}
                  className="grid h-9 w-9 place-items-center rounded-full text-ink-soft transition-colors hover:bg-paper-2 hover:text-ink"
                >
                  <Printer className="h-4 w-4 shrink-0" />
                </button>

                {showShareButton ? (
                  <button
                    type="button"
                    onClick={() =>
                      isFullStoryReader ? setPublishOpen(true) : setShareOpen(true)
                    }
                    aria-label={shareLabel}
                    title={shareLabel}
                    className="grid h-9 w-9 place-items-center rounded-full text-ink-soft transition-colors hover:bg-paper-2 hover:text-ink"
                  >
                    <Share2 className="h-4 w-4 shrink-0" />
                  </button>
                ) : null}

                <button
                  type="button"
                  onClick={() => setFocusMode(true)}
                  aria-label="وضع القراءة المركّز"
                  title="وضع القراءة المركّز"
                  className="grid h-9 w-9 place-items-center rounded-full text-ink-soft transition-colors hover:bg-paper-2 hover:text-ink"
                >
                  <Maximize2 className="h-4 w-4 shrink-0" />
                </button>
              </div>
            </div>

            <div className="pb-2">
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
        </header>
      ) : null}

      {!focusMode && narrationBlocks.length > 0 ? (
        <div className="no-print mx-auto w-full max-w-4xl px-2 pt-2 sm:px-3">
          <NarrationBar key={narrationKey} blocks={narrationBlocks} />
        </div>
      ) : null}

      {/* Story Content */}
      <div
        onClick={handleStoryTap}
        className={cn(
          "w-full min-w-0 max-w-full overflow-x-hidden",
          focusMode ? "px-2 sm:px-4" : "px-2 pt-3 sm:px-4 sm:pt-4",
        )}
      >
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

      {!isFullStoryReader && !readOnly && shareOpen && activeSceneForShare ? (
        <ShareSceneDialog
          open={shareOpen}
          scene={activeSceneForShare}
          onClose={() => setShareOpen(false)}
        />
      ) : null}

      {isFullStoryReader && publishOpen ? (
        <PublishBookDialog
          open={publishOpen}
          project={project}
          scenes={scenes}
          images={images}
          onClose={() => setPublishOpen(false)}
        />
      ) : null}
    </div>
  );
}
