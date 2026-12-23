"use client";

import { memo, useEffect, useState } from "react";

const FREE_ENTRANCE_DURATION_MS = 1520;
const FREE_REDUCED_DURATION_MS = 220;

/**
 * Refined 3-phase entrance choreography exclusively for the `free` (`حُرّ / عام`)
 * mode ("The Blank Page & First Golden Line", ~1500ms):
 *   1. 0–420ms:   Luminous antique-gold page-turn edge sweeps right → left,
 *                 unveiling a calm translucent warm-sand/gold veil.
 *   2. 380–1020ms: A centered ~180px golden ink line draws itself with two
 *                 tiny flanking flourishes and 4 drifting golden dust motes.
 *   3. 1000–1500ms: Line, motes, and veil dissolve together into the free
 *                 Aurora backdrop, then this component unmounts itself.
 *
 * Uses compositor-only `transform`, `opacity`, and SVG `stroke-dashoffset`.
 * No blur animations, no canvas/WebGL, no permanent `will-change`.
 */
export const FreeModeEntrance = memo(function FreeModeEntrance() {
  const [alive, setAlive] = useState(true);

  useEffect(() => {
    const reduce =
      typeof window !== "undefined" &&
      typeof window.matchMedia === "function" &&
      window.matchMedia("(prefers-reduced-motion: reduce)").matches;
    const ms = reduce ? FREE_REDUCED_DURATION_MS : FREE_ENTRANCE_DURATION_MS;
    const timer = window.setTimeout(() => setAlive(false), ms);
    return () => window.clearTimeout(timer);
  }, []);

  if (!alive) return null;

  return (
    <div
      aria-hidden="true"
      className="agent-free-entrance pointer-events-none absolute inset-0 z-[5] overflow-hidden"
    >
      {/* Phase 1: Page-turn veil + synchronized leading vertical gold edge */}
      <div className="agent-free-sweep">
        <div className="agent-free-veil" />
        <div className="agent-free-edge-trail" />
        <div className="agent-free-edge-core" />
      </div>

      {/* Phase 2: Centered first drawn golden ink line, end flourishes & dust motes */}
      <div className="agent-free-ink-stage">
        <svg
          className="agent-free-ink-svg"
          viewBox="0 0 220 72"
          fill="none"
          aria-hidden="true"
          focusable="false"
        >
          <defs>
            <linearGradient id="agent-free-line-grad" x1="200" y1="0" x2="20" y2="0" gradientUnits="userSpaceOnUse">
              <stop offset="0%" className="agent-free-stop-start" />
              <stop offset="52%" className="agent-free-stop-mid" />
              <stop offset="100%" className="agent-free-stop-end" />
            </linearGradient>
          </defs>

          {/* Soft whisper halo stroke (no blur filter) */}
          <path
            className="agent-free-line-halo"
            d="M200 44 L20 44"
            pathLength="100"
            stroke="url(#agent-free-line-grad)"
            strokeWidth="4"
            strokeLinecap="round"
          />

          {/* Crisp primary fountain-pen line drawn right-to-left (RTL start) */}
          <path
            className="agent-free-line-core"
            d="M200 44 L20 44"
            pathLength="100"
            stroke="url(#agent-free-line-grad)"
            strokeWidth="1.5"
            strokeLinecap="round"
          />

          {/* Tiny flanking diamond flourish — start (right / RTL inline-start) */}
          <g className="agent-free-flourish agent-free-flourish-start">
            <rect
              x="205.5"
              y="41.5"
              width="5"
              height="5"
              rx="0.6"
              transform="rotate(45 208 44)"
              className="agent-free-accent-fill"
            />
            <circle cx="215.5" cy="44" r="1.15" className="agent-free-accent-soft" />
          </g>

          {/* Tiny flanking diamond flourish — end (left / RTL inline-end) */}
          <g className="agent-free-flourish agent-free-flourish-end">
            <rect
              x="9.5"
              y="41.5"
              width="5"
              height="5"
              rx="0.6"
              transform="rotate(45 12 44)"
              className="agent-free-accent-fill"
            />
            <circle cx="4.5" cy="44" r="1.15" className="agent-free-accent-soft" />
          </g>

          {/* 4 delicate golden stardust motes drifting upward ~28px and fading */}
          <circle
            className="agent-free-mote agent-free-mote-1"
            cx="166"
            cy="42"
            r="2.1"
          />
          <circle
            className="agent-free-mote agent-free-mote-2"
            cx="128"
            cy="43"
            r="1.6"
          />
          <circle
            className="agent-free-mote agent-free-mote-3"
            cx="84"
            cy="41"
            r="2.7"
          />
          <circle
            className="agent-free-mote agent-free-mote-4"
            cx="48"
            cy="43"
            r="1.5"
          />
        </svg>
      </div>
    </div>
  );
});
