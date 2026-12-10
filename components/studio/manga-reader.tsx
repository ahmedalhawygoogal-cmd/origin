"use client";

import type { Block, SceneImage } from "@/lib/data";
import { t } from "@/lib/i18n";
import { cn } from "@/lib/utils";

/**
 * The clean reading layout. It renders a scene the way a manga page reads:
 * narration in caption boxes, dialogue in speech bubbles, the scene image on
 * top. No inputs, no toolbars, so it works the same in the editor preview and
 * on the public /share page.
 */
export function MangaReader({
  title,
  beat,
  blocks,
  sceneNumber,
  image,
  projectTitle,
  className,
}: {
  title: string;
  beat?: string;
  blocks: Block[];
  sceneNumber?: number;
  image?: SceneImage;
  projectTitle?: string;
  className?: string;
}) {
  const [a, b, c] = image?.style_lock_snapshot.palette ?? [];

  return (
    <article className={cn("mx-auto w-full max-w-3xl", className)}>
      <header className="border-2 border-ink bg-surface p-4 shadow-[3px_3px_0_var(--ink)] sm:p-5">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <span className="brand-latin border border-ink bg-paper-2 px-1.5 py-0.5 text-[9px] font-black tracking-[0.18em] text-ink">
            {t("reader.badge")}
          </span>
          {sceneNumber != null ? (
            <span className="text-[10.5px] font-bold text-muted">
              {t("reader.scene", { n: sceneNumber })}
            </span>
          ) : null}
        </div>
        <h1
          dir="auto"
          className="bidi mt-2.5 font-manga text-[24px] leading-tight sm:text-[30px]"
        >
          {title}
        </h1>
        {projectTitle ? (
          <p className="mt-1 text-[10.5px] font-bold text-ink-soft">{projectTitle}</p>
        ) : null}
        {beat ? (
          <p dir="auto" className="bidi mt-1.5 text-[13px] leading-relaxed text-muted">
            {beat}
          </p>
        ) : null}
      </header>

      {image ? (
        <figure className="mt-4 overflow-hidden border-2 border-ink shadow-[4px_4px_0_var(--ink)]">
          {image.url ? (
            // The URL is a short-lived signed link from the storage provider.
            // eslint-disable-next-line @next/next/no-img-element
            <img
              src={image.url}
              alt={t("image.alt", { title })}
              loading="lazy"
              className="aspect-[16/9] w-full object-cover"
            />
          ) : (
            <div
              className="screentone-soft flex aspect-[16/9] flex-col justify-end p-4 sm:p-5"
              style={{
                background: `radial-gradient(120% 100% at 20% 0%, ${
                  b ?? "#e2574c"
                }55, transparent 55%), linear-gradient(140deg, ${a ?? "#0b1220"} 0%, ${
                  c ?? "#f0c27b"
                }22 100%)`,
              }}
            >
              <p className="text-[10px] font-bold uppercase tracking-[0.22em] text-ink-soft">
                SCENE {String((sceneNumber ?? 1)).padStart(2, "0")}
              </p>
              <p dir="auto" className="bidi mt-1 font-manga text-[18px] leading-tight">
                {title}
              </p>
            </div>
          )}
        </figure>
      ) : null}

      <div className="mt-4 space-y-3">
        {blocks.length === 0 ? (
          <p className="manga-panel-flat px-4 py-10 text-center text-[13px] text-muted">
            {t("reader.empty")}
          </p>
        ) : (
          blocks.map((block, index) => {
            if (block.type === "dialogue") {
              return (
                <div key={block.id} className="flex flex-col items-start pb-2">
                  {block.speaker_name ? (
                    <span className="mb-1 ms-1 text-[11px] font-bold text-accent">
                      {block.speaker_name}
                    </span>
                  ) : null}
                  <div className="speech-bubble max-w-[92%]">
                    <p
                      dir="auto"
                      className="bidi px-4 py-3 text-[14px] leading-[1.95]"
                    >
                      {block.text}
                    </p>
                  </div>
                </div>
              );
            }

            if (block.type === "transition") {
              return (
                <p
                  key={block.id}
                  dir="auto"
                  className="bidi py-1.5 text-center text-[12px] font-bold uppercase tracking-[0.18em] text-ink-soft"
                >
                  {block.text}
                </p>
              );
            }

            if (block.type === "parenthetical") {
              return (
                <p
                  key={block.id}
                  dir="auto"
                  className="bidi px-2 text-center text-[12px] italic leading-relaxed text-muted"
                >
                  {block.text}
                </p>
              );
            }

            return (
              <div key={block.id} className="flex items-start gap-2">
                <span className="brand-latin mt-0.5 grid h-6 min-w-6 shrink-0 place-items-center border-2 border-ink bg-ink px-1 text-[10.5px] font-bold text-paper">
                  {String(index + 1).padStart(2, "0")}
                </span>
                <div className="caption-box min-w-0 flex-1 px-3.5 py-3">
                  <p dir="auto" className="bidi text-[13.5px] leading-[1.95]">
                    {block.text}
                  </p>
                </div>
              </div>
            );
          })
        )}
      </div>

      <p className="brand-latin mt-6 border-t-2 border-ink/15 pt-3 text-center text-[9.5px] font-black tracking-[0.18em] text-muted">
        ORIGIN
      </p>
    </article>
  );
}
