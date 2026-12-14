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

/** Authentic Japanese manga ink & paper tokens. */
export const BUBBLE_INK = "#1a1a1a";
export const BUBBLE_PAPER = "#ffffff";
export const CAPTION_PAPER = "#fcfbf7";

/** Vertical-oval manga speech balloon radius; captions use sharp 2px corners. */
export const BUBBLE_RADIUS = "50% / 38%";

export function bubblePixelWidth(width: BubbleWidth = "medium"): number {
  if (width === "narrow") return 85;
  if (width === "wide") return 140;
  return 110;
}

export function bubbleTextClass(fontSize: BubbleFontSize = "md"): string {
  if (fontSize === "sm") return "text-[10px]";
  if (fontSize === "lg") return "text-[12.5px]";
  return "text-[11px]";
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
        viewBox="0 0 18 16"
        className="pointer-events-none absolute left-3.5 top-full -mt-[1.5px] h-3 w-3"
      >
        <path
          d="M2 0 L15 0 L4 14 Z"
          fill={BUBBLE_PAPER}
          stroke={BUBBLE_INK}
          strokeWidth="1.6"
          strokeLinejoin="round"
          strokeLinecap="round"
        />
        <rect x="2" y="-1" width="13" height="2.8" fill={BUBBLE_PAPER} />
      </svg>
    );
  }

  if (tail === "bottom") {
    return (
      <svg
        aria-hidden
        viewBox="0 0 18 16"
        className="pointer-events-none absolute left-1/2 top-full -mt-[1.5px] h-3 w-3 -translate-x-1/2"
      >
        <path
          d="M2 0 L16 0 L9 14 Z"
          fill={BUBBLE_PAPER}
          stroke={BUBBLE_INK}
          strokeWidth="1.6"
          strokeLinejoin="round"
          strokeLinecap="round"
        />
        <rect x="2" y="-1" width="14" height="2.8" fill={BUBBLE_PAPER} />
      </svg>
    );
  }

  return (
    <svg
      aria-hidden
      viewBox="0 0 18 16"
      className="pointer-events-none absolute right-3.5 top-full -mt-[1.5px] h-3 w-3"
    >
      <path
        d="M3 0 L16 0 L14 14 Z"
        fill={BUBBLE_PAPER}
        stroke={BUBBLE_INK}
        strokeWidth="1.6"
        strokeLinejoin="round"
        strokeLinecap="round"
      />
      <rect x="3" y="-1" width="13" height="2.8" fill={BUBBLE_PAPER} />
    </svg>
  );
}

/**
 * Shared read-only panel + saved bubbles overlay. Used across single-scene
 * Reader, StoryReader (`قراءة الكل`), and PrintSheet / PDF export so bubbles
 * match the editor 1:1.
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
                  maxWidth: "45%",
                  boxSizing: "border-box",
                  whiteSpace: "normal",
                  overflowWrap: "break-word",
                  flexShrink: 0,
                  transform: "translate(-50%, -50%)",
                  border: `1.5px solid ${BUBBLE_INK}`,
                  backgroundColor: isSpeech ? BUBBLE_PAPER : CAPTION_PAPER,
                  borderRadius: isSpeech ? BUBBLE_RADIUS : "2px",
                }}
                className={cn(
                  "print-bubble absolute shrink-0 text-center",
                  isSpeech ? "px-2.5 py-2" : "px-2 py-1.5",
                )}
              >
                <span
                  dir="auto"
                  className={cn(
                    "bidi block break-words font-semibold leading-[1.25]",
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
