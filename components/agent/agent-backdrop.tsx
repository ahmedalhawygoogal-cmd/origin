"use client";

import { memo } from "react";
import { AgentPaintWave, type AgentModeWave } from "@/components/agent/agent-paint-wave";

export type { AgentModeWave };

/**
 * Static decorative backdrop: silky top Aurora mesh, bottom Aurora wash and
 * the mode-switch tide. Memoized so typing and streaming deltas never diff or
 * re-render this layer; it only updates when the mode wave changes.
 */
export const AgentBackdrop = memo(function AgentBackdrop({
  modeWave,
}: {
  modeWave: AgentModeWave | null;
}) {
  return (
    <>
      {/* Fixed full-bleed wash that also covers the bottom safe-area inset */}
      <div
        aria-hidden="true"
        className="agent-aurora-bleed pointer-events-none fixed inset-x-0 top-0 z-0"
      />
      {/* Silky layered top Aurora mesh with soft canvas dissolve */}
      <div
        aria-hidden="true"
        className="agent-aurora-mask-top pointer-events-none absolute inset-x-0 top-0 z-0 h-[min(42dvh,340px)] overflow-hidden"
      >
        <div className="agent-aurora-top absolute inset-0" />
        <div className="agent-aurora-plume-a absolute inset-0" />
        <div className="agent-aurora-plume-b absolute inset-0" />
        <div className="agent-aurora-plume-c absolute inset-0" />
        {modeWave ? (
          <div
            key={`aurora-bloom-${modeWave.key}`}
            data-agent-mode={modeWave.mode}
            className="agent-aurora-bloom pointer-events-none absolute inset-0"
          />
        ) : null}
      </div>
      {/* Soft bottom ambient Aurora rising behind the composer */}
      <div
        aria-hidden="true"
        className="agent-aurora-mask-bottom pointer-events-none absolute inset-x-0 bottom-0 z-0 h-[min(34dvh,270px)] overflow-hidden"
      >
        <div className="agent-aurora-bottom absolute inset-0" />
      </div>
      {modeWave ? <AgentPaintWave wave={modeWave} /> : null}
    </>
  );
});
