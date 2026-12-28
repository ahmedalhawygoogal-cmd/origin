"use client";

import { memo, useEffect, useId, useMemo, useRef, useState } from "react";
import type { AgentStep } from "@/lib/ai/agent/types";
import { formatStepLabel } from "@/components/agent/agent-labels";
import { useAppSettings } from "@/lib/settings";
import styles from "./gap-detector-thinking-indicator.module.css";

export type GapThinkingTheme = "night" | "day";
export type GapThinkingStepState = "pending" | "active" | "done";

export interface GapThinkingStep {
  id: string;
  title: string;
  durationSec?: number;
  state: GapThinkingStepState;
}

export interface GapDetectorThinkingIndicatorProps {
  steps: GapThinkingStep[];
  activeLabel: string;
  progress?: number;
  elapsedSec?: number;
  isDone: boolean;
  theme?: GapThinkingTheme;
  defaultOpen?: boolean;
  className?: string;
}

interface Palette {
  bone: string;
  roseHi: string;
  rose: string;
  crimson: string;
  ruby: string;
  track: string;
  auraIn: string;
  auraMid: string;
}

const PALETTES: Record<GapThinkingTheme, Palette> = {
  night: {
    bone: "#FFF7F8",
    roseHi: "#FFD0DA",
    rose: "#FF708D",
    crimson: "#D93855",
    ruby: "#5E1120",
    track: "rgba(217, 56, 85, 0.22)",
    auraIn: "rgba(217, 56, 85, 0.30)",
    auraMid: "rgba(217, 56, 85, 0.08)",
  },
  day: {
    bone: "#FFF9FA",
    roseHi: "#F090A4",
    rose: "#DF4E6B",
    crimson: "#B82942",
    ruby: "#540E1B",
    track: "rgba(184, 41, 66, 0.18)",
    auraIn: "rgba(184, 41, 66, 0.20)",
    auraMid: "rgba(184, 41, 66, 0.05)",
  },
};

const SIZE = 36;
const C = SIZE / 2;
const R = SIZE * 0.42;
const TWO_PI = Math.PI * 2;
const FALLBACK_TOTAL_DUR = 8.9;
const DONE_LABEL = "اكتمل الفحص";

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

function detectDocumentTheme(fallbackTheme: string): GapThinkingTheme {
  if (typeof document !== "undefined") {
    const attr = document.documentElement.getAttribute("data-theme");
    if (attr) return attr === "dark" ? "night" : "day";
  }
  return fallbackTheme === "dark" ? "night" : "day";
}

function squarePerimPoint(half: number, p: number): { x: number; y: number } {
  const d = (((p % 1) + 1) % 1) * 8;
  if (d < 1) return { x: d * half, y: -half };
  if (d < 3) return { x: half, y: -half + (d - 1) * half };
  if (d < 5) return { x: half - (d - 3) * half, y: half };
  if (d < 7) return { x: -half, y: half - (d - 5) * half };
  return { x: -half + (d - 7) * half, y: -half };
}

function drawRoundedSquare(
  ctx: CanvasRenderingContext2D,
  half: number,
  r: number,
): void {
  ctx.beginPath();
  if (typeof ctx.roundRect === "function") {
    ctx.roundRect(-half, -half, half * 2, half * 2, r);
  } else {
    ctx.rect(-half, -half, half * 2, half * 2);
  }
}

function drawBracket(
  ctx: CanvasRenderingContext2D,
  x: number,
  h: number,
  arm: number,
  dir: number,
  rad: number,
): void {
  const r = Math.min(rad, arm * 0.5, h * 0.5);
  ctx.beginPath();
  ctx.moveTo(x - dir * arm, -h);
  ctx.lineTo(x - dir * r, -h);
  ctx.quadraticCurveTo(x, -h, x, -h + r);
  ctx.lineTo(x, h - r);
  ctx.quadraticCurveTo(x, h, x - dir * r, h);
  ctx.lineTo(x - dir * arm, h);
  ctx.stroke();
}

export const GapDetectorThinkingIndicator = memo(
  function GapDetectorThinkingIndicator({
    steps,
    activeLabel,
    progress,
    elapsedSec,
    isDone,
    theme: themeProp,
    defaultOpen = false,
    className,
  }: GapDetectorThinkingIndicatorProps) {
    const { settings } = useAppSettings();
    const drawerId = useId();

    const [docTheme, setDocTheme] = useState<GapThinkingTheme>(() =>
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

    const resolvedTheme: GapThinkingTheme = themeProp ?? docTheme;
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

        // Layer 1: Calm radial crimson aura (gives warmth & soul without clutter)
        const auraR =
          R * (1.2 + (st.reduced ? 0 : Math.sin(t * 2.2) * 0.06 * live));
        const aura = ctx.createRadialGradient(0, 0, R * 0.08, 0, 0, auraR);
        aura.addColorStop(0, pal.auraIn);
        aura.addColorStop(0.55, pal.auraMid);
        aura.addColorStop(1, "rgba(217, 56, 85, 0)");
        ctx.fillStyle = aura;
        ctx.beginPath();
        ctx.arc(0, 0, auraR, 0, TWO_PI);
        ctx.fill();

        // Layer 2: Clean rounded-square progress track + smooth perimeter fill
        const trackHalf = R * 0.9;
        ctx.save();
        ctx.strokeStyle = pal.track;
        ctx.lineWidth = 1.25;
        drawRoundedSquare(ctx, trackHalf, 5);
        ctx.stroke();

        const segs = 36;
        const count = Math.max(1, Math.ceil(segs * Math.max(0.02, overall)));
        ctx.strokeStyle = s > 0.6 ? pal.crimson : pal.rose;
        ctx.lineWidth = 1.5;
        ctx.lineCap = "round";
        ctx.lineJoin = "round";
        ctx.beginPath();
        for (let i = 0; i <= count; i += 1) {
          const pt = squarePerimPoint(trackHalf, Math.min(overall, i / segs));
          if (i === 0) ctx.moveTo(pt.x, pt.y);
          else ctx.lineTo(pt.x, pt.y);
        }
        ctx.stroke();
        ctx.restore();

        // Layer 3: Crisp sculpted Calipers [ ] jaws + single calm focus core -> faceted ruby square seal ▪
        const breathe =
          st.reduced || s > 0.99 ? 0 : Math.sin(t * 2.5) * 1.15 * live;
        const spread = R * (0.56 - s * 0.1) + breathe;
        const jawH = R * (0.48 - s * 0.08);
        const arm = R * 0.24;

        ctx.save();
        const jawG = ctx.createLinearGradient(-spread, -jawH, spread, jawH);
        jawG.addColorStop(0, pal.bone);
        jawG.addColorStop(0.42, pal.rose);
        jawG.addColorStop(1, pal.crimson);
        ctx.strokeStyle = s > 0.5 ? pal.crimson : jawG;
        ctx.lineWidth = 1.85;
        ctx.lineCap = "round";
        drawBracket(ctx, -spread, jawH, arm, -1, 2.5);
        drawBracket(ctx, spread, jawH, arm, 1, 2.5);
        ctx.restore();

        // Subtle single square ripple right on lock-in
        if (st.rippleAge < 0.85 && !st.reduced) {
          const rp = st.rippleAge / 0.85;
          const rh = R * (0.42 + rp * 0.58);
          ctx.save();
          ctx.globalAlpha = (1 - rp) * 0.55;
          ctx.strokeStyle = pal.roseHi;
          ctx.lineWidth = 1.05;
          drawRoundedSquare(ctx, rh, 3.5);
          ctx.stroke();
          ctx.restore();
        }

        // Active calm focus dot while thinking
        if (live > 0.04) {
          const pulse = st.reduced ? 1 : 1 + Math.sin(t * 3.0) * 0.15;
          const dr = R * 0.15 * pulse;
          ctx.save();
          ctx.globalAlpha = live;
          ctx.fillStyle = pal.bone;
          ctx.beginPath();
          ctx.arc(0, 0, dr * 0.72, 0, TWO_PI);
          ctx.fill();
          ctx.restore();
        }

        // Clean sculpted ruby micro-square seal ▪ on completion (zero checkmark, zero bullseye)
        if (st.sealP > 0.02) {
          const e = easeOutCubic(st.sealP);
          const h = R * 0.25 * (0.55 + 0.45 * e);
          ctx.save();
          ctx.globalAlpha = e;
          // Top-lit ruby bevel
          ctx.beginPath();
          ctx.moveTo(0, 0);
          ctx.lineTo(-h, -h);
          ctx.lineTo(h, -h);
          ctx.closePath();
          ctx.fillStyle = pal.roseHi;
          ctx.fill();
          ctx.beginPath();
          ctx.moveTo(0, 0);
          ctx.lineTo(-h, h);
          ctx.lineTo(-h, -h);
          ctx.closePath();
          ctx.fillStyle = pal.rose;
          ctx.fill();
          ctx.beginPath();
          ctx.moveTo(0, 0);
          ctx.lineTo(h, -h);
          ctx.lineTo(h, h);
          ctx.closePath();
          ctx.fillStyle = pal.crimson;
          ctx.fill();
          ctx.beginPath();
          ctx.moveTo(0, 0);
          ctx.lineTo(h, h);
          ctx.lineTo(-h, h);
          ctx.closePath();
          ctx.fillStyle = pal.ruby;
          ctx.fill();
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

    // Trigger caliper clamp + ruby seal + ripple on transition to done.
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
        className={className ? `${styles.gdInline} ${className}` : styles.gdInline}
      >
        <button
          type="button"
          className={styles.gdTrigger}
          aria-expanded={open}
          aria-controls={drawerId}
          onClick={() => setOpen((prev) => !prev)}
        >
          <canvas
            ref={canvasRef}
            className={styles.gdCanvas}
            width={72}
            height={72}
            aria-hidden="true"
          />
          <span className={styles.gdLabelWrap}>
            <span className={styles.gdLabel}>{displayLabel}</span>
            <span className={styles.gdMicrobar} aria-hidden="true">
              <span ref={microFillRef} className={styles.gdMicrobarFill} />
            </span>
          </span>
          <span className={styles.gdMeta}>
            <span ref={timeRef} className={styles.gdTime}>
              {elapsedSec !== undefined ? fmtSec(elapsedSec) : isDone ? "" : "0.0ث"}
            </span>
            <svg
              className={styles.gdChev}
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

        <div className={styles.gdDrawer} id={drawerId}>
          <div className={styles.gdDrawerInner}>
            <div className={styles.gdStepsWrap}>
              <div className={styles.gdRail} aria-hidden="true">
                <div ref={railFillRef} className={styles.gdRailFill} />
              </div>
              <ol className={styles.gdSteps}>
                {steps.map((step) => {
                  const durText =
                    step.durationSec !== undefined && step.durationSec > 0
                      ? fmtSec(step.durationSec)
                      : "—";
                  return (
                    <li
                      key={step.id}
                      className={styles.gdStep}
                      data-state={step.state}
                    >
                      <span className={styles.gdMark} aria-hidden="true" />
                      <span className={styles.gdStepTitle}>{step.title}</span>
                      <span className={styles.gdStepDur}>{durText}</span>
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

function estimateGapProgress(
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
 * to the decoupled `GapDetectorThinkingIndicator` strictly for `gap_detector`.
 */
export const GapDetectorThinkingTracker = memo(
  function GapDetectorThinkingTracker({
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

    const mappedSteps = useMemo<GapThinkingStep[]>(() => {
      if (steps.length === 0) {
        return running
          ? [
              {
                id: "initial-scan",
                title: "فحص اتساق الدوافع والأهداف",
                state: "active",
              },
            ]
          : [];
      }

      return steps.map((step) => {
        const state: GapThinkingStepState = !running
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
        : "يفحص القصة…"
      : DONE_LABEL;

    const progress = useMemo(
      () => estimateGapProgress(steps, running),
      [steps, running],
    );

    return (
      <GapDetectorThinkingIndicator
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
