"use client";

import { memo, useEffect, useId, useMemo, useRef, useState } from "react";
import type { AgentStep } from "@/lib/ai/agent/types";
import { formatStepLabel } from "@/components/agent/agent-labels";
import { useAppSettings } from "@/lib/settings";
import styles from "./free-thinking-indicator.module.css";

export type FreeThinkingTheme = "night" | "day";
export type FreeThinkingStepState = "pending" | "active" | "done";

export interface FreeThinkingStep {
  id: string;
  title: string;
  detail: string;
  durationSec?: number;
  state: FreeThinkingStepState;
}

export interface FreeThinkingIndicatorProps {
  steps: FreeThinkingStep[];
  activeLabel: string;
  progress?: number;
  elapsedSec?: number;
  isDone: boolean;
  theme?: FreeThinkingTheme;
  defaultOpen?: boolean;
  className?: string;
}

interface Palette {
  spec: string;
  hi: string;
  gold: string;
  mid: string;
  deep: string;
  shade: string;
  ringB: string;
  tick: string;
  auraIn: string;
  auraMid: string;
  orbitBack: string;
  orbitFront: string;
  pearlCore: string;
  pearlGlow: string;
  sealBg: string;
  sealRing: string;
  sealFg: string;
  flash: string;
  bezelHi: string;
  bezelLo: string;
}

interface OrbitDef {
  rx: number;
  ry: number;
  tilt: number;
  speed: number;
  phase: number;
  size: number;
}

interface TwinkleDef {
  a: number;
  r: number;
  ph: number;
  sp: number;
}

interface BurstParticle {
  a: number;
  d: number;
  sp: number;
  sz: number;
  isDiamond: boolean;
  life: number;
  decay: number;
}

interface GradientCache {
  prog: CanvasGradient;
  rosette: CanvasGradient;
  flash: CanvasGradient;
}

const PALETTES: Record<FreeThinkingTheme, Palette> = {
  night: {
    spec: "#FFFDF5",
    hi: "#FCE3A0",
    gold: "#DFB059",
    mid: "#B17F30",
    deep: "#5C3C10",
    shade: "#7E5418",
    ringB: "rgba(223, 176, 89, 0.22)",
    tick: "rgba(252, 227, 160, 0.56)",
    auraIn: "rgba(250, 214, 128, 0.42)",
    auraMid: "rgba(223, 176, 89, 0.13)",
    orbitBack: "rgba(223, 176, 89, 0.25)",
    orbitFront: "rgba(252, 227, 160, 0.80)",
    pearlCore: "#FFFFFF",
    pearlGlow: "rgba(252, 227, 160, 0.82)",
    sealBg: "#DFAF58",
    sealRing: "#FFF5D6",
    sealFg: "#0E131D",
    flash: "rgba(255, 249, 224, 0.90)",
    bezelHi: "rgba(255, 246, 214, 0.92)",
    bezelLo: "rgba(46, 30, 6, 0.65)",
  },
  day: {
    spec: "#FFF9E8",
    hi: "#F0CA70",
    gold: "#C1892E",
    mid: "#926016",
    deep: "#503209",
    shade: "#6E4510",
    ringB: "rgba(182, 124, 34, 0.25)",
    tick: "rgba(84, 52, 10, 0.54)",
    auraIn: "rgba(228, 178, 76, 0.38)",
    auraMid: "rgba(194, 138, 48, 0.12)",
    orbitBack: "rgba(130, 84, 20, 0.25)",
    orbitFront: "rgba(194, 138, 48, 0.74)",
    pearlCore: "#FFFDF5",
    pearlGlow: "rgba(220, 162, 54, 0.65)",
    sealBg: "#96651C",
    sealRing: "#F5DA92",
    sealFg: "#FFFBF0",
    flash: "rgba(255, 248, 220, 0.85)",
    bezelHi: "rgba(255, 251, 240, 0.95)",
    bezelLo: "rgba(83, 52, 11, 0.42)",
  },
};

const ORBITS: readonly OrbitDef[] = [
  { rx: 0.9, ry: 0.34, tilt: -0.42, speed: 1.65, phase: 0.15, size: 1.04 },
  { rx: 0.84, ry: 0.31, tilt: 0.6, speed: -1.32, phase: 2.35, size: 0.88 },
  { rx: 0.71, ry: 0.24, tilt: -1.24, speed: 2.05, phase: 4.18, size: 0.74 },
];

const TWINKLES: readonly TwinkleDef[] = Array.from({ length: 4 }, (_, j) => ({
  a: (j / 4) * Math.PI * 2 + 0.35,
  r: 0.74 + (j % 2) * 0.18,
  ph: j * 1.45,
  sp: 1.9 + (j % 3) * 0.5,
}));

const SIZE = 36;
const R = SIZE * 0.44;
const TWO_PI = Math.PI * 2;
const FALLBACK_TOTAL_DUR = 10.8;

function fmtSec(v: number): string {
  return `${Math.max(0, v).toFixed(1)}ث`;
}

function clamp01(v: number): number {
  if (!Number.isFinite(v)) return 0;
  return v < 0 ? 0 : v > 1 ? 1 : v;
}

function detectDocumentTheme(fallbackTheme: string): FreeThinkingTheme {
  if (typeof document !== "undefined") {
    const attr = document.documentElement.getAttribute("data-theme");
    if (attr) return attr === "dark" ? "night" : "day";
  }
  return fallbackTheme === "dark" ? "night" : "day";
}

function buildGradientCache(
  ctx: CanvasRenderingContext2D,
  theme: FreeThinkingTheme,
): GradientCache {
  const pal = PALETTES[theme];
  const prog = ctx.createLinearGradient(-R, -R, R, R);
  prog.addColorStop(0, pal.mid);
  prog.addColorStop(0.55, pal.gold);
  prog.addColorStop(1, pal.spec);

  const rosette = ctx.createRadialGradient(0, 0, R * 0.08, 0, 0, R * 0.48);
  rosette.addColorStop(0, pal.mid);
  rosette.addColorStop(1, pal.deep);

  const flash = ctx.createRadialGradient(0, 0, 0, 0, 0, R * 0.95);
  flash.addColorStop(0, pal.flash);
  flash.addColorStop(1, "rgba(255, 249, 224, 0)");

  return { prog, rosette, flash };
}

function magnetAngle(raw: number, s: number, home = 0): number {
  if (s <= 0) return raw;
  const target = home + Math.round((raw - home) / TWO_PI) * TWO_PI;
  return raw + (target - raw) * s;
}

function drawTwinkle(
  ctx: CanvasRenderingContext2D,
  x: number,
  y: number,
  r: number,
  alpha: number,
  color: string,
): void {
  ctx.save();
  ctx.translate(x, y);
  ctx.globalAlpha = alpha;
  ctx.fillStyle = color;
  ctx.beginPath();
  ctx.moveTo(0, -r);
  ctx.quadraticCurveTo(0, 0, r, 0);
  ctx.quadraticCurveTo(0, 0, 0, r);
  ctx.quadraticCurveTo(0, 0, -r, 0);
  ctx.quadraticCurveTo(0, 0, 0, -r);
  ctx.closePath();
  ctx.fill();
  ctx.restore();
}

export const FreeThinkingIndicator = memo(function FreeThinkingIndicator({
  steps,
  activeLabel,
  progress,
  elapsedSec,
  isDone,
  theme: themeProp,
  defaultOpen,
  className,
}: FreeThinkingIndicatorProps) {
  const { settings } = useAppSettings();
  const drawerId = useId();

  const [docTheme, setDocTheme] = useState<FreeThinkingTheme>(() =>
    detectDocumentTheme(settings.theme),
  );

  useEffect(() => {
    if (themeProp) return;
    setDocTheme(detectDocumentTheme(settings.theme));
    if (typeof document === "undefined" || typeof MutationObserver === "undefined") {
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

  const resolvedTheme: FreeThinkingTheme = themeProp ?? docTheme;

  const [open, setOpen] = useState<boolean>(() =>
    defaultOpen !== undefined ? defaultOpen : !isDone,
  );

  const inlineRef = useRef<HTMLDivElement | null>(null);
  const canvasRef = useRef<HTMLCanvasElement | null>(null);
  const labelRef = useRef<HTMLSpanElement | null>(null);
  const timeRef = useRef<HTMLSpanElement | null>(null);
  const microFillRef = useRef<HTMLSpanElement | null>(null);
  const railFillRef = useRef<HTMLDivElement | null>(null);

  // Latest props mirror so the rAF loop NEVER tears down or restarts on re-renders.
  const latestRef = useRef({
    steps,
    activeLabel,
    progress,
    elapsedSec,
    isDone,
    theme: resolvedTheme,
  });
  latestRef.current = {
    steps,
    activeLabel,
    progress,
    elapsedSec,
    isDone,
    theme: resolvedTheme,
  };

  // Control bridge exposed from the decoupled Canvas effect.
  const ctrlRef = useRef<{
    triggerDone: () => void;
    restart: () => void;
    renderOnce: () => void;
  } | null>(null);

  const prevDoneRef = useRef<boolean>(isDone);
  const shownLabelRef = useRef<string>(activeLabel);
  const swapTimersRef = useRef<number[]>([]);

  // Initial label only (subsequent swaps run smoothly via CSS animation refs).
  const initialLabelRef = useRef<string>(activeLabel);

  useEffect(() => {
    const timers = swapTimersRef.current;
    return () => {
      for (const id of timers) window.clearTimeout(id);
      timers.length = 0;
    };
  }, []);

  // Smooth label cross-fade without resetting Canvas loop.
  useEffect(() => {
    const el = labelRef.current;
    if (!el || shownLabelRef.current === activeLabel) return;
    shownLabelRef.current = activeLabel;

    const reduced =
      typeof window !== "undefined" &&
      typeof window.matchMedia === "function" &&
      window.matchMedia("(prefers-reduced-motion: reduce)").matches;

    for (const id of swapTimersRef.current) window.clearTimeout(id);
    swapTimersRef.current.length = 0;

    if (reduced || isDone) {
      el.classList.remove(styles.isSwapping, styles.isEntering);
      el.textContent = activeLabel;
      return;
    }

    el.classList.add(styles.isSwapping);
    const t1 = window.setTimeout(() => {
      if (!labelRef.current) return;
      labelRef.current.textContent = activeLabel;
      labelRef.current.classList.remove(styles.isSwapping);
      labelRef.current.classList.add(styles.isEntering);
      const t2 = window.setTimeout(() => {
        labelRef.current?.classList.remove(styles.isEntering);
      }, 340);
      swapTimersRef.current.push(t2);
    }, 125);
    swapTimersRef.current.push(t1);
  }, [activeLabel, isDone]);

  // Single decoupled rAF engine (mounts once, stops at 0% CPU once settled).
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
      displayProgress: startSettled ? 1 : clamp01(initial.progress ?? 0.04),
      settleP: startSettled ? 1 : 0,
      flashP: 0,
      rippleAge: startSettled ? 99 : 99,
      sealP: startSettled ? 1 : 0,
      tAstro: 0,
      lastTs: 0,
      lastDomTick: 0,
      stepLocal: 0,
      lastActiveId: "",
      running: false,
      rafId: 0,
      particles: [] as BurstParticle[],
    };

    const cache: Record<FreeThinkingTheme, GradientCache> = {
      night: buildGradientCache(ctx, "night"),
      day: buildGradientCache(ctx, "day"),
    };

    let lastTimeText = "";
    let lastMicroScale = "";
    let lastRailScale = "";

    const proj = { x: 0, y: 0, z: 0 };
    const projectOrbit = (
      rx: number,
      ry: number,
      ct: number,
      sn: number,
      angle: number,
    ) => {
      const lx = Math.cos(angle) * R * rx;
      const ly = Math.sin(angle) * R * ry;
      proj.x = lx * ct - ly * sn;
      proj.y = lx * sn + ly * ct;
      proj.z = Math.sin(angle);
      return proj;
    };

    const setupCanvas = () => {
      const dpr = Math.min(2, window.devicePixelRatio || 1);
      const px = Math.round(SIZE * dpr);
      if (canvas.width !== px || canvas.height !== px) {
        canvas.width = px;
        canvas.height = px;
      }
      ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
      cache.night = buildGradientCache(ctx, "night");
      cache.day = buildGradientCache(ctx, "day");
    };

    const spawnBurst = () => {
      st.particles.length = 0;
      for (let i = 0; i < 30; i += 1) {
        const a = (i / 30) * TWO_PI + (Math.random() - 0.5) * 0.12;
        st.particles.push({
          a,
          d: 0.12 + Math.random() * 0.08,
          sp: 0.62 + Math.random() * 1.15,
          sz: 0.85 + Math.random() * 1.35,
          isDiamond: i % 3 === 0,
          life: 1,
          decay: 0.9 + Math.random() * 0.45,
        });
      }
    };

    const computeTempoFactor = (): number => {
      if (st.reduced) return 1;
      const lp = Math.min(1, st.stepLocal / 2.7);
      const ease = lp < 0.5 ? 2 * lp * lp : 1 - Math.pow(-2 * lp + 2, 2) / 2;
      const overall = clamp01(st.displayProgress);
      return (0.62 + 0.78 * ease) * (0.86 + 0.3 * overall);
    };

    const syncDomBars = () => {
      // Once done, the elapsed seconds live in the settled label
      // (`اكتمل التفكير · 23.9ث`), so the chevron badge stays empty.
      const timeVal = latestRef.current.isDone
        ? undefined
        : latestRef.current.elapsedSec !== undefined
          ? latestRef.current.elapsedSec
          : st.elapsed;
      const timeTxt = timeVal !== undefined ? fmtSec(timeVal) : "";
      if (timeTxt !== lastTimeText && timeRef.current) {
        lastTimeText = timeTxt;
        timeRef.current.textContent = timeTxt;
      }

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
    };

    const drawOrbitHalf = (
      rx: number,
      ry: number,
      ct: number,
      sn: number,
      isFront: boolean,
      color: string,
      lineW: number,
      alpha: number,
    ) => {
      ctx.save();
      ctx.strokeStyle = color;
      ctx.lineWidth = lineW;
      ctx.globalAlpha = alpha;
      ctx.lineCap = "round";
      ctx.beginPath();
      const sA = isFront ? 0 : Math.PI;
      for (let i = 0; i <= 18; i += 1) {
        const p = projectOrbit(rx, ry, ct, sn, sA + (i / 18) * Math.PI);
        if (i === 0) ctx.moveTo(p.x, p.y);
        else ctx.lineTo(p.x, p.y);
      }
      ctx.stroke();
      ctx.restore();
    };

    const drawComet = (
      o: OrbitDef,
      ct: number,
      sn: number,
      angle: number,
      pal: Palette,
      live: number,
    ) => {
      const head = projectOrbit(o.rx, o.ry, ct, sn, angle);
      const hx = head.x;
      const hy = head.y;
      const hz = head.z;
      const depth = 0.5 + 0.25 * (hz + 1);
      const dir = o.speed >= 0 ? -1 : 1;
      const segs = 10;
      const span = 1.0;

      ctx.save();
      ctx.lineCap = "round";
      for (let i = 0; i < segs; i += 1) {
        const f0 = i / segs;
        const p0 = projectOrbit(o.rx, o.ry, ct, sn, angle + dir * span * f0);
        const x0 = p0.x;
        const y0 = p0.y;
        const p1 = projectOrbit(
          o.rx,
          o.ry,
          ct,
          sn,
          angle + dir * span * ((i + 1) / segs),
        );
        ctx.strokeStyle = f0 < 0.22 ? pal.spec : pal.hi;
        ctx.globalAlpha = Math.pow(1 - f0, 1.5) * (0.34 + 0.62 * depth) * live;
        ctx.lineWidth =
          1.85 * o.size * (0.66 + 0.4 * depth) * (1 - f0 * 0.75);
        ctx.beginPath();
        ctx.moveTo(x0, y0);
        ctx.lineTo(p1.x, p1.y);
        ctx.stroke();
      }

      // Pure radial-gradient halo (replaces expensive shadowBlur)
      const pr = 4.6 * o.size * (0.68 + 0.42 * depth);
      const pg = ctx.createRadialGradient(hx, hy, 0, hx, hy, pr);
      pg.addColorStop(0, pal.spec);
      pg.addColorStop(0.32, pal.pearlGlow);
      pg.addColorStop(1, "rgba(255, 224, 150, 0)");
      ctx.globalAlpha = (0.5 + 0.5 * depth) * live;
      ctx.fillStyle = pg;
      ctx.beginPath();
      ctx.arc(hx, hy, pr, 0, TWO_PI);
      ctx.fill();

      ctx.fillStyle = pal.pearlCore;
      ctx.beginPath();
      ctx.arc(hx, hy, 1.4 * o.size * (0.7 + 0.3 * depth), 0, TWO_PI);
      ctx.fill();
      ctx.restore();
    };

    const drawLayeredStar = (
      t: number,
      pal: Palette,
      c: GradientCache,
      live: number,
      s: number,
    ) => {
      // Back counter-rotating 8-point rosette
      ctx.save();
      ctx.rotate(
        st.reduced ? Math.PI / 8 : magnetAngle(-t * 0.24 * live, s) + Math.PI / 8,
      );
      ctx.beginPath();
      for (let k = 0; k < 16; k += 1) {
        const ak = (k / 16) * TWO_PI;
        const rk = k % 2 === 0 ? R * 0.48 : R * 0.27;
        if (k === 0) ctx.moveTo(Math.cos(ak) * rk, Math.sin(ak) * rk);
        else ctx.lineTo(Math.cos(ak) * rk, Math.sin(ak) * rk);
      }
      ctx.closePath();
      ctx.fillStyle = c.rosette;
      ctx.globalAlpha = 0.72;
      ctx.fill();
      ctx.strokeStyle = pal.hi;
      ctx.globalAlpha = 0.35;
      ctx.lineWidth = 0.65;
      ctx.stroke();
      ctx.restore();

      // Main sculpted beveled 8-point Khatam star
      ctx.save();
      ctx.rotate(st.reduced ? 0 : magnetAngle(t * 0.52 * live, s));
      const innerR = R * 0.2;
      const hs = Math.PI / 8;
      for (let i = 0; i < 8; i += 1) {
        const aMid = (i / 8) * TWO_PI - Math.PI / 2;
        const isCard = i % 2 === 0;
        const tipR = R * (isCard ? 0.59 : 0.41);
        const tx = Math.cos(aMid) * tipR;
        const ty = Math.sin(aMid) * tipR;
        const lx = Math.cos(aMid - hs) * innerR;
        const ly = Math.sin(aMid - hs) * innerR;
        const rx = Math.cos(aMid + hs) * innerR;
        const ry = Math.sin(aMid + hs) * innerR;

        ctx.beginPath();
        ctx.moveTo(0, 0);
        ctx.lineTo(tx, ty);
        ctx.lineTo(lx, ly);
        ctx.closePath();
        ctx.fillStyle = isCard ? pal.hi : pal.gold;
        ctx.fill();

        ctx.beginPath();
        ctx.moveTo(0, 0);
        ctx.lineTo(tx, ty);
        ctx.lineTo(rx, ry);
        ctx.closePath();
        ctx.fillStyle = isCard ? pal.mid : pal.shade;
        ctx.fill();
      }

      const pulse = st.reduced ? 1 : 1 + Math.sin(t * 3.1) * 0.15 * live;
      const coreR = R * 0.14 * pulse;
      const cg = ctx.createRadialGradient(
        -coreR * 0.28,
        -coreR * 0.28,
        0,
        0,
        0,
        coreR * 1.9,
      );
      cg.addColorStop(0, pal.spec);
      cg.addColorStop(0.45, pal.hi);
      cg.addColorStop(0.75, pal.gold);
      cg.addColorStop(1, "rgba(255, 228, 160, 0)");
      ctx.fillStyle = cg;
      ctx.beginPath();
      ctx.arc(0, 0, coreR * 1.9, 0, TWO_PI);
      ctx.fill();

      ctx.fillStyle = pal.spec;
      ctx.beginPath();
      ctx.arc(0, 0, coreR * 0.62, 0, TWO_PI);
      ctx.fill();
      ctx.restore();
    };

    const render = () => {
      st.theme = latestRef.current.theme;
      const pal = PALETTES[st.theme];
      const c = cache[st.theme];
      const t = st.tAstro;
      const s = st.phase === "done" ? 1 - Math.pow(1 - st.settleP, 3) : 0;
      const calm = 1 - s;
      const live = 1 - st.settleP;
      const overall = clamp01(st.displayProgress);
      const breath = st.reduced
        ? 1
        : 1 + Math.sin(t * 2.4) * 0.048 * live * calm;

      ctx.clearRect(0, 0, SIZE, SIZE);
      ctx.save();
      ctx.translate(SIZE / 2, SIZE / 2);

      // Breathing warm aura
      const auraR =
        R *
        (1.16 +
          (st.reduced ? 0 : Math.sin(t * 2.4) * 0.06 * live * calm));
      const aura = ctx.createRadialGradient(0, 0, R * 0.04, 0, 0, auraR);
      aura.addColorStop(0, pal.auraIn);
      aura.addColorStop(0.46, pal.auraMid);
      aura.addColorStop(1, "rgba(223, 176, 89, 0)");
      ctx.fillStyle = aura;
      ctx.beginPath();
      ctx.arc(0, 0, auraR, 0, TWO_PI);
      ctx.fill();

      // Directional brushed-gold bezel highlight / shadow
      ctx.save();
      ctx.globalAlpha = 0.95;
      ctx.strokeStyle = pal.bezelHi;
      ctx.lineWidth = 1.1;
      ctx.beginPath();
      ctx.arc(
        0,
        0,
        R * 0.985,
        -Math.PI * 0.78 - 0.85,
        -Math.PI * 0.78 + 0.85,
      );
      ctx.stroke();
      ctx.globalAlpha = 0.8;
      ctx.strokeStyle = pal.bezelLo;
      ctx.beginPath();
      ctx.arc(
        0,
        0,
        R * 0.985,
        -Math.PI * 0.78 + Math.PI - 0.85,
        -Math.PI * 0.78 + Math.PI + 0.85,
      );
      ctx.stroke();
      ctx.restore();

      // Rotating graduated brass ring
      ctx.save();
      ctx.rotate(st.reduced ? 0 : magnetAngle(-t * 0.22, s));
      ctx.strokeStyle = pal.ringB;
      ctx.lineWidth = 0.95;
      ctx.beginPath();
      ctx.arc(0, 0, R * 0.97, 0, TWO_PI);
      ctx.stroke();

      ctx.strokeStyle = pal.tick;
      for (let k = 0; k < 16; k += 1) {
        const ta = (k / 16) * TWO_PI;
        const major = k % 4 === 0;
        ctx.globalAlpha = major ? 0.9 : 0.25;
        ctx.lineWidth = major ? 1.1 : 0.65;
        const r0 = R * (major ? 0.85 : 0.92);
        ctx.beginPath();
        ctx.moveTo(Math.cos(ta) * r0, Math.sin(ta) * r0);
        ctx.lineTo(Math.cos(ta) * R * 0.97, Math.sin(ta) * R * 0.97);
        ctx.stroke();
      }
      ctx.restore();

      // Sweeping specular gleam around rim
      if (!st.reduced && live > 0.04) {
        const ga = magnetAngle(t * 1.15, s);
        ctx.save();
        ctx.strokeStyle = pal.spec;
        ctx.globalAlpha = 0.62 * live;
        ctx.lineWidth = 1.3;
        ctx.lineCap = "round";
        ctx.beginPath();
        ctx.arc(0, 0, R * 0.97, ga - 0.34, ga + 0.34);
        ctx.stroke();
        ctx.restore();
      }

      // Progress arc + leading spark jewel
      ctx.save();
      ctx.strokeStyle = pal.ringB;
      ctx.lineWidth = 1.35;
      ctx.beginPath();
      ctx.arc(0, 0, R * 0.81, 0, TWO_PI);
      ctx.stroke();

      const pAng = Math.max(0.03, overall) * TWO_PI;
      ctx.strokeStyle = c.prog;
      ctx.lineWidth = 1.75;
      ctx.lineCap = "round";
      ctx.beginPath();
      ctx.arc(0, 0, R * 0.81, -Math.PI / 2, -Math.PI / 2 + pAng);
      ctx.stroke();

      if (live > 0.05 && overall > 0.01 && overall < 0.998) {
        const ea = -Math.PI / 2 + pAng;
        drawTwinkle(
          ctx,
          Math.cos(ea) * R * 0.81,
          Math.sin(ea) * R * 0.81,
          3.2,
          0.98 * live,
          pal.spec,
        );
      }
      ctx.restore();

      // Precompute tilted orbit cosines/sines once per frame
      const cts = [0, 0, 0];
      const sns = [0, 0, 0];
      for (let oi = 0; oi < ORBITS.length; oi += 1) {
        const o0 = ORBITS[oi];
        const td = st.reduced
          ? o0.tilt
          : o0.tilt + Math.sin(t * 0.62 + oi * 1.8) * 0.14 * live * calm;
        cts[oi] = Math.cos(td);
        sns[oi] = Math.sin(td);
        drawOrbitHalf(
          o0.rx,
          o0.ry,
          cts[oi],
          sns[oi],
          false,
          pal.orbitBack,
          0.7,
          0.5 * live,
        );
        if (!st.reduced && live > 0.03) {
          const angB = magnetAngle(t * o0.speed + o0.phase, s, o0.phase);
          if (projectOrbit(o0.rx, o0.ry, cts[oi], sns[oi], angB).z < 0) {
            drawComet(o0, cts[oi], sns[oi], angB, pal, live);
          }
        }
      }

      // Layered star core
      const starScale = (1 - st.sealP * 0.58) * breath;
      if (starScale > 0.04) {
        ctx.save();
        ctx.scale(starScale, starScale);
        ctx.globalAlpha = Math.max(0, 1 - st.sealP * 1.25);
        drawLayeredStar(t, pal, c, live, s);
        ctx.restore();
      }

      // Front orbits + comets
      for (let ofi = 0; ofi < ORBITS.length; ofi += 1) {
        const o1 = ORBITS[ofi];
        drawOrbitHalf(
          o1.rx,
          o1.ry,
          cts[ofi],
          sns[ofi],
          true,
          pal.orbitFront,
          0.95,
          0.64 * live,
        );
        if (!st.reduced && live > 0.03) {
          const angF = magnetAngle(t * o1.speed + o1.phase, s, o1.phase);
          if (projectOrbit(o1.rx, o1.ry, cts[ofi], sns[ofi], angF).z >= 0) {
            drawComet(o1, cts[ofi], sns[ofi], angF, pal, live);
          }
        }
      }

      // Twinkling diamond sparkles
      if (!st.reduced && live > 0.05) {
        for (let ti = 0; ti < TWINKLES.length; ti += 1) {
          const tw = TWINKLES[ti];
          const sv = Math.max(0, Math.sin(t * tw.sp + tw.ph));
          if (sv < 0.1) continue;
          const aa = tw.a + t * 0.16 * calm;
          drawTwinkle(
            ctx,
            Math.cos(aa) * R * tw.r,
            Math.sin(aa) * R * tw.r,
            2.6 * sv,
            Math.pow(sv, 1.4) * 0.94 * live,
            pal.spec,
          );
        }
      }

      // Completion flash, triple ripples & radial sparks
      if (st.flashP > 0.01 && !st.reduced) {
        ctx.save();
        ctx.globalAlpha = st.flashP * 0.68;
        ctx.fillStyle = c.flash;
        ctx.beginPath();
        ctx.arc(0, 0, R * 0.95, 0, TWO_PI);
        ctx.fill();
        ctx.restore();
      }

      if (st.rippleAge < 1.5 && !st.reduced) {
        for (let ri = 0; ri < 3; ri += 1) {
          const age = st.rippleAge - ri * 0.14;
          if (age <= 0 || age >= 1.2) continue;
          const rp = age / 1.2;
          ctx.save();
          ctx.strokeStyle = ri === 0 ? pal.spec : pal.hi;
          ctx.globalAlpha = (1 - rp) * (0.85 - ri * 0.2);
          ctx.lineWidth = 1.5 * (1 - rp * 0.5) * (1 - ri * 0.18);
          ctx.beginPath();
          ctx.arc(0, 0, R * (0.24 + rp * 0.88), 0, TWO_PI);
          ctx.stroke();
          ctx.restore();
        }
      }

      if (st.particles.length > 0 && !st.reduced) {
        ctx.save();
        for (let pi = 0; pi < st.particles.length; pi += 1) {
          const pt = st.particles[pi];
          const px = Math.cos(pt.a) * R * pt.d;
          const py = Math.sin(pt.a) * R * pt.d;
          if (pt.isDiamond) {
            drawTwinkle(
              ctx,
              px,
              py,
              2.1 * pt.sz * Math.max(0.3, pt.life),
              Math.max(0, pt.life),
              pal.spec,
            );
          } else {
            ctx.globalAlpha = Math.max(0, pt.life);
            ctx.fillStyle = pal.hi;
            ctx.beginPath();
            ctx.arc(px, py, 0.95 * pt.sz, 0, TWO_PI);
            ctx.fill();
          }
        }
        ctx.restore();
      }

      // Seal Checkmark Medallion
      if (st.sealP > 0.01) {
        const ease = 1 - Math.pow(1 - st.sealP, 3);
        const badgeR = R * 0.45 * (0.64 + 0.36 * ease);
        ctx.save();
        ctx.globalAlpha = ease;
        ctx.fillStyle = pal.sealBg;
        ctx.beginPath();
        ctx.arc(0, 0, badgeR, 0, TWO_PI);
        ctx.fill();
        ctx.strokeStyle = pal.sealRing;
        ctx.lineWidth = 1.1;
        ctx.stroke();
        ctx.strokeStyle = pal.sealFg;
        ctx.lineWidth = 2.2;
        ctx.lineCap = "round";
        ctx.lineJoin = "round";
        const chk = Math.min(1, st.sealP * 1.38);
        ctx.beginPath();
        ctx.moveTo(-badgeR * 0.36, badgeR * 0.04);
        if (chk < 0.45) {
          const f = chk / 0.45;
          ctx.lineTo(
            -badgeR * 0.36 + badgeR * 0.26 * f,
            badgeR * 0.04 + badgeR * 0.24 * f,
          );
        } else {
          const g = (chk - 0.45) / 0.55;
          ctx.lineTo(-badgeR * 0.1, badgeR * 0.28);
          ctx.lineTo(
            -badgeR * 0.1 + badgeR * 0.5 * g,
            badgeR * 0.28 - badgeR * 0.52 * g,
          );
        }
        ctx.stroke();
        ctx.restore();
      }

      ctx.restore();
    };

    const tick = (ts: number) => {
      if (!st.lastTs) st.lastTs = ts;
      const dt = Math.min(0.028, Math.max(0, (ts - st.lastTs) / 1000));
      st.lastTs = ts;

      if (st.phase === "thinking") {
        st.elapsed += dt;
        const activeStep = latestRef.current.steps.find(
          (item) => item.state === "active",
        );
        const activeId = activeStep?.id ?? "";
        if (activeId !== st.lastActiveId) {
          st.lastActiveId = activeId;
          st.stepLocal = 0;
        } else {
          st.stepLocal += dt;
        }

        // Smoothly interpolate explicit backend progress, or fall back to gentle eased pacing.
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

        st.tAstro += dt * computeTempoFactor();

        if (ts - st.lastDomTick > 75) {
          st.lastDomTick = ts;
          syncDomBars();
        }
      } else {
        st.displayProgress +=
          (1 - st.displayProgress) * Math.min(1, dt * (st.reduced ? 18 : 8));
        if (st.displayProgress > 0.999) st.displayProgress = 1;

        st.settleP = Math.min(1, st.settleP + dt * (st.reduced ? 8 : 1.5));
        st.sealP = Math.min(1, st.sealP + dt * (st.reduced ? 8 : 2.2));
        st.flashP = Math.max(0, st.flashP - dt * 2.2);
        st.rippleAge += dt;

        for (let i = st.particles.length - 1; i >= 0; i -= 1) {
          const p = st.particles[i];
          p.d += p.sp * dt;
          p.sp *= Math.pow(0.22, dt);
          p.life -= p.decay * dt;
          if (p.life <= 0) st.particles.splice(i, 1);
        }

        if (ts - st.lastDomTick > 50 || st.settleP >= 1) {
          st.lastDomTick = ts;
          syncDomBars();
        }
      }

      render();

      const doneAll =
        st.phase === "done" &&
        st.settleP >= 1 &&
        st.sealP >= 1 &&
        st.flashP <= 0 &&
        (st.reduced || (st.rippleAge >= 1.5 && st.particles.length === 0));

      if (doneAll) {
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
      st.flashP = 1;
      if (inlineRef.current) inlineRef.current.dataset.phase = "done";
      if (!st.reduced) spawnBurst();
      syncDomBars();
      startLoop();
    };

    const restart = () => {
      st.phase = "thinking";
      st.elapsed = 0;
      st.displayProgress = clamp01(latestRef.current.progress ?? 0.04);
      st.settleP = 0;
      st.flashP = 0;
      st.rippleAge = 99;
      st.sealP = 0;
      st.tAstro = 0;
      st.stepLocal = 0;
      st.lastActiveId = "";
      st.particles.length = 0;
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
      } else if (st.phase === "thinking" || st.sealP < 1 || st.rippleAge < 1.5) {
        startLoop();
      }
    };

    const onReducedChange = (event: MediaQueryListEvent) => {
      st.reduced = event.matches;
      syncDomBars();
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

  // Trigger completion magnetic lock / burst / seal on transition to done.
  useEffect(() => {
    const wasDone = prevDoneRef.current;
    prevDoneRef.current = isDone;
    if (isDone && !wasDone) {
      ctrlRef.current?.triggerDone();
    } else if (!isDone && wasDone) {
      ctrlRef.current?.restart();
    }
  }, [isDone]);

  // Ensure elapsedSec & progress stay synced once settled.
  useEffect(() => {
    if (isDone) {
      ctrlRef.current?.renderOnce();
    }
  }, [elapsedSec, isDone, progress]);

  return (
    <div
      ref={inlineRef}
      dir="rtl"
      data-theme={resolvedTheme}
      data-open={open ? "true" : "false"}
      data-phase={isDone ? "done" : "thinking"}
      className={className ? `${styles.otInline} ${className}` : styles.otInline}
    >
      <button
        type="button"
        className={styles.otTrigger}
        aria-expanded={open}
        aria-controls={drawerId}
        onClick={() => setOpen((prev) => !prev)}
      >
        <canvas
          ref={canvasRef}
          className={styles.otCanvas}
          width={72}
          height={72}
          aria-hidden="true"
        />
        <span className={styles.otLabelWrap}>
          <span ref={labelRef} className={styles.otLabel}>
            {initialLabelRef.current}
          </span>
          <span className={styles.otMicrobar} aria-hidden="true">
            <span ref={microFillRef} className={styles.otMicrobarFill} />
          </span>
        </span>
        <span className={styles.otMeta}>
          {!isDone ? (
            <span ref={timeRef} className={styles.otTime}>
              {elapsedSec !== undefined ? fmtSec(elapsedSec) : "0.0ث"}
            </span>
          ) : null}
          <svg
            className={styles.otChev}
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

      <div className={styles.otDrawer} id={drawerId}>
        <div className={styles.otDrawerInner}>
          <div className={styles.otStepsWrap}>
            <div className={styles.otRail} aria-hidden="true">
              <div ref={railFillRef} className={styles.otRailFill} />
            </div>
            <ol className={styles.otSteps}>
              {steps.map((step) => {
                const durText =
                  step.durationSec !== undefined && step.durationSec > 0
                    ? fmtSec(step.durationSec)
                    : "";
                return (
                  <li
                    key={step.id}
                    className={styles.otStep}
                    data-state={step.state}
                  >
                    <span className={styles.otMarker} aria-hidden="true">
                      <span className={styles.otDot} />
                      <svg
                        className={styles.otCheck}
                        viewBox="0 0 16 16"
                        fill="none"
                        stroke="currentColor"
                        strokeWidth={2.4}
                        strokeLinecap="round"
                        strokeLinejoin="round"
                        aria-hidden="true"
                      >
                        <path d="M3.2 8.4 6.5 11.7 12.8 4.8" />
                      </svg>
                    </span>
                    <div className={styles.otStepBody}>
                      <span className={styles.otStepTitle}>{step.title}</span>
                      {step.detail ? (
                        <span className={styles.otStepDetail}>{step.detail}</span>
                      ) : null}
                    </div>
                    <span className={styles.otStepDur}>{durText}</span>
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

const STEP_DETAIL_FALLBACK: Record<AgentStep["kind"], string> = {
  thinking: "التقاط نبرة المشهد وتحديد السياق المطلوب.",
  tool: "قراءة بيانات القصة وربط التفاصيل ذات الصلة.",
  writing: "صياغة الرد وضبط الإيقاع والختام.",
  done: "اكتملت جميع مراحل التفكير بنجاح.",
};

function stepTitleFromAgentStep(step: AgentStep): string {
  const formatted = formatStepLabel(step).replace(/…$/, "").trim();
  return formatted || step.label;
}

function stepDetailFromAgentStep(step: AgentStep): string {
  if (step.kind === "thinking" && /checking tool results/i.test(step.label)) {
    return "مراجعة نتائج الأدوات وتوحيد المعطيات قبل الصياغة.";
  }
  return STEP_DETAIL_FALLBACK[step.kind] ?? "";
}

function estimateBackendProgress(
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
 * to the decoupled `FreeThinkingIndicator` strictly for Free mode (`free`).
 */
export const FreeModeThinkingTracker = memo(function FreeModeThinkingTracker({
  steps,
  running,
}: {
  steps: AgentStep[];
  running: boolean;
}) {
  const mountTimeRef = useRef<number>(0);
  const finishedAtRef = useRef<number | null>(null);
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

  // Record mount timestamp on first running turn.
  useEffect(() => {
    if (running && mountTimeRef.current === 0) {
      mountTimeRef.current = performance.now();
    }
  }, [running]);

  // Track exact per-step start/end timings purely from real incoming step status transitions.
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
      finishedAtRef.current = now;
      if (mountTimeRef.current > 0) {
        setFinalElapsedSec(Math.max(0.1, (now - mountTimeRef.current) / 1000));
      }
    } else if (!wasRunning && running) {
      mountTimeRef.current = now;
      finishedAtRef.current = null;
      setFinalElapsedSec(undefined);
    }
  }, [steps, running]);

  const mappedSteps = useMemo<FreeThinkingStep[]>(() => {
    if (steps.length === 0) {
      return running
        ? [
            {
              id: "initial-wait",
              title: "تحليل الطلب",
              detail: "قراءة السياق وإعداد الرد…",
              state: "active",
            },
          ]
        : [];
    }

    return steps.map((step) => {
      const state: FreeThinkingStepState = !running
        ? "done"
        : step.status === "active"
          ? "active"
          : "done";

      return {
        id: step.id,
        title: stepTitleFromAgentStep(step),
        detail: stepDetailFromAgentStep(step),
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
      : "يحلل طلبك…"
    : finalElapsedSec !== undefined
      ? `اكتمل التفكير · ${fmtSec(finalElapsedSec)}`
      : "اكتمل التفكير";

  const progress = useMemo(
    () => estimateBackendProgress(steps, running),
    [steps, running],
  );

  return (
    <FreeThinkingIndicator
      steps={mappedSteps}
      activeLabel={activeLabel}
      progress={progress}
      elapsedSec={!running ? finalElapsedSec : undefined}
      isDone={!running}
      defaultOpen={running}
    />
  );
});
