"use client";

import { memo, type CSSProperties } from "react";
import { createPortal } from "react-dom";

/**
 * Golden fairy-sand motes. x/y/dx/dy are in book units (u = book width / 100)
 * so the burst follows the centered hardcover on every screen size. All motes
 * start along the book's opening left seam and drift toward the upper-left
 * and sides between ~2.4s and ~5.1s.
 */
type FreeMote = {
  x: string;
  y: string;
  size: string;
  color: string;
  dx: string;
  dy: string;
  delay: string;
  duration: string;
  opacity: string;
};

const FREE_MOTES: FreeMote[] = [
  { x: "2", y: "24", size: "2px", color: "#FFF3CF", dx: "-46", dy: "-20", delay: "2380ms", duration: "2100ms", opacity: "0.85" },
  { x: "1", y: "38", size: "3px", color: "#F6E4BE", dx: "-58", dy: "-26", delay: "2450ms", duration: "2000ms", opacity: "0.8" },
  { x: "3", y: "52", size: "1.5px", color: "#C9A063", dx: "-52", dy: "-18", delay: "2500ms", duration: "1900ms", opacity: "0.75" },
  { x: "0", y: "66", size: "2.5px", color: "#FFF3CF", dx: "-64", dy: "-24", delay: "2420ms", duration: "2200ms", opacity: "0.85" },
  { x: "4", y: "80", size: "2px", color: "#F6E4BE", dx: "-56", dy: "-14", delay: "2560ms", duration: "2000ms", opacity: "0.8" },
  { x: "2", y: "94", size: "3.5px", color: "#C9A063", dx: "-68", dy: "-18", delay: "2640ms", duration: "1900ms", opacity: "0.7" },
  { x: "5", y: "108", size: "1.5px", color: "#FFF3CF", dx: "-60", dy: "-10", delay: "2700ms", duration: "1800ms", opacity: "0.8" },
  { x: "1", y: "120", size: "2px", color: "#F6E4BE", dx: "-50", dy: "-6", delay: "2900ms", duration: "2100ms", opacity: "0.75" },
  { x: "6", y: "30", size: "4px", color: "#FFF3CF", dx: "-72", dy: "-32", delay: "2480ms", duration: "2300ms", opacity: "0.7" },
  { x: "0", y: "44", size: "1.5px", color: "#F6E4BE", dx: "-44", dy: "-22", delay: "2620ms", duration: "2000ms", opacity: "0.85" },
  { x: "3", y: "58", size: "2px", color: "#FFF3CF", dx: "-70", dy: "-20", delay: "2520ms", duration: "2100ms", opacity: "0.8" },
  { x: "2", y: "72", size: "3px", color: "#C9A063", dx: "-62", dy: "-16", delay: "2680ms", duration: "1900ms", opacity: "0.72" },
  { x: "5", y: "86", size: "1.5px", color: "#F6E4BE", dx: "-54", dy: "-12", delay: "2580ms", duration: "1800ms", opacity: "0.8" },
  { x: "0", y: "100", size: "2.5px", color: "#FFF3CF", dx: "-66", dy: "-14", delay: "2740ms", duration: "1900ms", opacity: "0.75" },
  { x: "4", y: "114", size: "2px", color: "#C9A063", dx: "-48", dy: "-8", delay: "2820ms", duration: "1700ms", opacity: "0.7" },
  { x: "2", y: "126", size: "3px", color: "#FFF3CF", dx: "-58", dy: "-4", delay: "3000ms", duration: "2000ms", opacity: "0.75" },
  { x: "7", y: "48", size: "1.5px", color: "#C9A063", dx: "-78", dy: "-28", delay: "2540ms", duration: "2400ms", opacity: "0.65" },
  { x: "1", y: "62", size: "2px", color: "#F6E4BE", dx: "-36", dy: "-12", delay: "2900ms", duration: "1800ms", opacity: "0.8" },
  { x: "4", y: "76", size: "3.5px", color: "#FFF3CF", dx: "-80", dy: "-22", delay: "2700ms", duration: "2300ms", opacity: "0.68" },
  { x: "0", y: "90", size: "1.5px", color: "#F6E4BE", dx: "-42", dy: "-8", delay: "2780ms", duration: "1700ms", opacity: "0.8" },
  { x: "3", y: "104", size: "2.5px", color: "#C9A063", dx: "-74", dy: "-12", delay: "2720ms", duration: "2000ms", opacity: "0.7" },
  { x: "1", y: "118", size: "1.5px", color: "#FFF3CF", dx: "-38", dy: "-2", delay: "2840ms", duration: "1900ms", opacity: "0.75" },
  { x: "6", y: "34", size: "2px", color: "#C9A063", dx: "-84", dy: "-34", delay: "2600ms", duration: "2400ms", opacity: "0.65" },
  { x: "5", y: "96", size: "2px", color: "#F6E4BE", dx: "-68", dy: "-10", delay: "3000ms", duration: "2100ms", opacity: "0.72" },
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
        <span className="agent-free-mist agent-free-mist-a" />
        <span className="agent-free-mist agent-free-mist-b" />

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
                    "--free-color": mote.color,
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
        </div>
      </div>
    </div>,
    document.body,
  );
});
