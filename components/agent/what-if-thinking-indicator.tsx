"use client";

import { memo, useEffect, useId, useMemo, useRef, useState } from "react";
import type { AgentStep } from "@/lib/ai/agent/types";
import { formatStepLabel } from "@/components/agent/agent-labels";
import { useAppSettings } from "@/lib/settings";
import styles from "./what-if-thinking-indicator.module.css";

export type WhatIfThinkingTheme = "night" | "day";
export type WhatIfThinkingStepState = "pending" | "active" | "done";

export interface WhatIfThinkingStep {
  id: string;
  title: string;
  durationSec?: number;
  state: WhatIfThinkingStepState;
}

export interface WhatIfThinkingIndicatorProps {
  steps: WhatIfThinkingStep[];
  activeLabel: string;
  progress?: number;
  elapsedSec?: number;
  isDone: boolean;
  theme?: WhatIfThinkingTheme;
  defaultOpen?: boolean;
  className?: string;
}

interface Palette {
  head: readonly [number, number, number];
  mid: readonly [number, number, number];
  tail: readonly [number, number, number];
  spine: readonly [number, number, number];
  mote: string;
  moteAlt: string;
}

interface RibbonState {
  layer: 0 | 1;
  x: number;
  y: number;
  len: number;
  speed: number;
  amp: number;
  width: number;
  ph: number;
  alpha: number;
  lift: number;
  spine?: boolean;
}

interface CurlState {
  active: boolean;
  age: number;
  life: number;
  x: number;
  y: number;
  dir: number;
  scale: number;
}

interface MoteState {
  x: number;
  y: number;
  vx: number;
  vy: number;
  len: number;
  r: number;
  ph: number;
  alt: boolean;
}

const PALS: Record<WhatIfThinkingTheme, Palette> = {
  night: {
    head: [228, 252, 255],
    mid: [79, 209, 222],
    tail: [27, 154, 170],
    spine: [240, 254, 255],
    mote: "#E4FCFF",
    moteAlt: "#4FD1DE",
  },
  day: {
    head: [19, 132, 148],
    mid: [27, 154, 170],
    tail: [14, 90, 102],
    spine: [255, 255, 255],
    mote: "#0E5A66",
    moteAlt: "#1B9AAA",
  },
};

const TREE_SRC = "/whatif-tree.webp";
const W = 68;
const H = 48;
const TREE_CX = 34;
const FALLBACK_TOTAL_DUR = 8.9;
const DONE_LABEL = "تم رسم المسار";

function fmtSec(v: number): string {
  return `${Math.max(0, v).toFixed(1)}ث`;
}

function clamp01(v: number): number {
  if (!Number.isFinite(v)) return 0;
  return v < 0 ? 0 : v > 1 ? 1 : v;
}

function softClamp(val: number, maxAbs: number): number {
  return maxAbs * Math.tanh(val / maxAbs);
}

function detectDocumentTheme(fallbackTheme: string): WhatIfThinkingTheme {
  if (typeof document !== "undefined") {
    const attr = document.documentElement.getAttribute("data-theme");
    if (attr) return attr === "dark" ? "night" : "day";
  }
  return fallbackTheme === "dark" ? "night" : "day";
}

export const WhatIfThinkingIndicator = memo(function WhatIfThinkingIndicator({
  steps,
  activeLabel,
  progress,
  elapsedSec,
  isDone,
  theme: themeProp,
  defaultOpen = false,
  className,
}: WhatIfThinkingIndicatorProps) {
  const { settings } = useAppSettings();
  const drawerId = useId();

  const [docTheme, setDocTheme] = useState<WhatIfThinkingTheme>(() =>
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

  const resolvedTheme: WhatIfThinkingTheme = themeProp ?? docTheme;
  const [open, setOpen] = useState<boolean>(defaultOpen);

  const inlineRef = useRef<HTMLDivElement | null>(null);
  const auraRef = useRef<HTMLSpanElement | null>(null);
  const segBaseRef = useRef<HTMLSpanElement | null>(null);
  const segCrownRef = useRef<HTMLSpanElement | null>(null);
  const litBaseRef = useRef<HTMLImageElement | null>(null);
  const litCrownRef = useRef<HTMLImageElement | null>(null);
  const bCanvasRef = useRef<HTMLCanvasElement | null>(null);
  const fCanvasRef = useRef<HTMLCanvasElement | null>(null);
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
    syncOnce: () => void;
  } | null>(null);

  const prevDoneRef = useRef<boolean>(isDone);

  // Single decoupled rAF engine (mounts once, settles naturally to 0% CPU).
  useEffect(() => {
    const bCanvas = bCanvasRef.current;
    const fCanvas = fCanvasRef.current;
    if (!bCanvas || !fCanvas) return;
    const bCtx = bCanvas.getContext("2d", { alpha: true });
    const fCtx = fCanvas.getContext("2d", { alpha: true });
    if (!bCtx || !fCtx) return;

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
      overall: startSettled ? 1 : clamp01(initial.progress ?? 0.02),
      t: 0,
      theta1: 0,
      omega1: 0,
      theta2: 0,
      omega2: 0,
      flutter: 0,
      windScale: startSettled ? 0 : 1,
      windStrength: 0,
      gustTimer: 0.25,
      gustEnergy: 0.45,
      lastTs: 0,
      lastDomTick: 0,
      running: false,
      rafId: 0,
    };

    const ribbons: RibbonState[] = [
      {
        layer: 0,
        x: 76,
        y: 18,
        len: 30,
        speed: 34,
        amp: 2.0,
        width: 1.9,
        ph: 0.2,
        alpha: 0.28,
        lift: -4.2,
      },
      {
        layer: 0,
        x: 96,
        y: 31,
        len: 24,
        speed: 29,
        amp: 1.6,
        width: 1.45,
        ph: 2.4,
        alpha: 0.22,
        lift: -2.0,
      },
      {
        layer: 1,
        x: 72,
        y: 13,
        len: 27,
        speed: 45,
        amp: 2.1,
        width: 1.6,
        ph: 0.8,
        alpha: 0.54,
        lift: -4.8,
        spine: true,
      },
      {
        layer: 1,
        x: 92,
        y: 23,
        len: 32,
        speed: 51,
        amp: 2.5,
        width: 1.8,
        ph: 2.1,
        alpha: 0.46,
        lift: -3.2,
        spine: true,
      },
      {
        layer: 1,
        x: 82,
        y: 33,
        len: 22,
        speed: 39,
        amp: 1.7,
        width: 1.3,
        ph: 4.0,
        alpha: 0.36,
        lift: -1.6,
        spine: true,
      },
    ];

    const curl: CurlState = {
      active: false,
      age: 0,
      life: 0.85,
      x: 22,
      y: 18,
      dir: -1,
      scale: 1,
    };

    const motes: MoteState[] = Array.from({ length: 6 }, (_, mi) => ({
      x: 8 + Math.random() * 58,
      y: 9 + Math.random() * 28,
      vx: 20 + Math.random() * 24,
      vy: -2 + Math.random() * 4,
      len: 1.9 + Math.random() * 1.7,
      r: 0.62 + Math.random() * 0.42,
      ph: Math.random() * Math.PI * 2,
      alt: mi % 2 === 1,
    }));

    let lastMaskPct = "";
    let lastMicroScale = "";
    let lastRailScale = "";
    let lastTimeText = "";
    let lastBaseTransform = "__init__";
    let lastCrownTransform = "__init__";
    let lastAuraTransform = "__init__";
    let lastAuraOpacity = "";

    const setupCanvases = () => {
      const dpr = Math.min(2, window.devicePixelRatio || 1);
      const pxW = Math.round(W * dpr);
      const pxH = Math.round(H * dpr);
      if (bCanvas.width !== pxW || bCanvas.height !== pxH) {
        bCanvas.width = pxW;
        bCanvas.height = pxH;
      }
      if (fCanvas.width !== pxW || fCanvas.height !== pxH) {
        fCanvas.width = pxW;
        fCanvas.height = pxH;
      }
      bCtx.setTransform(dpr, 0, 0, dpr, 0, 0);
      fCtx.setTransform(dpr, 0, 0, dpr, 0, 0);
    };

    const syncDomBars = () => {
      const done = st.phase === "done";
      const overall = clamp01(st.overall);
      const maskPct = `${(done ? 108 : -18 + overall * 128).toFixed(1)}%`;
      if (maskPct !== lastMaskPct) {
        lastMaskPct = maskPct;
        litBaseRef.current?.style.setProperty("--p", maskPct);
        litCrownRef.current?.style.setProperty("--p", maskPct);
      }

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
          : done && startSettled
            ? undefined
            : st.elapsed;
      const tTxt = timeVal !== undefined ? fmtSec(timeVal) : "";
      if (tTxt !== lastTimeText && timeRef.current) {
        lastTimeText = tTxt;
        timeRef.current.textContent = tTxt;
      }
    };

    const stepWind = (dt: number) => {
      if (st.phase === "thinking") {
        st.gustTimer -= dt;
        if (st.gustTimer <= 0) {
          st.gustEnergy = 0.72 + Math.random() * 0.55;
          st.gustTimer = 1.65 + Math.random() * 1.1;
          if (!curl.active && Math.random() < 0.78) {
            curl.active = true;
            curl.age = 0;
            curl.life = 0.8 + Math.random() * 0.25;
            curl.x = TREE_CX - 10 + (Math.random() - 0.5) * 3;
            curl.y = 14 + Math.random() * 9;
            curl.dir = Math.random() < 0.65 ? -1 : 1;
            curl.scale = 0.8 + Math.random() * 0.38;
          }
        }
      }
      st.gustEnergy *= Math.exp(-dt * 1.65);

      const ambient =
        0.14 + 0.13 * Math.sin(st.t * 1.15) + 0.06 * Math.sin(st.t * 2.3 + 1.0);
      const turbulence =
        (Math.sin(st.t * 4.3) * 0.07 + Math.sin(st.t * 7.1 + 0.7) * 0.04) *
        (0.4 + st.gustEnergy);
      st.windStrength =
        Math.max(0, ambient + st.gustEnergy * 0.95 + turbulence) * st.windScale;
    };

    const stepPhysics = (dt: number) => {
      if (st.reduced) {
        st.windStrength = 0;
        st.theta1 = 0;
        st.omega1 = 0;
        st.theta2 = 0;
        st.omega2 = 0;
        st.flutter = 0;
        return;
      }

      stepWind(dt);

      // Lower trunk (stiff, grounded at roots)
      const f1 = -st.windStrength * 96;
      const a1 = -36.0 * st.theta1 - 6.2 * st.omega1 + f1;
      st.omega1 += a1 * dt;
      st.theta1 = softClamp(st.theta1 + st.omega1 * dt, 5.4);

      // Upper canopy (elastic whip lag driven by wind + trunk acceleration)
      const f2 = -st.windStrength * 148 - a1 * 0.25;
      const a2 = -19.0 * st.theta2 - 3.6 * st.omega2 + f2;
      st.omega2 += a2 * dt;
      st.theta2 = softClamp(st.theta2 + st.omega2 * dt, 9.8);

      // High-frequency foliage flutter scaled by live gust energy
      const targetFlutter =
        Math.sin(st.t * 10.6) * Math.min(1, st.windStrength) * 0.68;
      st.flutter += (targetFlutter - st.flutter) * Math.min(1, dt * 14);
    };

    const applyTreeTransform = () => {
      const idle =
        st.reduced ||
        (Math.abs(st.theta1) < 0.015 &&
          Math.abs(st.theta2) < 0.015 &&
          st.windScale <= 0.005);

      if (idle) {
        if (lastBaseTransform !== "" && segBaseRef.current) {
          lastBaseTransform = "";
          segBaseRef.current.style.transform = "";
        }
        if (lastCrownTransform !== "" && segCrownRef.current) {
          lastCrownTransform = "";
          segCrownRef.current.style.transform = "";
        }
        if (lastAuraTransform !== "" && auraRef.current) {
          lastAuraTransform = "";
          auraRef.current.style.transform = "";
        }
        const idleOp = (0.72 + st.overall * 0.2).toFixed(2);
        if (idleOp !== lastAuraOpacity && auraRef.current) {
          lastAuraOpacity = idleOp;
          auraRef.current.style.opacity = idleOp;
        }
        return;
      }

      const rad1 = st.theta1 * 0.0174533;
      const baseT = `rotate(${st.theta1.toFixed(2)}deg) scaleY(${Math.cos(rad1).toFixed(4)})`;
      if (baseT !== lastBaseTransform && segBaseRef.current) {
        lastBaseTransform = baseT;
        segBaseRef.current.style.transform = baseT;
      }

      const crownRot = st.theta2 + st.flutter;
      const rad2 = crownRot * 0.0174533;
      const crownSkew = -st.theta2 * 0.6 - st.omega2 * 0.03;
      const crownScaleY = 0.992 + 0.008 * Math.cos(rad2);
      const crownScaleX = 1 - Math.min(0.05, Math.abs(st.theta2) * 0.0036);
      const crownShiftX = st.theta2 * 0.08;
      const crownT = `translateX(${crownShiftX.toFixed(2)}px) rotate(${crownRot.toFixed(2)}deg) skewX(${crownSkew.toFixed(2)}deg) scale(${crownScaleX.toFixed(4)}, ${crownScaleY.toFixed(4)})`;
      if (crownT !== lastCrownTransform && segCrownRef.current) {
        lastCrownTransform = crownT;
        segCrownRef.current.style.transform = crownT;
      }

      const aShiftX = (st.theta1 + st.theta2) * 0.14;
      const aScale =
        0.92 + st.overall * 0.08 + Math.min(1, st.windStrength) * 0.14;
      const aTransform = `translateX(${aShiftX.toFixed(2)}px) scale(${aScale.toFixed(3)})`;
      const aOp = (
        0.6 +
        st.overall * 0.18 +
        Math.min(1, st.windStrength) * 0.22
      ).toFixed(2);
      if (aTransform !== lastAuraTransform && auraRef.current) {
        lastAuraTransform = aTransform;
        auraRef.current.style.transform = aTransform;
      }
      if (aOp !== lastAuraOpacity && auraRef.current) {
        lastAuraOpacity = aOp;
        auraRef.current.style.opacity = aOp;
      }
    };

    const drawSilkRibbon = (
      ctx: CanvasRenderingContext2D,
      r: RibbonState,
      pal: Palette,
      op: number,
    ) => {
      const segs = 14;
      const topPts: [number, number][] = [];
      const botPts: [number, number][] = [];
      const midPts: [number, number][] = [];
      const cx = TREE_CX + (st.theta1 + st.theta2) * 0.25;

      for (let k = 0; k <= segs; k += 1) {
        const u = k / segs;
        const x = r.x + u * r.len;

        const dx = (x - cx) / 14.5;
        const bump = Math.exp(-dx * dx) * r.lift;
        const wave = Math.sin(u * 4.4 - st.t * 4.3 + r.ph) * r.amp;
        const y = r.y + bump + wave;

        const taper = Math.sin(Math.pow(u, 0.78) * Math.PI);
        const halfW = Math.max(0.08, r.width * 0.5 * taper);

        topPts.push([x, y - halfW]);
        botPts.push([x, y + halfW]);
        if (r.spine) midPts.push([x, y]);
      }

      const g = ctx.createLinearGradient(r.x, r.y, r.x + r.len, r.y);
      g.addColorStop(0.0, `rgba(${pal.head[0]},${pal.head[1]},${pal.head[2]},0)`);
      g.addColorStop(
        0.24,
        `rgba(${pal.head[0]},${pal.head[1]},${pal.head[2]},${op.toFixed(3)})`,
      );
      g.addColorStop(
        0.62,
        `rgba(${pal.mid[0]},${pal.mid[1]},${pal.mid[2]},${(op * 0.72).toFixed(3)})`,
      );
      g.addColorStop(1.0, `rgba(${pal.tail[0]},${pal.tail[1]},${pal.tail[2]},0)`);

      ctx.fillStyle = g;
      ctx.beginPath();
      ctx.moveTo(topPts[0][0], topPts[0][1]);
      for (let a = 1; a <= segs; a += 1) ctx.lineTo(topPts[a][0], topPts[a][1]);
      for (let b = segs; b >= 0; b -= 1) ctx.lineTo(botPts[b][0], botPts[b][1]);
      ctx.closePath();
      ctx.fill();

      // Crisp luminous inner spine for Retina clarity on foreground silk ribbons
      if (r.spine) {
        const sg = ctx.createLinearGradient(
          r.x + r.len * 0.08,
          r.y,
          r.x + r.len * 0.75,
          r.y,
        );
        sg.addColorStop(
          0.0,
          `rgba(${pal.spine[0]},${pal.spine[1]},${pal.spine[2]},0)`,
        );
        sg.addColorStop(
          0.35,
          `rgba(${pal.spine[0]},${pal.spine[1]},${pal.spine[2]},${(op * 0.52).toFixed(3)})`,
        );
        sg.addColorStop(
          1.0,
          `rgba(${pal.spine[0]},${pal.spine[1]},${pal.spine[2]},0)`,
        );
        ctx.strokeStyle = sg;
        ctx.lineWidth = 0.45;
        ctx.lineCap = "round";
        ctx.beginPath();
        ctx.moveTo(midPts[1][0], midPts[1][1]);
        for (let s = 2; s < segs - 1; s += 1) {
          ctx.lineTo(midPts[s][0], midPts[s][1]);
        }
        ctx.stroke();
      }
    };

    const drawWakeCurl = (
      ctx: CanvasRenderingContext2D,
      pal: Palette,
      dt: number,
    ) => {
      if (!curl.active) return;
      curl.age += dt;
      if (curl.age >= curl.life) {
        curl.active = false;
        return;
      }

      const p = curl.age / curl.life;
      const fade = Math.sin(p * Math.PI) * st.windScale * 0.42;
      if (fade <= 0.015) return;

      const driftX = curl.x - p * 12;
      const driftY = curl.y + p * 2.4 * curl.dir;

      ctx.save();
      ctx.strokeStyle = `rgba(${pal.mid[0]},${pal.mid[1]},${pal.mid[2]},${fade.toFixed(3)})`;
      ctx.lineWidth = 0.85 * (1 - p * 0.35);
      ctx.lineCap = "round";
      ctx.beginPath();
      const turns = 1.15;
      const stepsCount = 16;
      for (let i = 0; i <= stepsCount; i += 1) {
        const u = i / stepsCount;
        const ang = u * Math.PI * 2 * turns * curl.dir + p * 1.4;
        const rad = (1.6 + u * 3.5) * curl.scale * (0.75 + p * 0.35);
        const px = driftX + Math.cos(ang) * rad;
        const py = driftY + Math.sin(ang) * rad * 0.65;
        if (i === 0) ctx.moveTo(px, py);
        else ctx.lineTo(px, py);
      }
      ctx.stroke();
      ctx.restore();
    };

    const drawWind = (dt: number) => {
      bCtx.clearRect(0, 0, W, H);
      fCtx.clearRect(0, 0, W, H);
      if (st.reduced || st.windScale <= 0.01) return;

      st.theme = latestRef.current.theme;
      const pal = PALS[st.theme];
      const boost = 0.62 + st.windStrength * 1.25;

      for (let i = 0; i < ribbons.length; i += 1) {
        const r = ribbons[i];
        r.x -= r.speed * boost * dt;
        if (r.x < -r.len - 6) {
          r.x = W + 6 + Math.random() * 18;
          r.y = 10 + (i % 3) * 9 + (Math.random() - 0.5) * 4;
        }
        const edgeIn = Math.max(0, Math.min(1, (W + 4 - r.x) / 14));
        const edgeOut = Math.max(0, Math.min(1, (r.x + r.len) / 14));
        const op =
          r.alpha *
          edgeIn *
          edgeOut *
          st.windScale *
          Math.min(1, 0.32 + st.windStrength * 0.9);
        if (op <= 0.02) continue;

        drawSilkRibbon(r.layer === 0 ? bCtx : fCtx, r, pal, op);
      }

      drawWakeCurl(fCtx, pal, dt);

      fCtx.save();
      const cx = TREE_CX + (st.theta1 + st.theta2) * 0.2;
      for (let j = 0; j < motes.length; j += 1) {
        const m = motes[j];
        const speedX = m.vx * boost;
        const dx = (m.x - cx) / 14;
        const liftVy = -Math.exp(-dx * dx) * 9 * (m.x > cx ? 1 : -0.45);
        const waveVy = Math.sin(st.t * 3.1 + m.ph) * 4.5 + m.vy * 0.3 + liftVy;

        m.x -= speedX * dt;
        m.y += waveVy * dt;

        if (m.x < -6 || m.y < 2 || m.y > H - 4) {
          m.x = W + 2 + Math.random() * 10;
          m.y = 9 + Math.random() * 26;
        }

        const mf =
          Math.max(0, Math.min(1, m.x / 10)) *
          Math.max(0, Math.min(1, (W - m.x) / 10));
        const mop =
          mf * st.windScale * (0.34 + 0.5 * Math.min(1, st.windStrength));
        if (mop <= 0.02) continue;

        const angle = Math.atan2(waveVy, -speedX);
        const stretch = m.len * (0.7 + Math.min(0.9, st.windStrength * 0.65));

        fCtx.save();
        fCtx.translate(m.x, m.y);
        fCtx.rotate(angle);
        fCtx.globalAlpha = mop;
        fCtx.fillStyle = m.alt ? pal.moteAlt : pal.mote;
        fCtx.beginPath();
        fCtx.ellipse(0, 0, stretch * 0.55, m.r * 0.68, 0, 0, Math.PI * 2);
        fCtx.fill();
        fCtx.restore();
      }
      fCtx.restore();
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

        const lerpRate = targetP > st.overall ? 3.2 : 1.0;
        st.overall += (targetP - st.overall) * Math.min(1, dt * lerpRate);

        if (ts - st.lastDomTick > 60) {
          st.lastDomTick = ts;
          syncDomBars();
        }
      } else {
        st.overall += (1 - st.overall) * Math.min(1, dt * (st.reduced ? 18 : 8));
        if (st.overall > 0.999) st.overall = 1;
        st.windScale = Math.max(0, st.windScale - dt * 1.15);

        if (ts - st.lastDomTick > 50 || st.windScale <= 0) {
          st.lastDomTick = ts;
          syncDomBars();
        }
      }

      stepPhysics(dt);
      applyTreeTransform();
      drawWind(dt);

      const settled =
        st.phase === "done" &&
        st.windScale <= 0 &&
        !curl.active &&
        (st.reduced ||
          (Math.abs(st.theta1) < 0.03 &&
            Math.abs(st.omega1) < 0.1 &&
            Math.abs(st.theta2) < 0.04 &&
            Math.abs(st.omega2) < 0.12));

      if (settled) {
        st.overall = 1;
        st.theta1 = 0;
        st.omega1 = 0;
        st.theta2 = 0;
        st.omega2 = 0;
        st.flutter = 0;
        syncDomBars();
        applyTreeTransform();
        bCtx.clearRect(0, 0, W, H);
        fCtx.clearRect(0, 0, W, H);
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
      if (inlineRef.current) inlineRef.current.dataset.phase = "done";
      syncDomBars();
      startLoop();
    };

    const restart = () => {
      st.phase = "thinking";
      st.elapsed = 0;
      st.overall = clamp01(latestRef.current.progress ?? 0.02);
      st.t = 0;
      st.theta1 = 0;
      st.omega1 = 0;
      st.theta2 = 0;
      st.omega2 = 0;
      st.flutter = 0;
      st.windScale = 1;
      st.windStrength = 0;
      st.gustTimer = 0.25;
      st.gustEnergy = 0.45;
      curl.active = false;
      lastMaskPct = "";
      lastMicroScale = "";
      lastRailScale = "";
      lastTimeText = "";
      if (inlineRef.current) inlineRef.current.dataset.phase = "thinking";
      syncDomBars();
      applyTreeTransform();
      startLoop();
    };

    ctrlRef.current = {
      triggerDone,
      restart,
      syncOnce: () => {
        syncDomBars();
        applyTreeTransform();
      },
    };

    const onVisibilityChange = () => {
      if (document.hidden) {
        stopLoop();
      } else if (
        st.phase === "thinking" ||
        st.windScale > 0 ||
        Math.abs(st.theta2) >= 0.04
      ) {
        startLoop();
      }
    };

    const onReducedChange = (event: MediaQueryListEvent) => {
      st.reduced = event.matches;
      applyTreeTransform();
    };

    document.addEventListener("visibilitychange", onVisibilityChange);
    window.addEventListener("resize", setupCanvases);
    if (mediaReduced?.addEventListener) {
      mediaReduced.addEventListener("change", onReducedChange);
    }

    setupCanvases();
    syncDomBars();
    applyTreeTransform();

    if (!startSettled) {
      startLoop();
    }

    return () => {
      stopLoop();
      ctrlRef.current = null;
      document.removeEventListener("visibilitychange", onVisibilityChange);
      window.removeEventListener("resize", setupCanvases);
      if (mediaReduced?.removeEventListener) {
        mediaReduced.removeEventListener("change", onReducedChange);
      }
    };
  }, []);

  // Trigger natural wind decay & stillness settle on transition to done.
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
      ctrlRef.current?.syncOnce();
    }
  }, [elapsedSec, isDone, progress, resolvedTheme]);

  // Single time display — completed label reads strictly تم رسم المسار.
  const displayLabel = isDone ? DONE_LABEL : activeLabel;

  return (
    <div
      ref={inlineRef}
      dir="rtl"
      data-theme={resolvedTheme}
      data-open={open ? "true" : "false"}
      data-phase={isDone ? "done" : "thinking"}
      className={className ? `${styles.wiInline} ${className}` : styles.wiInline}
    >
      <button
        type="button"
        className={styles.wiTrigger}
        aria-expanded={open}
        aria-controls={drawerId}
        onClick={() => setOpen((prev) => !prev)}
      >
        <span className={styles.wiEmblem} aria-hidden="true">
          <span ref={auraRef} className={styles.wiAura} />
          <span className={styles.wiGround} />
          <canvas
            ref={bCanvasRef}
            className={`${styles.wiWindCanvas} ${styles.wiWindBack}`}
            width={136}
            height={96}
          />

          <span className={styles.wiTreeRig}>
            <span ref={segBaseRef} className={styles.wiSegBase}>
              <span className={styles.wiMaskBase}>
                <img
                  className={styles.wiTreeDim}
                  src={TREE_SRC}
                  alt=""
                  width={30}
                  height={36}
                  decoding="async"
                />
                <img
                  ref={litBaseRef}
                  className={styles.wiTreeLit}
                  src={TREE_SRC}
                  alt=""
                  width={30}
                  height={36}
                  decoding="async"
                />
              </span>
              <span ref={segCrownRef} className={styles.wiSegCrown}>
                <span className={styles.wiMaskCrown}>
                  <img
                    className={styles.wiTreeDim}
                    src={TREE_SRC}
                    alt=""
                    width={30}
                    height={36}
                    decoding="async"
                  />
                  <img
                    ref={litCrownRef}
                    className={styles.wiTreeLit}
                    src={TREE_SRC}
                    alt=""
                    width={30}
                    height={36}
                    decoding="async"
                  />
                </span>
              </span>
            </span>
          </span>

          <canvas
            ref={fCanvasRef}
            className={`${styles.wiWindCanvas} ${styles.wiWindFront}`}
            width={136}
            height={96}
          />
        </span>

        <span className={styles.wiLabelWrap}>
          <span className={styles.wiLabel}>{displayLabel}</span>
          <span className={styles.wiMicrobar} aria-hidden="true">
            <span ref={microFillRef} className={styles.wiMicrobarFill} />
          </span>
        </span>
        <span className={styles.wiMeta}>
          <span ref={timeRef} className={styles.wiTime}>
            {elapsedSec !== undefined ? fmtSec(elapsedSec) : isDone ? "" : "0.0ث"}
          </span>
          <svg
            className={styles.wiChev}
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

      <div className={styles.wiDrawer} id={drawerId}>
        <div className={styles.wiDrawerInner}>
          <div className={styles.wiStepsWrap}>
            <div className={styles.wiRail} aria-hidden="true">
              <div ref={railFillRef} className={styles.wiRailFill} />
            </div>
            <ol className={styles.wiSteps}>
              {steps.map((step) => {
                const durText =
                  step.durationSec !== undefined && step.durationSec > 0
                    ? fmtSec(step.durationSec)
                    : "—";
                return (
                  <li
                    key={step.id}
                    className={styles.wiStep}
                    data-state={step.state}
                  >
                    <span className={styles.wiMark} aria-hidden="true" />
                    <span className={styles.wiStepTitle}>{step.title}</span>
                    <span className={styles.wiStepDur}>{durText}</span>
                  </li>
                );
              })}
            </ol>
          </div>
        </div>
      </div>
    </div>
  );
});

function stepTitleFromAgentStep(step: AgentStep): string {
  const formatted = formatStepLabel(step).replace(/…$/, "").trim();
  return formatted || step.label;
}

function estimateWhatIfProgress(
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
 * to the decoupled `WhatIfThinkingIndicator` strictly for `what_if`.
 */
export const WhatIfThinkingTracker = memo(function WhatIfThinkingTracker({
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
            step.status === "done" || step.status === "error" ? now : undefined,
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

  const mappedSteps = useMemo<WhatIfThinkingStep[]>(() => {
    if (steps.length === 0) {
      return running
        ? [
            {
              id: "initial-branch",
              title: "فتح نقطة التفرّع الأساسية",
              state: "active",
            },
          ]
        : [];
    }

    return steps.map((step) => {
      const state: WhatIfThinkingStepState = !running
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
      : "يفتح خطاً زمنياً بديلاً…"
    : DONE_LABEL;

  const progress = useMemo(
    () => estimateWhatIfProgress(steps, running),
    [steps, running],
  );

  return (
    <WhatIfThinkingIndicator
      steps={mappedSteps}
      activeLabel={activeLabel}
      progress={progress}
      elapsedSec={!running ? finalElapsedSec : undefined}
      isDone={!running}
      defaultOpen={false}
    />
  );
});
