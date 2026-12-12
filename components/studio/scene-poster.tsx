"use client";

import { useState } from "react";
import { ImageOff, Sparkles } from "lucide-react";
import type { Scene, SceneImage } from "@/lib/data";
import { t } from "@/lib/i18n";
import { cn } from "@/lib/utils";

/**
 * The splash panel for a scene: the stored image when the storage layer signed
 * one, otherwise the typographic shot card. A signed URL lives for one hour, so
 * a load error also falls back to the card instead of a broken picture icon.
 */
export function ScenePoster({
  scene,
  projectTitle,
  image,
  aspectClassName = "aspect-[16/9]",
  className,
}: {
  scene: Scene;
  projectTitle: string;
  image: SceneImage;
  aspectClassName?: string;
  className?: string;
}) {
  const [a, b, c] = image.style_lock_snapshot.palette;
  const [broken, setBroken] = useState(false);
  const showImage = Boolean(image.url) && !image.is_fallback && !broken;

  if (showImage) {
    return (
      <div
        className={cn(
          "relative overflow-hidden border-2 border-ink bg-ink shadow-[4px_4px_0_var(--ink)]",
          aspectClassName,
          className,
        )}
      >
        {/* The URL is a short-lived signed link; CORS is not needed to paint it. */}
        {/* eslint-disable-next-line @next/next/no-img-element */}
        <img
          src={image.url ?? ""}
          alt={t("image.alt", { title: scene.title })}
          loading="lazy"
          decoding="async"
          onError={() => setBroken(true)}
          className="h-full w-full object-cover"
        />
        <span className="absolute bottom-1.5 end-1.5 border border-ink/30 bg-paper/85 px-1.5 py-0.5 text-[9px] font-bold uppercase tracking-[0.16em] text-ink">
          {image.provider}
        </span>
      </div>
    );
  }

  if (image.is_fallback) {
    return (
      <div
        className={cn(
          "screentone-soft relative flex flex-col justify-between overflow-hidden border-2 border-dashed border-ink bg-paper p-4 sm:p-5",
          aspectClassName,
          className,
        )}
      >
        <div className="flex items-center justify-between">
          <span className="border border-ink bg-surface px-1.5 py-0.5 text-[10px] font-bold text-ink">
            {t("image.shotCardBadge")}
          </span>
          <ImageOff className="h-4 w-4 text-ink" />
        </div>
        <div className="min-w-0">
          <p className="text-[10px] font-bold uppercase tracking-[0.22em] text-muted">
            SCENE {String(scene.order_index + 1).padStart(2, "0")}
          </p>
          <h3 dir="auto" className="bidi mt-1 font-manga text-[19px] leading-tight">
            {scene.title || t("script.untitled")}
          </h3>
          <p dir="auto" className="bidi mt-1 line-clamp-2 text-[11.5px] leading-relaxed text-ink-soft">
            {scene.beat}
          </p>
        </div>
        <p className="text-[10px] text-muted">{t("image.fallbackBody")}</p>
      </div>
    );
  }

  return (
    <div
      className={cn(
        "relative overflow-hidden border-2 border-ink shadow-[4px_4px_0_var(--ink)]",
        aspectClassName,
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
        className="absolute inset-0 opacity-25 mix-blend-multiply"
        style={{
          backgroundImage:
            "radial-gradient(rgba(0,0,0,0.5) 1px, transparent 1.2px)",
          backgroundSize: "5px 5px",
        }}
      />
      <div
        aria-hidden
        className="absolute -end-16 -top-16 h-56 w-56 rounded-full blur-3xl"
        style={{ background: b ?? "#e2574c", opacity: 0.35 }}
      />

      <div className="absolute inset-0 flex flex-col justify-between p-4 sm:p-5">
        <div className="flex items-center justify-between gap-2 text-[10px] text-white/75">
          <span className="brand-latin border border-white/40 px-1.5 py-0.5 tracking-[0.16em]">
            ORIGIN
          </span>
          <span className="flex items-center gap-1">
            <Sparkles className="h-3 w-3" />
            {image.provider}
          </span>
        </div>

        <div className="min-w-0 border-s-4 border-white/70 ps-3">
          <p className="text-[9.5px] font-bold uppercase tracking-[0.24em] text-white/60">
            {projectTitle}
          </p>
          <h3
            dir="auto"
            className="bidi mt-1 max-w-lg font-manga text-[20px] leading-tight text-white drop-shadow-[1px_1px_0_rgba(0,0,0,0.5)]"
          >
            {scene.title || t("script.untitled")}
          </h3>
          <p dir="auto" className="bidi mt-1 line-clamp-2 max-w-md text-[11.5px] leading-relaxed text-white/75">
            {scene.beat}
          </p>
        </div>
      </div>
    </div>
  );
}
