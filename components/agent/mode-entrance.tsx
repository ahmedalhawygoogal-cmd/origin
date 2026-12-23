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
  streak?: boolean;
};

const FREE_MOTES: FreeMote[] = [
  { x: "12%", y: "24%", size: "3px", dx: "8px", dy: "-22px", delay: "120ms", duration: "2100ms", opacity: "0.72" },
  { x: "20%", y: "58%", size: "2px", dx: "-6px", dy: "-16px", delay: "480ms", duration: "1900ms", opacity: "0.46" },
  { x: "27%", y: "34%", size: "5px", dx: "10px", dy: "-28px", delay: "760ms", duration: "2300ms", opacity: "0.34", streak: true },
  { x: "33%", y: "74%", size: "2px", dx: "5px", dy: "-18px", delay: "240ms", duration: "2000ms", opacity: "0.5" },
  { x: "39%", y: "17%", size: "2px", dx: "-4px", dy: "-14px", delay: "610ms", duration: "1800ms", opacity: "0.42" },
  { x: "45%", y: "44%", size: "1.5px", dx: "6px", dy: "-20px", delay: "940ms", duration: "2200ms", opacity: "0.62" },
  { x: "51%", y: "28%", size: "4px", dx: "-8px", dy: "-26px", delay: "360ms", duration: "2400ms", opacity: "0.36", streak: true },
  { x: "56%", y: "68%", size: "2px", dx: "7px", dy: "-15px", delay: "820ms", duration: "1900ms", opacity: "0.52" },
  { x: "62%", y: "21%", size: "2.5px", dx: "-5px", dy: "-24px", delay: "180ms", duration: "2200ms", opacity: "0.58" },
  { x: "68%", y: "52%", size: "1.5px", dx: "8px", dy: "-18px", delay: "700ms", duration: "1800ms", opacity: "0.44" },
  { x: "74%", y: "80%", size: "4px", dx: "-10px", dy: "-20px", delay: "520ms", duration: "2300ms", opacity: "0.3", streak: true },
  { x: "79%", y: "36%", size: "2px", dx: "5px", dy: "-16px", delay: "1020ms", duration: "2000ms", opacity: "0.5" },
  { x: "84%", y: "63%", size: "2.5px", dx: "-7px", dy: "-24px", delay: "300ms", duration: "2100ms", opacity: "0.62" },
  { x: "90%", y: "26%", size: "1.5px", dx: "4px", dy: "-14px", delay: "880ms", duration: "1900ms", opacity: "0.4" },
  { x: "93%", y: "49%", size: "3px", dx: "-6px", dy: "-22px", delay: "560ms", duration: "2200ms", opacity: "0.5" },
  { x: "16%", y: "84%", size: "1.5px", dx: "6px", dy: "-18px", delay: "1140ms", duration: "1900ms", opacity: "0.36" },
  { x: "48%", y: "88%", size: "2px", dx: "-5px", dy: "-20px", delay: "1280ms", duration: "1800ms", opacity: "0.34" },
  { x: "86%", y: "86%", size: "1.5px", dx: "7px", dy: "-16px", delay: "1060ms", duration: "1900ms", opacity: "0.32" },
];

const NIB_OUTER =
  "M110 28 C124 28 136 34 145 44 C155 55 160 70 156 86 C150 110 132 150 116 198 C113 208 112 216 110 226 C108 216 107 208 104 198 C88 150 70 110 64 86 C60 70 65 55 75 44 C84 34 96 28 110 28 Z";
const NIB_INNER =
  "M110 44 C97 44 86 51 80 62 C74 73 75 86 80 98 C88 116 100 142 110 174 C120 142 132 116 140 98 C145 86 146 73 140 62 C134 51 123 44 110 44 Z";

/**
 * Full-screen Golden Folio opening for the free writing mode.
 *
 * The opaque curtains fully veil the workspace during the hero reveal. The
 * nib, rings and details draw with SVG stroke-dashoffset; typography, dust and
 * halos animate only transform/opacity/clip-path. AgentBackdrop mounts this
 * only for a free-mode switch, and the workspace unmounts it right after the
 * curtains open. Portal keeps it viewport-fixed above the app shell.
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
      <div className="agent-free-curtain agent-free-curtain-l" />
      <div className="agent-free-curtain agent-free-curtain-r" />

      <div className="agent-free-stage">
        <div className="agent-free-glow agent-free-glow-a" />
        <div className="agent-free-glow agent-free-glow-b" />
        <div className="agent-free-grain" />

        <div className="agent-free-dust">
          {FREE_MOTES.map((mote, index) => (
            <span
              key={index}
              className={
                mote.streak
                  ? "agent-free-mote agent-free-mote-streak"
                  : "agent-free-mote"
              }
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

        <span className="agent-free-seam" />

        <div className="agent-free-folio">
          <span className="agent-free-corner agent-free-corner-tl" />
          <span className="agent-free-corner agent-free-corner-tr" />
          <span className="agent-free-corner agent-free-corner-bl" />
          <span className="agent-free-corner agent-free-corner-br" />

          <div className="agent-free-emblem">
            <span className="agent-free-spark agent-free-spark-a" />
            <span className="agent-free-spark agent-free-spark-b" />
            <svg
              className="agent-free-nib-svg"
              viewBox="0 0 220 260"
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
                  <stop offset="0%" className="agent-free-nib-stop-a" />
                  <stop offset="52%" className="agent-free-nib-stop-b" />
                  <stop offset="100%" className="agent-free-nib-stop-c" />
                </linearGradient>
              </defs>

              <circle
                className="agent-free-ring agent-free-ring-outer"
                cx="110"
                cy="130"
                r="104"
                pathLength="1"
                stroke="url(#agent-free-nib-gold)"
              />
              <circle
                className="agent-free-ring agent-free-ring-inner"
                cx="110"
                cy="130"
                r="96"
                pathLength="1"
                stroke="url(#agent-free-nib-gold)"
              />

              <path
                className="agent-free-nib-body"
                d={NIB_OUTER}
                fill="url(#agent-free-nib-gold)"
              />
              <path
                className="agent-free-nib-line agent-free-nib-outline"
                d={NIB_OUTER}
                pathLength="1"
                stroke="url(#agent-free-nib-gold)"
              />
              <path
                className="agent-free-nib-line agent-free-nib-inner"
                d={NIB_INNER}
                pathLength="1"
                stroke="url(#agent-free-nib-gold)"
              />
              <path
                className="agent-free-nib-line agent-free-nib-slit"
                d="M110 224 L110 123"
                pathLength="1"
                stroke="url(#agent-free-nib-gold)"
              />
              <circle
                className="agent-free-nib-line agent-free-nib-hole"
                cx="110"
                cy="116"
                r="7.2"
                pathLength="1"
                stroke="url(#agent-free-nib-gold)"
              />
              <path
                className="agent-free-nib-line agent-free-nib-detail"
                d="M68 76 C78 68 88 64 100 63"
                pathLength="1"
                stroke="url(#agent-free-nib-gold)"
              />
              <path
                className="agent-free-nib-line agent-free-nib-detail"
                d="M152 76 C142 68 132 64 120 63"
                pathLength="1"
                stroke="url(#agent-free-nib-gold)"
              />
              <path
                className="agent-free-nib-line agent-free-nib-detail"
                d="M78 120 C86 127 94 131 102 133"
                pathLength="1"
                stroke="url(#agent-free-nib-gold)"
              />
              <path
                className="agent-free-nib-line agent-free-nib-detail"
                d="M142 120 C134 127 126 131 118 133"
                pathLength="1"
                stroke="url(#agent-free-nib-gold)"
              />
            </svg>
          </div>

          <div className="agent-free-kicker">
            <span className="agent-free-kicker-line" />
            <span>القلم الحر</span>
            <span className="agent-free-kicker-line" />
          </div>

          <span className="agent-free-wordmark-wrap">
            <span className="agent-free-wordmark">حُرّ</span>
          </span>

          <div className="agent-free-rule">
            <span className="agent-free-rule-line" />
            <span className="agent-free-rule-diamond" />
            <span className="agent-free-rule-line" />
          </div>

          <p className="agent-free-tagline">ابدأ حكايتك</p>
        </div>
      </div>
    </div>,
    document.body,
  );
});
