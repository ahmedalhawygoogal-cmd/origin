"use client";

import { useMemo, useState } from "react";
import { BookOpen, ChevronLeft, ChevronRight, Columns2, Eye, EyeOff, Rows3 } from "lucide-react";
import { PanelWithBubbles } from "@/components/studio/panel-with-bubbles";
import type { Block, SceneImage } from "@/lib/data";
import { t } from "@/lib/i18n";
import { useAppSettings, type MangaReaderMode } from "@/lib/settings";
import { cn } from "@/lib/utils";

const READER_MODES: { value: MangaReaderMode; label: string; icon: typeof BookOpen }[] = [
  { value: "novel", label: "رواية", icon: BookOpen },
  { value: "vertical", label: "ويب تون", icon: Rows3 },
  { value: "page", label: "صفحات", icon: Columns2 },
];

export function ReaderModeSwitcher({
  mode,
  onModeChange,
  showBubbles,
  onToggleBubbles,
  hasAnyImage = true,
}: {
  mode: MangaReaderMode;
  onModeChange: (mode: MangaReaderMode) => void;
  showBubbles: boolean;
  onToggleBubbles: () => void;
  hasAnyImage?: boolean;
}) {
  return (
    <div className="no-print flex flex-wrap items-center justify-between gap-2.5">
      <div
        role="group"
        aria-label="وضع القراءة"
        className="pill-group min-w-0 flex-1 gap-1 p-1 sm:max-w-sm"
      >
        {READER_MODES.map((item) => {
          const Icon = item.icon;
          return (
            <button
              key={item.value}
              type="button"
              aria-pressed={mode === item.value}
              onClick={() => onModeChange(item.value)}
              className="pill-item inline-flex min-h-[38px] items-center justify-center gap-1.5 !px-3 !py-2 !text-[12.5px]"
            >
              <Icon className="h-3.5 w-3.5 shrink-0" />
              <span>{item.label}</span>
            </button>
          );
        })}
      </div>

      {hasAnyImage ? (
        <button
          type="button"
          onClick={onToggleBubbles}
          aria-pressed={showBubbles}
          className={cn(
            "inline-flex min-h-[38px] shrink-0 items-center gap-1.5 rounded-full border px-3.5 py-2 text-[12px] font-bold transition-colors [html[data-style='comic']_&]:rounded-[6px]",
            showBubbles
              ? "border-accent bg-accent text-accent-fg"
              : "border-ink/20 bg-surface text-ink-soft hover:border-ink/40",
          )}
        >
          {showBubbles ? (
            <Eye className="h-3.5 w-3.5" />
          ) : (
            <EyeOff className="h-3.5 w-3.5" />
          )}
          <span>الفقاعات</span>
        </button>
      ) : null}
    </div>
  );
}

/**
 * Authentic 3-mode scene reader:
 * 1) رواية (editorial book typography, zero chat boxes)
 * 2) ويب تون (seamless vertical manga panels with overlaid bubbles + narrator captions)
 * 3) صفحات (focused 1-panel / page-by-page comic view with السابق / التالي)
 */
export function MangaReader({
  title,
  beat,
  blocks,
  sceneNumber,
  sceneId = "preview",
  image,
  projectTitle,
  mode: modeProp,
  showBubbles: showBubblesProp,
  hideToolbar = false,
  hideFooter = false,
  className,
}: {
  title: string;
  beat?: string;
  blocks: Block[];
  sceneNumber?: number;
  sceneId?: string;
  image?: SceneImage;
  projectTitle?: string;
  mode?: MangaReaderMode;
  showBubbles?: boolean;
  hideToolbar?: boolean;
  hideFooter?: boolean;
  className?: string;
}) {
  const { settings } = useAppSettings();
  const [modeOverride, setModeOverride] = useState<MangaReaderMode | null>(null);
  const [bubblesOverride, setBubblesOverride] = useState<boolean | null>(null);
  const [pageIndex, setPageIndex] = useState(0);

  const mode = modeProp ?? modeOverride ?? settings.mangaReaderMode;
  const showBubbles = showBubblesProp ?? bubblesOverride ?? settings.mangaAutoBubbles;

  const sceneStub = useMemo(
    () => ({
      id: sceneId,
      title,
      beat: beat ?? "",
      order_index: (sceneNumber ?? 1) - 1,
    }),
    [beat, sceneId, sceneNumber, title],
  );

  // Split single scene into focused comic pages for `صفحات` mode when hideToolbar is false.
  const pages = useMemo(() => {
    if (hideToolbar) {
      return [{ showImage: true, blocks }];
    }
    if (blocks.length === 0) {
      return [{ showImage: true, blocks: [] as Block[] }];
    }
    const firstChunkSize = image ? 3 : 5;
    const result: { showImage: boolean; blocks: Block[] }[] = [
      { showImage: true, blocks: blocks.slice(0, firstChunkSize) },
    ];
    for (let i = firstChunkSize; i < blocks.length; i += 5) {
      result.push({ showImage: false, blocks: blocks.slice(i, i + 5) });
    }
    return result;
  }, [blocks, hideToolbar, image]);

  const safePageIndex = Math.max(0, Math.min(pageIndex, pages.length - 1));
  const currentPage = pages[safePageIndex] ?? pages[0];

  return (
    <article
      className={cn(
        "mx-auto w-full",
        mode === "novel" ? "max-w-2xl" : "max-w-3xl",
        className,
      )}
    >
      {!hideToolbar ? (
        <div className="mb-4">
          <ReaderModeSwitcher
            mode={mode}
            onModeChange={(next) => {
              setModeOverride(next);
              setPageIndex(0);
            }}
            showBubbles={showBubbles}
            onToggleBubbles={() => setBubblesOverride(!showBubbles)}
            hasAnyImage={Boolean(image)}
          />
        </div>
      ) : null}

      {/* 1. رواية — Centered editorial book typography */}
      {mode === "novel" ? (
        <div key="novel" className="animate-fade-up rounded-2xl border border-ink/10 bg-surface px-5 py-8 shadow-sm sm:px-10 sm:py-10">
          <header className="text-center">
            {sceneNumber != null ? (
              <p className="text-[11.5px] font-bold tracking-widest text-accent">
                ✦ {t("reader.scene", { n: sceneNumber })} ✦
              </p>
            ) : null}
            <h1
              dir="auto"
              className="bidi mt-2 font-literary text-[26px] font-bold leading-snug text-ink sm:text-[32px]"
            >
              {title}
            </h1>
            {projectTitle ? (
              <p className="mt-1 text-[11px] font-bold text-muted">{projectTitle}</p>
            ) : null}
            <div className="mx-auto mt-4 flex items-center justify-center gap-2 text-accent/60" aria-hidden>
              <span className="h-px w-10 bg-ink/15" />
              <span className="text-[10px]">❖</span>
              <span className="h-px w-10 bg-ink/15" />
            </div>
            {beat ? (
              <p dir="auto" className="bidi mx-auto mt-3 max-w-lg font-literary text-[14px] leading-[1.9] text-muted">
                {beat}
              </p>
            ) : null}
          </header>

          {image ? (
            <figure className="my-6 overflow-hidden rounded-xl border border-ink/15">
              <PanelWithBubbles
                scene={sceneStub}
                projectTitle={projectTitle}
                image={image}
                showBubbles={showBubbles}
                aspectClassName="aspect-[16/9] w-full"
              />
            </figure>
          ) : null}

          <div className="mt-6 space-y-4">
            {blocks.length === 0 ? (
              <p className="py-6 text-center text-[13.5px] text-muted">
                {t("reader.empty")}
              </p>
            ) : (
              blocks.map((block) => {
                if (block.type === "transition") {
                  return (
                    <div key={block.id} className="py-3 text-center">
                      <p className="text-[11px] tracking-[0.25em] text-accent/70" aria-hidden>
                        * * *
                      </p>
                      <p
                        dir="auto"
                        className="bidi mt-1 font-literary text-[13px] font-bold text-muted"
                      >
                        {block.text}
                      </p>
                    </div>
                  );
                }

                if (block.type === "parenthetical") {
                  return (
                    <p
                      key={block.id}
                      dir="auto"
                      className="bidi text-center font-literary text-[13.5px] italic leading-[1.9] text-muted"
                    >
                      ({block.text})
                    </p>
                  );
                }

                if (block.type === "dialogue") {
                  return (
                    <p
                      key={block.id}
                      dir="auto"
                      className="bidi font-literary text-[16px] leading-[2.15] text-ink sm:text-[17px]"
                    >
                      {block.speaker_name ? (
                        <strong className="font-bold text-ink">
                          — {block.speaker_name}:{" "}
                        </strong>
                      ) : (
                        <span className="text-muted">— </span>
                      )}
                      «{block.text}»
                    </p>
                  );
                }

                return (
                  <p
                    key={block.id}
                    dir="auto"
                    className="bidi font-literary text-[16px] leading-[2.15] text-ink/90 sm:text-[17px]"
                  >
                    {block.text}
                  </p>
                );
              })
            )}
          </div>
        </div>
      ) : null}

      {/* 2. ويب تون — Seamless vertical manga panels with crisp narrator captions */}
      {mode === "vertical" ? (
        <div key="vertical" className="animate-fade-up space-y-3">
          <header className="flex flex-wrap items-baseline justify-between gap-2 border-b-2 border-ink pb-2.5">
            <div className="min-w-0">
              {sceneNumber != null ? (
                <span className="text-[10.5px] font-bold text-accent">
                  {t("reader.scene", { n: sceneNumber })}
                </span>
              ) : null}
              <h1
                dir="auto"
                className="bidi font-manga text-[22px] leading-tight text-ink sm:text-[26px]"
              >
                {title}
              </h1>
            </div>
            {projectTitle ? (
              <span className="text-[11px] font-bold text-muted">{projectTitle}</span>
            ) : null}
          </header>

          {image ? (
            <figure className="overflow-hidden border-2 border-ink bg-ink">
              <PanelWithBubbles
                scene={sceneStub}
                projectTitle={projectTitle}
                image={image}
                showBubbles={showBubbles}
                aspectClassName="aspect-[16/9] w-full"
              />
            </figure>
          ) : null}

          <div className="space-y-2.5">
            {blocks.length === 0 ? (
              <p className="manga-panel-flat px-4 py-8 text-center text-[13px] text-muted">
                {t("reader.empty")}
              </p>
            ) : (
              blocks.map((block) => {
                if (block.type === "transition") {
                  return (
                    <p
                      key={block.id}
                      dir="auto"
                      className="bidi py-2 text-center text-[11.5px] font-bold tracking-[0.18em] text-muted"
                    >
                      — {block.text} —
                    </p>
                  );
                }

                if (block.type === "parenthetical") {
                  return (
                    <p
                      key={block.id}
                      dir="auto"
                      className="bidi px-3 text-center text-[12px] italic text-muted"
                    >
                      ({block.text})
                    </p>
                  );
                }

                if (block.type === "dialogue") {
                  return (
                    <div
                      key={block.id}
                      className="border-s-4 border-accent bg-surface px-4 py-2.5"
                    >
                      {block.speaker_name ? (
                        <span className="mb-0.5 block text-[11px] font-black text-accent">
                          {block.speaker_name}
                        </span>
                      ) : null}
                      <p dir="auto" className="bidi text-[14px] leading-[1.9] text-ink">
                        «{block.text}»
                      </p>
                    </div>
                  );
                }

                return (
                  <div
                    key={block.id}
                    className="border border-ink/20 bg-paper-2 px-4 py-2.5"
                  >
                    <p dir="auto" className="bidi text-[13.5px] leading-[1.9] text-ink-soft">
                      {block.text}
                    </p>
                  </div>
                );
              })
            )}
          </div>
        </div>
      ) : null}

      {/* 3. صفحات — Focused page-by-page comic view */}
      {mode === "page" ? (
        <div
          key={`page-${safePageIndex}`}
          className="animate-fade-up manga-panel flex min-h-[60vh] flex-col justify-between p-4 sm:p-6"
        >
          <div className="space-y-4">
            <header className="flex items-baseline justify-between gap-2 border-b border-ink/15 pb-2.5">
              <div className="min-w-0">
                {sceneNumber != null ? (
                  <span className="text-[10.5px] font-bold text-accent">
                    {t("reader.scene", { n: sceneNumber })}
                  </span>
                ) : null}
                <h1
                  dir="auto"
                  className="bidi font-manga text-[20px] leading-tight text-ink sm:text-[24px]"
                >
                  {title}
                </h1>
              </div>
              {!hideToolbar ? (
                <span className="shrink-0 text-[11px] font-bold text-muted tabular-nums">
                  {safePageIndex + 1} / {pages.length}
                </span>
              ) : null}
            </header>

            {currentPage.showImage && image ? (
              <figure className="overflow-hidden border-2 border-ink bg-ink">
                <PanelWithBubbles
                  scene={sceneStub}
                  projectTitle={projectTitle}
                  image={image}
                  showBubbles={showBubbles}
                  aspectClassName="aspect-[16/9] w-full"
                />
              </figure>
            ) : null}

            <div className="space-y-2.5">
              {currentPage.blocks.length === 0 ? (
                <p className="py-6 text-center text-[13px] text-muted">
                  {t("reader.empty")}
                </p>
              ) : (
                currentPage.blocks.map((block) => {
                  if (block.type === "transition") {
                    return (
                      <p
                        key={block.id}
                        dir="auto"
                        className="bidi py-1.5 text-center text-[11.5px] font-bold tracking-[0.16em] text-muted"
                      >
                        — {block.text} —
                      </p>
                    );
                  }
                  if (block.type === "parenthetical") {
                    return (
                      <p
                        key={block.id}
                        dir="auto"
                        className="bidi text-center text-[12px] italic text-muted"
                      >
                        ({block.text})
                      </p>
                    );
                  }
                  if (block.type === "dialogue") {
                    return (
                      <div
                        key={block.id}
                        className="border-s-4 border-accent bg-paper-2/70 px-3.5 py-2"
                      >
                        {block.speaker_name ? (
                          <span className="mb-0.5 block text-[11px] font-black text-accent">
                            {block.speaker_name}
                          </span>
                        ) : null}
                        <p dir="auto" className="bidi text-[13.5px] leading-[1.85] text-ink">
                          «{block.text}»
                        </p>
                      </div>
                    );
                  }
                  return (
                    <div
                      key={block.id}
                      className="border border-ink/15 bg-paper px-3.5 py-2"
                    >
                      <p dir="auto" className="bidi text-[13.5px] leading-[1.85] text-ink-soft">
                        {block.text}
                      </p>
                    </div>
                  );
                })
              )}
            </div>
          </div>

          {!hideToolbar ? (
            <div className="no-print mt-5 flex items-center justify-between gap-2 border-t border-ink/10 pt-3">
              <button
                type="button"
                disabled={safePageIndex === 0}
                onClick={() => setPageIndex((prev) => Math.max(0, prev - 1))}
                className="inline-flex h-9 items-center gap-1 rounded-full border border-ink/20 bg-surface px-3.5 text-[12px] font-bold text-ink hover:bg-paper-2 disabled:opacity-40"
              >
                <ChevronRight className="h-4 w-4" />
                <span>السابق</span>
              </button>

              <span className="text-[12px] font-bold text-muted tabular-nums">
                صفحة {safePageIndex + 1} من {pages.length}
              </span>

              <button
                type="button"
                disabled={safePageIndex >= pages.length - 1}
                onClick={() =>
                  setPageIndex((prev) => Math.min(pages.length - 1, prev + 1))
                }
                className="inline-flex h-9 items-center gap-1 rounded-full bg-accent px-3.5 text-[12px] font-bold text-accent-fg hover:opacity-90 disabled:opacity-40"
              >
                <span>التالي</span>
                <ChevronLeft className="h-4 w-4" />
              </button>
            </div>
          ) : null}
        </div>
      ) : null}

      {!hideFooter ? (
        <p className="brand-latin mt-6 border-t border-ink/10 pt-3 text-center text-[9.5px] font-black tracking-[0.18em] text-muted">
          ORIGIN
        </p>
      ) : null}
    </article>
  );
}
