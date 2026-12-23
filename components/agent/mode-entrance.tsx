"use client";

import { memo, useEffect, useState } from "react";
import { createPortal } from "react-dom";

const FREE_ENTRANCE_DURATION_MS = 3450;
const FREE_REDUCED_DURATION_MS = 220;

const DUST_SPECKS = [
  { id: 1, x: "22%", y: "62%", size: 3.5, delay: "950ms", dur: "1450ms", drift: "drift-a", bright: true },
  { id: 2, x: "33%", y: "70%", size: 4.5, delay: "1060ms", dur: "1550ms", drift: "drift-b", bright: false },
  { id: 3, x: "45%", y: "74%", size: 3, delay: "1010ms", dur: "1480ms", drift: "drift-a", bright: true },
  { id: 4, x: "58%", y: "72%", size: 5, delay: "1140ms", dur: "1580ms", drift: "drift-b", bright: true },
  { id: 5, x: "71%", y: "66%", size: 4, delay: "1030ms", dur: "1460ms", drift: "drift-a", bright: false },
  { id: 6, x: "79%", y: "60%", size: 3, delay: "1200ms", dur: "1420ms", drift: "drift-b", bright: true },
  { id: 7, x: "38%", y: "58%", size: 3.5, delay: "1280ms", dur: "1400ms", drift: "drift-a", bright: false },
] as const;

/**
 * Full-viewport ~3.4s cinematic entrance exclusively for `free` (`حُرّ / عام`)
 * mode ("The Golden Folio Reveal"):
 *   - 0.00s–0.40s: Deep obsidian-espresso scrim (`#0C0A07` ~0.96 opacity) with
 *     smooth multi-stop gold center glow & subtle inner edge vignette fades in.
 *   - 0.30s–1.15s: Engraved double-diamond seal, fountain pen nib with clean slit
 *     & breathing hole, corner ticks, and horizontal wings draw via stroke-dashoffset.
 *   - 0.95s–1.50s: 7 small golden dust specks float gently upward as `حُرّ` and
 *     `ابدأ حكايتك` rise and fade in.
 *   - 1.50s–2.35s: Clear 0.85s hold beat with a subtle breathing glow.
 *   - 2.35s–3.40s: Slow, feathered folio curtain page-turn sweep right-to-left
 *     while the emblem & title gently scale and dissolve, unveiling the already
 *     synced `free` Aurora UI underneath, then unmounts cleanly at 3450ms.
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

  if (!alive || typeof document === "undefined") return null;

  return createPortal(
    <div
      dir="rtl"
      aria-hidden="true"
      className="agent-free-entrance pointer-events-none fixed inset-0 z-[80] overflow-hidden"
    >
      {/* Feathered folio curtain (0–0.40s fade in, holds, 2.35–3.40s soft-edge page-turn reveal) */}
      <div className="agent-free-curtain">
        <div className="agent-free-curtain-base" />
        <div className="agent-free-curtain-glow" />
        <div className="agent-free-curtain-vignette" />
        <div className="agent-free-curtain-feather" />
      </div>

      {/* 7 small golden dust specks drifting gently upward */}
      <div className="agent-free-embers">
        {DUST_SPECKS.map((speck) => (
          <svg
            key={speck.id}
            viewBox="0 0 10 10"
            style={{
              left: speck.x,
              top: speck.y,
              width: `${speck.size}px`,
              height: `${speck.size}px`,
              animationDelay: speck.delay,
              animationDuration: speck.dur,
            }}
            className={`agent-free-ember ${
              speck.drift === "drift-a"
                ? "agent-free-ember-drift-a"
                : "agent-free-ember-drift-b"
            }`}
            aria-hidden="true"
            focusable="false"
          >
            <circle
              cx="5"
              cy="5"
              r="4.2"
              fill={speck.bright ? "#E8C991" : "#C9A063"}
            />
          </svg>
        ))}
      </div>

      {/* Engraved double-diamond & fountain pen nib seal + balanced typography */}
      <div className="agent-free-stage-center">
        <div className="agent-free-ambient-aura" />

        <div className="agent-free-emblem-wrap">
          <svg
            className="agent-free-emblem-svg"
            viewBox="0 0 360 136"
            fill="none"
            aria-hidden="true"
            focusable="false"
          >
            <defs>
              <linearGradient
                id="agent-folio-gold"
                x1="180"
                y1="12"
                x2="180"
                y2="124"
                gradientUnits="userSpaceOnUse"
              >
                <stop offset="0%" stopColor="#F3DFB8" />
                <stop offset="50%" stopColor="#E8C991" />
                <stop offset="100%" stopColor="#C9A063" />
              </linearGradient>
              <linearGradient
                id="agent-folio-nib"
                x1="180"
                y1="35"
                x2="180"
                y2="94"
                gradientUnits="userSpaceOnUse"
              >
                <stop offset="0%" stopColor="#F5E5C6" />
                <stop offset="55%" stopColor="#E8C991" />
                <stop offset="100%" stopColor="#C9A063" />
              </linearGradient>
              <linearGradient
                id="agent-folio-wing-l"
                x1="124"
                y1="68"
                x2="18"
                y2="68"
                gradientUnits="userSpaceOnUse"
              >
                <stop offset="0%" stopColor="#E8C991" />
                <stop offset="68%" stopColor="#C9A063" />
                <stop offset="100%" stopColor="#C9A063" stopOpacity="0" />
              </linearGradient>
              <linearGradient
                id="agent-folio-wing-r"
                x1="236"
                y1="68"
                x2="342"
                y2="68"
                gradientUnits="userSpaceOnUse"
              >
                <stop offset="0%" stopColor="#E8C991" />
                <stop offset="68%" stopColor="#C9A063" />
                <stop offset="100%" stopColor="#C9A063" stopOpacity="0" />
              </linearGradient>
            </defs>

            {/* Symmetric horizontal hairline wings extending gracefully outward */}
            <path
              className="agent-free-draw agent-free-draw-wing"
              d="M124 68 L22 68"
              pathLength="100"
              stroke="url(#agent-folio-wing-l)"
              strokeWidth="1.25"
              strokeLinecap="round"
            />
            <path
              className="agent-free-draw agent-free-draw-wing"
              d="M236 68 L338 68"
              pathLength="100"
              stroke="url(#agent-folio-wing-r)"
              strokeWidth="1.25"
              strokeLinecap="round"
            />

            {/* Secondary short inner wing accents */}
            <path
              className="agent-free-draw agent-free-draw-wing-sub"
              d="M124 68 L90 68"
              pathLength="100"
              stroke="#E8C991"
              strokeWidth="1.8"
              strokeOpacity="0.45"
              strokeLinecap="round"
            />
            <path
              className="agent-free-draw agent-free-draw-wing-sub"
              d="M236 68 L270 68"
              pathLength="100"
              stroke="#E8C991"
              strokeWidth="1.8"
              strokeOpacity="0.45"
              strokeLinecap="round"
            />

            {/* Outer engraved diamond frame */}
            <path
              className="agent-free-draw agent-free-draw-outer"
              d="M180 12 L236 68 L180 124 L124 68 Z"
              pathLength="100"
              stroke="url(#agent-folio-gold)"
              strokeWidth="1.65"
              strokeLinejoin="round"
            />

            {/* Inner diamond frame */}
            <path
              className="agent-free-draw agent-free-draw-inner"
              d="M180 24 L224 68 L180 112 L136 68 Z"
              pathLength="100"
              stroke="#C9A063"
              strokeWidth="1.15"
              strokeOpacity="0.88"
              strokeLinejoin="round"
            />

            {/* Fountain pen nib silhouette (1.75px crisp gradient stroke) */}
            <path
              className="agent-free-draw agent-free-draw-nib"
              d="M180 35 C188.5 47.5 193.5 57 193.5 67 C193.5 75.5 188.5 83 185.5 89.5 L174.5 89.5 C171.5 83 166.5 75.5 166.5 67 C166.5 57 171.5 47.5 180 35 Z"
              pathLength="100"
              stroke="url(#agent-folio-nib)"
              strokeWidth="1.75"
              strokeLinejoin="round"
            />

            {/* Nib base collar band */}
            <path
              className="agent-free-draw agent-free-draw-slit"
              d="M172.5 94 L187.5 94"
              pathLength="100"
              stroke="#C9A063"
              strokeWidth="1.6"
              strokeLinecap="round"
            />

            {/* Clean ink slit */}
            <path
              className="agent-free-draw agent-free-draw-slit"
              d="M180 36.5 L180 64.5"
              pathLength="100"
              stroke="#E8C991"
              strokeWidth="1.6"
              strokeLinecap="round"
            />

            {/* Engraved center breathing hole */}
            <circle
              className="agent-free-nib-dot"
              cx="180"
              cy="68"
              r="3.1"
              fill="#0C0A07"
              stroke="#E8C991"
              strokeWidth="1.6"
            />

            {/* Tiny subtle engraved corner ticks & wing dots */}
            <g className="agent-free-finials">
              {/* Top & bottom diamond ticks */}
              <path d="M180 4.5 L180 8.5" stroke="#E8C991" strokeWidth="1.35" strokeLinecap="round" />
              <path d="M180 127.5 L180 131.5" stroke="#E8C991" strokeWidth="1.35" strokeLinecap="round" />
              {/* Left & right diamond corner ticks */}
              <path d="M117 68 L120.5 68" stroke="#E8C991" strokeWidth="1.25" strokeLinecap="round" />
              <path d="M239.5 68 L243 68" stroke="#E8C991" strokeWidth="1.25" strokeLinecap="round" />
              {/* Diagonal seal corner micro-ticks */}
              <path d="M148 36 L151.5 39.5" stroke="#C9A063" strokeWidth="1" strokeOpacity="0.7" strokeLinecap="round" />
              <path d="M212 36 L208.5 39.5" stroke="#C9A063" strokeWidth="1" strokeOpacity="0.7" strokeLinecap="round" />
              <path d="M148 100 L151.5 96.5" stroke="#C9A063" strokeWidth="1" strokeOpacity="0.7" strokeLinecap="round" />
              <path d="M212 100 L208.5 96.5" stroke="#C9A063" strokeWidth="1" strokeOpacity="0.7" strokeLinecap="round" />
              {/* Wingtip micro dots */}
              <circle cx="20" cy="68" r="1.4" fill="#E8C991" fillOpacity="0.82" />
              <circle cx="340" cy="68" r="1.4" fill="#E8C991" fillOpacity="0.82" />
            </g>
          </svg>
        </div>

        {/* Refined medium-weight Arabic title & delicately spaced subtitle */}
        <h2 className="agent-free-title">حُرّ</h2>
        <p className="agent-free-subtitle">ابدأ حكايتك</p>
      </div>
    </div>,
    document.body,
  );
});
