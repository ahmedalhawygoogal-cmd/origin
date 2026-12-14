"use client";

import { useEffect, useState } from "react";
import { ChevronLeft, ChevronRight, X } from "lucide-react";
import { MangaReader, ReaderModeSwitcher } from "@/components/studio/manga-reader";
import type { Project, Scene, SceneImage } from "@/lib/data";
import { t } from "@/lib/i18n";
import { useAppSettings, type MangaReaderMode } from "@/lib/settings";

/**
 * Whole-story reader (`قراءة الكل`).
 * Initialized from the writer's Settings (`mangaReaderMode` and `mangaAutoBubbles`),
 * and provides the 3 authentic reading styles: رواية, ويب تون, صفحات.
 */
export function StoryReader({
  project,
  scenes,
  images,
  onClose,
}: {
  project: Project;
  scenes: Scene[];
  images: SceneImage[];
  onClose: () => void;
}) {
  const { settings } = useAppSettings();
  const [modeOverride, setModeOverride] = useState<MangaReaderMode | null>(null);
  const [bubblesOverride, setBubblesOverride] = useState<boolean | null>(null);
  const [pageIndex, setPageIndex] = useState(0);

  const mode = modeOverride ?? settings.mangaReaderMode;
  const showBubbles = bubblesOverride ?? settings.mangaAutoBubbles;
  const safeIndex = Math.max(0, Math.min(pageIndex, Math.max(0, scenes.length - 1)));
  const hasAnyImage = scenes.some((scene) =>
    images.some((item) => item.scene_id === scene.id && item.is_active),
  );

  useEffect(() => {
    const previous = document.body.style.overflow;
    document.body.style.overflow = "hidden";
    const onKey = (event: KeyboardEvent) => {
      if (event.key === "Escape") onClose();
      if (mode === "page" && scenes.length > 0) {
        if (event.key === "ArrowLeft") {
          setPageIndex((prev) => Math.min(scenes.length - 1, prev + 1));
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
  }, [mode, onClose, scenes.length]);

  const activeScene = scenes[safeIndex];
  const activeImage = activeScene
    ? images.find((item) => item.scene_id === activeScene.id && item.is_active)
    : undefined;

  return (
    <div
      className="print-sheet animate-fade-in fixed inset-0 z-50 flex max-w-full flex-col overflow-x-hidden overflow-y-auto overscroll-contain bg-paper"
      dir="rtl"
      role="dialog"
      aria-modal="true"
      aria-label={t("script.readAll")}
    >
      <div className="no-print sticky top-0 z-20 w-full border-b border-ink/15 bg-paper/95 backdrop-blur-sm">
        <div className="mx-auto w-full max-w-3xl space-y-2 px-3 py-2.5 sm:px-5">
          <div className="flex min-w-0 items-center justify-between gap-2">
            <div className="min-w-0 flex-1">
              <p className="truncate font-manga text-[15px] leading-tight text-ink">
                {project.title || t("script.untitled")}
              </p>
              <p className="text-[10.5px] font-bold text-muted">
                {t("script.title")} · {scenes.length}
              </p>
            </div>
            <button
              type="button"
              onClick={onClose}
              aria-label={t("common.close")}
              className="inline-flex h-8 shrink-0 items-center gap-1.5 rounded-full border border-ink/20 bg-surface px-3 text-[12px] font-bold text-ink transition-colors hover:bg-paper-2 [html[data-style='comic']_&]:rounded-[6px] [html[data-style='comic']_&]:border-ink"
            >
              <X className="h-3.5 w-3.5" />
              <span>{t("common.close")}</span>
            </button>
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
        ) : mode === "page" && activeScene ? (
          <div
            key={`story-page-${safeIndex}`}
            className="animate-fade-up flex min-h-[68vh] min-w-0 flex-col justify-between gap-4"
          >
            <MangaReader
              key={activeScene.id}
              sceneId={activeScene.id}
              title={activeScene.title || t("script.untitled")}
              beat={activeScene.beat}
              blocks={activeScene.blocks}
              sceneNumber={safeIndex + 1}
              image={activeImage}
              projectTitle={project.title}
              mode="page"
              showBubbles={showBubbles}
              hideToolbar
              hideFooter
            />

            <div className="no-print flex items-center justify-between gap-2 border-t border-ink/15 pt-3">
              <button
                type="button"
                disabled={safeIndex === 0}
                onClick={() => setPageIndex((prev) => Math.max(0, prev - 1))}
                className="inline-flex h-9 items-center gap-1 rounded-full border border-ink/20 bg-surface px-4 text-[12px] font-bold text-ink transition-colors hover:bg-paper-2 disabled:opacity-40"
              >
                <ChevronRight className="h-4 w-4" />
                <span>السابق</span>
              </button>

              <span className="text-[12px] font-bold text-muted tabular-nums">
                صفحة {safeIndex + 1} من {scenes.length}
              </span>

              <button
                type="button"
                disabled={safeIndex >= scenes.length - 1}
                onClick={() =>
                  setPageIndex((prev) => Math.min(scenes.length - 1, prev + 1))
                }
                className="inline-flex h-9 items-center gap-1 rounded-full bg-accent px-4 text-[12px] font-bold text-accent-fg transition-opacity hover:opacity-90 disabled:opacity-40"
              >
                <span>التالي</span>
                <ChevronLeft className="h-4 w-4" />
              </button>
            </div>
          </div>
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
                    sceneNumber={index + 1}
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
    </div>
  );
}
