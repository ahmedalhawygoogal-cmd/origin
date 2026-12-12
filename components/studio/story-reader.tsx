"use client";

import { useEffect } from "react";
import { X } from "lucide-react";
import { MangaReader } from "@/components/studio/manga-reader";
import type { Project, Scene, SceneImage } from "@/lib/data";
import { t } from "@/lib/i18n";

/**
 * Whole-story reader. It shows every scene, in order, one after another, with
 * its own title, text and generated panel, so the writer can read the run of
 * the story instead of one scene at a time. Nothing here edits or saves.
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
  useEffect(() => {
    const previous = document.body.style.overflow;
    document.body.style.overflow = "hidden";
    const onKey = (event: KeyboardEvent) => {
      if (event.key === "Escape") onClose();
    };
    window.addEventListener("keydown", onKey);
    return () => {
      document.body.style.overflow = previous;
      window.removeEventListener("keydown", onKey);
    };
  }, [onClose]);

  return (
    <div
      className="print-sheet fixed inset-0 z-50 overflow-y-auto overscroll-contain bg-paper"
      dir="rtl"
      role="dialog"
      aria-modal="true"
      aria-label={t("script.readAll")}
    >
      <div className="no-print sticky top-0 z-10 flex items-center justify-between gap-2 border-b border-ink/15 bg-paper px-3 py-2.5">
        <div className="min-w-0">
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
          className="inline-flex h-8 shrink-0 items-center gap-1.5 rounded-full border border-ink/20 bg-surface px-3 text-[12px] font-bold text-ink hover:bg-paper-2"
        >
          <X className="h-3.5 w-3.5" />
          {t("common.close")}
        </button>
      </div>

      <div className="mx-auto max-w-3xl space-y-8 px-3 py-4 sm:px-5 sm:py-6">
        {scenes.length === 0 ? (
          <p className="manga-panel-flat px-4 py-10 text-center text-[13px] text-muted">
            {t("reader.empty")}
          </p>
        ) : null}

        {scenes.map((scene, index) => {
          const image = images.find(
            (item) => item.scene_id === scene.id && item.is_active,
          );
          return (
            <MangaReader
              key={scene.id}
              title={scene.title || t("script.untitled")}
              beat={scene.beat}
              blocks={scene.blocks}
              sceneNumber={index + 1}
              image={image}
              projectTitle={project.title}
            />
          );
        })}
      </div>
    </div>
  );
}
