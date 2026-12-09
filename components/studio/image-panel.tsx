"use client";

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
import { t } from "@/lib/i18n";
import { usesSupabase } from "@/lib/supabase/config";
import {
  activeSceneImage,
  projectCharacters,
  quotaFor,
  sceneImages,
  useStudio,
  type Project,
  type Scene,
} from "@/lib/data";

export function ImagePanel({
  project,
  scene,
}: {
  project: Project;
  scene: Scene;
}) {
  const { db, actions } = useStudio();
  const [busy, setBusy] = useState(false);
  const [notice, setNotice] = useState<string | null>(null);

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
    <div className="grid gap-6 lg:grid-cols-[1.4fr_1fr]">
      <div className="space-y-3">
        {active ? (
          <ScenePoster scene={scene} projectTitle={project.title} image={active} />
        ) : (
          <div className="flex aspect-[16/9] flex-col items-center justify-center gap-2 rounded-2xl border border-dashed border-line-strong bg-surface/50 px-6 text-center">
            <ImagePlus className="h-6 w-6 text-muted" />
            <p className="text-[13px] text-muted">{t("image.empty")}</p>
          </div>
        )}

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
          <p className="rounded-xl border border-line bg-surface-2 px-3 py-2 text-[12px] leading-relaxed text-muted">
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
                  className="flex items-center gap-2 rounded-lg border border-line bg-surface-2 px-2.5 py-1.5 text-[11px] text-muted"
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

      <aside className="space-y-4">
        <div className="rounded-2xl border border-line bg-surface p-4">
          <h3 className="text-[13px] font-medium">{t("image.styleLock")}</h3>
          <div className="mt-3 flex gap-1.5">
            {project.style_lock.palette.map((color) => (
              <span
                key={color}
                title={color}
                className="h-7 flex-1 rounded-md border border-white/10"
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

        <div className="rounded-2xl border border-line bg-surface p-4">
          <div className="flex items-center justify-between">
            <h3 className="text-[13px] font-medium">{t("image.prompt")}</h3>
            <Badge tone="muted">{t("image.serverBadge")}</Badge>
          </div>
          <pre
            dir="auto"
            className="bidi scroll-slim mt-2 max-h-56 overflow-auto whitespace-pre-wrap break-words rounded-lg bg-surface-2 p-3 font-sans text-[11.5px] leading-relaxed text-muted"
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
