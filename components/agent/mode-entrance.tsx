"use client";

import { memo, useEffect, useState } from "react";
import { createPortal } from "react-dom";

const FREE_ENTRANCE_DURATION_MS = 3250;
const FREE_REDUCED_DURATION_MS = 220;

const EMBERS = [
  { id: 1, x: "18%", y: "66%", size: 4, delay: "850ms", dur: "1450ms", drift: "drift-a", bright: true },
  { id: 2, x: "29%", y: "74%", size: 5.5, delay: "1020ms", dur: "1550ms", drift: "drift-b", bright: false },
  { id: 3, x: "42%", y: "78%", size: 3.5, delay: "940ms", dur: "1500ms", drift: "drift-a", bright: true },
  { id: 4, x: "57%", y: "76%", size: 6.5, delay: "1120ms", dur: "1600ms", drift: "drift-b", bright: true },
  { id: 5, x: "70%", y: "70%", size: 4.5, delay: "980ms", dur: "1480ms", drift: "drift-a", bright: false },
  { id: 6, x: "82%", y: "64%", size: 3.5, delay: "1260ms", dur: "1460ms", drift: "drift-b", bright: true },
  { id: 7, x: "35%", y: "60%", size: 5, delay: "1360ms", dur: "1420ms", drift: "drift-a", bright: false },
  { id: 8, x: "66%", y: "58%", size: 4, delay: "1440ms", dur: "1400ms", drift: "drift-b", bright: true },
] as const;

/**
 * Full-viewport 3.2s cinematic entrance exclusively for the `free` (`حُرّ / عام`)
 * mode ("The Golden Folio Reveal"):
 *   1. 0–500ms fade-in / holds to 2250ms / 2250–3200ms fade-out: Deep obsidian-
 *      espresso radial scrim (~0.92–0.96 opacity) so gold pops on both themes.
 *   2. 250–1150ms: Wide luminous right-to-left golden light blade sweep.
 *   3. 850–2250ms: Drawn antique-gold nib/diamond crest with symmetric hairline
 *      wings, bold `حُرّ` heading, delayed `ابدأ حكايتك` subtitle, and 8 rising
 *      golden ember specks; holds ~550ms cleanly before dissolve.
 *   4. 2250–3200ms: Gentle scale(1→1.04) + smooth fade unveiling the workspace,
 *      then unmounts completely at 3250ms.
 *
 * Portaled to `document.body` so ancestor layout/overflow never clips it.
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
      {/* 1. Deep warm obsidian-espresso radial stage scrim */}
      <div className="agent-free-scrim" />

      {/* 2. Bold luminous right-to-left golden light blade sweep (250–1150ms) */}
      <div className="agent-free-blade-track">
        <div className="agent-free-blade-wrap">
          <div className="agent-free-blade-trail" />
          <div className="agent-free-blade-core" />
        </div>
      </div>

      {/* 8 varied-size golden ember/stardust <circle> specks drifting slowly upward */}
      <div className="agent-free-embers">
        {EMBERS.map((ember) => (
          <svg
            key={ember.id}
            viewBox="0 0 10 10"
            style={{
              left: ember.x,
              top: ember.y,
              width: `${ember.size}px`,
              height: `${ember.size}px`,
              animationDelay: ember.delay,
              animationDuration: ember.dur,
            }}
            className={`agent-free-ember ${
              ember.drift === "drift-a"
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
              fill={ember.bright ? "#F7E3B5" : "#C9A063"}
            />
          </svg>
        ))}
      </div>

      {/* 3. Bold center ornamental crest, hairline wings & mode title */}
      <div className="agent-free-stage-center">
        <div className="agent-free-emblem-wrap">
          <svg
            className="agent-free-emblem-svg"
            viewBox="0 0 360 120"
            fill="none"
            aria-hidden="true"
            focusable="false"
          >
            <defs>
              <linearGradient
                id="agent-folio-gold"
                x1="180"
                y1="10"
                x2="180"
                y2="110"
                gradientUnits="userSpaceOnUse"
              >
                <stop offset="0%" stopColor="#F7E3B5" />
                <stop offset="50%" stopColor="#E5C98E" />
                <stop offset="100%" stopColor="#B88B44" />
              </linearGradient>
              <linearGradient
                id="agent-folio-wing-l"
                x1="132"
                y1="60"
                x2="18"
                y2="60"
                gradientUnits="userSpaceOnUse"
              >
                <stop offset="0%" stopColor="#F5DFB0" />
                <stop offset="68%" stopColor="#C9A063" />
                <stop offset="100%" stopColor="#C9A063" stopOpacity="0.25" />
              </linearGradient>
              <linearGradient
                id="agent-folio-wing-r"
                x1="228"
                y1="60"
                x2="342"
                y2="60"
                gradientUnits="userSpaceOnUse"
              >
                <stop offset="0%" stopColor="#F5DFB0" />
                <stop offset="68%" stopColor="#C9A063" />
                <stop offset="100%" stopColor="#C9A063" stopOpacity="0.25" />
              </linearGradient>
            </defs>

            {/* Symmetric horizontal hairline wings extending ~220px */}
            <path
              className="agent-free-draw agent-free-draw-wing"
              d="M132 60 L22 60"
              pathLength="100"
              stroke="url(#agent-folio-wing-l)"
              strokeWidth="1.35"
              strokeLinecap="round"
            />
            <path
              className="agent-free-draw agent-free-draw-wing"
              d="M228 60 L338 60"
              pathLength="100"
              stroke="url(#agent-folio-wing-r)"
              strokeWidth="1.35"
              strokeLinecap="round"
            />

            {/* Tiny inner wing secondary accents */}
            <path
              className="agent-free-draw agent-free-draw-wing-sub"
              d="M132 60 L96 60"
              pathLength="100"
              stroke="#F7E3B5"
              strokeWidth="2.1"
              strokeOpacity="0.4"
              strokeLinecap="round"
            />
            <path
              className="agent-free-draw agent-free-draw-wing-sub"
              d="M228 60 L264 60"
              pathLength="100"
              stroke="#F7E3B5"
              strokeWidth="2.1"
              strokeOpacity="0.4"
              strokeLinecap="round"
            />

            {/* Outer ornamental diamond frame (~94px tall) */}
            <path
              className="agent-free-draw agent-free-draw-outer"
              d="M180 12 L228 60 L180 108 L132 60 Z"
              pathLength="100"
              stroke="url(#agent-folio-gold)"
              strokeWidth="1.8"
              strokeLinejoin="round"
            />

            {/* Inner delicate diamond ring */}
            <path
              className="agent-free-draw agent-free-draw-inner"
              d="M180 26 L214 60 L180 94 L146 60 Z"
              pathLength="100"
              stroke="#C9A063"
              strokeWidth="1.1"
              strokeOpacity="0.82"
              strokeLinejoin="round"
            />

            {/* Stylized fountain-pen nib crest in the center */}
            <path
              className="agent-free-draw agent-free-draw-nib"
              d="M180 31 C187 43 191 52 191 61 C191 69 185.5 76 180 86 C174.5 76 169 69 169 61 C169 52 173 43 180 31 Z"
              pathLength="100"
              stroke="#F7E3B5"
              strokeWidth="1.65"
              strokeLinejoin="round"
            />
            <path
              className="agent-free-draw agent-free-draw-slit"
              d="M180 33 L180 57"
              pathLength="100"
              stroke="#F7E3B5"
              strokeWidth="1.4"
              strokeLinecap="round"
            />
            <circle
              className="agent-free-nib-dot"
              cx="180"
              cy="60"
              r="3"
              fill="#F7E3B5"
            />

            {/* Outer diamond finials & wingtip sparkles */}
            <g className="agent-free-finials">
              <rect
                x="13"
                y="57.2"
                width="5.6"
                height="5.6"
                rx="0.6"
                transform="rotate(45 15.8 60)"
                fill="#E5C98E"
              />
              <rect
                x="341.4"
                y="57.2"
                width="5.6"
                height="5.6"
                rx="0.6"
                transform="rotate(45 344.2 60)"
                fill="#E5C98E"
              />
              <circle cx="180" cy="6" r="1.9" fill="#F7E3B5" />
              <circle cx="180" cy="114" r="1.9" fill="#F7E3B5" />
            </g>
          </svg>
        </div>

        {/* Bold Arabic title & calm delayed subtitle */}
        <h2 className="agent-free-title font-manga">حُرّ</h2>
        <p className="agent-free-subtitle">ابدأ حكايتك</p>
      </div>
    </div>,
    document.body,
  );
});
