"use client";

import dynamic from "next/dynamic";
import { useCallback, useEffect, useRef, useState } from "react";
import { BookOpen, Check, ChevronDown, Copy, ImagePlus, Loader2 } from "lucide-react";
import { Button } from "@/components/ui/button";
import { ScenePoster } from "@/components/studio/scene-poster";
import { composeImagePrompt } from "@/lib/ai/mockClient";
import {
  newRequestId,
  noticeForError,
  requestSceneImage,
  type ImageAspectRatio,
} from "@/lib/ai/client";
import { DEFAULT_ASPECT_RATIO } from "@/lib/ai/image/aspect";
import { bubblesFromBrief, saveBubbles } from "@/lib/manga/bubbles";
import { useAppSettings } from "@/lib/settings";
import { t } from "@/lib/i18n";
import { usesSupabase } from "@/lib/supabase/config";
import { cn } from "@/lib/utils";
import {
  activeSceneImage,
  projectCharacters,
  quotaFor,
  sceneImages,
  sceneWordCount,
  useStudio,
  type Project,
  type Scene,
  type SceneImage,
} from "@/lib/data";

type PendingPanel =
  | {
      kind: "server";
      image: SceneImage;
    }
  | {
      kind: "local";
      preview: SceneImage;
      input: {
        sceneId: string;
        prompt: string;
        provider: string;
        isFallback: boolean;
        styleLock: Project["style_lock"];
      };
    };

const ASPECT_OPTIONS: {
  value: ImageAspectRatio;
  label: string;
  frameClass: string;
  iconClass: string;
}[] = [
  {
    value: "16:9",
    label: "سينمائي",
    frameClass: "aspect-video w-full max-h-[70vh] mx-auto",
    iconClass: "h-2.5 w-4",
  },
  {
    value: "4:3",
    label: "كوميكس",
    frameClass: "aspect-[4/3] w-full max-w-[calc(70vh*4/3)] max-h-[70vh] mx-auto",
    iconClass: "h-3 w-3.5",
  },
  {
    value: "1:1",
    label: "مربع",
    frameClass: "aspect-square w-full max-w-[70vh] max-h-[70vh] mx-auto",
    iconClass: "h-3 w-3",
  },
  {
    value: "3:4",
    label: "بورتريه",
    frameClass: "aspect-[3/4] w-full max-w-[calc(70vh*3/4)] max-h-[70vh] mx-auto",
    iconClass: "h-3.5 w-2.5",
  },
  {
    value: "9:16",
    label: "طولي",
    frameClass: "aspect-[9/16] w-full max-w-[calc(70vh*9/16)] max-h-[70vh] mx-auto",
    iconClass: "h-4 w-2",
  },
];

/* The balloon layer, its AI fill and the canvas exporter load only when a
   generated panel exists. */
const BubbleStage = dynamic(
  () => import("@/components/studio/bubble-stage").then((mod) => mod.BubbleStage),
  {
    ssr: false,
    loading: () => (
      <div className="screentone-soft aspect-video w-full max-h-[70vh] mx-auto animate-pulse-soft border-2 border-ink bg-paper" />
    ),
  },
);

export function ImagePanel({
  project,
  scene,
}: {
  project: Project;
  scene: Scene;
}) {
  const { db, actions } = useStudio();
  const { settings } = useAppSettings();
  const [busy, setBusy] = useState(false);
  const [notice, setNotice] = useState<string | null>(null);
  const [aspectRatio, setAspectRatio] = useState<ImageAspectRatio>(DEFAULT_ASPECT_RATIO);
  const [autoFillOverride, setAutoFillOverride] = useState<boolean | null>(null);
  const autoFillBubbles = autoFillOverride ?? settings.mangaAutoBubbles;
  const [autoFillImageId, setAutoFillImageId] = useState<string | null>(null);
  const [pending, setPending] = useState<PendingPanel | null>(null);
  const [styleOpen, setStyleOpen] = useState(false);
  const [copiedPrompt, setCopiedPrompt] = useState(false);
  const copyTimerRef = useRef<number | null>(null);

  useEffect(() => {
    return () => {
      if (copyTimerRef.current !== null) {
        window.clearTimeout(copyTimerRef.current);
      }
    };
  }, []);

  const clearAutoFillId = useCallback(() => {
    setAutoFillImageId(null);
  }, []);

  const aspectConfig =
    ASPECT_OPTIONS.find((item) => item.value === aspectRatio) ?? ASPECT_OPTIONS[0];

  const characters = projectCharacters(db, project.id);
  const active = activeSceneImage(db, scene.id);
  const displayed = pending
    ? pending.kind === "server"
      ? pending.image
      : pending.preview
    : active;
  const history = sceneImages(db, scene.id).filter((image) => !image.is_active);
  const quota = quotaFor(db, "image");
  const prompt = composeImagePrompt(scene, project, characters);
  const words = sceneWordCount(scene);

  async function copyPrompt() {
    try {
      await navigator.clipboard.writeText(prompt);
      setCopiedPrompt(true);
      if (copyTimerRef.current !== null) {
        window.clearTimeout(copyTimerRef.current);
      }
      copyTimerRef.current = window.setTimeout(() => {
        setCopiedPrompt(false);
      }, 2000);
    } catch {
      // Ignore clipboard failures in restricted environments.
    }
  }

  function cleanupPending(current: PendingPanel | null) {
    if (!current || current.kind !== "server") return;
    saveBubbles(current.image.id, []);
    actions.discardPendingServerImage(
      current.image.id,
      current.image.storage_path,
      active?.id ?? null,
    );
  }

  function savePending() {
    if (!pending) return;
    if (pending.kind === "server") {
      actions.applyServerImage(pending.image);
    } else {
      actions.addSceneImage(pending.input);
    }
    setPending(null);
    setNotice("تم حفظ اللوحة في المشهد.");
  }

  function discardPending() {
    if (!pending) return;
    cleanupPending(pending);
    setPending(null);
    setAutoFillImageId(null);
    setNotice("تم تجاهل المعاينة والعودة للوحة المحفوظة.");
  }

  async function generate() {
    if (busy) return;
    setNotice(null);
    if (!usesSupabase && quota.remaining <= 0) {
      setNotice(t("image.noQuota"));
      return;
    }
    // Supabase mode: the server charges the image quota, so a provider failure
    // can be refunded without the browser ever seeing a counter it did not own.
    if (!usesSupabase && !(await actions.consumeQuota("image"))) {
      setNotice(t("image.noQuota"));
      return;
    }

    if (pending) {
      cleanupPending(pending);
      setPending(null);
    }

    setBusy(true);
    try {
      const result = await requestSceneImage({
        projectId: project.id,
        sceneId: scene.id,
        requestId: newRequestId(),
        aspectRatio,
        // An existing panel is redrawn: reuse its prompt and seed, vary camera.
        redraw: Boolean(active),
        mock: { project, scene, characters },
      });

      if (result.quota?.used != null) actions.applyQuota("image", result.quota.used);

      if (result.fallback) {
        actions.addSceneImage({
          sceneId: scene.id,
          prompt: result.prompt,
          provider: "fallback-shot-card",
          isFallback: true,
          styleLock: project.style_lock,
        });
        setNotice(t("image.failed"));
      } else if (result.image) {
        // The director sent the scene's lines with the panel. Hold the panel in
        // pending preview until the writer chooses "حفظ في المشهد" or "تجاهل".
        const briefFilled = settings.mangaAutoBubbles && result.bubbles.length > 0;
        if (briefFilled) {
          saveBubbles(result.image.id, bubblesFromBrief(result.bubbles));
        }
        setPending({ kind: "server", image: result.image });
        // One auto-fill only: when the brief already filled the bubbles, do not
        // also let BubbleStage call /api/ai/text for the same panel.
        if (autoFillBubbles && !briefFilled) {
          setAutoFillImageId(result.image.id);
        }
      } else {
        // Mock mode keeps its small delay so the loading state is visible.
        await new Promise((resolve) => setTimeout(resolve, 850));
        const fallback = db.simulateFailure;
        if (fallback) {
          actions.addSceneImage({
            sceneId: scene.id,
            prompt: result.prompt,
            provider: "fallback-shot-card",
            isFallback: true,
            styleLock: project.style_lock,
          });
          setNotice(t("image.failed"));
        } else {
          const input = {
            sceneId: scene.id,
            prompt: result.prompt,
            provider: result.provider,
            isFallback: false,
            styleLock: project.style_lock,
          };
          setPending({
            kind: "local",
            input,
            preview: {
              id: `preview-${Date.now()}`,
              project_id: scene.project_id,
              scene_id: scene.id,
              prompt: result.prompt,
              provider: result.provider,
              storage_path: null,
              url: null,
              style_lock_snapshot: project.style_lock,
              is_active: false,
              is_fallback: false,
              created_at: new Date().toISOString(),
            },
          });
        }
      }
    } catch (error) {
      setNotice(
        noticeForError(error) === "quota" ? t("image.noQuota") : t("image.failed"),
      );
    } finally {
      setBusy(false);
    }
  }

  return (
    <div className="mx-auto w-full min-w-0 max-w-2xl space-y-3 overflow-x-hidden pb-4" dir="rtl">
      {/* 1. Manga Panel Card */}
      <div className="manga-panel space-y-2.5 p-3">
        <div className="flex items-center gap-2 text-ink">
          <BookOpen className="h-4 w-4 shrink-0 text-muted" />
          <span className="text-[13px] font-bold">
            {t("script.scene", { n: scene.order_index + 1 })}
          </span>
          <span className="text-muted/60" aria-hidden>
            ·
          </span>
          <span className="text-[12.5px] font-medium text-muted tabular-nums">
            {t("script.wordCount", { count: words })}
          </span>
        </div>

        {displayed ? (
          displayed.url && !displayed.is_fallback ? (
            <BubbleStage
              key={displayed.id}
              project={project}
              scene={scene}
              image={displayed}
              aspectClassName={aspectConfig.frameClass}
              autoFill={autoFillImageId === displayed.id}
              onAutoFillDone={clearAutoFillId}
            />
          ) : (
            <ScenePoster
              scene={scene}
              projectTitle={project.title}
              image={displayed}
              aspectClassName={aspectConfig.frameClass}
              className="shadow-none"
            />
          )
        ) : (
          <div
            className={cn(
              "screentone-soft flex flex-col items-center justify-center gap-2 border-2 border-dashed border-ink bg-paper px-5 text-center",
              aspectConfig.frameClass,
            )}
          >
            <ImagePlus className="h-6 w-6 text-ink" />
            <p className="text-[12.5px] text-muted">{t("image.empty")}</p>
          </div>
        )}
      </div>

      {/* 2. Pending Preview Save / Discard Bar */}
      {pending ? (
        <div className="animate-fade-up manga-panel-soft flex flex-wrap items-center justify-between gap-2 border-accent/40 bg-surface px-3.5 py-2.5">
          <span className="text-[12.5px] font-bold text-ink">
            معاينة اللوحة الجديدة
          </span>
          <div className="flex items-center gap-2">
            <Button
              variant="primary"
              onClick={savePending}
              className="h-8.5 px-3 text-[12px] whitespace-nowrap"
            >
              حفظ في المشهد ✓
            </Button>
            <Button
              variant="outline"
              onClick={discardPending}
              className="h-8.5 px-3 text-[12px] whitespace-nowrap"
            >
              تجاهل ✕
            </Button>
          </div>
        </div>
      ) : null}

      {notice ? (
        <p
          dir="auto"
          role="status"
          className="bidi border-2 border-accent/50 bg-accent/10 px-3 py-2 text-[12px] font-bold leading-relaxed text-ink shadow-[2px_2px_0_var(--ink)]"
        >
          {notice}
        </p>
      ) : null}

      {/* 3. Aspect Ratio & Generate Card */}
      <div className="manga-panel-soft space-y-3.5 p-3.5">
        <div className="space-y-2">
          <span className="block text-[13px] font-bold text-ink">
            أبعاد اللوحة
          </span>
          <div
            role="radiogroup"
            aria-label="أبعاد اللوحة"
            dir="ltr"
            className="grid grid-cols-5 divide-x divide-ink/10 overflow-hidden rounded-xl border border-ink/15 bg-paper-2 [html[data-style='comic']_&]:rounded-[6px] [html[data-style='comic']_&]:border-2 [html[data-style='comic']_&]:border-ink"
          >
            {ASPECT_OPTIONS.map((option) => {
              const activeOption = aspectRatio === option.value;
              return (
                <button
                  key={option.value}
                  type="button"
                  role="radio"
                  aria-checked={activeOption}
                  aria-label={`${option.value} ${option.label}`}
                  onClick={() => setAspectRatio(option.value)}
                  className={cn(
                    "brand-latin py-2 text-center text-[12px] font-bold transition-colors",
                    activeOption
                      ? "bg-accent text-accent-fg"
                      : "text-ink-soft hover:bg-surface-3 hover:text-ink",
                  )}
                >
                  {option.value}
                </button>
              );
            })}
          </div>
        </div>

        <div className="flex items-center justify-between gap-2">
          <span className="text-[13px] font-bold text-ink">
            ملء الفقاعات تلقائياً
          </span>
          <button
            type="button"
            role="switch"
            dir="ltr"
            aria-checked={autoFillBubbles}
            aria-label="ملء الفقاعات تلقائياً"
            onClick={() => setAutoFillOverride(!autoFillBubbles)}
            className={cn(
              "relative inline-flex h-6 w-11 shrink-0 items-center rounded-full border border-ink/20 transition-colors",
              autoFillBubbles ? "bg-accent" : "bg-surface-3",
            )}
          >
            <span
              className={cn(
                "inline-block h-4 w-4 rounded-full bg-accent-fg shadow transition-transform",
                autoFillBubbles ? "translate-x-6" : "translate-x-1",
              )}
            />
          </button>
        </div>

        <Button
          variant="primary"
          onClick={generate}
          disabled={busy || quota.remaining <= 0}
          className="h-11 w-full rounded-xl text-[13.5px] font-bold [html[data-style='comic']_&]:rounded-[6px]"
        >
          {busy ? (
            <>
              <Loader2 className="h-4 w-4 animate-spin" />
              {t("image.generating")}
            </>
          ) : (
            <span>
              {active ? t("image.regenerate") : t("image.generate")} · متبقي {quota.remaining} من {quota.limit}
            </span>
          )}
        </Button>
      </div>

      {/* 4. Unified Collapsible Style Lock Card (with Provider Prompt & Copy) */}
      <div className="manga-panel-soft overflow-hidden">
        <button
          type="button"
          onClick={() => setStyleOpen((open) => !open)}
          aria-expanded={styleOpen}
          className="flex w-full items-center justify-between gap-3 px-3.5 py-3 text-right transition-colors hover:bg-surface-2"
        >
          <span className="text-[13.5px] font-bold text-ink">
            {t("image.styleLock")}
          </span>
          <div className="flex items-center gap-2.5">
            <div className="flex items-center gap-1.5" aria-hidden="true">
              {project.style_lock.palette.slice(0, 4).map((color) => (
                <span
                  key={color}
                  className="h-4 w-4 rounded-full border border-ink/15"
                  style={{ background: color }}
                />
              ))}
            </div>
            <ChevronDown
              className={cn(
                "motion-transform h-4 w-4 shrink-0 text-muted",
                styleOpen && "rotate-180",
              )}
            />
          </div>
        </button>

        <div className="collapsible-grid" data-open={styleOpen ? "true" : "false"}>
          <div className="collapsible-inner">
            <div
              key={styleOpen ? "style-open" : "style-closed"}
              className="animate-origin-enter space-y-3 border-t border-ink/10 px-3.5 pb-3.5 pt-3"
            >
              <div className="space-y-1.5">
                <p dir="auto" className="bidi text-[12px] leading-relaxed text-muted">
                  {project.style_lock.descriptor}
                </p>
                <p dir="auto" className="bidi text-[11.5px] leading-relaxed text-muted/85">
                  <span className="font-bold text-ink-soft">تجنّب: </span>
                  {project.style_lock.negative}
                </p>
              </div>

              <div className="space-y-2 border-t border-ink/10 pt-3">
                <div className="flex items-center justify-between gap-2">
                  <span className="text-[12px] font-bold text-ink">
                    {t("image.prompt")}
                  </span>
                  <button
                    type="button"
                    onClick={copyPrompt}
                    className={cn(
                      "inline-flex h-7 items-center gap-1 rounded-full border px-2.5 text-[11px] font-bold transition-colors [html[data-style='comic']_&]:rounded-[6px]",
                      copiedPrompt
                        ? "border-success/40 bg-surface text-success"
                        : "border-ink/20 bg-surface text-ink hover:border-ink/40 hover:bg-paper-2",
                    )}
                  >
                    {copiedPrompt ? (
                      <>
                        <Check className="h-3.5 w-3.5" />
                        <span>تم النسخ</span>
                      </>
                    ) : (
                      <>
                        <Copy className="h-3.5 w-3.5" />
                        <span>نسخ</span>
                      </>
                    )}
                  </button>
                </div>
                <pre
                  dir="auto"
                  className="bidi scroll-slim max-h-48 overflow-auto whitespace-pre-wrap break-words rounded-xl border border-ink/15 bg-paper-2 p-2.5 font-sans text-[11.5px] leading-relaxed text-muted"
                >
                  {prompt}
                </pre>
              </div>
            </div>
          </div>
        </div>
      </div>

      {history.length > 0 ? (
        <div className="pt-1">
          <p className="mb-2 text-[11px] text-muted">{t("image.oneActive")}</p>
          <div className="flex flex-wrap gap-2">
            {history.map((image) => (
              <div
                key={image.id}
                className="flex items-center gap-2 rounded-lg border border-ink/15 bg-surface px-2.5 py-1 text-[11px] text-muted"
              >
                <span className="h-2 w-2 rounded-full bg-line-strong" />
                {image.provider}
                <span className="text-line-strong">·</span>
                {new Date(image.created_at).toLocaleDateString("ar-EG-u-nu-latn")}
              </div>
            ))}
          </div>
        </div>
      ) : null}
    </div>
  );
}
