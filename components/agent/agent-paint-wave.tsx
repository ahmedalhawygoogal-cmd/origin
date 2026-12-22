"use client";

import { memo } from "react";
import type { AgentMode } from "@/lib/ai/agent/types";

export type AgentModeWave = {
  key: number;
  mode: AgentMode;
};

/**
 * Full-width two-layer liquid tide rising from the bottom edge.
 *
 * Every layer is ONE continuous <svg> whose filled <path> closes below the
 * viewport, so one vertical gradient fades the crest to `stop-opacity: 0`
 * with zero seams and zero separate tails. The two layers carry asymmetric
 * swells, broken foam ribbons and small spray/bubble clusters; the component
 * mounts only while a mode switch is in flight.
 */
export const AgentPaintWave = memo(function AgentPaintWave({
  wave,
}: {
  wave: AgentModeWave;
}) {
  return (
    <div
      key={wave.key}
      data-agent-mode={wave.mode}
      aria-hidden="true"
      className="agent-paint-layer pointer-events-none absolute inset-0 z-[5] overflow-hidden"
    >
      {/* Softer trailing swell: crest, fill tail and foam share one SVG */}
      <div className="agent-paint-sweep agent-paint-sweep-swell">
        <div className="agent-paint-veil agent-paint-veil-swell">
          <svg
            className="agent-paint-crest agent-paint-crest-swell"
            viewBox="0 0 1440 1000"
            preserveAspectRatio="none"
            aria-hidden="true"
            focusable="false"
          >
            <defs>
              <linearGradient id="agent-paint-swell-fill" x1="0" y1="0" x2="0" y2="1">
                <stop offset="0%" className="agent-paint-stop-swell-top" />
                <stop offset="14%" className="agent-paint-stop-swell-upper" />
                <stop offset="40%" className="agent-paint-stop-swell-mid" />
                <stop offset="70%" className="agent-paint-stop-swell-fade" />
                <stop offset="100%" className="agent-paint-stop-swell-base" />
              </linearGradient>
              <linearGradient
                id="agent-paint-swell-rim"
                x1="0"
                y1="0"
                x2="1440"
                y2="0"
                gradientUnits="userSpaceOnUse"
              >
                <stop offset="0%" className="agent-paint-rim-edge" />
                <stop offset="50%" className="agent-paint-rim-peak" />
                <stop offset="100%" className="agent-paint-rim-edge" />
              </linearGradient>
            </defs>
            <path
              fill="url(#agent-paint-swell-fill)"
              d="M0,158 C92,148 152,120 246,110 C338,100 404,112 486,136 C566,160 640,176 724,166 C808,156 862,116 942,92 C1020,68 1096,64 1180,82 C1268,101 1348,128 1440,116 L1440,1000 L0,1000 Z"
            />
            <path
              className="agent-paint-rim-soft agent-paint-rim-swell"
              fill="none"
              stroke="url(#agent-paint-swell-rim)"
              vectorEffect="non-scaling-stroke"
              d="M0,158 C92,148 152,120 246,110 C338,100 404,112 486,136 C566,160 640,176 724,166 C808,156 862,116 942,92 C1020,68 1096,64 1180,82 C1268,101 1348,128 1440,116"
            />
            {/* Broken crest foam: short organic segments instead of one outline */}
            <path
              className="agent-paint-foam agent-paint-foam-a"
              fill="none"
              vectorEffect="non-scaling-stroke"
              d="M158,122 C206,109 256,103 308,108 C334,110 356,116 376,123"
            />
            <path
              className="agent-paint-foam agent-paint-foam-b"
              fill="none"
              vectorEffect="non-scaling-stroke"
              d="M846,134 C894,113 936,94 984,85 C1020,79 1054,82 1084,90"
            />
            <path
              className="agent-paint-foam agent-paint-foam-c"
              fill="none"
              vectorEffect="non-scaling-stroke"
              d="M1108,94 C1146,105 1188,117 1232,125 C1262,130 1290,131 1316,130"
            />
            <path
              className="agent-paint-foam agent-paint-foam-d"
              fill="none"
              vectorEffect="non-scaling-stroke"
              d="M1332,128 C1356,127 1378,124 1402,120"
            />
            <g className="agent-paint-spray agent-paint-spray-swell">
              <ellipse className="agent-paint-droplet" cx="944" cy="61" rx="2.4" ry="5.2" fillOpacity={0.62} />
              <ellipse className="agent-paint-droplet" cx="896" cy="73" rx="1.5" ry="3.6" fillOpacity={0.44} />
              <ellipse className="agent-paint-droplet" cx="1004" cy="70" rx="1.9" ry="4.2" fillOpacity={0.54} />
              <ellipse className="agent-paint-droplet" cx="250" cy="88" rx="2" ry="4.6" fillOpacity={0.56} />
              <ellipse className="agent-paint-droplet" cx="300" cy="96" rx="1.2" ry="3" fillOpacity={0.38} />
              <ellipse className="agent-paint-droplet" cx="1216" cy="66" rx="1.5" ry="3.4" fillOpacity={0.42} />
              <ellipse className="agent-paint-droplet" cx="732" cy="184" rx="1.5" ry="3.2" fillOpacity={0.36} />
            </g>
            <g className="agent-paint-bubbles agent-paint-bubbles-swell">
              <circle className="agent-paint-bubble" cx="710" cy="176" r="2.7" strokeOpacity={0.46} />
              <circle className="agent-paint-bubble" cx="726" cy="166" r="1.5" strokeOpacity={0.34} />
              <circle className="agent-paint-bubble" cx="744" cy="188" r="2.1" strokeOpacity={0.4} />
              <ellipse className="agent-paint-bubble" cx="690" cy="166" rx="2.3" ry="1.7" strokeOpacity={0.3} />
              <circle className="agent-paint-bubble" cx="488" cy="146" r="1.8" strokeOpacity={0.32} />
            </g>
          </svg>
        </div>
      </div>

      {/* Leading crest: asymmetric higher peak, one continuous SVG, zero seams */}
      <div className="agent-paint-sweep agent-paint-sweep-primary">
        <div className="agent-paint-veil agent-paint-veil-primary">
          <svg
            className="agent-paint-crest agent-paint-crest-primary"
            viewBox="0 0 1440 1000"
            preserveAspectRatio="none"
            aria-hidden="true"
            focusable="false"
          >
            <defs>
              <linearGradient id="agent-paint-primary-fill" x1="0" y1="0" x2="0" y2="1">
                <stop offset="0%" className="agent-paint-stop-primary-top" />
                <stop offset="12%" className="agent-paint-stop-primary-upper" />
                <stop offset="38%" className="agent-paint-stop-primary-mid" />
                <stop offset="68%" className="agent-paint-stop-primary-fade" />
                <stop offset="100%" className="agent-paint-stop-primary-base" />
              </linearGradient>
              <linearGradient
                id="agent-paint-primary-rim"
                x1="0"
                y1="0"
                x2="1440"
                y2="0"
                gradientUnits="userSpaceOnUse"
              >
                <stop offset="0%" className="agent-paint-rim-edge" />
                <stop offset="50%" className="agent-paint-rim-peak" />
                <stop offset="100%" className="agent-paint-rim-edge" />
              </linearGradient>
            </defs>
            <path
              fill="url(#agent-paint-primary-fill)"
              d="M0,128 C72,118 126,92 214,78 C306,63 372,68 454,92 C532,115 592,138 668,132 C746,126 794,82 876,54 C950,29 1022,30 1100,48 C1194,70 1308,104 1440,86 L1440,1000 L0,1000 Z"
            />
            <path
              className="agent-paint-rim-soft"
              fill="none"
              stroke="url(#agent-paint-primary-rim)"
              vectorEffect="non-scaling-stroke"
              d="M0,128 C72,118 126,92 214,78 C306,63 372,68 454,92 C532,115 592,138 668,132 C746,126 794,82 876,54 C950,29 1022,30 1100,48 C1194,70 1308,104 1440,86"
            />
            {/* Broken crest foam: short varied ribbons that hug the peaks */}
            <path
              className="agent-paint-foam agent-paint-foam-c"
              fill="none"
              vectorEffect="non-scaling-stroke"
              d="M126,97 C174,83 224,71 276,70 C312,69 340,72 366,80"
            />
            <path
              className="agent-paint-foam agent-paint-foam-a"
              fill="none"
              vectorEffect="non-scaling-stroke"
              d="M756,91 C810,64 860,44 918,40 C958,37 996,42 1030,52"
            />
            <path
              className="agent-paint-foam agent-paint-foam-b"
              fill="none"
              vectorEffect="non-scaling-stroke"
              d="M1048,54 C1094,65 1140,79 1186,89 C1216,95 1248,99 1280,100"
            />
            <path
              className="agent-paint-foam agent-paint-foam-d"
              fill="none"
              vectorEffect="non-scaling-stroke"
              d="M1310,101 C1346,102 1376,98 1408,92"
            />
            <g className="agent-paint-spray agent-paint-spray-primary">
              <ellipse className="agent-paint-droplet" cx="886" cy="18" rx="2.6" ry="5.8" fillOpacity={0.82} />
              <ellipse className="agent-paint-droplet" cx="950" cy="27" rx="1.8" ry="4.2" fillOpacity={0.55} />
              <ellipse className="agent-paint-droplet" cx="820" cy="34" rx="1.5" ry="3.6" fillOpacity={0.48} />
              <ellipse className="agent-paint-droplet" cx="272" cy="46" rx="2.2" ry="5.1" fillOpacity={0.7} />
              <ellipse className="agent-paint-droplet" cx="318" cy="55" rx="1.3" ry="3.1" fillOpacity={0.45} />
              <ellipse className="agent-paint-droplet" cx="1226" cy="62" rx="1.7" ry="3.9" fillOpacity={0.55} />
              <ellipse className="agent-paint-droplet" cx="1120" cy="28" rx="1.4" ry="3.2" fillOpacity={0.44} />
              <ellipse className="agent-paint-droplet" cx="646" cy="151" rx="1.6" ry="3.4" fillOpacity={0.42} />
            </g>
            <g className="agent-paint-bubbles agent-paint-bubbles-primary">
              <circle className="agent-paint-bubble" cx="654" cy="145" r="3.2" strokeOpacity={0.5} />
              <circle className="agent-paint-bubble" cx="670" cy="136" r="1.7" strokeOpacity={0.38} />
              <circle className="agent-paint-bubble" cx="684" cy="158" r="2.3" strokeOpacity={0.46} />
              <ellipse className="agent-paint-bubble" cx="706" cy="147" rx="2.6" ry="1.9" strokeOpacity={0.34} />
              <circle className="agent-paint-bubble" cx="922" cy="43" r="2.1" strokeOpacity={0.42} />
              <circle className="agent-paint-bubble" cx="938" cy="33" r="1.2" strokeOpacity={0.3} />
            </g>
          </svg>
        </div>
      </div>

      {/* Wet glaze lingers briefly after the handoff, then dissolves */}
      <div className="agent-paint-glaze" />
    </div>
  );
});
