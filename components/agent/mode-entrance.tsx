"use client";

import { memo, type CSSProperties } from "react";
import { createPortal } from "react-dom";

type FreeMote = {
  x: string;
  y: string;
  size: string;
  dx: string;
  dy: string;
  delay: string;
  duration: string;
  opacity: string;
};

const FREE_MOTES: FreeMote[] = [
  { x: "22%", y: "58%", size: "2px", dx: "7px", dy: "-30px", delay: "560ms", duration: "2400ms", opacity: "0.5" },
  { x: "30%", y: "34%", size: "2.5px", dx: "-5px", dy: "-26px", delay: "760ms", duration: "2300ms", opacity: "0.44" },
  { x: "38%", y: "72%", size: "1.5px", dx: "6px", dy: "-24px", delay: "620ms", duration: "2200ms", opacity: "0.46" },
  { x: "47%", y: "22%", size: "2px", dx: "-4px", dy: "-28px", delay: "900ms", duration: "2500ms", opacity: "0.52" },
  { x: "56%", y: "64%", size: "1.5px", dx: "5px", dy: "-22px", delay: "680ms", duration: "2300ms", opacity: "0.4" },
  { x: "68%", y: "38%", size: "2.5px", dx: "-6px", dy: "-32px", delay: "820ms", duration: "2400ms", opacity: "0.48" },
  { x: "76%", y: "60%", size: "2px", dx: "4px", dy: "-26px", delay: "1020ms", duration: "2200ms", opacity: "0.42" },
];

const NIB_OUTER =
  "M110 28 C124 28 136 34 145 44 C155 55 160 70 156 86 C150 110 132 150 116 198 C113 208 112 216 110 226 C108 216 107 208 104 198 C88 150 70 110 64 86 C60 70 65 55 75 44 C84 34 96 28 110 28 Z";
const NIB_INNER =
  "M110 44 C97 44 86 51 80 62 C74 73 75 86 80 98 C88 116 100 142 110 174 C120 142 132 116 140 98 C145 86 146 73 140 62 C134 51 123 44 110 44 Z";

/**
 * Golden Folio free-mode entrance (3.2s, one-shot).
 *
 * Beat 1 (0.00–0.65s): an opaque warm-obsidian veil with a soft radial glow
 * expands over the chat, hiding all previous content.
 * Beat 2 (0.40–2.15s): the engraved seal draws (double diamonds, corner ticks,
 * hairlines, fountain nib via stroke-dashoffset), then "حُرّ" and "ابدأ حكايتك"
 * settle while seven dust specks drift upward. The complete mark holds steady
 * with a single subtle breathing glow.
 * Beat 3 (2.15–3.20s): the seal lifts and fades first, then the veil dissolves
 * through a feathered fade and radial iris. No vertical split or curtain.
 *
 * All motion uses only transform, opacity, clip-path and stroke-dashoffset.
 * The portal sits above the app shell; pointer-events stay off. AgentBackdrop
 * mounts it only for a free-mode switch and unmounts it when the beat ends.
 */
export const FreeModeEntrance = memo(function FreeModeEntrance() {
  if (typeof document === "undefined") return null;

  return createPortal(
    <div
      dir="rtl"
      className="agent-free-entrance"
      data-agent-mode="free"
      aria-hidden="true"
    >
      <div className="agent-free-veil" />

      <div className="agent-free-stage">
        <div className="agent-free-dust">
          {FREE_MOTES.map((mote, index) => (
            <span
              key={index}
              className="agent-free-mote"
              style={
                {
                  "--free-x": mote.x,
                  "--free-y": mote.y,
                  "--free-size": mote.size,
                  "--free-dx": mote.dx,
                  "--free-dy": mote.dy,
                  "--free-delay": mote.delay,
                  "--free-duration": mote.duration,
                  "--free-opacity": mote.opacity,
                } as CSSProperties
              }
            />
          ))}
        </div>

        <div className="agent-free-seal">
          <span className="agent-free-halo" />

          <svg
            className="agent-free-seal-svg"
            viewBox="0 0 360 360"
            aria-hidden="true"
            focusable="false"
          >
            <defs>
              <linearGradient
                id="agent-free-nib-gold"
                x1="0"
                y1="0"
                x2="1"
                y2="1"
              >
                <stop offset="0%" stopColor="#E8C991" />
                <stop offset="52%" stopColor="#C9A063" />
                <stop offset="100%" stopColor="#9C7236" />
              </linearGradient>
            </defs>

            {/* Subtle corner ticks */}
            <path
              className="agent-free-stroke agent-free-tick"
              d="M18 34 V18 H34"
              pathLength="1"
              stroke="#C9A063"
            />
            <path
              className="agent-free-stroke agent-free-tick"
              d="M326 18 H342 V34"
              pathLength="1"
              stroke="#C9A063"
            />
            <path
              className="agent-free-stroke agent-free-tick"
              d="M18 326 V342 H34"
              pathLength="1"
              stroke="#C9A063"
            />
            <path
              className="agent-free-stroke agent-free-tick"
              d="M326 342 H342 V326"
              pathLength="1"
              stroke="#C9A063"
            />

            {/* Horizontal hairline rules flanking the seal */}
            <path
              className="agent-free-stroke agent-free-hairline"
              d="M2 180 H46"
              pathLength="1"
              stroke="#C9A063"
            />
            <path
              className="agent-free-stroke agent-free-hairline"
              d="M314 180 H358"
              pathLength="1"
              stroke="#C9A063"
            />

            {/* Double-diamond frame */}
            <path
              className="agent-free-stroke agent-free-diamond-outer"
              d="M180 32 L328 180 L180 328 L32 180 Z"
              pathLength="1"
              stroke="#C9A063"
            />
            <path
              className="agent-free-stroke agent-free-diamond-inner"
              d="M180 54 L306 180 L180 306 L54 180 Z"
              pathLength="1"
              stroke="#E8C991"
            />

            {/* Central fountain pen nib */}
            <g transform="translate(180 180) scale(0.58) translate(-110 -127)">
              <path
                className="agent-free-nib-body"
                d={NIB_OUTER}
                fill="url(#agent-free-nib-gold)"
              />
              <path
                className="agent-free-stroke agent-free-nib-outline"
                d={NIB_OUTER}
                pathLength="1"
                stroke="url(#agent-free-nib-gold)"
              />
              <path
                className="agent-free-stroke agent-free-nib-inner"
                d={NIB_INNER}
                pathLength="1"
                stroke="url(#agent-free-nib-gold)"
              />
              <path
                className="agent-free-stroke agent-free-nib-slit"
                d="M110 224 L110 123"
                pathLength="1"
                stroke="url(#agent-free-nib-gold)"
              />
              <circle
                className="agent-free-stroke agent-free-nib-hole"
                cx="110"
                cy="116"
                r="7.2"
                pathLength="1"
                stroke="url(#agent-free-nib-gold)"
              />
              <path
                className="agent-free-stroke agent-free-nib-detail"
                d="M68 76 C78 68 88 64 100 63"
                pathLength="1"
                stroke="url(#agent-free-nib-gold)"
              />
              <path
                className="agent-free-stroke agent-free-nib-detail"
                d="M152 76 C142 68 132 64 120 63"
                pathLength="1"
                stroke="url(#agent-free-nib-gold)"
              />
            </g>
          </svg>

          <span className="agent-free-wordmark">حُرّ</span>
          <p className="agent-free-tagline">ابدأ حكايتك</p>
        </div>
      </div>
    </div>,
    document.body,
  );
});
