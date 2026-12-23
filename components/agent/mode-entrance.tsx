"use client";

import { memo, type CSSProperties } from "react";
import { createPortal } from "react-dom";

/**
 * Unclipped full-screen golden sandstorm ("عاصفة رمل دهبي وهوا ولمعة").
 * Three depth layers erupt from the opening book seam in 3 staggered gust
 * waves (~2.45s – 5.20s):
 *   - "sand"  (28): crisp 2.5px–4.5px warm gold/amber specks arcing swiftly
 *   - "orb"   (15): softer 5px–8px radial-gradient fairy-dust orbs (parallax)
 *   - "glint" (11): sharp 4-point star glints that scale, spin & twinkle
 *
 * cx/cy add perpendicular mid-flight arc deflection (vw/vh) so particles
 * swirl along curved gusts rather than stiff straight lines.
 */
type FreeMote = {
  x: string;
  y: string;
  size: string;
  color: string;
  shape: "sand" | "orb" | "glint";
  cx: string;
  cy: string;
  dx: string;
  dy: string;
  spin: string;
  delay: string;
  duration: string;
  opacity: string;
};

const FREE_MOTES: FreeMote[] = [
  // ── WAVE 1: Strong initial burst as the cover cracks open (2450–2690ms) ──
  { x: "38%", y: "58%", size: "3.4px", color: "#F3DFB8", shape: "sand", cx: "-28", cy: "-28", dx: "-64", dy: "-34", spin: "0deg", delay: "2450ms", duration: "1980ms", opacity: "0.95" },
  { x: "42%", y: "48%", size: "2.8px", color: "#D9AD63", shape: "sand", cx: "-36", cy: "-26", dx: "-72", dy: "-42", spin: "0deg", delay: "2480ms", duration: "1920ms", opacity: "0.92" },
  { x: "44%", y: "66%", size: "4.2px", color: "#C9A063", shape: "sand", cx: "-26", cy: "-6", dx: "-58", dy: "-14", spin: "0deg", delay: "2500ms", duration: "2040ms", opacity: "0.92" },
  { x: "40%", y: "39%", size: "3.0px", color: "#F3DFB8", shape: "sand", cx: "-34", cy: "-24", dx: "-68", dy: "-36", spin: "0deg", delay: "2520ms", duration: "1960ms", opacity: "0.9" },
  { x: "47%", y: "54%", size: "3.8px", color: "#D9AD63", shape: "sand", cx: "-30", cy: "-22", dx: "-78", dy: "-28", spin: "0deg", delay: "2540ms", duration: "2080ms", opacity: "0.95" },
  { x: "36%", y: "69%", size: "2.6px", color: "#F3DFB8", shape: "sand", cx: "-20", cy: "16", dx: "-48", dy: "26", spin: "0deg", delay: "2570ms", duration: "1940ms", opacity: "0.86" },
  { x: "45%", y: "43%", size: "4.5px", color: "#D9AD63", shape: "sand", cx: "-32", cy: "-34", dx: "-66", dy: "-46", spin: "0deg", delay: "2590ms", duration: "2060ms", opacity: "0.92" },
  { x: "39%", y: "62%", size: "3.2px", color: "#C9A063", shape: "sand", cx: "-40", cy: "-14", dx: "-76", dy: "-22", spin: "0deg", delay: "2620ms", duration: "2020ms", opacity: "0.9" },
  { x: "49%", y: "60%", size: "3.6px", color: "#F3DFB8", shape: "sand", cx: "-24", cy: "8", dx: "-60", dy: "18", spin: "0deg", delay: "2650ms", duration: "2000ms", opacity: "0.88" },
  { x: "41%", y: "34%", size: "2.5px", color: "#D9AD63", shape: "sand", cx: "-28", cy: "-18", dx: "-62", dy: "-32", spin: "0deg", delay: "2680ms", duration: "1940ms", opacity: "0.88" },
  // Wave 1 glowing fairy-dust orbs
  { x: "42%", y: "56%", size: "7px", color: "#FFF9E6", shape: "orb", cx: "-26", cy: "-26", dx: "-56", dy: "-34", spin: "0deg", delay: "2510ms", duration: "2280ms", opacity: "0.92" },
  { x: "46%", y: "46%", size: "5.8px", color: "#F6E4BE", shape: "orb", cx: "-22", cy: "-24", dx: "-52", dy: "-38", spin: "0deg", delay: "2560ms", duration: "2340ms", opacity: "0.86" },
  { x: "39%", y: "66%", size: "6.4px", color: "#F3DFB8", shape: "orb", cx: "-18", cy: "6", dx: "-44", dy: "16", spin: "0deg", delay: "2610ms", duration: "2260ms", opacity: "0.84" },
  { x: "50%", y: "50%", size: "7.8px", color: "#FFF9E6", shape: "orb", cx: "-30", cy: "-12", dx: "-62", dy: "-20", spin: "0deg", delay: "2660ms", duration: "2420ms", opacity: "0.9" },
  // Wave 1 twinkling star glints
  { x: "44%", y: "40%", size: "13px", color: "#FFFDF2", shape: "glint", cx: "-26", cy: "-28", dx: "-54", dy: "-40", spin: "165deg", delay: "2550ms", duration: "2120ms", opacity: "0.96" },
  { x: "37%", y: "54%", size: "10px", color: "#F6E4BE", shape: "glint", cx: "-32", cy: "-14", dx: "-64", dy: "-22", spin: "-150deg", delay: "2630ms", duration: "2040ms", opacity: "0.92" },
  { x: "48%", y: "64%", size: "11px", color: "#FFFDF2", shape: "glint", cx: "-20", cy: "10", dx: "-46", dy: "22", spin: "145deg", delay: "2690ms", duration: "1980ms", opacity: "0.9" },

  // ── WAVE 2: Main sweeping golden swirl across the full viewport (2740–3080ms) ──
  { x: "46%", y: "52%", size: "3.6px", color: "#F3DFB8", shape: "sand", cx: "-34", cy: "-20", dx: "-80", dy: "-32", spin: "0deg", delay: "2740ms", duration: "2020ms", opacity: "0.96" },
  { x: "40%", y: "44%", size: "2.7px", color: "#D9AD63", shape: "sand", cx: "-30", cy: "-30", dx: "-70", dy: "-44", spin: "0deg", delay: "2770ms", duration: "1980ms", opacity: "0.9" },
  { x: "43%", y: "72%", size: "4.0px", color: "#C9A063", shape: "sand", cx: "-18", cy: "18", dx: "-46", dy: "32", spin: "0deg", delay: "2800ms", duration: "2060ms", opacity: "0.88" },
  { x: "52%", y: "46%", size: "3.2px", color: "#F3DFB8", shape: "sand", cx: "16", cy: "-20", dx: "36", dy: "-32", spin: "0deg", delay: "2820ms", duration: "2020ms", opacity: "0.88" },
  { x: "35%", y: "50%", size: "2.8px", color: "#D9AD63", shape: "sand", cx: "-34", cy: "-8", dx: "-68", dy: "-14", spin: "0deg", delay: "2850ms", duration: "1960ms", opacity: "0.92" },
  { x: "48%", y: "36%", size: "3.4px", color: "#F3DFB8", shape: "sand", cx: "-22", cy: "-24", dx: "-52", dy: "-38", spin: "0deg", delay: "2880ms", duration: "2040ms", opacity: "0.9" },
  { x: "55%", y: "58%", size: "3.8px", color: "#D9AD63", shape: "sand", cx: "22", cy: "-10", dx: "44", dy: "-18", spin: "0deg", delay: "2910ms", duration: "2060ms", opacity: "0.86" },
  { x: "38%", y: "76%", size: "3.0px", color: "#F3DFB8", shape: "sand", cx: "-24", cy: "14", dx: "-54", dy: "26", spin: "0deg", delay: "2940ms", duration: "1960ms", opacity: "0.84" },
  { x: "45%", y: "59%", size: "4.4px", color: "#C9A063", shape: "sand", cx: "-36", cy: "-6", dx: "-74", dy: "-10", spin: "0deg", delay: "2970ms", duration: "2000ms", opacity: "0.92" },
  { x: "54%", y: "66%", size: "2.9px", color: "#D9AD63", shape: "sand", cx: "16", cy: "14", dx: "38", dy: "24", spin: "0deg", delay: "3010ms", duration: "1940ms", opacity: "0.82" },
  { x: "41%", y: "30%", size: "3.2px", color: "#F3DFB8", shape: "sand", cx: "-26", cy: "-18", dx: "-56", dy: "-28", spin: "0deg", delay: "3040ms", duration: "1900ms", opacity: "0.88" },
  // Wave 2 glowing fairy-dust orbs
  { x: "44%", y: "50%", size: "8px", color: "#FFF9E6", shape: "orb", cx: "-28", cy: "-16", dx: "-64", dy: "-26", spin: "0deg", delay: "2760ms", duration: "2260ms", opacity: "0.94" },
  { x: "49%", y: "38%", size: "6.2px", color: "#F6E4BE", shape: "orb", cx: "-18", cy: "-24", dx: "-44", dy: "-38", spin: "0deg", delay: "2830ms", duration: "2200ms", opacity: "0.88" },
  { x: "37%", y: "60%", size: "5.4px", color: "#FFF9E6", shape: "orb", cx: "-24", cy: "4", dx: "-56", dy: "10", spin: "0deg", delay: "2890ms", duration: "2160ms", opacity: "0.86" },
  { x: "54%", y: "48%", size: "6.8px", color: "#F6E4BE", shape: "orb", cx: "18", cy: "-16", dx: "40", dy: "-26", spin: "0deg", delay: "2930ms", duration: "2140ms", opacity: "0.84" },
  { x: "46%", y: "70%", size: "5.6px", color: "#F3DFB8", shape: "orb", cx: "-14", cy: "16", dx: "-34", dy: "28", spin: "0deg", delay: "2990ms", duration: "2080ms", opacity: "0.82" },
  { x: "42%", y: "41%", size: "7.2px", color: "#FFF9E6", shape: "orb", cx: "-30", cy: "-26", dx: "-68", dy: "-40", spin: "0deg", delay: "3050ms", duration: "2040ms", opacity: "0.9" },
  // Wave 2 twinkling star glints
  { x: "47%", y: "48%", size: "15px", color: "#FFFDF2", shape: "glint", cx: "-26", cy: "-18", dx: "-58", dy: "-30", spin: "185deg", delay: "2790ms", duration: "2120ms", opacity: "1" },
  { x: "39%", y: "33%", size: "10.5px", color: "#F6E4BE", shape: "glint", cx: "-24", cy: "-20", dx: "-52", dy: "-34", spin: "-165deg", delay: "2870ms", duration: "2040ms", opacity: "0.9" },
  { x: "56%", y: "42%", size: "12px", color: "#FFFDF2", shape: "glint", cx: "18", cy: "-18", dx: "38", dy: "-28", spin: "155deg", delay: "2950ms", duration: "2000ms", opacity: "0.9" },
  { x: "41%", y: "67%", size: "9.5px", color: "#F6E4BE", shape: "glint", cx: "-22", cy: "10", dx: "-50", dy: "20", spin: "-140deg", delay: "3030ms", duration: "1940ms", opacity: "0.88" },

  // ── WAVE 3: Softer trailing golden shimmer & settling wisps (3100–3460ms) ──
  { x: "43%", y: "55%", size: "3.0px", color: "#F3DFB8", shape: "sand", cx: "-24", cy: "-18", dx: "-56", dy: "-30", spin: "0deg", delay: "3100ms", duration: "1880ms", opacity: "0.9" },
  { x: "49%", y: "62%", size: "3.5px", color: "#D9AD63", shape: "sand", cx: "-18", cy: "6", dx: "-42", dy: "14", spin: "0deg", delay: "3140ms", duration: "1840ms", opacity: "0.86" },
  { x: "36%", y: "46%", size: "2.6px", color: "#C9A063", shape: "sand", cx: "-28", cy: "-12", dx: "-58", dy: "-20", spin: "0deg", delay: "3180ms", duration: "1820ms", opacity: "0.85" },
  { x: "53%", y: "52%", size: "3.2px", color: "#F3DFB8", shape: "sand", cx: "14", cy: "-12", dx: "30", dy: "-20", spin: "0deg", delay: "3220ms", duration: "1780ms", opacity: "0.82" },
  { x: "45%", y: "37%", size: "2.8px", color: "#D9AD63", shape: "sand", cx: "-20", cy: "-16", dx: "-46", dy: "-26", spin: "0deg", delay: "3270ms", duration: "1740ms", opacity: "0.84" },
  { x: "40%", y: "64%", size: "3.8px", color: "#F3DFB8", shape: "sand", cx: "-22", cy: "-2", dx: "-48", dy: "-4", spin: "0deg", delay: "3330ms", duration: "1700ms", opacity: "0.86" },
  { x: "51%", y: "68%", size: "2.5px", color: "#C9A063", shape: "sand", cx: "12", cy: "10", dx: "26", dy: "18", spin: "0deg", delay: "3390ms", duration: "1660ms", opacity: "0.78" },
  // Wave 3 glowing fairy-dust orbs
  { x: "47%", y: "44%", size: "6.6px", color: "#FFF9E6", shape: "orb", cx: "-18", cy: "-18", dx: "-42", dy: "-28", spin: "0deg", delay: "3120ms", duration: "1940ms", opacity: "0.86" },
  { x: "38%", y: "52%", size: "5.2px", color: "#F6E4BE", shape: "orb", cx: "-22", cy: "-6", dx: "-48", dy: "-12", spin: "0deg", delay: "3200ms", duration: "1860ms", opacity: "0.82" },
  { x: "55%", y: "56%", size: "6.0px", color: "#F3DFB8", shape: "orb", cx: "14", cy: "-8", dx: "32", dy: "-14", spin: "0deg", delay: "3290ms", duration: "1780ms", opacity: "0.78" },
  { x: "44%", y: "74%", size: "5.0px", color: "#FFF9E6", shape: "orb", cx: "-10", cy: "10", dx: "-26", dy: "18", spin: "0deg", delay: "3360ms", duration: "1720ms", opacity: "0.76" },
  { x: "41%", y: "38%", size: "7.4px", color: "#F6E4BE", shape: "orb", cx: "-24", cy: "-18", dx: "-52", dy: "-28", spin: "0deg", delay: "3420ms", duration: "1660ms", opacity: "0.82" },
  // Wave 3 twinkling star glints
  { x: "45%", y: "56%", size: "12.5px", color: "#FFFDF2", shape: "glint", cx: "-22", cy: "-12", dx: "-50", dy: "-20", spin: "170deg", delay: "3160ms", duration: "1880ms", opacity: "0.94" },
  { x: "51%", y: "34%", size: "9.5px", color: "#F6E4BE", shape: "glint", cx: "12", cy: "-16", dx: "28", dy: "-26", spin: "-155deg", delay: "3260ms", duration: "1780ms", opacity: "0.86" },
  { x: "35%", y: "62%", size: "11px", color: "#FFFDF2", shape: "glint", cx: "-24", cy: "2", dx: "-54", dy: "4", spin: "140deg", delay: "3350ms", duration: "1720ms", opacity: "0.88" },
  { x: "48%", y: "42%", size: "9px", color: "#F6E4BE", shape: "glint", cx: "-16", cy: "-14", dx: "-38", dy: "-24", spin: "-130deg", delay: "3440ms", duration: "1640ms", opacity: "0.84" },
];

type FreeWindRibbon = {
  id: string;
  d: string;
  className: string;
  haloWidth: number;
  coreWidth: number;
  gradId: string;
};

const FREE_WIND_RIBBONS: FreeWindRibbon[] = [
  {
    id: "w1",
    d: "M 490 615 C 430 560 390 480 345 415 C 295 342 200 265 -60 170",
    className: "agent-free-wind-1",
    haloWidth: 16,
    coreWidth: 2.6,
    gradId: "agent-free-wind-grad-a",
  },
  {
    id: "w2",
    d: "M 500 470 C 445 390 400 320 335 268 C 255 204 140 155 -70 95",
    className: "agent-free-wind-2",
    haloWidth: 12,
    coreWidth: 1.9,
    gradId: "agent-free-wind-grad-b",
  },
  {
    id: "w3",
    d: "M 515 565 C 440 578 378 525 318 492 C 235 446 115 432 -85 405",
    className: "agent-free-wind-3",
    haloWidth: 14,
    coreWidth: 2.2,
    gradId: "agent-free-wind-grad-a",
  },
  {
    id: "w4",
    d: "M 475 660 C 422 708 358 726 292 758 C 205 800 85 830 -75 880",
    className: "agent-free-wind-4",
    haloWidth: 13,
    coreWidth: 2.0,
    gradId: "agent-free-wind-grad-b",
  },
  {
    id: "w5",
    d: "M 505 495 C 555 442 608 398 668 358 C 752 302 885 248 1065 185",
    className: "agent-free-wind-5",
    haloWidth: 11,
    coreWidth: 1.7,
    gradId: "agent-free-wind-grad-b",
  },
];

const NIB_OUTLINE =
  "M100 152 C92 134 85 118 79 102 C75 92 69 87 61 83 L82 74 L118 74 L139 83 C131 87 125 92 121 102 C115 118 108 134 100 152 Z";
const NIB_COLLAR =
  "M82 74 L82 64 C82 58 88 56 100 56 C112 56 118 58 118 64 L118 74";
const NIB_SHOULDER_L = "M71 87 C78 82 86 79 93 78";
const NIB_SHOULDER_R = "M129 87 C122 82 114 79 107 78";

const PAGE_TWO_PROSE = [
  "في زاويةٍ هادئةٍ من المكتبة، تنتظر الحكايات من يفتح أوّل صفحةٍ منها.",
  "كلُّ سطرٍ يحمل صوتًا، وكلُّ ورقةٍ تخبّئ عالمًا لم يُروَ بعد.",
  "ابدأ بخيطٍ واحد، ثم دع الخيال ينسج ما حوله.",
];

const PAGE_THREE_PROSE = [
  "للأسماء أثرها، وللمشاهد نبضها الخاص حين تلتقي في نسقٍ واحد.",
  "اكتب ما تراه، واسأل عمّا يخفى بين السطور.",
  "هنا تُحفظ الأفكار، وتكبر حتى تصير حكاية.",
];

/**
 * RTL 3D hardcover book opening (5.4s, one-shot).
 *
 * 0.00–0.90s: the centered hardcover-proportion book settles from a tilted
 * arrival pose to flat over a rich espresso-obsidian veil.
 * 0.50–1.75s: the engraved gold nib seal draws via stroke-dashoffset, while
 * "حُرّ" and "ابدأ حكايتك" rise (0.95–2.00s) and the diagonal key-light and
 * foil sheen sweep across the cover (0.95–2.35s).
 * 2.35–2.85s: a calm 4deg anticipation lift with a left-edge gold seam glow.
 * 2.85–4.85s: the hardcover swings rightward to 142deg while pages 1–3 fan
 * behind it (+150/+300/+450ms) to 130deg, 120deg and 110deg, and a golden
 * fairy-sand burst drifts out of the opening seam toward the upper-left.
 * 2.85–4.60s: the obsidian veil fades open while the cover swings, so the real
 * warm /agent chat is immediately visible inside the open book. A full-screen
 * golden fairy-sand and air-stream burst sweeps out of the seam (2.65–5.2s).
 * 4.55–5.40s: soft fade-clear; AgentWorkspace unmounts at 5.5s.
 *
 * Only transform, opacity, background-position and SVG stroke-dashoffset
 * animate. No blur filters, no canvas. pointer-events stay off.
 * AgentBackdrop mounts it only for a free-mode switch.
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
        <div className="agent-free-spill" />
        <div className="agent-free-shadow" />

        <div className="agent-free-settle">
          <div className="agent-free-cover">
            <div className="agent-free-cover-front" dir="rtl">
              <span className="agent-free-spine">
                <i className="agent-free-rib agent-free-rib-1" />
                <i className="agent-free-rib agent-free-rib-2" />
                <i className="agent-free-rib agent-free-rib-3" />
                <i className="agent-free-rib agent-free-rib-4" />
              </span>

              <span className="agent-free-frame">
                <i className="agent-free-pip agent-free-pip-t" />
                <i className="agent-free-pip agent-free-pip-b" />
                <i className="agent-free-pip agent-free-pip-r" />
                <i className="agent-free-pip agent-free-pip-l" />
                <i className="agent-free-bracket agent-free-bracket-tl" />
                <i className="agent-free-bracket agent-free-bracket-tr" />
                <i className="agent-free-bracket agent-free-bracket-bl" />
                <i className="agent-free-bracket agent-free-bracket-br" />
              </span>

              <span className="agent-free-guard agent-free-guard-tl" />
              <span className="agent-free-guard agent-free-guard-bl" />

              <span
                className="agent-free-label agent-free-label-top"
                dir="ltr"
              >
                ORIGIN
              </span>
              <span className="agent-free-label agent-free-label-bottom">
                مكتبة الحكايات
              </span>

              <div className="agent-free-cover-main">
                <svg
                  className="agent-free-seal"
                  viewBox="0 0 200 200"
                  aria-hidden="true"
                  focusable="false"
                >
                  <defs>
                    <linearGradient
                      id="agent-free-gold"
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

                  {/* Overlapping double diamond + square crest */}
                  <path
                    className="agent-free-stroke agent-free-dia-o"
                    d="M100 12 L188 100 L100 188 L12 100 Z"
                    pathLength="1"
                  />
                  <path
                    className="agent-free-stroke agent-free-dia-i"
                    d="M100 30 L170 100 L100 170 L30 100 Z"
                    pathLength="1"
                  />
                  <rect
                    className="agent-free-stroke agent-free-sq"
                    x="48"
                    y="48"
                    width="104"
                    height="104"
                    rx="1.5"
                    pathLength="1"
                  />

                  {/* Minimal botanical wisps */}
                  <path
                    className="agent-free-stroke agent-free-wisp"
                    d="M26 142 C16 132 14 118 22 104"
                    pathLength="1"
                  />
                  <path
                    className="agent-free-stroke agent-free-wisp"
                    d="M21 120 C15 116 11 110 10 102"
                    pathLength="1"
                  />
                  <path
                    className="agent-free-stroke agent-free-wisp"
                    d="M174 142 C184 132 186 118 178 104"
                    pathLength="1"
                  />
                  <path
                    className="agent-free-stroke agent-free-wisp"
                    d="M179 120 C185 116 189 110 190 102"
                    pathLength="1"
                  />

                  {/* Classic fountain pen nib */}
                  <path
                    className="agent-free-nib-body"
                    d={NIB_OUTLINE}
                    fill="url(#agent-free-gold)"
                  />
                  <path
                    className="agent-free-stroke agent-free-nib-outline"
                    d={NIB_OUTLINE}
                    pathLength="1"
                    stroke="url(#agent-free-gold)"
                  />
                  <path
                    className="agent-free-stroke agent-free-nib-collar"
                    d={NIB_COLLAR}
                    pathLength="1"
                    stroke="url(#agent-free-gold)"
                  />
                  <path
                    className="agent-free-stroke agent-free-nib-shoulder"
                    d={NIB_SHOULDER_L}
                    pathLength="1"
                    stroke="url(#agent-free-gold)"
                  />
                  <path
                    className="agent-free-stroke agent-free-nib-shoulder"
                    d={NIB_SHOULDER_R}
                    pathLength="1"
                    stroke="url(#agent-free-gold)"
                  />
                  <circle
                    className="agent-free-stroke agent-free-nib-hole"
                    cx="100"
                    cy="106"
                    r="4.6"
                    pathLength="1"
                    stroke="url(#agent-free-gold)"
                  />
                  <path
                    className="agent-free-stroke agent-free-nib-slit"
                    d="M100 151 L100 111"
                    pathLength="1"
                    stroke="url(#agent-free-gold)"
                  />
                </svg>

                <span className="agent-free-wordmark">حُرّ</span>
                <p className="agent-free-tagline">ابدأ حكايتك</p>
              </div>

              <span className="agent-free-seam" />
              <span className="agent-free-sheen" />
            </div>

            <div className="agent-free-endpaper" aria-hidden="true">
              <span className="agent-free-endpaper-frame" />
              <span className="agent-free-endpaper-crest">
                <span>أ</span>
              </span>
            </div>
          </div>

          <div className="agent-free-page agent-free-page-1">
            <div className="agent-free-page-face agent-free-page-face-1">
              <div className="agent-free-page-inner agent-free-page-inner-1">
                <p className="agent-free-page-kicker">الطبعة الأولى</p>
                <p className="agent-free-page-chapter">الفصل الأوّل</p>
                <span className="agent-free-page-ornament" />
                <p className="agent-free-page-serif">حكايةٌ تبدأ من هنا</p>
              </div>
              <span className="agent-free-page-num">١</span>
            </div>
            <div className="agent-free-page-back" />
            <span className="agent-free-page-edge" />
          </div>

          <div className="agent-free-page agent-free-page-2">
            <div className="agent-free-page-face agent-free-page-face-2">
              <div className="agent-free-page-inner agent-free-page-inner-2">
                {PAGE_TWO_PROSE.map((line) => (
                  <p key={line} className="agent-free-page-prose">
                    {line}
                  </p>
                ))}
              </div>
              <span className="agent-free-page-num">٢</span>
            </div>
            <div className="agent-free-page-back" />
            <span className="agent-free-page-edge" />
          </div>

          <div className="agent-free-page agent-free-page-3">
            <div className="agent-free-page-face agent-free-page-face-3">
              <div className="agent-free-page-inner agent-free-page-inner-3">
                {PAGE_THREE_PROSE.map((line) => (
                  <p key={line} className="agent-free-page-prose">
                    {line}
                  </p>
                ))}
              </div>
              <span className="agent-free-page-num">٣</span>
            </div>
            <div className="agent-free-page-back" />
            <span className="agent-free-page-edge" />
          </div>
        </div>
      </div>

      <div className="agent-free-dust" aria-hidden="true">
        <svg
          className="agent-free-winds"
          viewBox="0 0 1000 1000"
          preserveAspectRatio="xMidYMid slice"
          aria-hidden="true"
          focusable="false"
        >
          <defs>
            <linearGradient
              id="agent-free-wind-grad-a"
              x1="100%"
              y1="65%"
              x2="0%"
              y2="15%"
            >
              <stop offset="0%" stopColor="#D9AD63" stopOpacity="0" />
              <stop offset="18%" stopColor="#F3DFB8" stopOpacity="0.65" />
              <stop offset="52%" stopColor="#FFF9E6" stopOpacity="1" />
              <stop offset="82%" stopColor="#F6E4BE" stopOpacity="0.55" />
              <stop offset="100%" stopColor="#C9A063" stopOpacity="0" />
            </linearGradient>
            <linearGradient
              id="agent-free-wind-grad-b"
              x1="0%"
              y1="100%"
              x2="100%"
              y2="0%"
            >
              <stop offset="0%" stopColor="#C9A063" stopOpacity="0" />
              <stop offset="22%" stopColor="#F6E4BE" stopOpacity="0.6" />
              <stop offset="55%" stopColor="#FFFDF2" stopOpacity="0.95" />
              <stop offset="84%" stopColor="#D9AD63" stopOpacity="0.5" />
              <stop offset="100%" stopColor="#D9AD63" stopOpacity="0" />
            </linearGradient>
          </defs>

          {FREE_WIND_RIBBONS.map((ribbon) => (
            <g key={ribbon.id} className={`agent-free-wind ${ribbon.className}`}>
              <path
                className="agent-free-wind-halo"
                d={ribbon.d}
                stroke={`url(#${ribbon.gradId})`}
                strokeWidth={ribbon.haloWidth}
                pathLength="1"
              />
              <path
                className="agent-free-wind-core"
                d={ribbon.d}
                stroke={`url(#${ribbon.gradId})`}
                strokeWidth={ribbon.coreWidth}
                pathLength="1"
              />
            </g>
          ))}
        </svg>

        {FREE_MOTES.map((mote, index) => (
          <span
            key={index}
            className={`agent-free-mote agent-free-mote-${mote.shape}`}
            style={
              {
                "--free-x": mote.x,
                "--free-y": mote.y,
                "--free-size": mote.size,
                "--free-color": mote.color,
                "--free-cx": mote.cx,
                "--free-cy": mote.cy,
                "--free-dx": mote.dx,
                "--free-dy": mote.dy,
                "--free-spin": mote.spin,
                "--free-delay": mote.delay,
                "--free-duration": mote.duration,
                "--free-opacity": mote.opacity,
              } as CSSProperties
            }
          />
        ))}
      </div>
    </div>,
    document.body,
  );
});
