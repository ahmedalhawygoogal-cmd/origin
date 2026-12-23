"use client";

import { memo } from "react";
import { AgentPaintWave, type AgentModeWave } from "@/components/agent/agent-paint-wave";
import { FreeModeEntrance } from "@/components/agent/mode-entrance";

export type { AgentModeWave };

/**
 * Static decorative backdrop: silky top Aurora mesh, bottom Aurora wash and
 * the mode-switch transition. `free` mode uses the refined page-turn and first
 * golden line entrance; the other 5 modes keep their existing liquid tide.
 * Memoized so typing and streaming deltas never diff or re-render this layer.
 */
export const AgentBackdrop = memo(function AgentBackdrop({
  modeWave,
}: {
  modeWave: AgentModeWave | null;
}) {
  const isFreeEntrance = modeWave?.mode === "free";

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
        {modeWave && !isFreeEntrance ? (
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
        className="agent-aurora-mask-bottom pointer-events-none absolute inset-x-0 bottom-0 z-0 h-[min(38dvh,320px)] overflow-hidden"
      >
        <div className="agent-aurora-bottom absolute inset-0" />
      </div>
      {modeWave ? (
        isFreeEntrance ? (
          <FreeModeEntrance key={`free-entrance-${modeWave.key}`} />
        ) : (
          <AgentPaintWave wave={modeWave} />
        )
      ) : null}
    </>
  );
});
