"use client";

import { memo, useCallback, useEffect, useRef, useState } from "react";
import { createPortal } from "react-dom";
import styles from "./reader-lens-entrance.module.css";

const DURATION = 8.4;
const EXIT_START = 7.15;
const MAX_DPR = 1.5;
const TAU = Math.PI * 2;

const SKY = "rgb(111,179,242)";
const PALE = "rgb(196,224,251)";
const ICE = "rgb(236,245,255)";
const OBS = "rgb(3,8,16)";

const col = (r: number, g: number, b: number, a: number) =>
  `rgba(${r},${g},${b},${a})`;

const PHASES = [
  "LENS · CALIBRATING",
  "READING · TRACKING",
  "FOCUS · LOCKED",
] as const;

const FIB_STYLE = [
  { c: SKY, w: 0.9, a: 0.18 },
  { c: SKY, w: 0.9, a: 0.28 },
  { c: PALE, w: 0.8, a: 0.34 },
  { c: ICE, w: 0.72, a: 0.46 },
] as const;

type Fiber = {
  angle: number;
  inner: number;
  outer: number;
  bow: number;
};

type Crypt = {
  a: number;
  r: number;
};

type BokehOrb = {
  x: number;
  y: number;
  vx: number;
  vy: number;
  r: number;
  a: number;
  ph: number;
  sway: number;
  tone: string;
};

type StarDust = {
  x: number;
  y: number;
  vx: number;
  vy: number;
  r: number;
  a: number;
  tw: number;
  ph: number;
  ice: boolean;
};

type RiserMote = {
  x: number;
  y: number;
  vy: number;
  r: number;
  a: number;
  ph: number;
  sway: number;
  ice: boolean;
};

type ScanSpark = {
  x: number;
  y: number;
  vx: number;
  vy: number;
  life: number;
  maxLife: number;
  r: number;
  ice: boolean;
};

type EyeSpec = {
  cx: number;
  cy: number;
  w: number;
  h: number;
  dir: -1 | 1;
  idx: number;
  haloR: number;
  halo: CanvasGradient;
  sclera: CanvasGradient;
};

type ReadingRow = {
  y: number;
  dashes: [number, number][];
  len: number;
  rx: number;
  left: number;
};

type SceneData = {
  cx: number;
  cy: number;
  heroBottom: number;
  eyes: EyeSpec[];
  irisR: number;
  rows: ReadingRow[];
  limbal: CanvasGradient;
  glow: CanvasGradient;
  aurora: CanvasGradient;
  sweep: CanvasGradient;
  lens: {
    cx: number;
    cy: number;
    r: number;
    valid: boolean;
  };
};

type EyeDrawPositions = {
  left: { ix: number; iy: number };
  right: { ix: number; iy: number };
  irisR: number;
};

const clamp01 = (v: number) => (v < 0 ? 0 : v > 1 ? 1 : v);
const seg = (t: number, a: number, b: number) => clamp01((t - a) / (b - a));
const lerp = (a: number, b: number, t: number) => a + (b - a) * t;
const easeSilk = (t: number) => {
  const x = clamp01(t);
  return x < 0.5 ? 8 * x * x * x * x : 1 - Math.pow(-2 * x + 2, 4) / 2;
};
const easeOutQuint = (t: number) => 1 - Math.pow(1 - clamp01(t), 5);
const easeOutCubic = (t: number) => 1 - Math.pow(1 - clamp01(t), 3);

const hash = (a: number, b: number) => {
  let h = (a * 374761393 + b * 668265263) >>> 0;
  h = ((h ^ (h >>> 13)) * 1274126177) >>> 0;
  return ((h ^ (h >>> 16)) >>> 0) / 4294967295;
};

/**
 * 1:1 React port of the `reader_lens` ("عدسة القارئ") mode entrance overlay.
 * Portaled over `/agent` with `pointer-events: none` (and dismiss button in reduced motion),
 * scoped CSS Module styles, and zero blur / blend / 3D effects.
 */
export const ReaderLensEntrance = memo(function ReaderLensEntrance({
  onComplete,
}: {
  onComplete: () => void;
}) {
  const [reducedMotion, setReducedMotion] = useState<boolean>(() => {
    if (typeof window === "undefined" || typeof window.matchMedia !== "function") {
      return false;
    }
    return window.matchMedia("(prefers-reduced-motion: reduce)").matches;
  });

  const onCompleteRef = useRef(onComplete);
  useEffect(() => {
    onCompleteRef.current = onComplete;
  }, [onComplete]);

  const cardRef = useRef<HTMLElement>(null);
  const stageBgRef = useRef<HTMLDivElement>(null);
  const atmoRef = useRef<HTMLDivElement>(null);
  const frameRef = useRef<HTMLDivElement>(null);
  const hudTopRef = useRef<HTMLDivElement>(null);
  const heroRef = useRef<HTMLDivElement>(null);
  const heroGlowRef = useRef<HTMLDivElement>(null);
  const titleBoxRef = useRef<HTMLDivElement>(null);
  const titleTextRef = useRef<HTMLHeadingElement>(null);
  const ruleLineRef = useRef<HTMLDivElement>(null);
  const rulePipRef = useRef<HTMLDivElement>(null);
  const subtitleRef = useRef<HTMLParagraphElement>(null);
  const hudBottomRef = useRef<HTMLDivElement>(null);
  const barStateRef = useRef<HTMLSpanElement>(null);
  const barPctRef = useRef<HTMLSpanElement>(null);
  const barFillRef = useRef<HTMLDivElement>(null);
  const tickRefs = useRef<(HTMLSpanElement | null)[]>([]);
  const cBackRef = useRef<HTMLCanvasElement>(null);
  const cEyeRef = useRef<HTMLCanvasElement>(null);
  const cFrontRef = useRef<HTMLCanvasElement>(null);
  const dismissFnRef = useRef<() => void>(() => {});

  const handleDismissRM = useCallback(() => {
    dismissFnRef.current();
  }, []);

  useEffect(() => {
    const card = cardRef.current;
    const stageBg = stageBgRef.current;
    const atmo = atmoRef.current;
    const frame = frameRef.current;
    const hudTop = hudTopRef.current;
    const hero = heroRef.current;
    const heroGlow = heroGlowRef.current;
    const titleBox = titleBoxRef.current;
    const titleText = titleTextRef.current;
    const ruleLine = ruleLineRef.current;
    const rulePip = rulePipRef.current;
    const subtitle = subtitleRef.current;
    const hudBottom = hudBottomRef.current;
    const barState = barStateRef.current;
    const barPct = barPctRef.current;
    const barFill = barFillRef.current;
    const cBack = cBackRef.current;
    const cEye = cEyeRef.current;
    const cFront = cFrontRef.current;

    if (
      !card ||
      !stageBg ||
      !atmo ||
      !frame ||
      !hudTop ||
      !hero ||
      !heroGlow ||
      !titleBox ||
      !titleText ||
      !ruleLine ||
      !rulePip ||
      !subtitle ||
      !hudBottom ||
      !barState ||
      !barPct ||
      !barFill ||
      !cBack ||
      !cEye ||
      !cFront
    ) {
      onCompleteRef.current();
      return;
    }

    const bCtx = cBack.getContext("2d", { alpha: true });
    const eCtx = cEye.getContext("2d", { alpha: true });
    const fCtx = cFront.getContext("2d", { alpha: true });
    if (!bCtx || !eCtx || !fCtx) {
      onCompleteRef.current();
      return;
    }

    const mq =
      typeof window.matchMedia === "function"
        ? window.matchMedia("(prefers-reduced-motion: reduce)")
        : null;

    let rm = Boolean(mq && mq.matches);
    let W = 0;
    let H = 0;
    let dpr = 1;
    let rafId: number | null = null;
    let lastTime = 0;
    let elapsed = 0;
    let finished = false;
    let ro: ResizeObserver | null = null;
    let winResizeAttached = false;
    let disposed = false;

    let scene: SceneData | null = null;
    let bokeh: BokehOrb[] = [];
    let stars: StarDust[] = [];
    let risers: RiserMote[] = [];
    let scanSparks: ScanSpark[] = [];
    let fiberBuckets: [Fiber[], Fiber[], Fiber[], Fiber[]] = [[], [], [], []];
    let crypts: Crypt[] = [];
    let wcache: Record<string, string> = {};
    let lastPhase = -1;
    let litBits = -1;

    function seedFibers() {
      fiberBuckets = [[], [], [], []];
      for (let i = 0; i < 80; i++) {
        const h1 = hash(i, 1);
        const h2 = hash(i, 2);
        const h3 = hash(i, 3);
        const h4 = hash(i, 4);
        const f: Fiber = {
          angle: (i / 80) * TAU + (h1 - 0.5) * 0.08,
          inner: 0.39 + h2 * 0.09,
          outer: 0.85 + h3 * 0.12,
          bow: (h4 - 0.5) * 0.11,
        };
        const bucket = h1 > 0.72 ? 3 : Math.min(2, Math.floor(h2 * 3));
        fiberBuckets[bucket].push(f);
      }
      crypts = [];
      for (let j = 0; j < 5; j++) {
        crypts.push({ a: hash(j, 41) * TAU, r: 0.58 + 0.14 * hash(j, 42) });
      }
    }

    function seedParticles() {
      // Soft luminous bokeh orbs drifting upward smoothly (cinematic soul, zero blur filter)
      bokeh = Array.from({ length: 22 }, (_, i) => ({
        x: Math.random(),
        y: Math.random(),
        vx: (Math.random() - 0.5) * 0.005,
        vy: -0.006 - Math.random() * 0.011,
        r: 6 + Math.random() * 24,
        a: 0.035 + Math.random() * 0.055,
        ph: Math.random() * TAU,
        sway: 0.003 + Math.random() * 0.006,
        tone: i % 3 === 0 ? "236,245,255" : i % 2 === 0 ? "111,179,242" : "59,130,196",
      }));

      // Crisp twinkling stars & delicate glowing dust field
      stars = Array.from({ length: 90 }, (_, i) => ({
        x: Math.random(),
        y: Math.random(),
        vx: (Math.random() - 0.5) * 0.003,
        vy: -0.004 - Math.random() * 0.008,
        r: 0.5 + Math.random() * 1.25,
        a: 0.14 + Math.random() * 0.34,
        tw: 0.9 + Math.random() * 2.2,
        ph: Math.random() * TAU,
        ice: i % 3 === 0,
      }));

      // Front glowing embers/motes gently rising with slight sinusoidal sway
      risers = Array.from({ length: 24 }, (_, i) => ({
        x: Math.random(),
        y: Math.random(),
        vy: -0.011 - Math.random() * 0.018,
        r: 0.9 + Math.random() * 1.4,
        a: 0.22 + Math.random() * 0.28,
        ph: Math.random() * TAU,
        sway: 0.008 + Math.random() * 0.012,
        ice: i % 2 === 0,
      }));

      scanSparks = [];
    }

    function spawnScanSpark(x: number, y: number) {
      if (rm || scanSparks.length > 36) return;
      scanSparks.push({
        x: x + (Math.random() - 0.5) * 4,
        y: y + (Math.random() - 0.5) * 3,
        vx: 10 + Math.random() * 22,
        vy: -10 - Math.random() * 20,
        life: 0,
        maxLife: 0.65 + Math.random() * 0.45,
        r: 0.9 + Math.random() * 1.2,
        ice: Math.random() > 0.4,
      });
    }

    function buildScene() {
      const heroBottom = hero!.offsetTop + hero!.offsetHeight;
      const short = H < 520;
      const cx = W * 0.5;
      const cy = H * (short ? 0.58 : 0.55);
      const lensR = Math.min(W * 0.44, 196, cy - heroBottom - 14);
      const lensValid = lensR >= 88;
      let gap = Math.min(W * 0.1, 40);
      let eyeW = Math.min(W * 0.285, 116, H * 0.25);
      if (lensValid) eyeW = Math.min(eyeW, lensR * 0.8 - gap * 0.5);
      eyeW = Math.max(44, eyeW);
      gap = Math.min(gap, eyeW * 0.4);
      const eyeH = eyeW * 0.44;
      const irisR = eyeH * 0.73;
      const offX = eyeW * 0.5 + gap * 0.5;

      const eyeConfigs: { cx: number; cy: number; w: number; h: number; dir: -1 | 1; idx: number }[] = [
        { cx: cx - offX, cy, w: eyeW, h: eyeH, dir: -1, idx: 0 },
        { cx: cx + offX, cy, w: eyeW, h: eyeH, dir: 1, idx: 1 },
      ];

      const eyes: EyeSpec[] = eyeConfigs.map((cfg) => {
        const haloR = cfg.w * 0.62;
        const halo = eCtx!.createRadialGradient(cfg.cx, cfg.cy, irisR * 0.15, cfg.cx, cfg.cy, haloR);
        halo.addColorStop(0, col(75, 152, 226, 0.24));
        halo.addColorStop(0.55, col(28, 75, 120, 0.08));
        halo.addColorStop(1, col(3, 8, 16, 0));

        const sclera = eCtx!.createRadialGradient(
          cfg.cx,
          cfg.cy,
          irisR * 0.25,
          cfg.cx,
          cfg.cy,
          cfg.w * 0.53,
        );
        sclera.addColorStop(0, col(26, 58, 96, 0.94));
        sclera.addColorStop(0.65, col(10, 26, 50, 0.97));
        sclera.addColorStop(1, col(4, 11, 22, 0.99));

        return { ...cfg, haloR, halo, sclera };
      });

      const limbal = eCtx!.createRadialGradient(0, 0, irisR * 0.18, 0, 0, irisR);
      limbal.addColorStop(0, col(8, 28, 56, 0.98));
      limbal.addColorStop(0.38, col(22, 78, 138, 0.96));
      limbal.addColorStop(0.68, col(59, 130, 196, 0.95));
      limbal.addColorStop(0.86, col(124, 194, 252, 0.94));
      limbal.addColorStop(0.95, col(14, 38, 68, 0.98));
      limbal.addColorStop(1, col(5, 14, 28, 0.99));

      /* EXACTLY 2 FULL-WIDTH reading lines right below the eyes */
      const rows: ReadingRow[] = [];
      const rowTop = cy + eyeH * 1.85 + 24;
      const rowGap = Math.max(20, Math.min(26, H * 0.032));
      const rowW = Math.min(W * 0.62, 272);
      const rx = cx + rowW * 0.5;

      for (let r = 0; r < 2; r++) {
        const y = rowTop + r * rowGap;
        const left = rx - rowW;
        const dashes: [number, number][] = [];
        let x = rx;
        let k = 0;
        while (x > left + 8 && k < 40) {
          const wd = Math.min(x - left, 14 + 26 * hash(r, k + 11));
          x -= wd;
          dashes.push([x, wd]);
          x -= 6 + 4.5 * hash(r, k + 29);
          k++;
        }
        rows.push({ y, dashes, len: rowW, rx, left });
      }

      const glow = bCtx!.createRadialGradient(cx, cy, 0, cx, cy, Math.max(120, W * 0.6));
      glow.addColorStop(0, col(59, 130, 196, 0.22));
      glow.addColorStop(0.48, col(28, 75, 120, 0.09));
      glow.addColorStop(1, col(3, 8, 16, 0));

      const aurora = bCtx!.createRadialGradient(
        W * 0.5,
        H * 0.28,
        0,
        W * 0.5,
        H * 0.28,
        Math.max(140, W * 0.68),
      );
      aurora.addColorStop(0, col(75, 152, 226, 0.1));
      aurora.addColorStop(1, col(3, 8, 16, 0));

      const sweep = bCtx!.createLinearGradient(-140, 0, 140, 0);
      sweep.addColorStop(0, col(196, 224, 251, 0));
      sweep.addColorStop(0.5, col(196, 224, 251, 0.06));
      sweep.addColorStop(1, col(196, 224, 251, 0));

      scene = {
        cx,
        cy,
        heroBottom,
        eyes,
        irisR,
        rows,
        limbal,
        glow,
        aurora,
        sweep,
        lens: { cx, cy, r: Math.max(1, lensR), valid: lensValid },
      };
    }

    function resize() {
      if (disposed) return;
      const rect = card!.getBoundingClientRect();
      W = Math.max(1, Math.round(rect.width));
      H = Math.max(1, Math.round(rect.height));
      dpr = Math.min(window.devicePixelRatio || 1, MAX_DPR);

      const canvasList = [cBack!, cEye!, cFront!];
      for (let i = 0; i < canvasList.length; i++) {
        canvasList[i].width = Math.max(1, Math.floor(W * dpr));
        canvasList[i].height = Math.max(1, Math.floor(H * dpr));
      }

      const ctxList = [bCtx!, eCtx!, fCtx!];
      for (let i = 0; i < ctxList.length; i++) {
        const c = ctxList[i];
        c.setTransform(dpr, 0, 0, dpr, 0, 0);
        c.lineCap = "round";
        c.lineJoin = "round";
        try {
          c.direction = "ltr";
        } catch {
          /* older engines */
        }
      }

      buildScene();
    }

    function blinkAmount(t: number): number {
      if (rm) return 0;
      const start = 5.15;
      const closeEnd = 5.31;
      const openEnd = 5.6;
      if (t <= start || t >= openEnd) return 0;
      if (t < closeEnd) return easeSilk(seg(t, start, closeEnd));
      return 1 - easeOutQuint(seg(t, closeEnd, openEnd));
    }

    /* Authentic RTL reading across TWO FULL LINES */
    function getGaze(t: number): { x: number; y: number } {
      if (rm) return { x: 0, y: 0 };
      let x: number;
      let y: number;
      if (t < 1.95) {
        x = lerp(0.18, 0.36, easeSilk(seg(t, 0.95, 1.95)));
        y = -0.05;
      } else if (t < 3.45) {
        const p = easeSilk(seg(t, 1.95, 3.45));
        x = lerp(0.36, -0.36, p);
        y = -0.05;
      } else if (t < 3.72) {
        const p = easeOutQuint(seg(t, 3.45, 3.72));
        x = lerp(-0.36, 0.36, p);
        y = lerp(-0.05, 0.08, p);
      } else if (t < 5.05) {
        const p = easeSilk(seg(t, 3.72, 5.05));
        x = lerp(0.36, -0.36, p);
        y = 0.08;
      } else {
        const p = easeSilk(seg(t, 5.05, 5.72));
        x = lerp(-0.36, 0, p);
        y = lerp(0.08, 0, p);
      }
      x += (Math.sin(t * 11.4) + Math.sin(t * 6.8 + 1.3)) * 0.0036;
      y += Math.sin(t * 8.6 + 0.7) * 0.003;
      return { x, y };
    }

    function traceEyePath(
      ctx: CanvasRenderingContext2D,
      cx: number,
      cy: number,
      halfW: number,
      openH: number,
      dir: -1 | 1,
    ) {
      const outerX = cx + dir * halfW;
      const innerX = cx - dir * halfW;
      const innerY = cy + openH * 0.03;
      const outerY = cy - openH * 0.03;
      ctx.beginPath();
      ctx.moveTo(innerX, innerY);
      ctx.bezierCurveTo(
        cx - dir * halfW * 0.45,
        cy - openH * 1.12,
        cx + dir * halfW * 0.45,
        cy - openH * 1.14,
        outerX,
        outerY,
      );
      ctx.bezierCurveTo(
        cx + dir * halfW * 0.45,
        cy + openH * 1.0,
        cx - dir * halfW * 0.45,
        cy + openH * 1.02,
        innerX,
        innerY,
      );
      ctx.closePath();
    }

    function drawSingleEye(
      E: EyeSpec,
      open: number,
      gaze: { x: number; y: number },
      alpha: number,
      t: number,
      focus: number,
    ) {
      const { cx, cy, w, h, dir } = E;
      const halfW = w * 0.5;
      const openH = Math.max(0.8, h * open);
      const R = scene!.irisR;

      // Soft glowing aura around each eye
      eCtx!.globalAlpha = alpha * Math.max(0.22, open);
      eCtx!.fillStyle = E.halo;
      eCtx!.beginPath();
      eCtx!.arc(cx, cy, E.haloR, 0, TAU);
      eCtx!.fill();

      // Clipped eye interior
      eCtx!.save();
      traceEyePath(eCtx!, cx, cy, halfW, openH, dir);
      eCtx!.clip();
      eCtx!.globalAlpha = alpha;
      eCtx!.fillStyle = E.sclera;
      eCtx!.fillRect(cx - halfW - 6, cy - h - 10, w + 12, h * 2 + 20);

      const ix = cx + gaze.x * halfW * 0.31;
      const iy = cy + gaze.y * h * 0.14;
      const s = 0.96 + 0.04 * focus;

      eCtx!.save();
      eCtx!.translate(ix, iy);
      eCtx!.scale(s, s);

      // Rich silky sapphire iris base
      eCtx!.globalAlpha = alpha;
      eCtx!.fillStyle = scene!.limbal;
      eCtx!.beginPath();
      eCtx!.arc(0, 0, R, 0, TAU);
      eCtx!.fill();

      // 4 batched passes of silky radial fibers
      for (let b = 0; b < 4; b++) {
        eCtx!.strokeStyle = FIB_STYLE[b].c;
        eCtx!.lineWidth = FIB_STYLE[b].w;
        eCtx!.globalAlpha = FIB_STYLE[b].a * alpha;
        eCtx!.beginPath();
        const bucket = fiberBuckets[b];
        for (let i = 0; i < bucket.length; i++) {
          const f = bucket[i];
          const ca = Math.cos(f.angle);
          const sa = Math.sin(f.angle);
          const r0 = R * f.inner;
          const r1 = R * f.outer;
          const rmDist = (r0 + r1) * 0.5;
          const bp = f.bow * R;
          eCtx!.moveTo(ca * r0, sa * r0);
          eCtx!.quadraticCurveTo(
            ca * rmDist - sa * bp,
            sa * rmDist + ca * bp,
            ca * r1,
            sa * r1,
          );
        }
        eCtx!.stroke();
      }

      // Subtle organic collarette ring
      eCtx!.strokeStyle = PALE;
      eCtx!.lineWidth = 0.7;
      eCtx!.globalAlpha = 0.22 * alpha;
      eCtx!.beginPath();
      for (let i = 0; i <= 28; i++) {
        const an = (i * TAU) / 28 + t * 0.02;
        const rr = R * (i % 2 ? 0.56 : 0.5);
        const x = Math.cos(an) * rr;
        const y = Math.sin(an) * rr;
        if (i) eCtx!.lineTo(x, y);
        else eCtx!.moveTo(x, y);
      }
      eCtx!.stroke();

      // Subtle iris crypts for organic depth
      eCtx!.fillStyle = OBS;
      eCtx!.globalAlpha = 0.25 * alpha;
      eCtx!.beginPath();
      for (let i = 0; i < crypts.length; i++) {
        const c = crypts[i];
        const x = Math.cos(c.a) * R * c.r;
        const y = Math.sin(c.a) * R * c.r;
        eCtx!.moveTo(x + R * 0.05, y);
        eCtx!.arc(x, y, R * 0.05, 0, TAU);
      }
      eCtx!.fill();

      // Slow rotating caustic light glint
      eCtx!.strokeStyle = ICE;
      eCtx!.lineWidth = 2.6;
      eCtx!.globalAlpha = 0.12 * alpha;
      const ca0 = -t * 0.16 + E.idx * 2.1;
      eCtx!.beginPath();
      eCtx!.arc(0, 0, R * 0.8, ca0, ca0 + 0.85);
      eCtx!.stroke();

      // Crisp outer iris rim
      eCtx!.strokeStyle = PALE;
      eCtx!.lineWidth = 1.05;
      eCtx!.globalAlpha = 0.48 * alpha;
      eCtx!.beginPath();
      eCtx!.arc(0, 0, R * 0.98, 0, TAU);
      eCtx!.stroke();

      // Deep living pupil
      const pr = Math.max(
        0.5,
        R * (0.37 - 0.05 * focus) + Math.sin(t * 1.6 + E.idx) * R * 0.008,
      );
      eCtx!.fillStyle = "rgb(2,6,14)";
      eCtx!.globalAlpha = 0.97 * alpha;
      eCtx!.beginPath();
      eCtx!.arc(0, 0, pr, 0, TAU);
      eCtx!.fill();

      eCtx!.strokeStyle = SKY;
      eCtx!.lineWidth = 0.85;
      eCtx!.globalAlpha = 0.36 * alpha;
      eCtx!.beginPath();
      eCtx!.arc(0, 0, pr + 1.25, 0, TAU);
      eCtx!.stroke();

      // Luminous dual catchlights + wet lower reflection
      eCtx!.fillStyle = ICE;
      eCtx!.globalAlpha = 0.94 * alpha;
      eCtx!.beginPath();
      eCtx!.arc(-R * 0.28, -R * 0.28, R * 0.145, 0, TAU);
      eCtx!.fill();

      eCtx!.fillStyle = PALE;
      eCtx!.globalAlpha = 0.56 * alpha;
      eCtx!.beginPath();
      eCtx!.arc(R * 0.24, R * 0.22, R * 0.06, 0, TAU);
      eCtx!.fill();

      eCtx!.strokeStyle = PALE;
      eCtx!.lineWidth = 1.05;
      eCtx!.globalAlpha = 0.18 * alpha;
      eCtx!.beginPath();
      eCtx!.arc(0, R * 0.16, R * 0.3, Math.PI * 0.15, Math.PI * 0.85);
      eCtx!.stroke();

      eCtx!.restore();

      // Soft cast shadow from upper lid
      const sh = eCtx!.createLinearGradient(cx, cy - openH, cx, cy + openH * 0.05);
      sh.addColorStop(0, col(2, 6, 14, 0.7));
      sh.addColorStop(0.55, col(2, 6, 14, 0));
      eCtx!.globalAlpha = alpha;
      eCtx!.fillStyle = sh;
      eCtx!.fillRect(cx - halfW - 4, cy - openH - 4, w + 8, openH + 6);

      eCtx!.restore();

      // Layered luminous cinema lid contour (soft cerulean halo + crisp thin ice highlight)
      eCtx!.globalAlpha = 0.2 * alpha;
      eCtx!.strokeStyle = SKY;
      eCtx!.lineWidth = 2.6;
      traceEyePath(eCtx!, cx, cy, halfW, openH, dir);
      eCtx!.stroke();

      eCtx!.globalAlpha = 0.52 * alpha;
      eCtx!.strokeStyle = PALE;
      eCtx!.lineWidth = 0.9;
      traceEyePath(eCtx!, cx, cy, halfW, openH, dir);
      eCtx!.stroke();

      // Bright delicate upper lid highlight arc
      eCtx!.globalAlpha = 0.9 * alpha;
      eCtx!.strokeStyle = ICE;
      eCtx!.lineWidth = 1.25;
      eCtx!.beginPath();
      eCtx!.moveTo(cx - dir * halfW, cy + openH * 0.03);
      eCtx!.bezierCurveTo(
        cx - dir * halfW * 0.45,
        cy - openH * 1.12,
        cx + dir * halfW * 0.45,
        cy - openH * 1.14,
        cx + dir * halfW,
        cy - openH * 0.03,
      );
      eCtx!.stroke();

      eCtx!.globalAlpha = 1;
      return { ix, iy };
    }

    function drawEyes(t: number, alpha: number): EyeDrawPositions | null {
      eCtx!.clearRect(0, 0, W, H);
      if (alpha <= 0.004 || !scene) return null;
      const fade = easeOutQuint(seg(t, 0.4, 1.3));
      const exitP = rm ? 0 : easeSilk(seg(t, EXIT_START, DURATION));
      // Smooth natural eyelid opening from closed -> fully open (NO cutting line across the eye!)
      const openBase = easeSilk(seg(t, 0.55, 2.15));
      const open = Math.max(
        0.015,
        openBase * (1 - blinkAmount(t) * 0.96) * (1 - 0.35 * exitP),
      );
      const gaze = getGaze(t);
      const focus = easeSilk(seg(t, 5.15, 5.95));
      const a = fade * alpha;
      const bob = rm ? 0 : Math.sin(t * 0.5) * 1.2;

      eCtx!.save();
      eCtx!.translate(0, bob);
      const L = drawSingleEye(scene.eyes[0], open, gaze, a, t, focus);
      const R = drawSingleEye(scene.eyes[1], open, gaze, a, t, focus);
      eCtx!.restore();

      return {
        left: { ix: L.ix, iy: L.iy + bob },
        right: { ix: R.ix, iy: R.iy + bob },
        irisR: scene.irisR,
      };
    }

    /* Clean optical lens ring */
    function drawLensRing(t: number, A: number) {
      const L = scene!.lens;
      if (!L.valid) return;
      const rp = easeSilk(seg(t, 0.2, 1.5));
      if (rp <= 0.004) return;
      const rot = t * 0.036;

      bCtx!.save();
      bCtx!.translate(L.cx, L.cy);
      bCtx!.strokeStyle = SKY;
      bCtx!.lineWidth = 1;
      bCtx!.globalAlpha = 0.16 * A * rp;
      bCtx!.beginPath();
      bCtx!.arc(0, 0, L.r, -Math.PI / 2, -Math.PI / 2 + TAU * rp);
      bCtx!.stroke();

      bCtx!.globalAlpha = 0.1 * A * rp;
      bCtx!.beginPath();
      bCtx!.arc(0, 0, L.r * 0.89, 0, TAU);
      bCtx!.stroke();

      bCtx!.globalAlpha = 0.3 * A * rp;
      bCtx!.strokeStyle = PALE;
      const g0 = -Math.PI / 2 + t * 0.18;
      bCtx!.beginPath();
      bCtx!.arc(0, 0, L.r, g0, g0 + 0.48);
      bCtx!.stroke();

      bCtx!.strokeStyle = PALE;
      bCtx!.lineWidth = 0.75;
      bCtx!.globalAlpha = 0.15 * A * rp;
      bCtx!.beginPath();
      for (let i = 0; i < 72; i++) {
        if (i % 6 === 0) continue;
        const an = (i * TAU) / 72 + rot;
        const c = Math.cos(an);
        const s = Math.sin(an);
        bCtx!.moveTo(c * (L.r - 3.5), s * (L.r - 3.5));
        bCtx!.lineTo(c * (L.r + 2), s * (L.r + 2));
      }
      bCtx!.stroke();

      bCtx!.strokeStyle = ICE;
      bCtx!.lineWidth = 1.05;
      bCtx!.globalAlpha = 0.3 * A * rp;
      bCtx!.beginPath();
      for (let i = 0; i < 72; i += 6) {
        const an = (i * TAU) / 72 + rot;
        const c = Math.cos(an);
        const s = Math.sin(an);
        bCtx!.moveTo(c * (L.r - 7), s * (L.r - 7));
        bCtx!.lineTo(c * (L.r + 4), s * (L.r + 4));
      }
      bCtx!.stroke();

      // Subtle editorial 12-o'clock diamond anchor (echoes the title divider pip)
      const dm = 3.2 * rp;
      bCtx!.fillStyle = ICE;
      bCtx!.globalAlpha = 0.52 * A * rp;
      bCtx!.beginPath();
      bCtx!.moveTo(0, -L.r - dm);
      bCtx!.lineTo(dm * 0.85, -L.r);
      bCtx!.lineTo(0, -L.r + dm);
      bCtx!.lineTo(-dm * 0.85, -L.r);
      bCtx!.closePath();
      bCtx!.fill();

      // Tiny subtle lower vertical index tick tying lens ring to reading lines
      bCtx!.strokeStyle = SKY;
      bCtx!.lineWidth = 0.9;
      bCtx!.globalAlpha = 0.28 * A * rp;
      bCtx!.beginPath();
      bCtx!.moveTo(0, L.r * 0.89);
      bCtx!.lineTo(0, L.r * 0.96);
      bCtx!.stroke();

      bCtx!.restore();
      bCtx!.globalAlpha = 1;
    }

    /* TWO FULL reading lines */
    function drawRows(t: number, dt: number, A: number) {
      const rows = scene!.rows;
      if (!rows.length) return;
      const base =
        easeOutQuint(seg(t, 1.5, 2.25)) *
        (1 - easeSilk(seg(t, 5.45, 6.25))) *
        A;
      if (base <= 0.004) return;

      bCtx!.lineWidth = 1.85;
      bCtx!.strokeStyle = PALE;
      for (let r = 0; r < rows.length; r++) {
        const row = rows[r];
        bCtx!.globalAlpha = (r === 0 ? 0.24 : 0.18) * base;
        bCtx!.beginPath();
        for (let d = 0; d < row.dashes.length; d++) {
          bCtx!.moveTo(row.dashes[d][0], row.y);
          bCtx!.lineTo(row.dashes[d][0] + row.dashes[d][1], row.y);
        }
        bCtx!.stroke();
      }

      let act = -1;
      let pr = 0;
      if (t >= 1.95 && t < 3.45) {
        act = 0;
        pr = seg(t, 1.95, 3.45);
      } else if (t >= 3.72 && t < 5.05 && rows.length > 1) {
        act = 1;
        pr = seg(t, 3.72, 5.05);
      }

      if (act >= 0) {
        const row = rows[act];
        const head = row.rx - pr * row.len;
        const trails: [number, number, number][] = [
          [0, 22, 0.62],
          [22, 46, 0.32],
          [46, 72, 0.14],
        ];
        bCtx!.strokeStyle = SKY;
        for (let i = 0; i < 3; i++) {
          const x0 = Math.max(row.left, head + trails[i][0]);
          const x1 = Math.min(row.rx, head + trails[i][1]);
          if (x1 > x0) {
            bCtx!.globalAlpha = trails[i][2] * base;
            bCtx!.beginPath();
            bCtx!.moveTo(x0, row.y);
            bCtx!.lineTo(x1, row.y);
            bCtx!.stroke();
          }
        }
        const hg = bCtx!.createRadialGradient(head, row.y, 0, head, row.y, 16);
        hg.addColorStop(0, `rgba(236,245,255,${(0.45 * base).toFixed(3)})`);
        hg.addColorStop(0.45, `rgba(111,179,242,${(0.18 * base).toFixed(3)})`);
        hg.addColorStop(1, "rgba(59,130,196,0)");
        bCtx!.fillStyle = hg;
        bCtx!.globalAlpha = 1;
        bCtx!.beginPath();
        bCtx!.arc(head, row.y, 16, 0, TAU);
        bCtx!.fill();

        bCtx!.fillStyle = ICE;
        bCtx!.globalAlpha = 0.96 * base;
        bCtx!.beginPath();
        bCtx!.arc(head, row.y, 2.0, 0, TAU);
        bCtx!.fill();

        // Luminous reading sparks flowing off the active scan head
        if (dt > 0 && Math.random() < dt * 34) spawnScanSpark(head, row.y);
      }

      bCtx!.globalAlpha = 1;
    }

    function drawBackParticles(t: number, dt: number, A: number) {
      if (A <= 0.004) return;

      // Soft floating sapphire bokeh orbs (depth & cinematic soul)
      for (let i = 0; i < bokeh.length; i++) {
        const o = bokeh[i];
        if (!rm && dt > 0) {
          o.y += o.vy * dt;
          o.x += (o.vx + Math.sin(t * 0.6 + o.ph) * o.sway) * dt;
          if (o.y < -0.1) {
            o.y = 1.1;
            o.x = Math.random();
          }
          if (o.x < -0.1) o.x = 1.1;
          if (o.x > 1.1) o.x = -0.1;
        }
        const pulse = 0.7 + 0.3 * Math.sin(t * 0.9 + o.ph);
        const px = o.x * W;
        const py = o.y * H;
        const g = bCtx!.createRadialGradient(px, py, 0, px, py, o.r);
        g.addColorStop(0, `rgba(${o.tone},${(o.a * pulse * A).toFixed(4)})`);
        g.addColorStop(
          0.55,
          `rgba(${o.tone},${(o.a * pulse * A * 0.32).toFixed(4)})`,
        );
        g.addColorStop(1, "rgba(3,8,16,0)");
        bCtx!.fillStyle = g;
        bCtx!.beginPath();
        bCtx!.arc(px, py, o.r, 0, TAU);
        bCtx!.fill();
      }

      // Fine twinkling starry dust field
      for (let i = 0; i < stars.length; i++) {
        const p = stars[i];
        if (!rm && dt > 0) {
          p.x += p.vx * dt;
          p.y += p.vy * dt;
          if (p.y < -0.04) {
            p.y = 1.04;
            p.x = Math.random();
          }
          if (p.x < -0.04) p.x = 1.04;
          if (p.x > 1.04) p.x = -0.04;
        }
        const tw = 0.42 + 0.58 * Math.sin(t * p.tw + p.ph);
        bCtx!.fillStyle = p.ice ? ICE : SKY;
        bCtx!.globalAlpha = p.a * tw * A;
        bCtx!.beginPath();
        bCtx!.arc(p.x * W, p.y * H, p.r, 0, TAU);
        bCtx!.fill();
      }
      bCtx!.globalAlpha = 1;
    }

    function drawFrontParticles(t: number, dt: number, A: number) {
      if (A <= 0.004) return;

      // Serene rising foreground luminous motes swaying gently
      for (let i = 0; i < risers.length; i++) {
        const m = risers[i];
        if (!rm && dt > 0) {
          m.y += m.vy * dt;
          m.x += Math.sin(t * 0.85 + m.ph) * m.sway * dt;
          if (m.y < -0.05) {
            m.y = 1.05;
            m.x = Math.random();
          }
        }
        const tw = 0.55 + 0.45 * Math.sin(t * 1.6 + m.ph);
        const px = m.x * W;
        const py = m.y * H;
        const haloR = m.r * 3.8;
        const g = fCtx!.createRadialGradient(px, py, 0, px, py, haloR);
        const rgb = m.ice ? "236,245,255" : "111,179,242";
        g.addColorStop(0, `rgba(${rgb},${(m.a * tw * A).toFixed(3)})`);
        g.addColorStop(0.35, `rgba(${rgb},${(m.a * tw * A * 0.35).toFixed(3)})`);
        g.addColorStop(1, "rgba(3,8,16,0)");
        fCtx!.fillStyle = g;
        fCtx!.beginPath();
        fCtx!.arc(px, py, haloR, 0, TAU);
        fCtx!.fill();
      }

      // Active reading-line sparks trailing gracefully upward
      for (let i = scanSparks.length - 1; i >= 0; i--) {
        const sp = scanSparks[i];
        sp.life += dt;
        if (sp.life >= sp.maxLife) {
          scanSparks.splice(i, 1);
          continue;
        }
        sp.x += sp.vx * dt;
        sp.y += sp.vy * dt;
        const fade = 1 - sp.life / sp.maxLife;
        fCtx!.fillStyle = sp.ice ? ICE : SKY;
        fCtx!.globalAlpha = fade * 0.82 * A;
        fCtx!.beginPath();
        fCtx!.arc(sp.x, sp.y, sp.r * fade, 0, TAU);
        fCtx!.fill();
      }
      fCtx!.globalAlpha = 1;
    }

    function drawBackFX(t: number, dt: number, alpha: number) {
      bCtx!.clearRect(0, 0, W, H);
      if (alpha <= 0.004 || !scene) return;
      const A = easeOutQuint(seg(t, 0.08, 1.55)) * alpha;
      bCtx!.globalAlpha = A * (0.86 + 0.14 * Math.sin(t * 0.65));
      bCtx!.fillStyle = scene.glow;
      bCtx!.fillRect(0, 0, W, H);

      bCtx!.globalAlpha = A * (0.72 + 0.28 * Math.sin(t * 0.45 + 1.5));
      bCtx!.fillStyle = scene.aurora;
      bCtx!.fillRect(0, 0, W, H);

      bCtx!.globalAlpha = 1;
      const sp = seg(t, 0.2, 2.15);
      if (sp > 0 && sp < 1) {
        const x = lerp(W + 150, -150, easeSilk(sp));
        bCtx!.save();
        bCtx!.translate(x, 0);
        bCtx!.rotate(-0.22);
        bCtx!.globalAlpha = Math.sin(Math.PI * sp);
        bCtx!.fillStyle = scene.sweep;
        bCtx!.fillRect(-140, -H * 0.2, 280, H * 1.4);
        bCtx!.restore();
        bCtx!.globalAlpha = 1;
      }

      drawBackParticles(t, dt, A);
      drawLensRing(t, A);
      drawRows(t, dt, A);
    }

    function drawFrontFX(
      t: number,
      dt: number,
      alpha: number,
      eyePos: EyeDrawPositions | null,
    ) {
      fCtx!.clearRect(0, 0, W, H);
      if (alpha <= 0.004 || !scene) return;
      const exitP = rm ? 0 : easeSilk(seg(t, EXIT_START, DURATION));
      drawFrontParticles(t, dt, alpha * (1 - 0.55 * exitP));

      // Strong Optical Focus-Lock Snap: 4 bold curved shutter arcs closing inward onto the lens ring
      const L = scene.lens;
      if (L.valid) {
        const lockIn = seg(t, 5.42, 6.02);
        const lockOut = seg(t, 6.06, 7.0);
        if (lockIn > 0 && lockOut < 1) {
          const snap = easeOutQuint(lockIn);
          const fadeOut = 1 - easeSilk(lockOut);
          const arcA = Math.min(1, lockIn * 2.2) * fadeOut * alpha;
          const arcR = L.r * (1.22 - 0.225 * snap);
          const span = 0.22 + 0.18 * snap;

          fCtx!.save();
          fCtx!.translate(L.cx, L.cy);

          // Soft sapphire halo behind the 4 snapping arcs
          fCtx!.strokeStyle = SKY;
          fCtx!.lineWidth = 5.2;
          fCtx!.globalAlpha = arcA * 0.34;
          for (let k = 0; k < 4; k++) {
            const baseA = k * (Math.PI / 2) + Math.PI / 4;
            fCtx!.beginPath();
            fCtx!.arc(0, 0, arcR, baseA - span * 0.5, baseA + span * 0.5);
            fCtx!.stroke();
          }

          // Razor-crisp bright ice arcs
          fCtx!.strokeStyle = ICE;
          fCtx!.lineWidth = 2.1;
          fCtx!.globalAlpha = arcA * 0.9;
          for (let k = 0; k < 4; k++) {
            const baseA = k * (Math.PI / 2) + Math.PI / 4;
            fCtx!.beginPath();
            fCtx!.arc(0, 0, arcR, baseA - span * 0.5, baseA + span * 0.5);
            fCtx!.stroke();
          }

          // 4 crisp cardinal lock ticks snapping inward at lock moment
          const tkIn = seg(t, 5.66, 6.08);
          if (tkIn > 0) {
            const tkSnap = easeOutQuint(tkIn);
            const tkR0 = L.r * (1.09 - 0.08 * tkSnap);
            const tkR1 = L.r * (0.94 - 0.02 * tkSnap);
            fCtx!.strokeStyle = ICE;
            fCtx!.lineWidth = 1.65;
            fCtx!.globalAlpha = Math.min(1, tkIn * 2.4) * fadeOut * 0.78 * alpha;
            fCtx!.beginPath();
            for (let k = 0; k < 4; k++) {
              const a = k * (Math.PI / 2);
              const ca = Math.cos(a);
              const sa = Math.sin(a);
              fCtx!.moveTo(ca * tkR0, sa * tkR0);
              fCtx!.lineTo(ca * tkR1, sa * tkR1);
            }
            fCtx!.stroke();
          }

          // Confident perimeter flare right as the lens locks
          const flare = Math.sin(seg(t, 5.62, 6.72) * Math.PI);
          if (flare > 0) {
            fCtx!.strokeStyle = SKY;
            fCtx!.lineWidth = 4.6;
            fCtx!.globalAlpha = flare * 0.42 * alpha;
            fCtx!.beginPath();
            fCtx!.arc(0, 0, L.r, 0, TAU);
            fCtx!.stroke();

            fCtx!.strokeStyle = ICE;
            fCtx!.lineWidth = 1.3;
            fCtx!.globalAlpha = flare * 0.68 * alpha;
            fCtx!.beginPath();
            fCtx!.arc(0, 0, L.r, 0, TAU);
            fCtx!.stroke();
          }

          fCtx!.restore();
        }
      }

      // Crisp luminous glass glint sweeping across both irises on lock
      if (eyePos) {
        const gp = seg(t, 5.7, 6.42);
        if (gp > 0 && gp < 1) {
          const ga = Math.sin(gp * Math.PI) * 0.85 * alpha;
          const r = eyePos.irisR;
          const eyePts = [eyePos.left, eyePos.right];
          for (let i = 0; i < eyePts.length; i++) {
            const pt = eyePts[i];
            fCtx!.save();
            fCtx!.beginPath();
            fCtx!.arc(pt.ix, pt.iy, r * 0.96, 0, TAU);
            fCtx!.clip();
            const sx = pt.ix + lerp(-r * 1.4, r * 1.4, easeSilk(gp));
            fCtx!.translate(sx, pt.iy);
            fCtx!.rotate(-0.48);
            const sg = fCtx!.createLinearGradient(-r * 0.46, 0, r * 0.46, 0);
            sg.addColorStop(0, "rgba(236,245,255,0)");
            sg.addColorStop(0.38, `rgba(111,179,242,${(ga * 0.35).toFixed(3)})`);
            sg.addColorStop(0.5, `rgba(255,255,255,${ga.toFixed(3)})`);
            sg.addColorStop(0.62, `rgba(111,179,242,${(ga * 0.35).toFixed(3)})`);
            sg.addColorStop(1, "rgba(236,245,255,0)");
            fCtx!.fillStyle = sg;
            fCtx!.fillRect(-r * 0.46, -r * 1.5, r * 0.92, r * 3.0);
            fCtx!.restore();
          }
        }
      }

      fCtx!.globalAlpha = 1;
    }

    function put(
      el: HTMLElement,
      prop: "opacity" | "transform" | "backgroundPosition",
      key: string,
      val: string,
    ) {
      if (wcache[key] !== val) {
        wcache[key] = val;
        el.style[prop] = val;
      }
    }

    function putText(el: HTMLElement, key: string, val: string) {
      if (wcache[key] !== val) {
        wcache[key] = val;
        el.textContent = val;
      }
    }

    function flash(el: HTMLElement) {
      if (rm) return;
      el.classList.remove(styles.tickIn);
      void el.offsetWidth;
      el.classList.add(styles.tickIn);
    }

    function render(t: number, dt: number) {
      const enterO = easeOutCubic(seg(t, 0, 0.7));
      const exitP = rm ? 0 : easeSilk(seg(t, EXIT_START, DURATION));
      const liveAlpha = enterO * (1 - exitP * 0.12);

      put(stageBg!, "opacity", "bgO", enterO.toFixed(3));
      put(atmo!, "opacity", "atO", (enterO * (1 - exitP)).toFixed(3));

      if (exitP > 0.002) {
        const rad = ((1 - exitP) * 90).toFixed(2);
        card!.style.clipPath = `circle(${rad}% at 50% 55%)`;
        put(card!, "opacity", "cdO", (1 - exitP * 0.85).toFixed(3));
      } else {
        card!.style.clipPath = "none";
        put(card!, "opacity", "cdO", "1");
      }

      const hudIn = easeOutCubic(seg(t, 0.25, 1.45));
      put(frame!, "opacity", "frO", hudIn.toFixed(3));
      put(hudTop!, "opacity", "htO", hudIn.toFixed(3));
      put(hudBottom!, "opacity", "hbO", easeOutCubic(seg(t, 0.4, 1.55)).toFixed(3));

      const tiIn = easeOutQuint(seg(t, 0.35, 1.85));
      put(titleBox!, "opacity", "tiO", tiIn.toFixed(3));
      put(
        titleBox!,
        "transform",
        "tiT",
        `translate3d(0,${((1 - tiIn) * 12).toFixed(2)}px,0)`,
      );
      put(heroGlow!, "opacity", "hgO", (tiIn * 0.95).toFixed(3));
      put(
        titleText!,
        "backgroundPosition",
        "shP",
        `${(seg(t, 1.0, 5.9) * 100).toFixed(1)}% 0`,
      );

      const ruIn = easeSilk(seg(t, 0.75, 2.2));
      put(ruleLine!, "opacity", "ruO", ruIn.toFixed(3));
      put(ruleLine!, "transform", "ruT", `scaleX(${ruIn.toFixed(3)})`);

      const piIn = easeOutQuint(seg(t, 1.55, 2.35));
      put(rulePip!, "opacity", "piO", piIn.toFixed(3));
      put(
        rulePip!,
        "transform",
        "piT",
        `rotate(45deg) scale(${piIn.toFixed(3)})`,
      );

      const suIn = easeOutQuint(seg(t, 0.95, 2.15));
      put(subtitle!, "opacity", "suO", suIn.toFixed(3));
      put(
        subtitle!,
        "transform",
        "suT",
        `translate3d(0,${((1 - suIn) * 8).toFixed(2)}px,0)`,
      );

      const phase = t < 1.95 ? 0 : t < 5.3 ? 1 : 2;
      if (phase !== lastPhase) {
        lastPhase = phase;
        barState!.textContent = PHASES[phase];
        flash(barState!);
        barState!.classList.toggle(styles.locked, phase === 2);
      }

      const pctP = easeSilk(seg(t, 0.55, 5.95));
      put(barFill!, "transform", "bfT", `scaleX(${pctP.toFixed(4)})`);
      putText(barPct!, "bpT", `${Math.round(pctP * 100)}%`);

      const th = [0.02, 0.25, 0.5, 0.75, 0.999];
      let bits = 0;
      for (let i = 0; i < 5; i++) {
        if (pctP >= th[i]) bits |= 1 << i;
      }
      if (bits !== litBits) {
        litBits = bits;
        for (let i = 0; i < 5; i++) {
          const tickEl = tickRefs.current[i];
          if (tickEl) tickEl.classList.toggle(styles.lit, Boolean(bits & (1 << i)));
        }
      }

      drawBackFX(t, dt, liveAlpha * (1 - exitP));
      const eyePos = drawEyes(t, liveAlpha * (1 - exitP * 0.95));
      drawFrontFX(t, dt, liveAlpha * (1 - exitP * 0.6), eyePos);
    }

    function stopLoop() {
      if (rafId !== null) {
        window.cancelAnimationFrame(rafId);
        rafId = null;
      }
    }

    function cleanup() {
      if (disposed) return;
      disposed = true;
      stopLoop();
      if (ro) {
        ro.disconnect();
        ro = null;
      }
      if (winResizeAttached) {
        window.removeEventListener("resize", onResize);
        winResizeAttached = false;
      }
      document.removeEventListener("keydown", onKeyDown);
      document.removeEventListener("visibilitychange", onVisibilityChange);
      window.removeEventListener("beforeunload", onUnload);
      window.removeEventListener("pagehide", onUnload);
      if (mq) {
        if (mq.removeEventListener) mq.removeEventListener("change", onMQ);
        else if (mq.removeListener) mq.removeListener(onMQ);
      }
      cBack!.width = 0;
      cBack!.height = 0;
      cEye!.width = 0;
      cEye!.height = 0;
      cFront!.width = 0;
      cFront!.height = 0;
      bokeh = [];
      stars = [];
      risers = [];
      scanSparks = [];
      scene = null;
    }

    function tick(now: number) {
      if (disposed) return;
      if (!lastTime) lastTime = now;
      const rawDt = Math.min(0.028, Math.max(0, (now - lastTime) / 1000));
      lastTime = now;
      elapsed += rawDt;

      if (elapsed >= DURATION) {
        elapsed = DURATION;
        render(elapsed, rawDt);
        finished = true;
        cleanup();
        onCompleteRef.current();
        return;
      }

      render(elapsed, rawDt);
      rafId = window.requestAnimationFrame(tick);
    }

    function startEntrance() {
      stopLoop();
      wcache = {};
      lastPhase = -1;
      litBits = -1;
      finished = false;
      elapsed = rm ? 6.1 : 0;
      lastTime = 0;
      seedParticles();
      card!.style.clipPath = "none";
      card!.style.opacity = "1";
      resize();
      if (rm) {
        render(elapsed, 0);
        finished = true;
        return;
      }
      rafId = window.requestAnimationFrame(tick);
    }

    function dismissRM() {
      if (disposed) return;
      finished = true;
      cleanup();
      onCompleteRef.current();
    }
    dismissFnRef.current = dismissRM;

    function onResize() {
      if (disposed) return;
      resize();
      if (rm) render(elapsed, 0);
    }

    function onKeyDown(e: KeyboardEvent) {
      if (e.repeat) return;
      if (e.code === "Escape" && rm) dismissRM();
    }

    function onVisibilityChange() {
      if (document.hidden) {
        stopLoop();
      } else if (!finished && !rm && rafId === null && !disposed) {
        lastTime = 0;
        rafId = window.requestAnimationFrame(tick);
      }
    }

    function onMQ() {
      if (disposed || !mq) return;
      rm = mq.matches;
      setReducedMotion(rm);
      startEntrance();
    }

    function onUnload() {
      cleanup();
    }

    if (typeof ResizeObserver !== "undefined") {
      ro = new ResizeObserver(onResize);
      ro.observe(card);
    } else {
      window.addEventListener("resize", onResize);
      winResizeAttached = true;
    }

    document.addEventListener("keydown", onKeyDown);
    document.addEventListener("visibilitychange", onVisibilityChange);
    window.addEventListener("beforeunload", onUnload);
    window.addEventListener("pagehide", onUnload);
    if (mq) {
      if (mq.addEventListener) mq.addEventListener("change", onMQ);
      else if (mq.addListener) mq.addListener(onMQ);
    }
    if (document.fonts && document.fonts.ready) {
      void document.fonts.ready.then(() => {
        if (disposed) return;
        resize();
        if (rm) render(elapsed, 0);
      });
    }

    seedFibers();
    startEntrance();

    return cleanup;
  }, []);

  if (typeof document === "undefined") return null;

  return createPortal(
    <section
      ref={cardRef}
      className={styles.card}
      dir="rtl"
      aria-label="دخولية عدسة القارئ"
      aria-hidden={!reducedMotion}
    >
      <div ref={stageBgRef} className={styles.stageBg} />
      <canvas
        ref={cBackRef}
        className={`${styles.canvas} ${styles.fxBack}`}
        aria-hidden="true"
      />
      <canvas
        ref={cEyeRef}
        className={`${styles.canvas} ${styles.eyeCanvas}`}
        aria-hidden="true"
      />
      <div className={styles.contentWrap}>
        <div ref={frameRef} className={styles.frame}>
          <div className={`${styles.corner} ${styles.cTl}`} />
          <div className={`${styles.corner} ${styles.cTr}`} />
          <div className={`${styles.corner} ${styles.cBl}`} />
          <div className={`${styles.corner} ${styles.cBr}`} />
        </div>
        <div ref={hudTopRef} className={styles.hudTop}>
          <span>ORIGIN · 05</span>
          <span>READER LENS</span>
        </div>
        <div ref={heroRef} className={styles.hero}>
          <div ref={heroGlowRef} className={styles.heroGlow} />
          <div ref={titleBoxRef} className={styles.titleBox}>
            <h1 ref={titleTextRef} className={styles.titleText}>
              عدسة القارئ
            </h1>
          </div>
          <div className={styles.ruleWrap}>
            <div ref={ruleLineRef} className={styles.ruleLine} />
            <div ref={rulePipRef} className={styles.rulePip} />
          </div>
          <p ref={subtitleRef} className={styles.subtitle}>
            كل سطرٍ يُرى بعيون من يقرأه
          </p>
        </div>
        <div ref={hudBottomRef} className={styles.hudBottom}>
          <div className={styles.barMeta}>
            <span
              ref={barStateRef}
              className={styles.barState}
              aria-live="polite"
            >
              LENS · CALIBRATING
            </span>
            <span ref={barPctRef} className={styles.barPct}>
              0%
            </span>
          </div>
          <div className={styles.barTrack}>
            <div ref={barFillRef} className={styles.barFill} />
          </div>
          <div className={styles.barTicks}>
            {[0, 25, 50, 75, 100].map((val, idx) => (
              <span
                key={val}
                ref={(el) => {
                  tickRefs.current[idx] = el;
                }}
              >
                {val}
              </span>
            ))}
          </div>
        </div>
      </div>
      <canvas
        ref={cFrontRef}
        className={`${styles.canvas} ${styles.fxFront}`}
        aria-hidden="true"
      />
      <div ref={atmoRef} className={styles.atmo} aria-hidden="true">
        <div className={styles.grain} />
        <div className={styles.vignette} />
      </div>
      <button
        type="button"
        className={styles.rmEnter}
        hidden={!reducedMotion}
        onClick={handleDismissRM}
      >
        المتابعة إلى الاستوديو
      </button>
    </section>,
    document.body,
  );
});
