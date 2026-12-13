"use client";

import type { Scene, SceneImage } from "@/lib/data";
import { ScenePoster } from "@/components/studio/scene-poster";
import {
  useSavedBubbles,
  type BubbleFontSize,
  type BubbleTailDirection,
  type BubbleWidth,
  type MangaBubble,
} from "@/lib/manga/bubbles";
import { cn } from "@/lib/utils";

/** Blank ink, pure paper white: the balloon belongs to the drawing, not the app. */
export const BUBBLE_INK = "#111111";
export const BUBBLE_PAPER = "#FFFFFF";
export const CAPTION_PAPER = "#FFF8E7";

/** Crisp comic speech balloon radius that holds multi-line Arabic without clipping. */
export const BUBBLE_RADIUS = "32px";

export function bubblePixelWidth(width: BubbleWidth = "medium"): number {
  if (width === "narrow") return 130;
  if (width === "wide") return 215;
  return 170;
}

export function bubbleTextClass(fontSize: BubbleFontSize = "md"): string {
  if (fontSize === "sm") return "text-[10px] sm:text-[11px]";
  if (fontSize === "lg") return "text-[13.5px] sm:text-[15px]";
  return "text-[11.5px] sm:text-[12.5px]";
}

export function bubbleSpeakerClass(fontSize: BubbleFontSize = "md"): string {
  if (fontSize === "sm") return "text-[8.5px]";
  if (fontSize === "lg") return "text-[10.5px]";
  return "text-[9.5px]";
}

export function BubbleTailSvg({
  tail = "right",
}: {
  tail?: BubbleTailDirection;
}) {
  if (tail === "none") return null;

  if (tail === "left") {
    return (
      <svg
        aria-hidden
        viewBox="0 0 24 20"
        className="pointer-events-none absolute left-5 top-full -mt-[2px] h-3.5 w-4"
      >
        <path
          d="M2 0 L20 0 L6 18 Z"
          fill={BUBBLE_PAPER}
          stroke={BUBBLE_INK}
          strokeWidth="2.2"
          strokeLinejoin="round"
          strokeLinecap="round"
        />
        <rect x="2" y="-1" width="18" height="3.5" fill={BUBBLE_PAPER} />
      </svg>
    );
  }

  if (tail === "bottom") {
    return (
      <svg
        aria-hidden
        viewBox="0 0 24 20"
        className="pointer-events-none absolute left-1/2 top-full -mt-[2px] h-3.5 w-4 -translate-x-1/2"
      >
        <path
          d="M2 0 L22 0 L12 19 Z"
          fill={BUBBLE_PAPER}
          stroke={BUBBLE_INK}
          strokeWidth="2.2"
          strokeLinejoin="round"
          strokeLinecap="round"
        />
        <rect x="2" y="-1" width="20" height="3.5" fill={BUBBLE_PAPER} />
      </svg>
    );
  }

  return (
    <svg
      aria-hidden
      viewBox="0 0 24 20"
      className="pointer-events-none absolute right-5 top-full -mt-[2px] h-3.5 w-4"
    >
      <path
        d="M4 0 L22 0 L18 18 Z"
        fill={BUBBLE_PAPER}
        stroke={BUBBLE_INK}
        strokeWidth="2.2"
        strokeLinejoin="round"
        strokeLinecap="round"
      />
      <rect x="4" y="-1" width="18" height="3.5" fill={BUBBLE_PAPER} />
    </svg>
  );
}

/**
 * Shared read-only panel + saved bubbles overlay. Used across all 3 Reader
 * Modes and inside PrintSheet / PDF export so bubbles stay identical everywhere.
 */
export function PanelWithBubbles({
  scene,
  projectTitle = "",
  image,
  showBubbles = true,
  bubbles: bubblesProp,
  aspectClassName = "aspect-[16/9] w-full",
  className,
}: {
  scene: Pick<Scene, "id" | "title" | "beat" | "order_index">;
  projectTitle?: string;
  image: SceneImage;
  showBubbles?: boolean;
  bubbles?: MangaBubble[];
  aspectClassName?: string;
  className?: string;
}) {
  const savedBubbles = useSavedBubbles(bubblesProp ? undefined : image.id);
  const bubbles = bubblesProp ?? savedBubbles;
  const visibleBubbles = showBubbles && !image.is_fallback
    ? bubbles.filter((bubble) => bubble.text.trim().length > 0)
    : [];

  return (
    <div className={cn("relative overflow-hidden", aspectClassName, className)}>
      <ScenePoster
        scene={scene as Scene}
        projectTitle={projectTitle}
        image={image}
        aspectClassName="h-full w-full"
        className="shadow-none"
      />

      {visibleBubbles.length > 0 ? (
        <div className="pointer-events-none absolute inset-0 overflow-hidden">
          {visibleBubbles.map((bubble) => {
            const isSpeech = bubble.kind === "bubble";
            return (
              <div
                key={bubble.id}
                style={{
                  left: `${bubble.x}%`,
                  top: `${bubble.y}%`,
                  width: `${bubblePixelWidth(bubble.width)}px`,
                  maxWidth: "calc(100% - 16px)",
                  boxSizing: "border-box",
                  transform: "translate(-50%, -50%)",
                  borderColor: BUBBLE_INK,
                  backgroundColor: isSpeech ? BUBBLE_PAPER : CAPTION_PAPER,
                  borderRadius: isSpeech ? BUBBLE_RADIUS : "4px",
                }}
                className={cn(
                  "print-bubble absolute shrink-0 border-2 text-center",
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
                  {bubble.text}
                </span>
                {isSpeech ? <BubbleTailSvg tail={bubble.tail} /> : null}
              </div>
            );
          })}
        </div>
      ) : null}
    </div>
  );
}
