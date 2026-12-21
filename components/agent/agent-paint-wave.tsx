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
 * Every layer is ONE continuous <svg> whose single filled <path> closes below
 * the viewport, so one vertical gradient fades the crest to `stop-opacity: 0`
 * with zero seams and zero separate tails. Each layer is simplified to two
 * gradients, three paths and a few droplets, and mounts only while a switch is
 * in flight, so `will-change` and the SVG paint cost exist only for ~1.6 s.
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
      {/* Softer trailing swell: crest, fill tail and rim share one SVG */}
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
              d="M0,96 C96,74 170,42 268,48 C372,54 434,112 538,130 C650,149 724,108 824,86 C928,63 1006,34 1108,46 C1216,59 1322,106 1440,86 L1440,1000 L0,1000 Z"
            />
            <path
              className="agent-paint-rim-soft agent-paint-rim-swell"
              fill="none"
              stroke="url(#agent-paint-swell-rim)"
              vectorEffect="non-scaling-stroke"
              d="M0,96 C96,74 170,42 268,48 C372,54 434,112 538,130 C650,149 724,108 824,86 C928,63 1006,34 1108,46 C1216,59 1322,106 1440,86"
            />
            <path
              className="agent-paint-rim agent-paint-rim-swell"
              fill="none"
              stroke="url(#agent-paint-swell-rim)"
              vectorEffect="non-scaling-stroke"
              d="M0,96 C96,74 170,42 268,48 C372,54 434,112 538,130 C650,149 724,108 824,86 C928,63 1006,34 1108,46 C1216,59 1322,106 1440,86"
            />
            <g className="agent-paint-spray agent-paint-spray-swell">
              <ellipse className="agent-paint-droplet" cx="186" cy="22" rx="2.4" ry="5" />
              <ellipse className="agent-paint-droplet" cx="1044" cy="20" rx="2.8" ry="5.6" />
            </g>
          </svg>
        </div>
      </div>

      {/* Rich leading crest: one continuous SVG, zero seams */}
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
              d="M0,120 C110,92 180,56 280,60 C392,64 448,118 556,136 C664,154 742,100 842,74 C940,48 1030,44 1124,62 C1224,81 1318,114 1440,96 L1440,1000 L0,1000 Z"
            />
            <path
              className="agent-paint-rim-soft"
              fill="none"
              stroke="url(#agent-paint-primary-rim)"
              vectorEffect="non-scaling-stroke"
              d="M0,120 C110,92 180,56 280,60 C392,64 448,118 556,136 C664,154 742,100 842,74 C940,48 1030,44 1124,62 C1224,81 1318,114 1440,96"
            />
            <path
              className="agent-paint-rim"
              fill="none"
              stroke="url(#agent-paint-primary-rim)"
              vectorEffect="non-scaling-stroke"
              d="M0,120 C110,92 180,56 280,60 C392,64 448,118 556,136 C664,154 742,100 842,74 C940,48 1030,44 1124,62 C1224,81 1318,114 1440,96"
            />
            <g className="agent-paint-spray agent-paint-spray-primary">
              <ellipse className="agent-paint-droplet" cx="224" cy="30" rx="3" ry="6.2" />
              <ellipse className="agent-paint-droplet" cx="724" cy="20" rx="2.4" ry="5" />
              <ellipse className="agent-paint-droplet" cx="1236" cy="44" rx="2.6" ry="5.4" />
            </g>
          </svg>
        </div>
      </div>

      {/* Wet glaze lingers briefly after the handoff, then dissolves */}
      <div className="agent-paint-glaze" />
    </div>
  );
});
