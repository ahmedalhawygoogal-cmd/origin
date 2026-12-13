"use client";

import dynamic from "next/dynamic";
import { useCallback, useState } from "react";
import { Check, ImagePlus, Loader2, Sparkles, X } from "lucide-react";
import { Badge } from "@/components/ui/badge";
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
        if (settings.mangaAutoBubbles && result.bubbles.length > 0) {
          saveBubbles(result.image.id, bubblesFromBrief(result.bubbles));
        }
        setPending({ kind: "server", image: result.image });
        if (autoFillBubbles) {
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
    <div className="grid min-w-0 gap-5 lg:grid-cols-[1.4fr_1fr]" dir="rtl">
      <div className="min-w-0 space-y-3">
        {/* Splash panel: the drawing always sits inside an inked manga frame. */}
        <div className="manga-panel p-2">
          <div className="mb-2 flex items-center justify-between gap-2">
            <span className="shrink-0 whitespace-nowrap bg-ink px-1.5 py-0.5 text-[9.5px] font-bold uppercase tracking-[0.18em] text-paper">
              SPLASH · {String(scene.order_index + 1).padStart(2, "0")}
            </span>
            <span className="truncate text-[10px] font-bold text-muted">
              {pending ? "معاينة قبل الحفظ" : t("image.subtitle")}
            </span>
          </div>
          {displayed ? (
            displayed.url && !displayed.is_fallback ? (
              // A real generated panel: same frame, plus the writer's Arabic
              // balloon layer on top of the blank balloons the model drew.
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

        {pending ? (
          <div className="animate-fade-up manga-panel-soft flex flex-wrap items-center justify-between gap-2.5 border-accent/35 p-3">
            <p className="text-[12px] font-bold text-ink">
              معاينة اللوحة الجديدة — احفظها لتظهر في القارئ والطباعة
            </p>
            <div className="flex flex-wrap items-center gap-2">
              <Button variant="primary" onClick={savePending}>
                <Check className="h-4 w-4" />
                حفظ في المشهد
              </Button>
              <Button variant="secondary" onClick={discardPending}>
                <X className="h-4 w-4" />
                تجاهل
              </Button>
            </div>
          </div>
        ) : null}

        {/* Aspect ratio selector + Auto-fill bubbles toggle */}
        <div className="manga-panel-soft space-y-2.5 p-3">
          <div className="flex items-center justify-between gap-2">
            <span className="text-[11.5px] font-bold text-ink">
              أبعاد اللوحة
            </span>
            <span className="brand-latin text-[10.5px] font-bold text-muted">
              {aspectRatio}
            </span>
          </div>

          <div
            role="radiogroup"
            aria-label="أبعاد اللوحة"
            className="tab-strip gap-1.5 pb-0.5 sm:flex-wrap"
          >
            {ASPECT_OPTIONS.map((option) => {
              const activeOption = aspectRatio === option.value;
              return (
                <button
                  key={option.value}
                  type="button"
                  role="radio"
                  aria-checked={activeOption}
                  onClick={() => setAspectRatio(option.value)}
                  className={cn(
                    "inline-flex shrink-0 items-center gap-1.5 rounded-full border px-2.5 py-1.5 text-[11px] font-bold whitespace-nowrap [html[data-style='comic']_&]:rounded-[6px]",
                    activeOption
                      ? "border-accent bg-accent text-accent-fg"
                      : "border-ink/20 bg-paper text-ink-soft hover:border-ink/40 hover:text-ink",
                  )}
                >
                  <span
                    aria-hidden="true"
                    className={cn(
                      "inline-block shrink-0 rounded-[2px] border-[1.5px] border-current",
                      option.iconClass,
                    )}
                  />
                  <span className="brand-latin">{option.value}</span>
                  <span>·</span>
                  <span>{option.label}</span>
                </button>
              );
            })}
          </div>

          <div className="flex items-center justify-between gap-2 border-t border-ink/10 pt-2">
            <span className="text-[12px] font-bold text-ink-soft">
              ملء الفقاعات تلقائياً بعد الرسم
            </span>
            <button
              type="button"
              role="switch"
              dir="ltr"
              aria-checked={autoFillBubbles}
              aria-label="ملء الفقاعات تلقائياً بعد الرسم"
              onClick={() => setAutoFillOverride(!autoFillBubbles)}
              className={cn(
                "relative inline-flex h-6 w-11 shrink-0 items-center rounded-full border border-ink/20",
                autoFillBubbles ? "bg-accent" : "bg-surface-3",
              )}
            >
              <span
                className={cn(
                  "inline-block h-4 w-4 rounded-full bg-white shadow transition-transform",
                  autoFillBubbles ? "translate-x-6" : "translate-x-1",
                )}
              />
            </button>
          </div>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <Button
            variant="primary"
            onClick={generate}
            disabled={busy || quota.remaining <= 0}
          >
            {busy ? (
              <>
                <Loader2 className="h-4 w-4 animate-spin" />
                {t("image.generating")}
              </>
            ) : (
              <>
                <Sparkles className="h-4 w-4" />
                {active ? t("image.regenerate") : t("image.generate")}
              </>
            )}
          </Button>
          <span className="text-[11.5px] text-muted">
            {quota.remaining > 0
              ? t("image.quotaLeft", { n: quota.remaining, limit: quota.limit })
              : t("image.noQuota")}
          </span>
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

        {history.length > 0 ? (
          <div className="pt-1">
            <p className="mb-2 text-[11px] text-muted">{t("image.oneActive")}</p>
            <div className="flex flex-wrap gap-2">
              {history.map((image) => (
                <div
                  key={image.id}
                  className="flex items-center gap-2 border-2 border-ink/25 bg-surface px-2.5 py-1.5 text-[11px] text-muted"
                >
                  <span className="h-2 w-2 bg-line-strong" />
                  {image.provider}
                  <span className="text-line-strong">·</span>
                  {new Date(image.created_at).toLocaleDateString("ar-EG-u-nu-latn")}
                </div>
              ))}
            </div>
          </div>
        ) : null}
      </div>

      <aside className="min-w-0 space-y-4">
        <div className="manga-panel-soft p-4">
          <h3 className="font-manga text-[15px] leading-tight">
            {t("image.styleLock")}
          </h3>
          <div className="mt-3 flex gap-1.5">
            {project.style_lock.palette.map((color) => (
              <span
                key={color}
                title={color}
                className="h-7 flex-1 border-2 border-ink"
                style={{ background: color }}
              />
            ))}
          </div>
          <p dir="auto" className="bidi mt-3 text-[12px] leading-relaxed text-muted">
            {project.style_lock.descriptor}
          </p>
          <p dir="auto" className="bidi mt-2 text-[11px] leading-relaxed text-muted/80">
            <span className="text-fg/60">تجنّب: </span>
            {project.style_lock.negative}
          </p>
        </div>

        <div className="manga-panel-soft p-4">
          <div className="flex items-center justify-between gap-2">
            <h3 className="font-manga text-[15px] leading-tight">
              {t("image.prompt")}
            </h3>
            <Badge tone="info">{t("image.serverBadge")}</Badge>
          </div>
          <pre
            dir="auto"
            className="bidi scroll-slim mt-2 max-h-56 overflow-auto whitespace-pre-wrap break-words border border-ink/20 bg-paper-2 p-3 font-sans text-[11.5px] leading-relaxed text-muted"
          >
            {prompt}
          </pre>
          <p className="mt-2 text-[10.5px] text-muted/70">
            {t(usesSupabase ? "image.serverNote" : "image.mockNote")}
          </p>
        </div>
      </aside>
    </div>
  );
}
