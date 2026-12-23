"use client";

import { memo, useEffect, useState } from "react";

const FREE_ENTRANCE_DURATION_MS = 2850;
const FREE_REDUCED_DURATION_MS = 220;

/**
 * Deliberate, unhurried 3-phase entrance choreography exclusively for the
 * `free` (`حُرّ / عام`) mode ("The Blank Page & First Golden Line", ~2800ms):
 *   1. 0–900ms:     Slow luminous antique-gold page-turn edge sweeps right → left,
 *                   unveiling a richer translucent warm-sand/gold veil.
 *   2. 650–1950ms:  A centered ~220px golden ink line draws smoothly over ~850ms
 *                   with flanking tiny diamonds, holds ~450ms, and releases 5
 *                   staggered golden stardust specks rising ~44px over ~1100ms.
 *   3. 1950–2800ms: Line, diamonds, motes, and veil dissolve smoothly over 850ms
 *                   into the free Aurora backdrop, then unmount completely.
 *
 * Uses compositor-only `transform`, `opacity`, and SVG `stroke-dashoffset`.
 * No heavy blur animations, no canvas/WebGL, no permanent `will-change`.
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
      {/* Phase 1: Slow page-turn veil + layered antique-gold sweeping edge */}
      <div className="agent-free-sweep">
        <div className="agent-free-veil" />
        <div className="agent-free-edge-trail" />
        <div className="agent-free-edge-ribbon" />
        <div className="agent-free-edge-core" />
      </div>

      {/* Phase 2: Centered 220px first drawn golden ink line, end flourishes & 5 dust motes */}
      <div className="agent-free-ink-stage">
        <svg
          className="agent-free-ink-svg"
          viewBox="0 0 260 88"
          fill="none"
          aria-hidden="true"
          focusable="false"
        >
          <defs>
            <linearGradient
              id="agent-free-line-grad"
              x1="240"
              y1="0"
              x2="20"
              y2="0"
              gradientUnits="userSpaceOnUse"
            >
              <stop offset="0%" className="agent-free-stop-start" />
              <stop offset="50%" className="agent-free-stop-mid" />
              <stop offset="100%" className="agent-free-stop-end" />
            </linearGradient>
          </defs>

          {/* Soft whisper halo stroke (no blur filter) */}
          <path
            className="agent-free-line-halo"
            d="M240 58 L20 58"
            pathLength="100"
            stroke="url(#agent-free-line-grad)"
            strokeWidth="4.6"
            strokeLinecap="round"
          />

          {/* Crisp primary fountain-pen line drawn right-to-left (RTL start) */}
          <path
            className="agent-free-line-core"
            d="M240 58 L20 58"
            pathLength="100"
            stroke="url(#agent-free-line-grad)"
            strokeWidth="1.75"
            strokeLinecap="round"
          />

          {/* Tiny flanking diamond flourish — start (right / RTL inline-start) */}
          <g className="agent-free-flourish agent-free-flourish-start">
            <rect
              x="245.5"
              y="55.2"
              width="5.6"
              height="5.6"
              rx="0.7"
              transform="rotate(45 248.3 58)"
              className="agent-free-accent-fill"
            />
            <circle cx="256" cy="58" r="1.25" className="agent-free-accent-soft" />
          </g>

          {/* Tiny flanking diamond flourish — end (left / RTL inline-end) */}
          <g className="agent-free-flourish agent-free-flourish-end">
            <rect
              x="8.9"
              y="55.2"
              width="5.6"
              height="5.6"
              rx="0.7"
              transform="rotate(45 11.7 58)"
              className="agent-free-accent-fill"
            />
            <circle cx="4" cy="58" r="1.25" className="agent-free-accent-soft" />
          </g>

          {/* 5 delicate golden stardust specks rising slowly ~44px over ~1100ms */}
          <circle className="agent-free-mote agent-free-mote-1" cx="204" cy="56" r="2.3" />
          <circle className="agent-free-mote agent-free-mote-2" cx="164" cy="57" r="1.7" />
          <circle className="agent-free-mote agent-free-mote-3" cx="128" cy="55" r="2.9" />
          <circle className="agent-free-mote agent-free-mote-4" cx="84" cy="57" r="1.8" />
          <circle className="agent-free-mote agent-free-mote-5" cx="46" cy="56" r="1.5" />
        </svg>
      </div>
    </div>
  );
});
