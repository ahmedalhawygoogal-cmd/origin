"use client";

import { memo, type CSSProperties } from "react";
import { createPortal } from "react-dom";

/**
 * Full-screen golden fairy-sand burst. x/y are viewport percentages; dx/dy are
 * viewport-relative travel (vw/vh) as the motes sweep outward from the opening
 * book seam toward the upper-left and sides between ~2.65s and ~5.2s.
 * "glint" motes render as delicate 4-point diamond sparkles.
 */
type FreeMote = {
  x: string;
  y: string;
  size: string;
  color: string;
  shape: "dot" | "glint";
  dx: string;
  dy: string;
  spin: string;
  delay: string;
  duration: string;
  opacity: string;
};

const FREE_MOTES: FreeMote[] = [
  { x: "36%", y: "62%", size: "4px", color: "#FFF6D6", shape: "dot", dx: "-54", dy: "-28", spin: "0deg", delay: "2650ms", duration: "2300ms", opacity: "0.95" },
  { x: "42%", y: "44%", size: "3px", color: "#F6E4BE", shape: "dot", dx: "-62", dy: "-30", spin: "0deg", delay: "2720ms", duration: "2200ms", opacity: "0.9" },
  { x: "48%", y: "70%", size: "5px", color: "#D9AD63", shape: "dot", dx: "-48", dy: "-20", spin: "0deg", delay: "2680ms", duration: "2100ms", opacity: "0.9" },
  { x: "39%", y: "54%", size: "3.5px", color: "#FFF6D6", shape: "dot", dx: "-70", dy: "-34", spin: "0deg", delay: "2750ms", duration: "2400ms", opacity: "0.95" },
  { x: "52%", y: "36%", size: "8px", color: "#FFF6D6", shape: "glint", dx: "-58", dy: "-42", spin: "150deg", delay: "2820ms", duration: "2300ms", opacity: "0.95" },
  { x: "45%", y: "78%", size: "4px", color: "#F6E4BE", shape: "dot", dx: "-44", dy: "8", spin: "0deg", delay: "2900ms", duration: "2000ms", opacity: "0.9" },
  { x: "34%", y: "40%", size: "3px", color: "#D9AD63", shape: "dot", dx: "-66", dy: "-24", spin: "0deg", delay: "2800ms", duration: "2300ms", opacity: "0.85" },
  { x: "55%", y: "58%", size: "5px", color: "#FFF6D6", shape: "dot", dx: "-52", dy: "-18", spin: "0deg", delay: "2860ms", duration: "2200ms", opacity: "1" },
  { x: "40%", y: "66%", size: "6px", color: "#F6E4BE", shape: "dot", dx: "-76", dy: "-30", spin: "0deg", delay: "2950ms", duration: "2300ms", opacity: "0.9" },
  { x: "50%", y: "48%", size: "3px", color: "#FFF6D6", shape: "dot", dx: "-60", dy: "-44", spin: "0deg", delay: "2740ms", duration: "2300ms", opacity: "0.95" },
  { x: "38%", y: "32%", size: "7px", color: "#F6E4BE", shape: "glint", dx: "-64", dy: "-30", spin: "120deg", delay: "3000ms", duration: "2200ms", opacity: "0.9" },
  { x: "57%", y: "68%", size: "3.5px", color: "#D9AD63", shape: "dot", dx: "-46", dy: "10", spin: "0deg", delay: "3060ms", duration: "2000ms", opacity: "0.85" },
  { x: "43%", y: "60%", size: "4px", color: "#FFF6D6", shape: "dot", dx: "-80", dy: "-36", spin: "0deg", delay: "2980ms", duration: "2300ms", opacity: "1" },
  { x: "32%", y: "50%", size: "3px", color: "#F6E4BE", shape: "dot", dx: "-60", dy: "-20", spin: "0deg", delay: "3100ms", duration: "2100ms", opacity: "0.9" },
  { x: "47%", y: "30%", size: "9px", color: "#FFF6D6", shape: "glint", dx: "-54", dy: "-38", spin: "170deg", delay: "3140ms", duration: "2100ms", opacity: "0.9" },
  { x: "41%", y: "74%", size: "4.5px", color: "#D9AD63", shape: "dot", dx: "-56", dy: "12", spin: "0deg", delay: "3040ms", duration: "2100ms", opacity: "0.9" },
  { x: "53%", y: "42%", size: "3px", color: "#FFF6D6", shape: "dot", dx: "-72", dy: "-32", spin: "0deg", delay: "3180ms", duration: "2100ms", opacity: "0.88" },
  { x: "36%", y: "46%", size: "5px", color: "#F6E4BE", shape: "dot", dx: "-50", dy: "-26", spin: "0deg", delay: "3220ms", duration: "2000ms", opacity: "0.9" },
  { x: "49%", y: "64%", size: "7px", color: "#FFF6D6", shape: "glint", dx: "-66", dy: "-24", spin: "135deg", delay: "3280ms", duration: "1900ms", opacity: "0.95" },
  { x: "31%", y: "70%", size: "3.5px", color: "#D9AD63", shape: "dot", dx: "-42", dy: "14", spin: "0deg", delay: "3300ms", duration: "1900ms", opacity: "0.85" },
  { x: "44%", y: "38%", size: "4px", color: "#FFF6D6", shape: "dot", dx: "-78", dy: "-40", spin: "0deg", delay: "3200ms", duration: "2000ms", opacity: "0.95" },
  { x: "56%", y: "52%", size: "3px", color: "#F6E4BE", shape: "dot", dx: "-64", dy: "-22", spin: "0deg", delay: "3340ms", duration: "1900ms", opacity: "0.9" },
  { x: "39%", y: "82%", size: "4px", color: "#FFF6D6", shape: "dot", dx: "-38", dy: "8", spin: "0deg", delay: "3380ms", duration: "1800ms", opacity: "0.85" },
  { x: "46%", y: "56%", size: "8px", color: "#D9AD63", shape: "glint", dx: "-70", dy: "-28", spin: "160deg", delay: "3420ms", duration: "1780ms", opacity: "0.9" },
  { x: "51%", y: "26%", size: "3px", color: "#FFF6D6", shape: "dot", dx: "-60", dy: "-34", spin: "0deg", delay: "3120ms", duration: "2100ms", opacity: "0.9" },
  { x: "35%", y: "58%", size: "5px", color: "#F6E4BE", shape: "dot", dx: "-48", dy: "-18", spin: "0deg", delay: "3460ms", duration: "1740ms", opacity: "0.9" },
  { x: "54%", y: "74%", size: "4px", color: "#D9AD63", shape: "dot", dx: "-50", dy: "6", spin: "0deg", delay: "3500ms", duration: "1700ms", opacity: "0.85" },
  { x: "42%", y: "52%", size: "3.5px", color: "#FFF6D6", shape: "dot", dx: "-74", dy: "-36", spin: "0deg", delay: "3260ms", duration: "1900ms", opacity: "1" },
  { x: "37%", y: "68%", size: "6px", color: "#FFF6D6", shape: "glint", dx: "-68", dy: "-20", spin: "140deg", delay: "3320ms", duration: "1800ms", opacity: "0.9" },
  { x: "48%", y: "46%", size: "3px", color: "#F6E4BE", shape: "dot", dx: "-56", dy: "-30", spin: "0deg", delay: "3540ms", duration: "1620ms", opacity: "0.9" },
  { x: "33%", y: "36%", size: "4px", color: "#FFF6D6", shape: "dot", dx: "-40", dy: "-16", spin: "0deg", delay: "3580ms", duration: "1560ms", opacity: "0.88" },
  { x: "58%", y: "62%", size: "3px", color: "#D9AD63", shape: "dot", dx: "-62", dy: "-26", spin: "0deg", delay: "3600ms", duration: "1560ms", opacity: "0.85" },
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

        <div className="agent-free-dust">
          <span className="agent-free-stream agent-free-stream-1" />
          <span className="agent-free-stream agent-free-stream-2" />
          <span className="agent-free-stream agent-free-stream-3" />
          {FREE_MOTES.map((mote, index) => (
            <span
              key={index}
              className={
                mote.shape === "glint"
                  ? "agent-free-mote agent-free-mote-glint"
                  : "agent-free-mote"
              }
              style={
                {
                  "--free-x": mote.x,
                  "--free-y": mote.y,
                  "--free-size": mote.size,
                  "--free-color": mote.color,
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
      </div>
    </div>,
    document.body,
  );
});
