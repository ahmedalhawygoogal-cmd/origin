"use client";

import {
  useCallback,
  useEffect,
  useMemo,
  useRef,
  useState,
  type PointerEvent as ReactPointerEvent,
} from "react";
import {
  ImageDown,
  Loader2,
  MessageSquarePlus,
  Move,
  Sparkles,
  StickyNote,
  Trash2,
} from "lucide-react";
import { AutoTextarea } from "@/components/ui/auto-textarea";
import { Button } from "@/components/ui/button";
import { ScenePoster } from "@/components/studio/scene-poster";
import { requestBubbleLines } from "@/lib/ai/bubbles";
import { newRequestId } from "@/lib/ai/client";
import {
  clampPercent,
  newBubble,
  loadBubbles,
  saveBubbles,
  type MangaBubble,
} from "@/lib/manga/bubbles";
import { projectCharacters, useStudio, type Project, type Scene, type SceneImage } from "@/lib/data";
import { t } from "@/lib/i18n";
import { cn } from "@/lib/utils";

/** Blank ink, pure paper white: the balloon belongs to the drawing, not the app. */
const INK = "#111111";
const PAPER = "#FFFFFF";
const CAPTION_PAPER = "#FFF8E7";

/** Organic balloon edge, so a bubble reads as drawn ink, not a UI card. */
const BUBBLE_RADIUS = "46% 54% 48% 52% / 44% 46% 54% 56%";

/**
 * The writer's layer over a generated manga panel.
 *
 * The image model is told to leave blank balloons; this layer puts the real
 * Arabic inside them. Bubbles are annotation, saved per image on this device,
 * so adding one never touches the scene row or the quota.
 *
 * Each bubble is dragged freely with a finger or a pointer: its x/y are a
 * percentage of the panel, clamped so the balloon never leaves the drawing.
 */
export function BubbleStage({
  project,
  scene,
  image,
  aspectClassName = "aspect-video w-full max-h-[70vh] mx-auto",
  autoFill = false,
  onAutoFillDone,
}: {
  project: Project;
  scene: Scene;
  image: SceneImage;
  aspectClassName?: string;
  autoFill?: boolean;
  onAutoFillDone?: () => void;
}) {
  const { db, actions } = useStudio();
  // Read once, lazily: this panel only renders on the client and is keyed by
  // image id, so the saved bubbles belong to this exact panel.
  const [bubbles, setBubbles] = useState<MangaBubble[]>(() => loadBubbles(image.id));
  const [selectedId, setSelectedId] = useState<string | null>(null);
  const [aiBusy, setAiBusy] = useState(false);
  const [pngBusy, setPngBusy] = useState(false);
  const [notice, setNotice] = useState<string | null>(null);
  const autoFillFiredRef = useRef(false);
  const panelRef = useRef<HTMLDivElement | null>(null);
  const dragRef = useRef<{ id: string; pointerId: number } | null>(null);

  useEffect(() => {
    saveBubbles(image.id, bubbles);
  }, [bubbles, image.id]);

  const selected = useMemo(
    () => bubbles.find((bubble) => bubble.id === selectedId) ?? null,
    [bubbles, selectedId],
  );

  function update(id: string, patch: Partial<MangaBubble>) {
    setBubbles((prev) =>
      prev.map((bubble) => (bubble.id === id ? { ...bubble, ...patch } : bubble)),
    );
  }

  function add(kind: MangaBubble["kind"]) {
    setNotice(null);
    const bubble = newBubble(kind, bubbles.length);
    setBubbles((prev) => [...prev, bubble]);
    setSelectedId(bubble.id);
  }

  function remove(id: string) {
    setBubbles((prev) => prev.filter((bubble) => bubble.id !== id));
    setSelectedId((current) => (current === id ? null : current));
  }

  function startDrag(event: ReactPointerEvent<HTMLButtonElement>, id: string) {
    if (event.button !== 0 && event.pointerType === "mouse") return;
    setSelectedId(id);
    dragRef.current = { id, pointerId: event.pointerId };
    event.currentTarget.setPointerCapture(event.pointerId);
    event.preventDefault();
  }

  function moveDrag(event: ReactPointerEvent<HTMLButtonElement>) {
    const drag = dragRef.current;
    const box = panelRef.current?.getBoundingClientRect();
    if (!drag || drag.pointerId !== event.pointerId || !box || box.width === 0) return;
    update(drag.id, {
      x: clampPercent(((event.clientX - box.left) / box.width) * 100),
      y: clampPercent(((event.clientY - box.top) / box.height) * 100),
    });
  }

  function endDrag(event: ReactPointerEvent<HTMLButtonElement>) {
    if (dragRef.current?.pointerId !== event.pointerId) return;
    dragRef.current = null;
    if (event.currentTarget.hasPointerCapture(event.pointerId)) {
      event.currentTarget.releasePointerCapture(event.pointerId);
    }
  }

  const fillWithAi = useCallback(async () => {
    setNotice(null);
    setAiBusy(true);
    try {
      const result = await requestBubbleLines({
        projectId: project.id,
        sceneId: scene.id,
        requestId: newRequestId(),
        mock: { scene, characters: projectCharacters(db, project.id) },
      });

      if (result.quota?.used != null) actions.applyQuota("text", result.quota.used);

      if (result.lines.length === 0) {
        setNotice(t("image.aiBubblesEmpty"));
        return;
      }

      // Two or three short lines, in the upper corners, so faces stay clear.
      const next = result.lines.slice(0, 3).map((line, index) => {
        const bubble = newBubble(line.kind, index);
        return {
          ...bubble,
          text: line.text.slice(0, 90),
          speaker: line.speaker,
          y: bubble.y <= 50 ? 16 : 26,
        };
      });
      setBubbles(next);
      setSelectedId(next[0]?.id ?? null);
      setNotice(t("image.aiBubblesDone", { n: next.length }));
    } catch {
      setNotice(t("image.aiBubblesFailed"));
    } finally {
      setAiBusy(false);
    }
  }, [actions, db, project.id, scene]);

  useEffect(() => {
    if (!autoFill || autoFillFiredRef.current) return;
    autoFillFiredRef.current = true;
    const timer = window.setTimeout(() => {
      onAutoFillDone?.();
      void fillWithAi();
    }, 0);
    return () => window.clearTimeout(timer);
  }, [autoFill, fillWithAi, onAutoFillDone]);

  async function savePng() {
    if (!image.url) return;
    setNotice(null);
    setPngBusy(true);
    try {
      const mod = await import("@/lib/export/manga-page");
      await mod.exportMangaPage({
        imageUrl: image.url,
        bubbles,
        title: scene.title || t("script.untitled"),
        sceneNumber: scene.order_index + 1,
      });
      setNotice(t("image.savePngDone"));
    } catch {
      setNotice(t("image.savePngFailed"));
    } finally {
      setPngBusy(false);
    }
  }

  return (
    <div className="min-w-0 space-y-3">
      <div ref={panelRef} className={cn("relative select-none", aspectClassName)}>
        <ScenePoster
          scene={scene}
          projectTitle={project.title}
          image={image}
          aspectClassName="h-full w-full"
          className="shadow-none"
        />

        <div className="absolute inset-0">
          {bubbles.map((bubble) => {
            const isSelected = bubble.id === selectedId;
            const isSpeech = bubble.kind === "bubble";
            return (
              <button
                key={bubble.id}
                type="button"
                onClick={() => setSelectedId(bubble.id)}
                onPointerDown={(event) => startDrag(event, bubble.id)}
                onPointerMove={moveDrag}
                onPointerUp={endDrag}
                onPointerCancel={endDrag}
                aria-label={bubble.text || t("image.bubbleText")}
                aria-pressed={isSelected}
                style={{
                  left: `${bubble.x}%`,
                  top: `${bubble.y}%`,
                  transform: "translate(-50%, -50%)",
                  touchAction: "none",
                  borderColor: INK,
                  backgroundColor: isSpeech ? PAPER : CAPTION_PAPER,
                  borderRadius: isSpeech ? BUBBLE_RADIUS : "0px",
                  boxShadow: isSelected ? `0 0 0 2px ${INK}` : "none",
                }}
                className={cn(
                  "absolute max-w-[46%] min-w-[64px] cursor-grab touch-none border-2 text-center active:cursor-grabbing",
                  isSpeech ? "px-3.5 py-2.5" : "px-2.5 py-1.5",
                )}
              >
                {isSpeech && bubble.speaker ? (
                  <span
                    className="mb-0.5 block break-words text-[9px] font-black leading-tight"
                    style={{ color: INK }}
                  >
                    {bubble.speaker}
                  </span>
                ) : null}
                <span
                  dir="auto"
                  className="bidi block break-words text-[10.5px] font-medium leading-snug sm:text-[12px]"
                  style={{ color: INK }}
                >
                  {bubble.text || t("image.bubbleTextPlaceholder")}
                </span>
                {isSpeech ? (
                  <svg
                    aria-hidden
                    viewBox="0 0 24 20"
                    className="pointer-events-none absolute left-1/2 top-full -mt-[1.5px] h-3 w-4 -translate-x-1/2"
                  >
                    <path
                      d="M2 0 L22 0 L12 19 Z"
                      fill={PAPER}
                      stroke={INK}
                      strokeWidth="2"
                      strokeLinejoin="round"
                      strokeLinecap="round"
                    />
                  </svg>
                ) : null}
              </button>
            );
          })}
        </div>
      </div>

      <div className="flex flex-wrap items-center gap-1.5">
        <Button variant="secondary" onClick={() => add("bubble")}>
          <MessageSquarePlus className="h-3.5 w-3.5" />
          {t("image.addBubble")}
        </Button>
        <Button variant="secondary" onClick={() => add("caption")}>
          <StickyNote className="h-3.5 w-3.5" />
          {t("image.addCaption")}
        </Button>
        <Button variant="primary" onClick={fillWithAi} disabled={aiBusy}>
          {aiBusy ? (
            <>
              <Loader2 className="h-3.5 w-3.5 animate-spin" />
              {t("image.aiBubblesBusy")}
            </>
          ) : (
            <>
              <Sparkles className="h-3.5 w-3.5" />
              {t("image.aiBubbles")}
            </>
          )}
        </Button>
        <Button variant="secondary" onClick={savePng} disabled={pngBusy || !image.url}>
          {pngBusy ? (
            <>
              <Loader2 className="h-3.5 w-3.5 animate-spin" />
              {t("image.savePngBusy")}
            </>
          ) : (
            <>
              <ImageDown className="h-3.5 w-3.5" />
              {t("image.savePng")}
            </>
          )}
        </Button>
      </div>

      {notice ? (
        <p
          dir="auto"
          role="status"
          className="bidi border-2 border-ink bg-[#fdf3d7] px-3 py-2 text-[12px] font-bold leading-relaxed text-ink shadow-[2px_2px_0_var(--ink)]"
        >
          {notice}
        </p>
      ) : null}

      {selected ? (
        <div className="manga-panel-soft space-y-3 p-3">
          <div className="flex items-center justify-between gap-2">
            <h4 className="font-manga text-[14px] leading-tight">
              {selected.kind === "caption" ? t("image.addCaption") : t("image.addBubble")}
            </h4>
            <button
              type="button"
              onClick={() => remove(selected.id)}
              className="inline-flex h-7 items-center gap-1 border-2 border-ink bg-surface px-2 text-[11px] font-bold text-danger hover:bg-paper-2"
            >
              <Trash2 className="h-3.5 w-3.5" />
              {t("image.bubbleDelete")}
            </button>
          </div>

          <label className="block text-[11px] font-bold text-muted">
            {t("image.bubbleText")}
            <AutoTextarea
              dir="auto"
              rows={2}
              value={selected.text}
              onChange={(event) => update(selected.id, { text: event.target.value })}
              placeholder={t("image.bubbleTextPlaceholder")}
              className="bidi mt-1 max-h-[36dvh] w-full border-2 border-ink bg-paper px-2 py-1.5 text-[13px] leading-relaxed text-ink"
            />
          </label>

          {selected.kind === "bubble" ? (
            <label className="block text-[11px] font-bold text-muted">
              {t("image.bubbleSpeaker")}
              <input
                dir="auto"
                value={selected.speaker}
                onChange={(event) => update(selected.id, { speaker: event.target.value })}
                className="bidi mt-1 h-8 w-full border-2 border-ink bg-paper px-2 text-[12.5px] text-ink"
              />
            </label>
          ) : null}

          <p className="flex items-center gap-1.5 text-[11px] font-bold text-muted">
            <Move className="h-3.5 w-3.5" />
            {t("image.bubbleDragHint")}
          </p>
        </div>
      ) : (
        <p className="text-[11.5px] leading-relaxed text-muted">
          {bubbles.length === 0 ? t("image.bubblesEmpty") : t("image.bubblesSelectHint")}
        </p>
      )}
    </div>
  );
}
