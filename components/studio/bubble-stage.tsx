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
  Eye,
  EyeOff,
  ImageDown,
  Loader2,
  MessageSquarePlus,
  Move,
  Sparkles,
  StickyNote,
  Trash2,
  X,
} from "lucide-react";
import { AutoTextarea } from "@/components/ui/auto-textarea";
import { Button } from "@/components/ui/button";
import { ScenePoster } from "@/components/studio/scene-poster";
import {
  BUBBLE_INK,
  BUBBLE_PAPER,
  BUBBLE_RADIUS,
  BubbleTailSvg,
  CAPTION_PAPER,
  bubblePixelWidth,
  bubbleSpeakerClass,
  bubbleTextClass,
} from "@/components/studio/panel-with-bubbles";
import { requestBubbleLines } from "@/lib/ai/bubbles";
import { newRequestId } from "@/lib/ai/client";
import {
  loadBubbles,
  newBubble,
  saveBubbles,
  type BubbleFontSize,
  type BubbleTailDirection,
  type BubbleWidth,
  type MangaBubble,
} from "@/lib/manga/bubbles";
import { projectCharacters, useStudio, type Project, type Scene, type SceneImage } from "@/lib/data";
import { t } from "@/lib/i18n";
import { useAppSettings } from "@/lib/settings";
import { cn } from "@/lib/utils";

const FONT_SIZE_OPTIONS: { value: BubbleFontSize; label: string }[] = [
  { value: "sm", label: "صغير" },
  { value: "md", label: "وسط" },
  { value: "lg", label: "كبير" },
];

const WIDTH_OPTIONS: { value: BubbleWidth; label: string }[] = [
  { value: "narrow", label: "ضيق" },
  { value: "medium", label: "وسط" },
  { value: "wide", label: "عريض" },
];

const TAIL_OPTIONS: { value: BubbleTailDirection; label: string }[] = [
  { value: "right", label: "يمين" },
  { value: "left", label: "يسار" },
  { value: "bottom", label: "أسفل" },
  { value: "none", label: "بدون ذيل" },
];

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
  afterPanel,
}: {
  project: Project;
  scene: Scene;
  image: SceneImage;
  aspectClassName?: string;
  autoFill?: boolean;
  onAutoFillDone?: () => void;
  afterPanel?: React.ReactNode;
}) {
  const { db, actions } = useStudio();
  const { settings } = useAppSettings();
  // Read once, lazily: this panel only renders on the client and is keyed by
  // image id, so the saved bubbles belong to this exact panel.
  const [bubbles, setBubbles] = useState<MangaBubble[]>(() => loadBubbles(image.id));
  const [selectedId, setSelectedId] = useState<string | null>(null);
  const [draggingId, setDraggingId] = useState<string | null>(null);
  const [bubblesVisibleOverride, setBubblesVisibleOverride] = useState<boolean | null>(null);
  const [aiBusy, setAiBusy] = useState(false);
  const [pngBusy, setPngBusy] = useState(false);
  const [notice, setNotice] = useState<string | null>(null);
  const autoFillFiredRef = useRef(false);
  const panelRef = useRef<HTMLDivElement | null>(null);
  const panelBoxRef = useRef<DOMRect | null>(null);
  const dragRef = useRef<{
    id: string;
    pointerId: number;
    startX: number;
    startY: number;
    moved: boolean;
  } | null>(null);

  const showBubbles = bubblesVisibleOverride ?? settings.mangaAutoBubbles;

  useEffect(() => {
    saveBubbles(image.id, bubbles);
  }, [bubbles, image.id]);

  // Lock page scroll ONLY while actively dragging a selected bubble so mobile
  // touch scrolling never fights finger positioning.
  useEffect(() => {
    if (!draggingId) return;
    const prevHtmlOverflow = document.documentElement.style.overflow;
    const prevBodyOverflow = document.body.style.overflow;
    document.documentElement.style.overflow = "hidden";
    document.body.style.overflow = "hidden";

    const preventTouchMove = (event: TouchEvent) => {
      event.preventDefault();
    };
    const clearDrag = () => {
      dragRef.current = null;
      panelBoxRef.current = null;
      setDraggingId(null);
    };

    window.addEventListener("touchmove", preventTouchMove, { passive: false });
    window.addEventListener("pointerup", clearDrag);
    window.addEventListener("pointercancel", clearDrag);
    window.addEventListener("blur", clearDrag);

    return () => {
      document.documentElement.style.overflow = prevHtmlOverflow;
      document.body.style.overflow = prevBodyOverflow;
      window.removeEventListener("touchmove", preventTouchMove);
      window.removeEventListener("pointerup", clearDrag);
      window.removeEventListener("pointercancel", clearDrag);
      window.removeEventListener("blur", clearDrag);
    };
  }, [draggingId]);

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
    setBubblesVisibleOverride(true);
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
    panelBoxRef.current = panelRef.current?.getBoundingClientRect() ?? null;
    dragRef.current = {
      id,
      pointerId: event.pointerId,
      startX: event.clientX,
      startY: event.clientY,
      moved: false,
    };
    try {
      event.currentTarget.setPointerCapture(event.pointerId);
    } catch {
      // Ignore synthetic or unsupported capture failures.
    }
    event.preventDefault();
  }

  function moveDrag(event: ReactPointerEvent<HTMLButtonElement>) {
    const drag = dragRef.current;
    const box = panelBoxRef.current ?? panelRef.current?.getBoundingClientRect();
    if (!drag || drag.pointerId !== event.pointerId || !box || box.width === 0) return;

    if (!drag.moved) {
      if (Math.hypot(event.clientX - drag.startX, event.clientY - drag.startY) < 3) {
        return;
      }
      drag.moved = true;
      setDraggingId(drag.id);
    }

    const draggedBubble = bubbles.find((b) => b.id === drag.id);
    const pxWidth = Math.min(
      bubblePixelWidth(draggedBubble?.width),
      Math.max(100, box.width - 16),
    );
    const halfWidthPct = Math.min(44, ((pxWidth / 2 + 8) / box.width) * 100);
    const minX = Math.max(8, halfWidthPct);
    const maxX = Math.min(92, 100 - halfWidthPct);
    const rawX = ((event.clientX - box.left) / box.width) * 100;
    const rawY = ((event.clientY - box.top) / box.height) * 100;

    update(drag.id, {
      x: Math.max(minX, Math.min(maxX, rawX)),
      y: Math.max(10, Math.min(88, rawY)),
    });
  }

  function endDrag(event: ReactPointerEvent<HTMLButtonElement>) {
    if (dragRef.current?.pointerId !== event.pointerId) return;
    dragRef.current = null;
    panelBoxRef.current = null;
    setDraggingId(null);
    try {
      if (event.currentTarget.hasPointerCapture(event.pointerId)) {
        event.currentTarget.releasePointerCapture(event.pointerId);
      }
    } catch {
      // Ignore release failures.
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
      setBubblesVisibleOverride(true);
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
        bubbles: showBubbles ? bubbles : [],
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
      <div
        ref={panelRef}
        className={cn(
          "relative overflow-hidden select-none",
          draggingId && "touch-none",
          aspectClassName,
        )}
      >
        <ScenePoster
          scene={scene}
          projectTitle={project.title}
          image={image}
          aspectClassName="h-full w-full"
          className="shadow-none"
        />

        {showBubbles ? (
          <div className="absolute inset-0 overflow-hidden">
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
                    width: `${bubblePixelWidth(bubble.width)}px`,
                    maxWidth: "calc(100% - 16px)",
                    boxSizing: "border-box",
                    transform: "translate(-50%, -50%)",
                    touchAction: "none",
                    borderColor: BUBBLE_INK,
                    backgroundColor: isSpeech ? BUBBLE_PAPER : CAPTION_PAPER,
                    borderRadius: isSpeech ? BUBBLE_RADIUS : "4px",
                    boxShadow: isSelected ? `0 0 0 2px ${BUBBLE_INK}` : "none",
                  }}
                  className={cn(
                    "absolute shrink-0 cursor-grab touch-none border-2 text-center active:cursor-grabbing",
                    isSpeech ? "px-4 py-2" : "px-3 py-1.5",
                  )}
                >
                  {isSpeech && bubble.speaker ? (
                    <span
                      className={cn(
                        "mb-0.5 block break-words font-black leading-tight",
                        bubbleSpeakerClass(bubble.fontSize),
                      )}
                      style={{ color: BUBBLE_INK }}
                    >
                      {bubble.speaker}
                    </span>
                  ) : null}
                  <span
                    dir="auto"
                    className={cn(
                      "bidi block break-words font-medium leading-snug",
                      bubbleTextClass(bubble.fontSize),
                    )}
                    style={{ color: BUBBLE_INK }}
                  >
                    {bubble.text || t("image.bubbleTextPlaceholder")}
                  </span>
                  {isSpeech ? <BubbleTailSvg tail={bubble.tail} /> : null}
                </button>
              );
            })}
          </div>
        ) : null}
      </div>

      {afterPanel}

      <div className="space-y-2">
        {/* Row 1: 2 equal-height primary/outline actions */}
        <div className="grid grid-cols-2 gap-2">
          <Button
            variant="primary"
            onClick={fillWithAi}
            disabled={aiBusy}
            className="h-9 w-full px-2 text-[11.5px] whitespace-nowrap sm:px-3 sm:text-[12.5px]"
          >
            {aiBusy ? (
              <>
                <Loader2 className="h-3.5 w-3.5 shrink-0 animate-spin" />
                <span className="truncate">{t("image.aiBubblesBusy")}</span>
              </>
            ) : (
              <>
                <Sparkles className="h-3.5 w-3.5 shrink-0" />
                <span className="truncate">املأ الفقاعات بالـ AI</span>
              </>
            )}
          </Button>
          <Button
            variant="outline"
            onClick={savePng}
            disabled={pngBusy || !image.url}
            className="h-9 w-full px-2 text-[11.5px] whitespace-nowrap sm:px-3 sm:text-[12.5px]"
          >
            {pngBusy ? (
              <>
                <Loader2 className="h-3.5 w-3.5 shrink-0 animate-spin" />
                <span className="truncate">{t("image.savePngBusy")}</span>
              </>
            ) : (
              <>
                <ImageDown className="h-3.5 w-3.5 shrink-0" />
                <span className="truncate">حفظ كصورة PNG</span>
              </>
            )}
          </Button>
        </div>

        {/* Row 2: 3 compact pill buttons */}
        <div className="flex flex-wrap items-center justify-center gap-1.5">
          <button
            type="button"
            onClick={() => add("bubble")}
            className="inline-flex h-8 items-center gap-1 rounded-full border border-ink/20 bg-surface px-2.5 text-[11px] font-bold text-ink-soft transition-colors hover:border-ink/40 hover:text-ink sm:px-3 sm:text-[11.5px] [html[data-style='comic']_&]:rounded-[6px] [html[data-style='comic']_&]:border-ink"
          >
            <MessageSquarePlus className="h-3.5 w-3.5 shrink-0" />
            <span>+ فقاعة</span>
          </button>
          <button
            type="button"
            onClick={() => add("caption")}
            className="inline-flex h-8 items-center gap-1 rounded-full border border-ink/20 bg-surface px-2.5 text-[11px] font-bold text-ink-soft transition-colors hover:border-ink/40 hover:text-ink sm:px-3 sm:text-[11.5px] [html[data-style='comic']_&]:rounded-[6px] [html[data-style='comic']_&]:border-ink"
          >
            <StickyNote className="h-3.5 w-3.5 shrink-0" />
            <span>+ تعليق</span>
          </button>
          <button
            type="button"
            onClick={() => setBubblesVisibleOverride(!showBubbles)}
            aria-pressed={showBubbles}
            className="inline-flex h-8 items-center gap-1 rounded-full border border-ink/20 bg-surface px-2.5 text-[11px] font-bold text-ink-soft transition-colors hover:border-ink/40 hover:text-ink sm:px-3 sm:text-[11.5px] [html[data-style='comic']_&]:rounded-[6px] [html[data-style='comic']_&]:border-ink"
          >
            {showBubbles ? (
              <EyeOff className="h-3.5 w-3.5 shrink-0" />
            ) : (
              <Eye className="h-3.5 w-3.5 shrink-0" />
            )}
            <span>{showBubbles ? "إخفاء الفقاعات" : "إظهار الفقاعات"}</span>
          </button>
        </div>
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
        <div className="animate-fade-up manga-panel-soft space-y-3 p-3">
          <div className="flex items-center justify-between gap-2">
            <h4 className="font-manga text-[14px] leading-tight">
              {selected.kind === "caption" ? t("image.addCaption") : t("image.addBubble")}
            </h4>
            <div className="flex items-center gap-1.5">
              <button
                type="button"
                onClick={() => remove(selected.id)}
                className="inline-flex h-7 items-center gap-1 rounded-full border border-danger/35 bg-surface px-2.5 text-[11px] font-bold text-danger hover:bg-paper-2 [html[data-style='comic']_&]:rounded-[6px] [html[data-style='comic']_&]:border-2 [html[data-style='comic']_&]:border-ink"
              >
                <Trash2 className="h-3.5 w-3.5" />
                {t("image.bubbleDelete")}
              </button>
              <button
                type="button"
                onClick={() => setSelectedId(null)}
                aria-label="إغلاق محرر الفقاعة"
                className="inline-flex h-7 w-7 items-center justify-center rounded-full border border-ink/20 bg-surface text-muted hover:text-ink [html[data-style='comic']_&]:rounded-[6px] [html[data-style='comic']_&]:border-ink"
              >
                <X className="h-3.5 w-3.5" />
              </button>
            </div>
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

          {/* Compact quick controls for font size, width, and tail direction */}
          <div className="grid gap-2.5 pt-0.5 sm:grid-cols-2">
            <div>
              <p className="mb-1 text-[10.5px] font-bold text-muted">حجم الخط</p>
              <div className="pill-group">
                {FONT_SIZE_OPTIONS.map((opt) => (
                  <button
                    key={opt.value}
                    type="button"
                    aria-pressed={(selected.fontSize ?? "md") === opt.value}
                    onClick={() => update(selected.id, { fontSize: opt.value })}
                    className="pill-item !py-1 !text-[11px]"
                  >
                    {opt.label}
                  </button>
                ))}
              </div>
            </div>

            <div>
              <p className="mb-1 text-[10.5px] font-bold text-muted">العرض</p>
              <div className="pill-group">
                {WIDTH_OPTIONS.map((opt) => (
                  <button
                    key={opt.value}
                    type="button"
                    aria-pressed={(selected.width ?? "medium") === opt.value}
                    onClick={() => update(selected.id, { width: opt.value })}
                    className="pill-item !py-1 !text-[11px]"
                  >
                    {opt.label}
                  </button>
                ))}
              </div>
            </div>

            {selected.kind === "bubble" ? (
              <div className="sm:col-span-2">
                <p className="mb-1 text-[10.5px] font-bold text-muted">اتجاه الذيل</p>
                <div className="pill-group">
                  {TAIL_OPTIONS.map((opt) => (
                    <button
                      key={opt.value}
                      type="button"
                      aria-pressed={(selected.tail ?? "right") === opt.value}
                      onClick={() => update(selected.id, { tail: opt.value })}
                      className="pill-item !px-1.5 !py-1 !text-[11px]"
                    >
                      {opt.label}
                    </button>
                  ))}
                </div>
              </div>
            ) : null}
          </div>

          <p className="flex items-center gap-1.5 text-[11px] font-bold text-muted">
            <Move className="h-3.5 w-3.5" />
            {t("image.bubbleDragHint")}
          </p>
        </div>
      ) : null}
    </div>
  );
}
