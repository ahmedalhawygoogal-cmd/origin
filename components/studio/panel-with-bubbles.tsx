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
export const BUBBLE_RADIUS = "50%";

export function bubblePixelWidth(width: BubbleWidth = "medium"): number {
  if (width === "narrow") return 82;
  if (width === "wide") return 132;
  return 105;
}

export function bubbleMinHeight(width: BubbleWidth = "medium"): number {
  if (width === "narrow") return 100;
  if (width === "wide") return 148;
  return 124;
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
        viewBox="0 0 22 15"
        className="pointer-events-none absolute -left-[10px] bottom-[26%] h-[15px] w-[22px]"
      >
        <polygon points="22,2 15,2 2,10 15,12 22,12" fill={BUBBLE_PAPER} />
        <path
          d="M 20 2 Q 11 6, 2 10 Q 11 10.5, 20 12"
          fill={BUBBLE_PAPER}
          stroke={BUBBLE_INK}
          strokeWidth="1.5"
          strokeLinejoin="round"
          strokeLinecap="round"
        />
      </svg>
    );
  }

  if (tail === "bottom") {
    return (
      <svg
        aria-hidden
        viewBox="0 0 16 18"
        className="pointer-events-none absolute -bottom-[10px] left-1/2 h-[18px] w-[16px] -translate-x-1/2"
      >
        <polygon points="3,0 3,6 8,16 13,6 13,0" fill={BUBBLE_PAPER} />
        <path
          d="M 3 2 Q 6 9, 8 16 Q 10 9, 13 2"
          fill={BUBBLE_PAPER}
          stroke={BUBBLE_INK}
          strokeWidth="1.5"
          strokeLinejoin="round"
          strokeLinecap="round"
        />
      </svg>
    );
  }

  return (
    <svg
      aria-hidden
      viewBox="0 0 22 15"
      className="pointer-events-none absolute -right-[10px] bottom-[26%] h-[15px] w-[22px]"
    >
      <polygon points="0,2 7,2 20,10 7,12 0,12" fill={BUBBLE_PAPER} />
      <path
        d="M 2 2 Q 11 6, 20 10 Q 11 10.5, 2 12"
        fill={BUBBLE_PAPER}
        stroke={BUBBLE_INK}
        strokeWidth="1.5"
        strokeLinejoin="round"
        strokeLinecap="round"
      />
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
                  minHeight: isSpeech ? `${bubbleMinHeight(bubble.width)}px` : undefined,
                  maxWidth: "45%",
                  display: "flex",
                  alignItems: "center",
                  justifyContent: "center",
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
                  isSpeech ? "px-3 py-3" : "px-2 py-1.5",
                )}
              >
                <span
                  dir="auto"
                  className={cn(
                    "bidi block w-full break-words font-semibold leading-[1.3]",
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
