"use client";

import dynamic from "next/dynamic";
import { useState } from "react";
import { ImagePlus, Loader2, Sparkles } from "lucide-react";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { ScenePoster } from "@/components/studio/scene-poster";
import { composeImagePrompt } from "@/lib/ai/mockClient";
import {
  newRequestId,
  noticeForError,
  requestSceneImage,
} from "@/lib/ai/client";
import {
  DEFAULT_ASPECT_RATIO,
  SCENE_ASPECT_RATIOS,
  type SceneAspectRatio,
} from "@/lib/ai/image/aspect";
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
} from "@/lib/data";

/* The balloon layer, its AI fill and the canvas exporter load only when a
   generated panel exists. */
const BubbleStage = dynamic(
  () => import("@/components/studio/bubble-stage").then((mod) => mod.BubbleStage),
  {
    ssr: false,
    loading: () => (
      <div className="screentone-soft aspect-[16/9] w-full animate-pulse-soft border-2 border-ink bg-paper" />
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
  const [aspectRatio, setAspectRatio] = useState<SceneAspectRatio>(DEFAULT_ASPECT_RATIO);

  const characters = projectCharacters(db, project.id);
  const active = activeSceneImage(db, scene.id);
  const history = sceneImages(db, scene.id).filter((image) => !image.is_active);
  const quota = quotaFor(db, "image");
  const prompt = composeImagePrompt(scene, project, characters);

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
        // The director sent the scene's lines with the panel. When auto-fill is
        // on, the balloons are already in place before the overlay mounts, so
        // the writer never makes a second request or another click.
        if (settings.mangaAutoBubbles && result.bubbles.length > 0) {
          saveBubbles(result.image.id, bubblesFromBrief(result.bubbles));
        }
        actions.applyServerImage(result.image);
      } else {
        // Mock mode keeps its small delay so the loading state is visible.
        await new Promise((resolve) => setTimeout(resolve, 850));
        const fallback = db.simulateFailure;
        actions.addSceneImage({
          sceneId: scene.id,
          prompt: result.prompt,
          provider: fallback ? "fallback-shot-card" : result.provider,
          isFallback: fallback,
          styleLock: project.style_lock,
        });
        if (fallback) setNotice(t("image.failed"));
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
    <div className="grid min-w-0 gap-5 lg:grid-cols-[1.4fr_1fr]">
      <div className="min-w-0 space-y-3">
        {/* Splash panel: the drawing always sits inside an inked manga frame. */}
        <div className="manga-panel p-2">
          <div className="mb-2 flex items-center justify-between gap-2">
            <span className="shrink-0 whitespace-nowrap bg-ink px-1.5 py-0.5 text-[9.5px] font-bold uppercase tracking-[0.18em] text-paper">
              SPLASH · {String(scene.order_index + 1).padStart(2, "0")}
            </span>
            <span className="truncate text-[10px] font-bold text-muted">
              {t("image.subtitle")}
            </span>
          </div>
          {active ? (
            active.url && !active.is_fallback ? (
              // A real generated panel: same frame, plus the writer's Arabic
              // balloon layer on top of the blank balloons the model drew.
              <BubbleStage key={active.id} project={project} scene={scene} image={active} />
            ) : (
              <ScenePoster
                scene={scene}
                projectTitle={project.title}
                image={active}
                className="shadow-none"
              />
            )
          ) : (
            <div className="screentone-soft flex aspect-[16/9] flex-col items-center justify-center gap-2 border-2 border-dashed border-ink bg-paper px-5 text-center">
              <ImagePlus className="h-6 w-6 text-ink" />
              <p className="text-[12.5px] text-muted">{t("image.empty")}</p>
            </div>
          )}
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

        <div className="flex flex-wrap items-center gap-1.5">
          <span className="text-[11px] text-muted">{t("image.aspect")}</span>
          {SCENE_ASPECT_RATIOS.map((ratio) => {
            const selected = ratio === aspectRatio;
            return (
              <button
                key={ratio}
                type="button"
                onClick={() => setAspectRatio(ratio)}
                disabled={busy}
                aria-pressed={selected}
                className={cn(
                  "h-7 shrink-0 border-2 border-ink px-2 text-[11px] font-bold transition-colors disabled:opacity-60",
                  selected ? "bg-ink text-paper" : "bg-surface text-ink hover:bg-paper-2",
                )}
              >
                {ratio}
              </button>
            );
          })}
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
