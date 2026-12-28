"use client";

import { memo, useEffect, useId, useMemo, useRef, useState } from "react";
import type { AgentStep } from "@/lib/ai/agent/types";
import { formatStepLabel } from "@/components/agent/agent-labels";
import { useAppSettings } from "@/lib/settings";
import styles from "./opponent-move-thinking-indicator.module.css";

export type OpponentThinkingTheme = "night" | "day";
export type OpponentThinkingStepState = "pending" | "active" | "done";

export interface OpponentThinkingStep {
  id: string;
  title: string;
  durationSec?: number;
  state: OpponentThinkingStepState;
}

export interface OpponentMoveThinkingIndicatorProps {
  steps: OpponentThinkingStep[];
  activeLabel: string;
  progress?: number;
  elapsedSec?: number;
  isDone: boolean;
  theme?: OpponentThinkingTheme;
  defaultOpen?: boolean;
  className?: string;
}

interface Palette {
  lilac: string;
  orchid: string;
  violet: string;
  plum: string;
  tileDark: string;
  tileLight: string;
  border: string;
  auraIn: string;
  auraMid: string;
}

const PALETTES: Record<OpponentThinkingTheme, Palette> = {
  night: {
    lilac: "#F4E8FC",
    orchid: "#C38EE0",
    violet: "#8E44AD",
    plum: "#4B1D61",
    tileDark: "rgba(142, 68, 173, 0.36)",
    tileLight: "rgba(195, 142, 224, 0.12)",
    border: "rgba(195, 142, 224, 0.42)",
    auraIn: "rgba(142, 68, 173, 0.34)",
    auraMid: "rgba(75, 29, 97, 0.12)",
  },
  day: {
    lilac: "#FFFFFF",
    orchid: "#B175D3",
    violet: "#8E44AD",
    plum: "#4B1D61",
    tileDark: "rgba(142, 68, 173, 0.28)",
    tileLight: "rgba(75, 29, 97, 0.08)",
    border: "rgba(142, 68, 173, 0.36)",
    auraIn: "rgba(142, 68, 173, 0.20)",
    auraMid: "rgba(142, 68, 173, 0.05)",
  },
};

const SIZE = 36;
const C = SIZE / 2;
const R = SIZE * 0.42;
const TWO_PI = Math.PI * 2;
const TILE = R * 0.5;
const HALF_BOARD = TILE * 1.5;
const FALLBACK_TOTAL_DUR = 8.9;
const DONE_LABEL = "تم حساب الرد";

// Progressive tile-illumination order (corners -> edges -> center)
const TILE_ORDER: readonly (readonly [number, number])[] = [
  [0, 0],
  [0, 2],
  [2, 2],
  [2, 0],
  [0, 1],
  [1, 2],
  [2, 1],
  [1, 0],
  [1, 1],
];

// Knight L-move tour around the 3x3 board outer ring (col, row in -1..1)
const KNIGHT_PATH: readonly (readonly [number, number])[] = [
  [-1, 1],
  [0, -1],
  [1, 1],
  [-1, 0],
  [1, -1],
  [0, 1],
  [-1, -1],
  [1, 0],
];

function fmtSec(v: number): string {
  return `${Math.max(0, v).toFixed(1)}ث`;
}

function clamp01(v: number): number {
  if (!Number.isFinite(v)) return 0;
  return v < 0 ? 0 : v > 1 ? 1 : v;
}

function easeOutCubic(x: number): number {
  return 1 - Math.pow(1 - x, 3);
}

function detectDocumentTheme(fallbackTheme: string): OpponentThinkingTheme {
  if (typeof document !== "undefined") {
    const attr = document.documentElement.getAttribute("data-theme");
    if (attr) return attr === "dark" ? "night" : "day";
  }
  return fallbackTheme === "dark" ? "night" : "day";
}

export const OpponentMoveThinkingIndicator = memo(
  function OpponentMoveThinkingIndicator({
    steps,
    activeLabel,
    progress,
    elapsedSec,
    isDone,
    theme: themeProp,
    defaultOpen = false,
    className,
  }: OpponentMoveThinkingIndicatorProps) {
    const { settings } = useAppSettings();
    const drawerId = useId();

    const [docTheme, setDocTheme] = useState<OpponentThinkingTheme>(() =>
      detectDocumentTheme(settings.theme),
    );

    useEffect(() => {
      if (themeProp) return;
      setDocTheme(detectDocumentTheme(settings.theme));
      if (
        typeof document === "undefined" ||
        typeof MutationObserver === "undefined"
      ) {
        return;
      }
      const observer = new MutationObserver(() => {
        setDocTheme(detectDocumentTheme(settings.theme));
      });
      observer.observe(document.documentElement, {
        attributes: true,
        attributeFilter: ["data-theme"],
      });
      return () => observer.disconnect();
    }, [settings.theme, themeProp]);

    const resolvedTheme: OpponentThinkingTheme = themeProp ?? docTheme;
    const [open, setOpen] = useState<boolean>(defaultOpen);

    const inlineRef = useRef<HTMLDivElement | null>(null);
    const canvasRef = useRef<HTMLCanvasElement | null>(null);
    const timeRef = useRef<HTMLSpanElement | null>(null);
    const microFillRef = useRef<HTMLSpanElement | null>(null);
    const railFillRef = useRef<HTMLDivElement | null>(null);

    // Latest props mirror so the rAF loop NEVER resets or stutters on step/label updates.
    const latestRef = useRef({
      progress,
      elapsedSec,
      isDone,
      theme: resolvedTheme,
    });
    latestRef.current = {
      progress,
      elapsedSec,
      isDone,
      theme: resolvedTheme,
    };

    const ctrlRef = useRef<{
      triggerDone: () => void;
      restart: () => void;
      renderOnce: () => void;
    } | null>(null);

    const prevDoneRef = useRef<boolean>(isDone);

    // Single decoupled rAF engine (mounts once, stops cleanly at 0% CPU once settled).
    useEffect(() => {
      const canvas = canvasRef.current;
      if (!canvas) return;
      const ctx = canvas.getContext("2d", { alpha: true });
      if (!ctx) return;

      const mediaReduced =
        typeof window.matchMedia === "function"
          ? window.matchMedia("(prefers-reduced-motion: reduce)")
          : null;

      const initial = latestRef.current;
      const startSettled = initial.isDone;

      const st = {
        theme: initial.theme,
        phase: startSettled ? ("done" as const) : ("thinking" as const),
        reduced: mediaReduced?.matches ?? false,
        elapsed: startSettled ? (initial.elapsedSec ?? 0) : 0,
        displayProgress: startSettled ? 1 : clamp01(initial.progress ?? 0.02),
        settleP: startSettled ? 1 : 0,
        sealP: startSettled ? 1 : 0,
        rippleAge: 99,
        t: 0,
        lastTs: 0,
        lastDomTick: 0,
        running: false,
        rafId: 0,
      };

      let lastTimeText = "";
      let lastMicroScale = "";
      let lastRailScale = "";

      const setupCanvas = () => {
        const dpr = Math.min(2, window.devicePixelRatio || 1);
        const px = Math.round(SIZE * dpr);
        if (canvas.width !== px || canvas.height !== px) {
          canvas.width = px;
          canvas.height = px;
        }
        ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
      };

      const syncDomBars = () => {
        const overall = clamp01(st.displayProgress);
        const fixed = overall.toFixed(4);
        if (fixed !== lastMicroScale && microFillRef.current) {
          lastMicroScale = fixed;
          microFillRef.current.style.transform = `scaleX(${fixed})`;
        }
        if (fixed !== lastRailScale && railFillRef.current) {
          lastRailScale = fixed;
          railFillRef.current.style.transform = `scaleY(${fixed})`;
        }

        const timeVal =
          latestRef.current.elapsedSec !== undefined
            ? latestRef.current.elapsedSec
            : st.phase === "done" && startSettled
              ? undefined
              : st.elapsed;
        const tTxt = timeVal !== undefined ? fmtSec(timeVal) : "";
        if (tTxt !== lastTimeText && timeRef.current) {
          lastTimeText = tTxt;
          timeRef.current.textContent = tTxt;
        }
      };

      const render = () => {
        st.theme = latestRef.current.theme;
        const pal = PALETTES[st.theme];
        const t = st.t;
        const s = st.phase === "done" ? easeOutCubic(st.settleP) : 0;
        const live = 1 - s;
        const overall = clamp01(st.displayProgress);

        ctx.clearRect(0, 0, SIZE, SIZE);
        ctx.save();
        ctx.translate(C, C);

        // Layer 1: Calm violet radial aura
        const auraR =
          R * (1.22 + (st.reduced ? 0 : Math.sin(t * 2.2) * 0.06 * live));
        const aura = ctx.createRadialGradient(0, 0, R * 0.08, 0, 0, auraR);
        aura.addColorStop(0, pal.auraIn);
        aura.addColorStop(0.55, pal.auraMid);
        aura.addColorStop(1, "rgba(142, 68, 173, 0)");
        ctx.fillStyle = aura;
        ctx.beginPath();
        ctx.arc(0, 0, auraR, 0, TWO_PI);
        ctx.fill();

        // Layer 2: Crisp 3×3 shadow chessboard — tiles themselves illuminate to show progress
        // (Zero perimeter border chase line — distinct from Free & Gap Detector!)
        const litCount = overall * TILE_ORDER.length;
        ctx.save();
        for (let oi = 0; oi < TILE_ORDER.length; oi += 1) {
          const row = TILE_ORDER[oi][0];
          const col = TILE_ORDER[oi][1];
          const x = -HALF_BOARD + col * TILE;
          const y = -HALF_BOARD + row * TILE;
          const isDark = (row + col) % 2 === 0;
          const tileP = Math.max(0, Math.min(1, litCount - oi));

          // Base resting chessboard tile
          ctx.globalAlpha = 1;
          ctx.fillStyle = isDark ? pal.tileDark : pal.tileLight;
          ctx.fillRect(x + 0.65, y + 0.65, TILE - 1.3, TILE - 1.3);

          // Progressive chess control glow (corners -> edges -> center)
          if (tileP > 0.02) {
            ctx.globalAlpha =
              tileP * (isDark ? 0.62 : 0.4) * (0.85 + 0.15 * s);
            ctx.fillStyle = tileP > 0.85 && s > 0.2 ? pal.orchid : pal.violet;
            ctx.fillRect(x + 0.65, y + 0.65, TILE - 1.3, TILE - 1.3);
          }
        }

        // Quiet static corner ticks instead of a spinning border line
        const tick = 3.2;
        ctx.globalAlpha = 0.55 + s * 0.25;
        ctx.strokeStyle = pal.border;
        ctx.lineWidth = 1.05;
        ctx.lineCap = "round";
        ctx.beginPath();
        // Top-left
        ctx.moveTo(-HALF_BOARD - 1, -HALF_BOARD - 1 + tick);
        ctx.lineTo(-HALF_BOARD - 1, -HALF_BOARD - 1);
        ctx.lineTo(-HALF_BOARD - 1 + tick, -HALF_BOARD - 1);
        // Top-right
        ctx.moveTo(HALF_BOARD + 1 - tick, -HALF_BOARD - 1);
        ctx.lineTo(HALF_BOARD + 1, -HALF_BOARD - 1);
        ctx.lineTo(HALF_BOARD + 1, -HALF_BOARD - 1 + tick);
        // Bottom-right
        ctx.moveTo(HALF_BOARD + 1, HALF_BOARD + 1 - tick);
        ctx.lineTo(HALF_BOARD + 1, HALF_BOARD + 1);
        ctx.lineTo(HALF_BOARD + 1 - tick, HALF_BOARD + 1);
        // Bottom-left
        ctx.moveTo(-HALF_BOARD - 1 + tick, HALF_BOARD + 1);
        ctx.lineTo(-HALF_BOARD - 1, HALF_BOARD + 1);
        ctx.lineTo(-HALF_BOARD - 1, HALF_BOARD + 1 - tick);
        ctx.stroke();
        ctx.restore();

        // Layer 3: Knight piece leaping L-moves -> snaps to center lilac diamond crest ◆
        if (live > 0.04) {
          const stepPos = st.reduced ? 0 : (t * 1.85) % KNIGHT_PATH.length;
          const idx = Math.floor(stepPos);
          const rawFrac = stepPos - idx;
          const frac = rawFrac < 0.72 ? easeOutCubic(rawFrac / 0.72) : 1;
          const from = KNIGHT_PATH[idx];
          const to = KNIGHT_PATH[(idx + 1) % KNIGHT_PATH.length];
          const fx = from[0] * TILE;
          const fy = from[1] * TILE;
          const tx = to[0] * TILE;
          const ty = to[1] * TILE;
          const px = fx + (tx - fx) * frac;
          const py = fy + (ty - fy) * frac;

          // Subtle destination square highlight
          ctx.save();
          ctx.fillStyle = pal.orchid;
          ctx.globalAlpha = 0.34 * live;
          ctx.fillRect(
            tx - TILE / 2 + 0.9,
            ty - TILE / 2 + 0.9,
            TILE - 1.8,
            TILE - 1.8,
          );

          // Delicate origin fade dot showing the move just made
          ctx.globalAlpha = (1 - frac) * 0.42 * live;
          ctx.fillStyle = pal.lilac;
          ctx.beginPath();
          ctx.arc(fx, fy, 1.5, 0, TWO_PI);
          ctx.fill();

          // Leaping piece lift (tiny scale pop mid-jump)
          const lift = st.reduced ? 1 : 1 + Math.sin(frac * Math.PI) * 0.28;
          ctx.globalAlpha = live;
          ctx.fillStyle = pal.lilac;
          ctx.beginPath();
          ctx.arc(px, py, 2.7 * lift, 0, TWO_PI);
          ctx.fill();
          ctx.strokeStyle = pal.violet;
          ctx.lineWidth = 0.8;
          ctx.stroke();
          ctx.restore();
        }

        // Single calm expanding diamond ripple on completion lock-in
        if (st.rippleAge < 0.85 && !st.reduced) {
          const rp = st.rippleAge / 0.85;
          const rr = R * (0.38 + rp * 0.62);
          ctx.save();
          ctx.globalAlpha = (1 - rp) * 0.56;
          ctx.strokeStyle = pal.orchid;
          ctx.lineWidth = 1.05;
          ctx.beginPath();
          ctx.moveTo(0, -rr);
          ctx.lineTo(rr, 0);
          ctx.lineTo(0, rr);
          ctx.lineTo(-rr, 0);
          ctx.closePath();
          ctx.stroke();
          ctx.restore();
        }

        // Sculpted violet-and-lilac center diamond crest ◆ on lock-in
        if (st.sealP > 0.02) {
          const e = easeOutCubic(st.sealP);
          const dr = R * 0.36 * (0.55 + 0.45 * e);
          ctx.save();
          ctx.globalAlpha = e;
          // Top-left bright facet
          ctx.beginPath();
          ctx.moveTo(0, 0);
          ctx.lineTo(-dr, 0);
          ctx.lineTo(0, -dr);
          ctx.closePath();
          ctx.fillStyle = pal.lilac;
          ctx.fill();
          // Top-right orchid facet
          ctx.beginPath();
          ctx.moveTo(0, 0);
          ctx.lineTo(0, -dr);
          ctx.lineTo(dr, 0);
          ctx.closePath();
          ctx.fillStyle = pal.orchid;
          ctx.fill();
          // Bottom-left violet facet
          ctx.beginPath();
          ctx.moveTo(0, 0);
          ctx.lineTo(-dr, 0);
          ctx.lineTo(0, dr);
          ctx.closePath();
          ctx.fillStyle = pal.violet;
          ctx.fill();
          // Bottom-right deep plum facet
          ctx.beginPath();
          ctx.moveTo(0, 0);
          ctx.lineTo(dr, 0);
          ctx.lineTo(0, dr);
          ctx.closePath();
          ctx.fillStyle = pal.plum;
          ctx.fill();

          ctx.strokeStyle = pal.lilac;
          ctx.lineWidth = 0.7;
          ctx.globalAlpha = e * 0.8;
          ctx.beginPath();
          ctx.moveTo(0, -dr);
          ctx.lineTo(dr, 0);
          ctx.lineTo(0, dr);
          ctx.lineTo(-dr, 0);
          ctx.closePath();
          ctx.stroke();
          ctx.restore();
        }

        ctx.restore();
      };

      const tick = (ts: number) => {
        if (!st.lastTs) st.lastTs = ts;
        const dt = Math.min(0.028, Math.max(0, (ts - st.lastTs) / 1000));
        st.lastTs = ts;
        st.t += dt;

        if (st.phase === "thinking") {
          st.elapsed += dt;

          const explicitP = latestRef.current.progress;
          const easedFallback =
            1 - Math.exp(-st.elapsed / (FALLBACK_TOTAL_DUR * 0.55));
          const targetP =
            explicitP !== undefined
              ? Math.max(clamp01(explicitP), Math.min(0.92, easedFallback * 0.92))
              : Math.min(0.94, easedFallback * 0.94);

          const lerpRate = targetP > st.displayProgress ? 3.2 : 1.0;
          st.displayProgress +=
            (targetP - st.displayProgress) * Math.min(1, dt * lerpRate);

          if (ts - st.lastDomTick > 75) {
            st.lastDomTick = ts;
            syncDomBars();
          }
        } else {
          st.displayProgress +=
            (1 - st.displayProgress) * Math.min(1, dt * (st.reduced ? 18 : 8));
          if (st.displayProgress > 0.999) st.displayProgress = 1;

          st.settleP = Math.min(1, st.settleP + dt * (st.reduced ? 8 : 2.6));
          st.sealP = Math.min(1, st.sealP + dt * (st.reduced ? 8 : 2.8));
          st.rippleAge += dt;

          if (ts - st.lastDomTick > 50 || st.settleP >= 1) {
            st.lastDomTick = ts;
            syncDomBars();
          }
        }

        render();

        const settled =
          st.phase === "done" &&
          st.settleP >= 1 &&
          st.sealP >= 1 &&
          (st.reduced || st.rippleAge >= 0.85);

        if (settled) {
          st.displayProgress = 1;
          syncDomBars();
          st.running = false;
          st.rafId = 0;
          return;
        }

        st.rafId = window.requestAnimationFrame(tick);
      };

      const startLoop = () => {
        if (st.running || document.hidden) return;
        st.running = true;
        st.lastTs = 0;
        st.rafId = window.requestAnimationFrame(tick);
      };

      const stopLoop = () => {
        if (!st.running) return;
        window.cancelAnimationFrame(st.rafId);
        st.running = false;
        st.rafId = 0;
      };

      const triggerDone = () => {
        if (st.phase === "done") return;
        st.phase = "done";
        if (latestRef.current.elapsedSec !== undefined) {
          st.elapsed = latestRef.current.elapsedSec;
        }
        st.rippleAge = 0;
        if (inlineRef.current) inlineRef.current.dataset.phase = "done";
        syncDomBars();
        startLoop();
      };

      const restart = () => {
        st.phase = "thinking";
        st.elapsed = 0;
        st.displayProgress = clamp01(latestRef.current.progress ?? 0.02);
        st.settleP = 0;
        st.sealP = 0;
        st.rippleAge = 99;
        st.t = 0;
        lastTimeText = "";
        lastMicroScale = "";
        lastRailScale = "";
        if (inlineRef.current) inlineRef.current.dataset.phase = "thinking";
        syncDomBars();
        startLoop();
      };

      ctrlRef.current = {
        triggerDone,
        restart,
        renderOnce: () => {
          syncDomBars();
          render();
        },
      };

      const onVisibilityChange = () => {
        if (document.hidden) {
          stopLoop();
        } else if (
          st.phase === "thinking" ||
          st.sealP < 1 ||
          st.rippleAge < 0.85
        ) {
          startLoop();
        }
      };

      const onReducedChange = (event: MediaQueryListEvent) => {
        st.reduced = event.matches;
        render();
      };

      const onResize = () => {
        setupCanvas();
        render();
      };

      document.addEventListener("visibilitychange", onVisibilityChange);
      window.addEventListener("resize", onResize);
      if (mediaReduced?.addEventListener) {
        mediaReduced.addEventListener("change", onReducedChange);
      }

      setupCanvas();
      syncDomBars();
      render();

      if (!startSettled) {
        startLoop();
      }

      return () => {
        stopLoop();
        ctrlRef.current = null;
        document.removeEventListener("visibilitychange", onVisibilityChange);
        window.removeEventListener("resize", onResize);
        if (mediaReduced?.removeEventListener) {
          mediaReduced.removeEventListener("change", onReducedChange);
        }
      };
    }, []);

    // Re-render canvas immediately on theme switch even if rAF is stopped (0% CPU).
    useEffect(() => {
      ctrlRef.current?.renderOnce();
    }, [resolvedTheme]);

    // Snap knight -> faceted diamond crest + ripple on transition to done.
    useEffect(() => {
      const wasDone = prevDoneRef.current;
      prevDoneRef.current = isDone;
      if (isDone && !wasDone) {
        ctrlRef.current?.triggerDone();
      } else if (!isDone && wasDone) {
        ctrlRef.current?.restart();
      }
    }, [isDone]);

    useEffect(() => {
      if (isDone) {
        ctrlRef.current?.renderOnce();
      }
    }, [elapsedSec, isDone, progress]);

    // Elapsed time MUST be shown only once (never duplicated in the done label).
    const displayLabel = isDone ? DONE_LABEL : activeLabel;

    return (
      <div
        ref={inlineRef}
        dir="rtl"
        data-theme={resolvedTheme}
        data-open={open ? "true" : "false"}
        data-phase={isDone ? "done" : "thinking"}
        className={className ? `${styles.opInline} ${className}` : styles.opInline}
      >
        <button
          type="button"
          className={styles.opTrigger}
          aria-expanded={open}
          aria-controls={drawerId}
          onClick={() => setOpen((prev) => !prev)}
        >
          <canvas
            ref={canvasRef}
            className={styles.opCanvas}
            width={72}
            height={72}
            aria-hidden="true"
          />
          <span className={styles.opLabelWrap}>
            <span className={styles.opLabel}>{displayLabel}</span>
            <span className={styles.opMicrobar} aria-hidden="true">
              <span ref={microFillRef} className={styles.opMicrobarFill} />
            </span>
          </span>
          <span className={styles.opMeta}>
            <span ref={timeRef} className={styles.opTime}>
              {elapsedSec !== undefined ? fmtSec(elapsedSec) : isDone ? "" : "0.0ث"}
            </span>
            <svg
              className={styles.opChev}
              viewBox="0 0 24 24"
              fill="none"
              stroke="currentColor"
              strokeWidth={2.1}
              strokeLinecap="round"
              strokeLinejoin="round"
              aria-hidden="true"
            >
              <path d="m6 9 6 6 6-6" />
            </svg>
          </span>
        </button>

        <div className={styles.opDrawer} id={drawerId}>
          <div className={styles.opDrawerInner}>
            <div className={styles.opStepsWrap}>
              <div className={styles.opRail} aria-hidden="true">
                <div ref={railFillRef} className={styles.opRailFill} />
              </div>
              <ol className={styles.opSteps}>
                {steps.map((step) => {
                  const durText =
                    step.durationSec !== undefined && step.durationSec > 0
                      ? fmtSec(step.durationSec)
                      : "—";
                  return (
                    <li
                      key={step.id}
                      className={styles.opStep}
                      data-state={step.state}
                    >
                      <span className={styles.opMark} aria-hidden="true" />
                      <span className={styles.opStepTitle}>{step.title}</span>
                      <span className={styles.opStepDur}>{durText}</span>
                    </li>
                  );
                })}
              </ol>
            </div>
          </div>
        </div>
      </div>
    );
  },
);

function stepTitleFromAgentStep(step: AgentStep): string {
  const formatted = formatStepLabel(step).replace(/…$/, "").trim();
  return formatted || step.label;
}

function estimateOpponentProgress(
  steps: AgentStep[],
  running: boolean,
): number | undefined {
  if (!running) return 1;
  if (steps.length === 0) return undefined;

  const doneCount = steps.filter((s) => s.status === "done").length;
  const hasWriting = steps.some((s) => s.kind === "writing");
  const hasTool = steps.some((s) => s.kind === "tool");
  const hasDoneKind = steps.some((s) => s.kind === "done");

  if (hasDoneKind) return 0.98;
  if (hasWriting) return Math.min(0.92, 0.72 + doneCount * 0.06);
  if (hasTool) return Math.min(0.68, 0.4 + doneCount * 0.08);
  return Math.min(0.36, 0.16 + doneCount * 0.1);
}

/**
 * Adapter binding real `/agent` turn lifecycle events (`AgentStep[]` + `running`)
 * to the decoupled `OpponentMoveThinkingIndicator` strictly for `opponent_move`.
 */
export const OpponentMoveThinkingTracker = memo(
  function OpponentMoveThinkingTracker({
    steps,
    running,
  }: {
    steps: AgentStep[];
    running: boolean;
  }) {
    const mountTimeRef = useRef<number>(0);
    const stepTimingsRef = useRef<
      Map<string, { startedAt: number; endedAt?: number }>
    >(new Map());
    const wasRunningRef = useRef<boolean>(running);
    const [stepDurations, setStepDurations] = useState<Record<string, number>>(
      {},
    );
    const [finalElapsedSec, setFinalElapsedSec] = useState<number | undefined>(
      undefined,
    );

    useEffect(() => {
      if (running && mountTimeRef.current === 0) {
        mountTimeRef.current = performance.now();
      }
    }, [running]);

    useEffect(() => {
      const now = performance.now();
      const map = stepTimingsRef.current;
      let durationPatch: Record<string, number> | null = null;

      for (const step of steps) {
        const existing = map.get(step.id);
        if (!existing) {
          map.set(step.id, {
            startedAt: now,
            endedAt:
              step.status === "done" || step.status === "error"
                ? now
                : undefined,
          });
        } else if (
          existing.endedAt === undefined &&
          (step.status === "done" || step.status === "error" || !running)
        ) {
          existing.endedAt = now;
          if (existing.endedAt > existing.startedAt) {
            durationPatch ??= {};
            durationPatch[step.id] = Math.max(
              0.1,
              (existing.endedAt - existing.startedAt) / 1000,
            );
          }
        }
      }

      if (durationPatch) {
        const patch = durationPatch;
        setStepDurations((prev) => ({ ...prev, ...patch }));
      }

      const wasRunning = wasRunningRef.current;
      wasRunningRef.current = running;
      if (wasRunning && !running) {
        if (mountTimeRef.current > 0) {
          setFinalElapsedSec(Math.max(0.1, (now - mountTimeRef.current) / 1000));
        }
      } else if (!wasRunning && running) {
        mountTimeRef.current = now;
        setFinalElapsedSec(undefined);
      }
    }, [steps, running]);

    const mappedSteps = useMemo<OpponentThinkingStep[]>(() => {
      if (steps.length === 0) {
        return running
          ? [
              {
                id: "initial-move",
                title: "قراءة نية الخصم وموقعه",
                state: "active",
              },
            ]
          : [];
      }

      return steps.map((step) => {
        const state: OpponentThinkingStepState = !running
          ? "done"
          : step.status === "active"
            ? "active"
            : "done";

        return {
          id: step.id,
          title: stepTitleFromAgentStep(step),
          durationSec: stepDurations[step.id],
          state,
        };
      });
    }, [steps, running, stepDurations]);

    const activeStep = useMemo(() => {
      if (!running) return null;
      for (let i = steps.length - 1; i >= 0; i -= 1) {
        if (steps[i].status === "active") return steps[i];
      }
      return steps[steps.length - 1] ?? null;
    }, [steps, running]);

    const activeLabel = running
      ? activeStep
        ? formatStepLabel(activeStep)
        : "يقرأ نية الخصم…"
      : DONE_LABEL;

    const progress = useMemo(
      () => estimateOpponentProgress(steps, running),
      [steps, running],
    );

    return (
      <OpponentMoveThinkingIndicator
        steps={mappedSteps}
        activeLabel={activeLabel}
        progress={progress}
        elapsedSec={!running ? finalElapsedSec : undefined}
        isDone={!running}
        defaultOpen={false}
      />
    );
  },
);
