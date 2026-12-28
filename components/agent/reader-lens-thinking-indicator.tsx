"use client";

import { memo, useEffect, useId, useMemo, useRef, useState } from "react";
import type { AgentStep } from "@/lib/ai/agent/types";
import { formatStepLabel } from "@/components/agent/agent-labels";
import { useAppSettings } from "@/lib/settings";
import styles from "./reader-lens-thinking-indicator.module.css";

export type ReaderLensThinkingTheme = "night" | "day";
export type ReaderLensThinkingStepState = "pending" | "active" | "done";

export interface ReaderLensThinkingStep {
  id: string;
  title: string;
  durationSec?: number;
  state: ReaderLensThinkingStepState;
}

export interface ReaderLensThinkingIndicatorProps {
  steps: ReaderLensThinkingStep[];
  activeLabel: string;
  progress?: number;
  elapsedSec?: number;
  isDone: boolean;
  theme?: ReaderLensThinkingTheme;
  defaultOpen?: boolean;
  className?: string;
}

interface IrisFiber {
  angle: number;
  inner: number;
  outer: number;
  bright: boolean;
  alpha: number;
}

interface ReadingSpark {
  x: number;
  yOff: number;
  vx: number;
  r: number;
  ph: number;
}

const TAU = Math.PI * 2;
const W = 48;
const H = 36;
const GAZE_LOOP_DUR = 7.6;
const FALLBACK_TOTAL_DUR = 8.4; // 2.1 + 2.2 + 2.2 + 1.9
const DONE_LABEL = "اكتملت القراءة";

// Fine radial iris filaments matching reader_lens entrance
const FIBERS: IrisFiber[] = [];
for (let fi = 0; fi < 32; fi++) {
  FIBERS.push({
    angle: (fi / 32) * TAU + Math.sin(fi * 11.3) * 0.05,
    inner: 0.44 + Math.abs(Math.sin(fi * 7.1)) * 0.08,
    outer: 0.86 + Math.abs(Math.cos(fi * 4.7)) * 0.1,
    bright: Math.abs(Math.sin(fi * 17.3)) > 0.55,
    alpha: 0.16 + Math.abs(Math.sin(fi * 9.7)) * 0.3,
  });
}

function createInitialSparks(): ReadingSpark[] {
  const out: ReadingSpark[] = [];
  for (let si = 0; si < 4; si++) {
    out.push({
      x: 10 + Math.random() * 28,
      yOff: -1.5 + Math.random() * 3,
      vx: 11 + Math.random() * 8,
      r: 0.52 + Math.random() * 0.34,
      ph: Math.random() * TAU,
    });
  }
  return out;
}

function fmtSec(v: number): string {
  return `${Math.max(0, v).toFixed(1)}ث`;
}

function clamp01(v: number): number {
  if (!Number.isFinite(v)) return 0;
  return v < 0 ? 0 : v > 1 ? 1 : v;
}

function seg(t: number, a: number, b: number): number {
  return clamp01((t - a) / (b - a));
}

function lerp(a: number, b: number, t: number): number {
  return a + (b - a) * t;
}

function easeSilk(t: number): number {
  const x = clamp01(t);
  return x < 0.5 ? 8 * x * x * x * x : 1 - Math.pow(-2 * x + 2, 4) / 2;
}

function easeOutCubic(t: number): number {
  const x = clamp01(t);
  return 1 - Math.pow(1 - x, 3);
}

function detectDocumentTheme(fallbackTheme: string): ReaderLensThinkingTheme {
  if (typeof document !== "undefined") {
    const attr = document.documentElement.getAttribute("data-theme");
    if (attr) return attr === "dark" ? "night" : "day";
  }
  return fallbackTheme === "dark" ? "night" : "day";
}

function getGaze(t: number, reduced: boolean): { x: number; y: number } {
  if (reduced) return { x: 0, y: 0 };
  const lt = t % GAZE_LOOP_DUR;
  if (lt < 1.1) {
    return { x: lerp(0.28, 0.36, easeSilk(seg(lt, 0, 1.1))), y: -0.04 };
  }
  if (lt < 2.2) {
    return { x: lerp(0.36, 0.04, easeSilk(seg(lt, 1.1, 1.5))), y: -0.02 };
  }
  if (lt < 3.4) {
    return { x: lerp(0.04, -0.34, easeSilk(seg(lt, 2.2, 2.65))), y: 0.01 };
  }
  if (lt < 4.5) {
    return { x: lerp(-0.34, 0.32, easeSilk(seg(lt, 3.4, 3.85))), y: 0.06 };
  }
  if (lt < 5.7) {
    return { x: lerp(0.32, -0.08, easeSilk(seg(lt, 4.5, 4.95))), y: 0.04 };
  }
  if (lt < 6.8) {
    return { x: lerp(-0.08, -0.26, easeSilk(seg(lt, 5.7, 6.15))), y: 0.02 };
  }
  const p = easeSilk(seg(lt, 6.8, GAZE_LOOP_DUR));
  return { x: lerp(-0.26, 0, p), y: lerp(0.02, 0, p) };
}

function blinkAmount(
  t: number,
  start: number,
  dur: number,
  reduced: boolean,
): number {
  if (reduced) return 0;
  const closeEnd = start + dur * 0.36;
  const openEnd = start + dur;
  if (t <= start || t >= openEnd) return 0;
  if (t < closeEnd) return easeSilk(seg(t, start, closeEnd));
  return 1 - Math.pow(1 - seg(t, closeEnd, openEnd), 4);
}

function traceEyePath(
  ctx: CanvasRenderingContext2D,
  cx: number,
  cy: number,
  halfW: number,
  openH: number,
  dir: number,
): void {
  const outerX = cx + dir * halfW;
  const innerX = cx - dir * halfW;
  const innerY = cy + openH * 0.08;
  const outerY = cy - openH * 0.08;
  ctx.beginPath();
  ctx.moveTo(innerX, innerY);
  ctx.bezierCurveTo(
    cx - dir * halfW * 0.38,
    cy - openH * 1.18,
    cx + dir * halfW * 0.44,
    cy - openH * 1.24,
    outerX,
    outerY,
  );
  ctx.bezierCurveTo(
    cx + dir * halfW * 0.42,
    cy + openH * 1.0,
    cx - dir * halfW * 0.42,
    cy + openH * 1.06,
    innerX,
    innerY,
  );
  ctx.closePath();
}

function drawTaperedUpperLash(
  ctx: CanvasRenderingContext2D,
  cx: number,
  cy: number,
  halfW: number,
  openH: number,
  dir: number,
  col: string,
  maxThick: number,
): void {
  const segs = 16;
  const topPts: Array<[number, number]> = [];
  const botPts: Array<[number, number]> = [];
  const ix = cx - dir * halfW;
  const iy = cy + openH * 0.08;
  const c1x = cx - dir * halfW * 0.38;
  const c1y = cy - openH * 1.18;
  const c2x = cx + dir * halfW * 0.44;
  const c2y = cy - openH * 1.24;
  const ox = cx + dir * halfW;
  const oy = cy - openH * 0.08;

  for (let i = 0; i <= segs; i++) {
    const u = i / segs;
    const m = 1 - u;
    const x =
      m * m * m * ix +
      3 * m * m * u * c1x +
      3 * m * u * u * c2x +
      u * u * u * ox;
    const y =
      m * m * m * iy +
      3 * m * m * u * c1y +
      3 * m * u * u * c2y +
      u * u * u * oy;
    const thick =
      Math.sin(u * Math.PI) * maxThick + (u > 0.7 ? (u - 0.7) * 0.36 : 0);
    topPts.push([x, y - thick * 0.74]);
    botPts.push([x, y + thick * 0.26]);
  }

  ctx.fillStyle = col;
  ctx.beginPath();
  ctx.moveTo(topPts[0][0], topPts[0][1]);
  for (let a = 1; a <= segs; a++) ctx.lineTo(topPts[a][0], topPts[a][1]);
  ctx.lineTo(ox + dir * 1.35, oy - 0.65);
  for (let b = segs; b >= 0; b--) ctx.lineTo(botPts[b][0], botPts[b][1]);
  ctx.closePath();
  ctx.fill();
}

function drawClosedEye(
  ctx: CanvasRenderingContext2D,
  cx: number,
  cy: number,
  w: number,
  dir: number,
  closeP: number,
  glow: number,
  night: boolean,
): void {
  const halfW = w * 0.5;
  const drop = 1.65 * closeP;
  const lift = 0.85 * closeP;

  // Soft tranquil sapphire halo beneath closed lid
  const halo = ctx.createRadialGradient(
    cx,
    cy + 1.5,
    0.5,
    cx,
    cy + 1.5,
    halfW * 1.15,
  );
  halo.addColorStop(
    0,
    night
      ? `rgba(111,179,242,${(0.24 * glow * closeP).toFixed(3)})`
      : `rgba(59,130,196,${(0.14 * closeP).toFixed(3)})`,
  );
  halo.addColorStop(1, "rgba(3,8,16,0)");
  ctx.fillStyle = halo;
  ctx.beginPath();
  ctx.arc(cx, cy + 1.5, halfW * 1.15, 0, TAU);
  ctx.fill();

  const ix = cx - dir * halfW;
  const ox = cx + dir * halfW;
  const iy = cy + 0.1;
  const oy = cy - lift;

  // Gentle downward-curved resting lid stroke (tapered calligraphic feel)
  const segs = 16;
  const topPts: Array<[number, number]> = [];
  const botPts: Array<[number, number]> = [];
  const c1x = cx - dir * halfW * 0.35;
  const c1y = cy + drop * 1.95;
  const c2x = cx + dir * halfW * 0.42;
  const c2y = cy + drop * 1.75;

  for (let i = 0; i <= segs; i++) {
    const u = i / segs;
    const m = 1 - u;
    const x =
      m * m * m * ix +
      3 * m * m * u * c1x +
      3 * m * u * u * c2x +
      u * u * u * ox;
    const y =
      m * m * m * iy +
      3 * m * m * u * c1y +
      3 * m * u * u * c2y +
      u * u * u * oy;
    const thick =
      Math.sin(u * Math.PI) * 1.2 + (u > 0.72 ? (u - 0.72) * 0.32 : 0);
    topPts.push([x, y - thick * 0.55]);
    botPts.push([x, y + thick * 0.45]);
  }

  ctx.save();
  ctx.globalAlpha = closeP;
  ctx.fillStyle = night ? "rgba(236,245,255,0.92)" : "#13263B";
  ctx.beginPath();
  ctx.moveTo(topPts[0][0], topPts[0][1]);
  for (let a = 1; a <= segs; a++) ctx.lineTo(topPts[a][0], topPts[a][1]);
  ctx.lineTo(ox + dir * 1.2, oy - 0.55);
  for (let b = segs; b >= 0; b--) ctx.lineTo(botPts[b][0], botPts[b][1]);
  ctx.closePath();
  ctx.fill();

  // Delicate whisper-thin resting lash highlight along lower curve
  ctx.strokeStyle = night
    ? "rgba(111,179,242,0.45)"
    : "rgba(47,111,170,0.38)";
  ctx.lineWidth = 0.55;
  ctx.lineCap = "round";
  ctx.beginPath();
  ctx.moveTo(ix + dir * 1.5, iy + drop * 0.9);
  ctx.quadraticCurveTo(cx, cy + drop * 2.1, ox - dir * 1.8, oy + drop * 0.7);
  ctx.stroke();

  // Subtle serene curved crease slightly above
  ctx.strokeStyle = night
    ? "rgba(196,224,251,0.22)"
    : "rgba(28,75,120,0.18)";
  ctx.lineWidth = 0.5;
  ctx.beginPath();
  ctx.moveTo(cx - dir * halfW * 0.52, cy - 1.4);
  ctx.quadraticCurveTo(cx, cy - 2.9, cx + dir * halfW * 0.56, cy - 1.2);
  ctx.stroke();
  ctx.restore();
}

function drawSleekEye(
  ctx: CanvasRenderingContext2D,
  cx: number,
  cy: number,
  w: number,
  h: number,
  dir: number,
  openFactor: number,
  gaze: { x: number; y: number },
  glow: number,
  liftCrease: number,
  night: boolean,
  reduced: boolean,
  time: number,
): void {
  const halfW = w * 0.5;
  const openH = Math.max(0.5, h * openFactor);
  const irisR = h * 0.74;

  // Soft sapphire ambient halo breathing with life
  const haloR = halfW * 1.3;
  const halo = ctx.createRadialGradient(cx, cy, irisR * 0.1, cx, cy, haloR);
  halo.addColorStop(
    0,
    night
      ? `rgba(59,130,196,${(0.28 * glow).toFixed(3)})`
      : `rgba(59,130,196,${(0.16 * glow).toFixed(3)})`,
  );
  halo.addColorStop(
    0.55,
    night
      ? `rgba(28,75,120,${(0.08 * glow).toFixed(3)})`
      : "rgba(28,75,120,0.03)",
  );
  halo.addColorStop(1, "rgba(3,8,16,0)");
  ctx.fillStyle = halo;
  ctx.beginPath();
  ctx.arc(cx, cy, haloR, 0, TAU);
  ctx.fill();

  // Expressive upper eyelid crease
  if (openFactor > 0.25) {
    ctx.beginPath();
    ctx.moveTo(
      cx - dir * halfW * 0.56,
      cy - openH * 0.96 - liftCrease * 0.6,
    );
    ctx.quadraticCurveTo(
      cx,
      cy - openH * 1.46 - liftCrease,
      cx + dir * halfW * 0.64,
      cy - openH * 0.92 - liftCrease * 0.5,
    );
    ctx.strokeStyle = night
      ? `rgba(196,224,251,${((openFactor - 0.25) * (0.28 + 0.12 * glow)).toFixed(3)})`
      : `rgba(28,75,120,${((openFactor - 0.25) * 0.24).toFixed(3)})`;
    ctx.lineWidth = 0.55;
    ctx.stroke();
  }

  ctx.save();
  ctx.globalAlpha = clamp01(openFactor / 0.25);
  traceEyePath(ctx, cx, cy, halfW, openH, dir);
  ctx.clip();

  // Sclera gradient
  const sc = ctx.createRadialGradient(cx, cy, irisR * 0.2, cx, cy, halfW * 1.05);
  if (night) {
    sc.addColorStop(0, "#194575");
    sc.addColorStop(0.7, "#08172B");
    sc.addColorStop(1, "#030812");
  } else {
    sc.addColorStop(0, "#FFFFFF");
    sc.addColorStop(0.78, "#E0EEFA");
    sc.addColorStop(1, "#BDD6F0");
  }
  ctx.fillStyle = sc;
  ctx.fillRect(cx - halfW - 3, cy - h - 5, w + 6, h * 2 + 10);

  const ix = cx + gaze.x * halfW * 0.34;
  const iy = cy + gaze.y * h * 0.14;

  // Jewel-toned sapphire iris
  const ig = ctx.createRadialGradient(ix, iy, irisR * 0.16, ix, iy, irisR);
  ig.addColorStop(0, "#071B36");
  ig.addColorStop(0.42, "#1A5A9C");
  ig.addColorStop(0.75, "#3B82C4");
  ig.addColorStop(0.9, "#7AC0FF");
  ig.addColorStop(0.97, "#0B203B");
  ig.addColorStop(1, "#050E1C");
  ctx.fillStyle = ig;
  ctx.beginPath();
  ctx.arc(ix, iy, irisR, 0, TAU);
  ctx.fill();

  // Fine radial iris filaments
  ctx.lineCap = "round";
  for (let i = 0; i < FIBERS.length; i++) {
    const f = FIBERS[i];
    const r1 = irisR * f.inner;
    const r2 = irisR * f.outer;
    ctx.beginPath();
    ctx.moveTo(ix + Math.cos(f.angle) * r1, iy + Math.sin(f.angle) * r1);
    ctx.lineTo(ix + Math.cos(f.angle) * r2, iy + Math.sin(f.angle) * r2);
    ctx.strokeStyle = f.bright
      ? `rgba(225,243,255,${(f.alpha * 0.85).toFixed(3)})`
      : `rgba(111,179,242,${(f.alpha * 0.65).toFixed(3)})`;
    ctx.lineWidth = f.bright ? 0.44 : 0.3;
    ctx.stroke();
  }

  // Pupil
  const pr = irisR * (0.39 + 0.06 * glow);
  ctx.fillStyle = "#020710";
  ctx.beginPath();
  ctx.arc(ix, iy, pr, 0, TAU);
  ctx.fill();

  // Living catchlights with micro shimmer
  const shimmer = reduced ? 0 : Math.sin(time * 4.2) * 0.08;
  ctx.fillStyle = `rgba(248,253,255,${(0.94 + shimmer * 0.5).toFixed(2)})`;
  ctx.beginPath();
  ctx.arc(ix - irisR * 0.28, iy - irisR * 0.27, irisR * 0.18, 0, TAU);
  ctx.fill();
  ctx.fillStyle = "rgba(196,224,251,0.78)";
  ctx.beginPath();
  ctx.arc(ix + irisR * 0.29, iy + irisR * 0.22, irisR * 0.08, 0, TAU);
  ctx.fill();

  ctx.restore();

  // Lower lid hairline & tapered upper lash
  ctx.save();
  ctx.globalAlpha = clamp01(openFactor / 0.22);
  traceEyePath(ctx, cx, cy, halfW, openH, dir);
  ctx.strokeStyle = night
    ? "rgba(111,179,242,0.46)"
    : "rgba(28,75,120,0.44)";
  ctx.lineWidth = 0.65;
  ctx.stroke();

  drawTaperedUpperLash(
    ctx,
    cx,
    cy,
    halfW,
    openH,
    dir,
    night ? "rgba(236,245,255,0.95)" : "#13263B",
    Math.max(1.05, h * 0.13),
  );
  ctx.restore();
}

function drawClarityDiamond(
  ctx: CanvasRenderingContext2D,
  cx: number,
  cy: number,
  r: number,
  alpha: number,
  night: boolean,
): void {
  if (alpha <= 0.02 || r <= 0.1) return;
  ctx.save();
  ctx.globalAlpha = alpha;
  const dg = ctx.createRadialGradient(cx, cy, 0.2, cx, cy, r * 3.1);
  dg.addColorStop(
    0,
    night ? "rgba(111,179,242,0.42)" : "rgba(59,130,196,0.22)",
  );
  dg.addColorStop(1, "rgba(59,130,196,0)");
  ctx.fillStyle = dg;
  ctx.beginPath();
  ctx.arc(cx, cy, r * 3.1, 0, TAU);
  ctx.fill();
  ctx.fillStyle = night ? "#ECF5FF" : "#2F6FAA";
  ctx.beginPath();
  ctx.moveTo(cx, cy - r * 1.35);
  ctx.quadraticCurveTo(cx + r * 0.18, cy - r * 0.18, cx + r * 1.35, cy);
  ctx.quadraticCurveTo(cx + r * 0.18, cy + r * 0.18, cx, cy + r * 1.35);
  ctx.quadraticCurveTo(cx - r * 0.18, cy + r * 0.18, cx - r * 1.35, cy);
  ctx.quadraticCurveTo(cx - r * 0.18, cy - r * 0.18, cx, cy - r * 1.35);
  ctx.closePath();
  ctx.fill();
  ctx.restore();
}

function stepTitleFromAgentStep(step: AgentStep): string {
  const base = formatStepLabel(step);
  return base.replace(/…+$/, "").trim() || base;
}

function estimateReaderLensProgress(
  steps: AgentStep[],
  running: boolean,
): number {
  if (!running) return 1;
  if (steps.length === 0) return 0.12;

  let highest = 0.16;
  for (let i = 0; i < steps.length; i++) {
    const s = steps[i];
    const doneBias = s.status === "done" ? 0.08 : 0;
    if (s.kind === "thinking") {
      highest = Math.max(highest, 0.22 + doneBias);
    } else if (s.kind === "tool") {
      highest = Math.max(highest, 0.44 + doneBias + Math.min(0.16, i * 0.04));
    } else if (s.kind === "writing") {
      highest = Math.max(highest, 0.78 + doneBias);
    }
  }
  return Math.min(0.95, highest);
}

export const ReaderLensThinkingIndicator = memo(
  function ReaderLensThinkingIndicator({
    steps,
    activeLabel,
    progress,
    elapsedSec,
    isDone,
    theme,
    defaultOpen = false,
    className,
  }: ReaderLensThinkingIndicatorProps) {
    const { settings } = useAppSettings();
    const drawerId = useId();
    const [open, setOpen] = useState(defaultOpen);
    const [detectedTheme, setDetectedTheme] =
      useState<ReaderLensThinkingTheme>(() =>
        detectDocumentTheme(settings.theme),
      );

    const resolvedTheme: ReaderLensThinkingTheme = theme ?? detectedTheme;

    const inlineRef = useRef<HTMLDivElement | null>(null);
    const canvasRef = useRef<HTMLCanvasElement | null>(null);
    const microFillRef = useRef<HTMLSpanElement | null>(null);
    const railFillRef = useRef<HTMLDivElement | null>(null);
    const timeRef = useRef<HTMLSpanElement | null>(null);

    const activeStepIdx = useMemo(() => {
      if (isDone) return Math.max(0, steps.length - 1);
      const idx = steps.findIndex((s) => s.state === "active");
      if (idx >= 0) return idx;
      for (let i = steps.length - 1; i >= 0; i--) {
        if (steps[i].state === "done") return i;
      }
      return 0;
    }, [steps, isDone]);

    const latestRef = useRef({
      isDone,
      progress,
      elapsedSec,
      theme: resolvedTheme,
      activeStepIdx,
    });

    const controllerRef = useRef<{
      wake: () => void;
      redraw: () => void;
    } | null>(null);

    // Sync latest props into ref without restarting the rAF loop
    useEffect(() => {
      latestRef.current = {
        isDone,
        progress,
        elapsedSec,
        theme: resolvedTheme,
        activeStepIdx,
      };
      controllerRef.current?.wake();
      controllerRef.current?.redraw();
    }, [isDone, progress, elapsedSec, resolvedTheme, activeStepIdx]);

    // Track app html[data-theme] attribute changes automatically
    useEffect(() => {
      if (theme) return;
      const syncTheme = () => {
        setDetectedTheme(detectDocumentTheme(settings.theme));
      };
      syncTheme();

      if (typeof MutationObserver === "undefined") return;
      const obs = new MutationObserver(syncTheme);
      obs.observe(document.documentElement, {
        attributes: true,
        attributeFilter: ["data-theme"],
      });
      return () => obs.disconnect();
    }, [theme, settings.theme]);

    // Decoupled Canvas + rAF choreography loop (mounts once, never stutters on React updates)
    useEffect(() => {
      const cv = canvasRef.current;
      if (!cv) return;
      const ctx = cv.getContext("2d", { alpha: true });
      if (!ctx) return;

      const mediaReduced =
        typeof window.matchMedia === "function"
          ? window.matchMedia("(prefers-reduced-motion: reduce)")
          : null;

      const sparks = createInitialSparks();
      const initiallySettled =
        latestRef.current.isDone && latestRef.current.elapsedSec === undefined;

      const st = {
        phase: (latestRef.current.isDone ? "done" : "thinking") as
          | "thinking"
          | "done",
        reduced: mediaReduced?.matches ?? false,
        elapsed: 0,
        startedLive: !latestRef.current.isDone,
        t: 0,
        overall: initiallySettled ? 1 : 0,
        pulseScale: initiallySettled ? 0 : 1,
        finaleT: initiallySettled ? 1.4 : 0,
        lastTs: 0,
        lastDomTick: 0,
        lastTimeText: "",
        lastScaleX: "",
        lastScaleY: "",
        running: false,
        rafId: 0,
      };

      const setupCanvas = () => {
        const dpr = Math.min(2, window.devicePixelRatio || 1);
        const pxW = Math.round(W * dpr);
        const pxH = Math.round(H * dpr);
        if (cv.width !== pxW || cv.height !== pxH) {
          cv.width = pxW;
          cv.height = pxH;
        }
        ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
      };
      setupCanvas();

      const writeDomProgress = (forceTime = false) => {
        const latest = latestRef.current;
        const done = st.phase === "done";
        const val = done ? 1 : st.overall;

        const sx = val.toFixed(4);
        if (sx !== st.lastScaleX) {
          st.lastScaleX = sx;
          if (microFillRef.current) {
            microFillRef.current.style.transform = `scaleX(${sx})`;
          }
        }

        const sy = val.toFixed(4);
        if (sy !== st.lastScaleY) {
          st.lastScaleY = sy;
          if (railFillRef.current) {
            railFillRef.current.style.transform = `scaleY(${sy})`;
          }
        }

        let tTxt = "";
        if (done) {
          if (typeof latest.elapsedSec === "number") {
            tTxt = fmtSec(latest.elapsedSec);
          } else if (st.startedLive) {
            tTxt = fmtSec(st.elapsed);
          } else {
            tTxt = "";
          }
        } else {
          tTxt = fmtSec(st.elapsed);
        }

        if (forceTime || tTxt !== st.lastTimeText) {
          st.lastTimeText = tTxt;
          if (timeRef.current) {
            timeRef.current.textContent = tTxt;
          }
        }
      };

      const renderScene = (dt: number) => {
        const latest = latestRef.current;
        const night = latest.theme === "night";
        const done = st.phase === "done";
        const overall = done ? 1 : st.overall;
        const stepIdx = latest.activeStepIdx;

        ctx.clearRect(0, 0, W, H);

        // Organic alive breathing bob while thinking, settling softly downward as eyes close
        const breathAmp = done ? Math.max(0, 1 - st.finaleT * 1.5) : 1;
        const closeP = done ? easeSilk(seg(st.finaleT, 0.12, 0.72)) : 0;
        const floatY =
          (st.reduced ? 0 : Math.sin(st.t * 2.15) * 0.48 * breathAmp) +
          closeP * 0.9;

        const gaze = done ? { x: 0, y: 0 } : getGaze(st.t, st.reduced);
        const blinkT = st.t % GAZE_LOOP_DUR;
        const midBlink = done
          ? 0
          : Math.max(
              blinkAmount(blinkT, 2.75, 0.35, st.reduced),
              blinkAmount(blinkT, 5.85, 0.34, st.reduced),
            );
        const openF = Math.max(0.0, (1 - midBlink) * (1 - closeP));

        const stepLift = stepIdx === 1 ? 0.55 : stepIdx === 2 ? 0.25 : 0.35;
        const liftCrease = st.reduced
          ? 0
          : stepLift * (1 - midBlink) * (1 - closeP);
        const glow = 0.68 + overall * 0.32;

        // Seamless overlapping hand-inked cross-fade into serene resting closed lashes
        if (openF > 0.06 && closeP < 0.78) {
          ctx.save();
          ctx.globalAlpha = 1 - seg(closeP, 0.42, 0.78);
          drawSleekEye(
            ctx,
            13.5,
            14 + floatY,
            17.5,
            7.1,
            -1,
            Math.max(0.14, openF),
            gaze,
            glow,
            liftCrease,
            night,
            st.reduced,
            st.t,
          );
          drawSleekEye(
            ctx,
            34.5,
            14 + floatY,
            17.5,
            7.1,
            1,
            Math.max(0.14, openF),
            gaze,
            glow,
            liftCrease,
            night,
            st.reduced,
            st.t,
          );
          ctx.restore();
        }
        if (closeP > 0.4) {
          const arcFade = easeSilk(seg(closeP, 0.4, 1.0));
          drawClosedEye(ctx, 13.5, 14 + floatY, 17.5, -1, arcFade, glow, night);
          drawClosedEye(ctx, 34.5, 14 + floatY, 17.5, 1, arcFade, glow, night);
        }

        // Reading attention pulse horizon line underneath
        const py = 27.5;
        const pg = ctx.createLinearGradient(5, py, 43, py);
        pg.addColorStop(0, "rgba(111,179,242,0)");
        pg.addColorStop(
          0.5,
          night
            ? `rgba(111,179,242,${(0.44 + overall * 0.36).toFixed(3)})`
            : "rgba(47,111,170,0.60)",
        );
        pg.addColorStop(1, "rgba(111,179,242,0)");

        ctx.strokeStyle = pg;
        ctx.lineWidth = 1.05;
        ctx.lineCap = "round";
        ctx.lineJoin = "round";
        ctx.beginPath();

        const beatX = 39 - ((st.t * 0.58) % 1) * 30;
        const stepEnergy = stepIdx === 1 ? 1.25 : stepIdx === 2 ? 0.78 : 1.0;
        const amp = 3.6 * stepEnergy * st.pulseScale;
        for (let x = 6; x <= 42; x += 1.25) {
          const d = (x - beatX) / 4.2;
          const micro = st.reduced
            ? 0
            : Math.sin(x * 0.52 - st.t * 4.5) * 0.55 * st.pulseScale;
          const peak = amp > 0.04 ? -Math.exp(-d * d) * amp * Math.sin(d * 2.1) : 0;
          const y = py + peak + micro;
          if (x === 6) ctx.moveTo(x, y);
          else ctx.lineTo(x, y);
        }
        ctx.stroke();

        // Delicate drifting reading sparks while actively reading
        if (!st.reduced && st.pulseScale > 0.08) {
          for (let k = 0; k < sparks.length; k++) {
            const sp = sparks[k];
            sp.x -= sp.vx * dt;
            if (sp.x < 6) {
              sp.x = 41 + Math.random() * 4;
              sp.yOff = -1.6 + Math.random() * 3.2;
            }
            const edgeFade =
              Math.max(0, Math.min(1, (sp.x - 6) / 6)) *
              Math.max(0, Math.min(1, (42 - sp.x) / 6));
            const sy = py + sp.yOff + Math.sin(st.t * 3.4 + sp.ph) * 0.9;
            ctx.save();
            ctx.globalAlpha = edgeFade * st.pulseScale * (night ? 0.7 : 0.45);
            ctx.fillStyle = k % 2 === 0 ? "#ECF5FF" : "#6FB3F2";
            ctx.beginPath();
            ctx.arc(sp.x, sy, sp.r, 0, TAU);
            ctx.fill();
            ctx.restore();
          }
        }

        // Riding reading marker dot while thinking
        if (!st.reduced && st.pulseScale > 0.05) {
          ctx.save();
          ctx.globalAlpha = st.pulseScale;
          ctx.fillStyle = night ? "#ECF5FF" : "#2F6FAA";
          ctx.beginPath();
          ctx.arc(beatX, py, 1.35, 0, TAU);
          ctx.fill();
          ctx.restore();
        }

        // Serene outward clarity ripple + center star diamond as eyes close peacefully
        if (done) {
          const rp = seg(st.finaleT, 0.36, 1.25);
          if (rp > 0 && rp < 1) {
            const rAlpha = Math.sin(rp * Math.PI) * (night ? 0.62 : 0.44);
            const rx = easeOutCubic(rp) * 19;
            ctx.save();
            ctx.globalAlpha = rAlpha;
            ctx.strokeStyle = night ? "#ECF5FF" : "#3B82C4";
            ctx.lineWidth = 0.92 * (1 - rp * 0.5);
            ctx.beginPath();
            ctx.moveTo(24 - rx - 3, py);
            ctx.lineTo(24 - rx, py);
            ctx.moveTo(24 + rx, py);
            ctx.lineTo(24 + rx + 3, py);
            ctx.stroke();
            ctx.restore();
          }

          const dp = easeOutCubic(seg(st.finaleT, 0.4, 0.96));
          drawClarityDiamond(ctx, 24, py, 2.3 * dp, dp, night);
        }
      };

      const tick = (ts: number) => {
        if (!st.lastTs) st.lastTs = ts;
        const dt = Math.min(0.028, Math.max(0, (ts - st.lastTs) / 1000));
        st.lastTs = ts;
        st.t += dt;

        const latest = latestRef.current;

        if (st.phase === "thinking") {
          st.elapsed += dt;
          const fallbackTarget =
            1 - Math.exp(-st.elapsed / (FALLBACK_TOTAL_DUR * 0.55));
          const target =
            typeof latest.progress === "number"
              ? clamp01(latest.progress)
              : fallbackTarget;
          st.overall = st.overall + (target - st.overall) * Math.min(1, dt * 4.5);

          if (latest.isDone) {
            st.phase = "done";
            st.overall = 1;
            st.finaleT = st.reduced ? 1.4 : 0;
            if (st.reduced) st.pulseScale = 0;
            writeDomProgress(true);
          } else if (ts - st.lastDomTick > 60) {
            st.lastDomTick = ts;
            writeDomProgress(false);
          }
        } else {
          if (!latest.isDone) {
            // Re-armed if a turn transitions back to running
            st.phase = "thinking";
            st.startedLive = true;
            st.elapsed = 0;
            st.overall = 0;
            st.pulseScale = 1;
            st.finaleT = 0;
            writeDomProgress(true);
          } else {
            st.pulseScale = Math.max(0, st.pulseScale - dt * 1.9);
            st.finaleT = Math.min(1.4, st.finaleT + dt);
          }
        }

        renderScene(dt);

        if (
          st.phase === "done" &&
          st.finaleT >= 1.38 &&
          st.pulseScale <= 0
        ) {
          st.running = false;
          st.rafId = 0;
          return;
        }

        st.rafId = requestAnimationFrame(tick);
      };

      const startLoop = () => {
        if (st.running || document.hidden) return;
        st.running = true;
        st.lastTs = 0;
        st.rafId = requestAnimationFrame(tick);
      };

      const stopLoop = () => {
        if (!st.running) return;
        cancelAnimationFrame(st.rafId);
        st.running = false;
        st.rafId = 0;
      };

      const syncExternalState = () => {
        const latest = latestRef.current;
        if (latest.isDone && st.phase === "thinking") {
          st.phase = "done";
          st.overall = 1;
          st.finaleT = st.reduced ? 1.4 : 0;
          if (st.reduced) st.pulseScale = 0;
          writeDomProgress(true);
        } else if (!latest.isDone && st.phase === "done") {
          st.phase = "thinking";
          st.startedLive = true;
          st.elapsed = 0;
          st.overall = 0;
          st.pulseScale = 1;
          st.finaleT = 0;
          writeDomProgress(true);
        } else if (latest.isDone && st.phase === "done") {
          writeDomProgress(true);
        }

        if (
          st.phase === "thinking" ||
          st.finaleT < 1.38 ||
          st.pulseScale > 0
        ) {
          startLoop();
        }
      };

      controllerRef.current = {
        wake: syncExternalState,
        redraw: () => renderScene(0),
      };

      const onVisibilityChange = () => {
        if (document.hidden) {
          stopLoop();
        } else if (
          st.phase === "thinking" ||
          st.finaleT < 1.38 ||
          st.pulseScale > 0
        ) {
          startLoop();
        }
      };

      const onReducedChange = (e: MediaQueryListEvent) => {
        st.reduced = e.matches;
        if (st.reduced && st.phase === "done") {
          st.finaleT = 1.4;
          st.pulseScale = 0;
          stopLoop();
        }
        renderScene(0);
      };

      const onResize = () => {
        setupCanvas();
        renderScene(0);
      };

      document.addEventListener("visibilitychange", onVisibilityChange);
      mediaReduced?.addEventListener("change", onReducedChange);
      window.addEventListener("resize", onResize);

      writeDomProgress(true);
      renderScene(0);

      if (!initiallySettled) {
        startLoop();
      }

      return () => {
        controllerRef.current = null;
        stopLoop();
        document.removeEventListener("visibilitychange", onVisibilityChange);
        mediaReduced?.removeEventListener("change", onReducedChange);
        window.removeEventListener("resize", onResize);
      };
    }, []);

    const displayLabel = isDone ? DONE_LABEL : activeLabel;

    return (
      <div
        ref={inlineRef}
        className={
          className ? `${styles.rlInline} ${className}` : styles.rlInline
        }
        data-theme={resolvedTheme}
        data-open={open ? "true" : "false"}
        data-phase={isDone ? "done" : "thinking"}
        dir="rtl"
      >
        <button
          type="button"
          className={styles.rlTrigger}
          aria-expanded={open}
          aria-controls={drawerId}
          onClick={() => setOpen((prev) => !prev)}
        >
          <span className={styles.rlEmblem} aria-hidden="true">
            <canvas
              ref={canvasRef}
              className={styles.rlCanvas}
              width={96}
              height={72}
            />
          </span>
          <span className={styles.rlLabelWrap}>
            <span className={styles.rlLabel}>{displayLabel}</span>
            <span className={styles.rlMicrobar} aria-hidden="true">
              <span ref={microFillRef} className={styles.rlMicrobarFill} />
            </span>
          </span>
          <span className={styles.rlMeta}>
            <span ref={timeRef} className={styles.rlTime} />
            <svg
              className={styles.rlChev}
              viewBox="0 0 24 24"
              fill="none"
              stroke="currentColor"
              strokeWidth="2.1"
              strokeLinecap="round"
              strokeLinejoin="round"
              aria-hidden="true"
            >
              <path d="m6 9 6 6 6-6" />
            </svg>
          </span>
        </button>

        <div className={styles.rlDrawer} id={drawerId}>
          <div className={styles.rlDrawerInner}>
            <div className={styles.rlStepsWrap}>
              <div className={styles.rlRail} aria-hidden="true">
                <div ref={railFillRef} className={styles.rlRailFill} />
              </div>
              <ol className={styles.rlSteps}>
                {steps.map((step) => (
                  <li
                    key={step.id}
                    className={styles.rlStep}
                    data-state={step.state}
                  >
                    <span className={styles.rlMark} aria-hidden="true" />
                    <span className={styles.rlStepTitle}>{step.title}</span>
                    <span className={styles.rlStepDur}>
                      {typeof step.durationSec === "number"
                        ? fmtSec(step.durationSec)
                        : step.state === "pending"
                          ? "—"
                          : ""}
                    </span>
                  </li>
                ))}
              </ol>
            </div>
          </div>
        </div>
      </div>
    );
  },
);

/**
 * Adapter binding real `/agent` turn lifecycle events (`AgentStep[]` + `running`)
 * to the decoupled `ReaderLensThinkingIndicator` strictly for `reader_lens`.
 */
export const ReaderLensThinkingTracker = memo(
  function ReaderLensThinkingTracker({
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
          setFinalElapsedSec(
            Math.max(0.1, (now - mountTimeRef.current) / 1000),
          );
        }
      } else if (!wasRunning && running) {
        mountTimeRef.current = now;
        setFinalElapsedSec(undefined);
      }
    }, [steps, running]);

    const mappedSteps = useMemo<ReaderLensThinkingStep[]>(() => {
      if (steps.length === 0) {
        return running
          ? [
              {
                id: "initial-read",
                title: "قراءة النبرة والإيقاع الأولي",
                state: "active",
              },
            ]
          : [];
      }

      return steps.map((step) => {
        const state: ReaderLensThinkingStepState = !running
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
        : "يقرأ إيقاع المشهد…"
      : DONE_LABEL;

    const progress = useMemo(
      () => estimateReaderLensProgress(steps, running),
      [steps, running],
    );

    return (
      <ReaderLensThinkingIndicator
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
