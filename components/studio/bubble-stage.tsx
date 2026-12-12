"use client";

import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import {
  ImageDown,
  Loader2,
  MessageSquarePlus,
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
  newBubble,
  loadBubbles,
  saveBubbles,
  POSITION_PRESETS,
  type MangaBubble,
} from "@/lib/manga/bubbles";
import { projectCharacters, useStudio, type Project, type Scene, type SceneImage } from "@/lib/data";
import { t } from "@/lib/i18n";
import { cn } from "@/lib/utils";

/**
 * The writer's layer over a generated manga panel.
 *
 * The image model is told to leave blank balloons; this layer puts the real
 * Arabic inside them. Bubbles are annotation, saved per image on this device,
 * so adding one never touches the scene row or the quota.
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

      const next = result.lines.map((line, index) => ({
        ...newBubble(line.kind, index),
        text: line.text,
        speaker: line.speaker,
      }));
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
      <div className={cn("relative", aspectClassName)}>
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
            // The top row hangs down from its preset and the bottom row grows
            // up, so a long Arabic line never spills outside the panel.
            const anchor =
              bubble.y <= 30 ? "top" : bubble.y >= 70 ? "bottom" : "middle";
            const position =
              anchor === "top"
                ? { left: `${bubble.x}%`, top: `${bubble.y}%`, transform: "translate(-50%, 0)" }
                : anchor === "bottom"
                  ? { left: `${bubble.x}%`, bottom: `${100 - bubble.y}%`, transform: "translate(-50%, 0)" }
                  : { left: `${bubble.x}%`, top: `${bubble.y}%`, transform: "translate(-50%, -50%)" };
            return (
              <button
                key={bubble.id}
                type="button"
                onClick={() => setSelectedId(bubble.id)}
                aria-label={bubble.text || t("image.bubbleText")}
                aria-pressed={isSelected}
                style={position}
                className={cn(
                  "absolute max-w-[42%] min-w-[64px] border-2 border-ink text-center shadow-[2px_2px_0_rgba(20,20,24,0.35)]",
                  bubble.kind === "caption"
                    ? "rounded-none bg-white/95 px-2 py-1"
                    : "rounded-[44%] bg-white px-3 py-2",
                  isSelected && "outline-2 outline-offset-2 outline-gold",
                )}
              >
                {bubble.kind === "bubble" && bubble.speaker ? (
                  <span className="block break-words text-[8.5px] font-bold leading-tight text-gold">
                    {bubble.speaker}
                  </span>
                ) : null}
                <span
                  dir="auto"
                  className="bidi block break-words text-[10.5px] leading-snug text-ink sm:text-[12px]"
                >
                  {bubble.text || t("image.bubbleTextPlaceholder")}
                </span>
                {bubble.kind === "bubble" ? (
                  <span
                    aria-hidden
                    className="absolute left-1/2 top-full h-3 w-3 -translate-x-1/2 -translate-y-1.5 rotate-45 border-b-2 border-r-2 border-ink bg-white"
                  />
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

          <div>
            <p className="mb-1 text-[11px] font-bold text-muted">
              {t("image.bubblePosition")}
            </p>
            <div className="grid w-[104px] grid-cols-3 gap-1">
              {POSITION_PRESETS.map((preset, index) => {
                const active = selected.x === preset.x && selected.y === preset.y;
                const row = [t("image.pos.top"), t("image.pos.middle"), t("image.pos.bottom")][
                  Math.floor(index / 3)
                ];
                // x grows to the right in CSS, so column 0 is the left side.
                const column = [t("image.pos.left"), t("image.pos.center"), t("image.pos.right")][
                  index % 3
                ];
                return (
                  <button
                    key={`${preset.x}-${preset.y}`}
                    type="button"
                    aria-label={`${row} ${column}`}
                    aria-pressed={active}
                    onClick={() => update(selected.id, preset)}
                    className={cn(
                      "h-6 border-2 border-ink transition-colors",
                      active ? "bg-ink" : "bg-surface hover:bg-paper-2",
                    )}
                  />
                );
              })}
            </div>
          </div>
        </div>
      ) : (
        <p className="text-[11.5px] leading-relaxed text-muted">
          {bubbles.length === 0 ? t("image.bubblesEmpty") : t("image.bubblesSelectHint")}
        </p>
      )}
    </div>
  );
}
