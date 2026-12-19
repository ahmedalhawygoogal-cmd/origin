"use client";

import { useEffect } from "react";
import { Printer, X } from "lucide-react";
import { PanelWithBubbles } from "@/components/studio/panel-with-bubbles";
import type { Project, Scene, SceneImage } from "@/lib/data";
import { t } from "@/lib/i18n";

/**
 * Print preview. It is lazy-loaded: the sheet only exists while the writer is
 * printing. `@media print` hides everything else, so the paper gets exactly
 * this sheet.
 */
export function PrintSheet({
  project,
  scenes,
  images,
  onDone,
}: {
  project: Project;
  scenes: Scene[];
  images: SceneImage[];
  onDone: () => void;
}) {
  useEffect(() => {
    let printed = false;
    let timer = 0;
    const run = () => {
      if (printed) return;
      printed = true;
      window.print();
    };
    // One frame, so the sheet has its fonts and layout before the dialog opens.
    const frame = window.requestAnimationFrame(() => {
      timer = window.setTimeout(run, 120);
    });
    const done = () => onDone();
    window.addEventListener("afterprint", done);
    return () => {
      window.cancelAnimationFrame(frame);
      if (timer) window.clearTimeout(timer);
      window.removeEventListener("afterprint", done);
    };
  }, [onDone]);

  function imageFor(sceneId: string) {
    return images.find((image) => image.scene_id === sceneId && image.is_active);
  }

  return (
    <div className="print-sheet fixed inset-0 z-[60] overflow-y-auto bg-paper">
      <div className="no-print sticky top-0 z-10 flex flex-wrap items-center justify-between gap-2 border-b border-line bg-paper/95 px-3 py-2.5 backdrop-blur">
        <p className="text-[12px] font-bold text-ink">{t("print.title")}</p>
        <div className="flex items-center gap-2">
          <button
            type="button"
            onClick={() => window.print()}
            className="inline-flex h-8 items-center gap-1.5 rounded-full border border-accent/30 bg-accent px-3 text-[12px] font-bold text-accent-fg shadow-xs"
          >
            <Printer className="h-3.5 w-3.5" />
            {t("print.run")}
          </button>
          <button
            type="button"
            onClick={onDone}
            aria-label={t("print.close")}
            className="grid h-8 w-8 place-items-center rounded-full text-muted hover:bg-paper-2 hover:text-ink"
          >
            <X className="h-4 w-4" />
          </button>
        </div>
      </div>

      <article className="mx-auto max-w-3xl px-4 py-6 text-ink sm:px-6">
        <header className="border-b-4 border-ink pb-3">
          <p className="brand-latin text-[10px] font-black tracking-[0.2em] text-muted">
            ORIGIN
          </p>
          <h1 dir="auto" className="bidi mt-1 font-manga text-[30px] leading-tight">
            {project.title || t("script.untitled")}
          </h1>
          {project.logline ? (
            <p dir="auto" className="bidi mt-1.5 text-[13px] leading-relaxed text-muted">
              {project.logline}
            </p>
          ) : null}
          <p className="mt-1 text-[10.5px] text-muted">
            {project.genre} · {project.tone} · {t("script.title")}
          </p>
        </header>

        {scenes.length === 0 ? (
          <p className="py-6 text-center text-[13px] text-muted">{t("script.empty.title")}</p>
        ) : null}

        {scenes.map((scene, index) => {
          const image = imageFor(scene.id);
          return (
            <section
              key={scene.id}
              className="mt-5 rounded-2xl border border-line bg-surface p-4 break-inside-avoid"
            >
              <div className="flex flex-wrap items-baseline justify-between gap-2 border-b border-line pb-1.5">
                <h2 className="flex items-baseline gap-2 font-manga text-[19px] leading-tight">
                  <span className="brand-latin text-[12px]">
                    {String(index + 1).padStart(2, "0")}
                  </span>
                  <span dir="auto" className="bidi">
                    {scene.title || t("script.untitled")}
                  </span>
                </h2>
                <span className="text-[10px] font-bold text-muted">
                  {t(`script.status.${scene.status}`)}
                </span>
              </div>

              {scene.beat ? (
                <p dir="auto" className="bidi mt-2 text-[11.5px] leading-relaxed text-muted">
                  {scene.beat}
                </p>
              ) : null}

              {image?.url ? (
                <PanelWithBubbles
                  scene={scene}
                  projectTitle={project.title}
                  image={image}
                  showBubbles={true}
                  aspectClassName="aspect-[16/9] w-full"
                  className="mt-2.5 overflow-hidden rounded-xl border border-line"
                />
              ) : null}

              <div className="mt-2.5 space-y-2">
                {scene.blocks.length === 0 ? (
                  <p className="text-[11.5px] text-muted">{t("reader.empty")}</p>
                ) : (
                  scene.blocks.map((block) =>
                    block.type === "dialogue" ? (
                      <p
                        key={block.id}
                        dir="auto"
                        className="bidi rounded-xl border border-line px-3 py-1.5 text-[12.5px] leading-[1.9]"
                      >
                        {block.speaker_name ? (
                          <strong className="me-1 text-[11px] text-gold">
                            {block.speaker_name}:
                          </strong>
                        ) : null}
                        {block.text}
                      </p>
                    ) : (
                      <p
                        key={block.id}
                        dir="auto"
                        className="bidi border-s-4 border-ink/40 ps-2.5 text-[12.5px] leading-[1.9]"
                      >
                        {block.type === "parenthetical" ? (
                          <em className="text-muted">({block.text})</em>
                        ) : (
                          block.text
                        )}
                      </p>
                    ),
                  )
                )}
              </div>
            </section>
          );
        })}

        <p className="brand-latin mt-6 border-t border-line pt-2 text-center text-[9px] font-black tracking-[0.18em] text-muted">
          ORIGIN · {project.title}
        </p>
      </article>
    </div>
  );
}
