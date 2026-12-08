"use client";

import { ImageOff, Sparkles } from "lucide-react";
import type { Scene, SceneImage } from "@/lib/data";
import { t } from "@/lib/i18n";
import { cn } from "@/lib/utils";

/**
 * Phase 1 renders the "generated image" as a deterministic typographic poster
 * built from the project's style lock; Phase 2 swaps this for the stored image
 * URL without changing the panel around it.
 */
export function ScenePoster({
  scene,
  projectTitle,
  image,
  className,
}: {
  scene: Scene;
  projectTitle: string;
  image: SceneImage;
  className?: string;
}) {
  const [a, b, c] = image.style_lock_snapshot.palette;

  if (image.is_fallback) {
    return (
      <div
        className={cn(
          "relative flex aspect-[16/9] flex-col justify-between overflow-hidden rounded-2xl border border-dashed border-line-strong bg-surface-2 p-5",
          className,
        )}
      >
        <div className="flex items-center justify-between">
          <span className="text-[11px] text-muted">{t("image.shotCardBadge")}</span>
          <ImageOff className="h-4 w-4 text-muted" />
        </div>
        <div>
          <p className="text-[11px] uppercase tracking-widest text-muted/70">
            SCENE {scene.order_index + 1}
          </p>
          <h3 dir="auto" className="bidi mt-1 text-lg font-medium">
            {scene.title || t("script.untitled")}
          </h3>
          <p dir="auto" className="bidi mt-1 line-clamp-2 text-[12px] leading-relaxed text-muted">
            {scene.beat}
          </p>
        </div>
        <p className="text-[10.5px] text-muted/70">{t("image.fallbackBody")}</p>
      </div>
    );
  }

  return (
    <div
      className={cn(
        "relative aspect-[16/9] overflow-hidden rounded-2xl border border-line",
        className,
      )}
      style={{
        background: `radial-gradient(120% 100% at 20% 0%, ${b ?? "#e2574c"}55, transparent 55%), linear-gradient(140deg, ${a ?? "#0b1220"} 0%, ${
          c ?? "#f0c27b"
        }22 100%)`,
      }}
      role="img"
      aria-label={t("image.alt", { title: scene.title })}
    >
      <div
        aria-hidden
        className="absolute inset-0 opacity-[0.18] mix-blend-overlay"
        style={{
          backgroundImage:
            "repeating-linear-gradient(0deg, rgba(255,255,255,0.09) 0 1px, transparent 1px 3px)",
        }}
      />
      <div
        aria-hidden
        className="absolute -end-16 -top-16 h-56 w-56 rounded-full blur-3xl"
        style={{ background: b ?? "#e2574c", opacity: 0.35 }}
      />

      <div className="absolute inset-0 flex flex-col justify-between p-5">
        <div className="flex items-center justify-between text-[10.5px] text-white/60">
          <span className="brand-latin tracking-[0.18em]">ORIGIN</span>
          <span className="flex items-center gap-1">
            <Sparkles className="h-3 w-3" />
            {image.provider}
          </span>
        </div>

        <div>
          <p className="text-[10px] uppercase tracking-[0.28em] text-white/55">
            {projectTitle}
          </p>
          <h3 dir="auto" className="bidi mt-1.5 max-w-lg text-xl font-medium leading-snug text-white">
            {scene.title || t("script.untitled")}
          </h3>
          <p dir="auto" className="bidi mt-1.5 max-w-md text-[12px] leading-relaxed text-white/65">
            {scene.beat}
          </p>
        </div>
      </div>
    </div>
  );
}
