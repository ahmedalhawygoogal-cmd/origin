"use client";

import { memo, useCallback, useEffect, useRef, useState } from "react";
import { createPortal } from "react-dom";
import styles from "./manga-director-entrance.module.css";

const DURATION = 8.2;
const EXIT_START = 7.0;
const MAX_DPR = 1.5;
const TAU = Math.PI * 2;
const IMG_ASPECT = 540 / 731;
const MANGA_SRC = "/images/mangadirector-page.webp";

const COPPER = "rgb(200,122,62)";
const AMBER = "rgb(232,168,108)";
const GOLD = "rgb(244,200,146)";
const CREAM = "rgb(255,244,230)";

const col = (r: number, g: number, b: number, a: number) =>
  `rgba(${r},${g},${b},${a})`;

const PHASES = [
  "STORYBOARD · SKETCHING",
  "PANELS · INKING",
  "ACTION · LOCKED",
] as const;

const PANEL_POLYS = [
  "polygon(33% 0%, 100% 0%, 100% 42.5%, 45.5% 49.5%)",
  "polygon(0% 0%, 34.5% 0%, 46% 49.5%, 0% 51.5%)",
  "polygon(0% 50.5%, 31.5% 49.5%, 41% 100%, 0% 100%)",
  "polygon(30.5% 49%, 100% 41.5%, 100% 100%, 40% 100%)",
] as const;

const PANEL_BEATS = [
  { t0: 0.45, t1: 1.42 },
  { t0: 1.36, t1: 2.34 },
  { t0: 2.28, t1: 3.24 },
  { t0: 3.18, t1: 4.22 },
] as const;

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

type DustMote = {
  x: number;
  y: number;
  vx: number;
  vy: number;
  r: number;
  a: number;
  tw: number;
  ph: number;
  cream: boolean;
};

type RainRay = {
  x: number;
  y: number;
  spd: number;
  len: number;
  a: number;
};

type EmberOrb = {
  x: number;
  y: number;
  vy: number;
  r: number;
  a: number;
  ph: number;
  sway: number;
  cream: boolean;
};

type SparkStreak = {
  x: number;
  y: number;
  vx: number;
  vy: number;
  len: number;
  a: number;
  ph: number;
  cream: boolean;
};

type BurstSpark = {
  x: number;
  y: number;
  vx: number;
  vy: number;
  life: number;
  maxLife: number;
  len: number;
  w: number;
  cream: boolean;
};

type SceneData = {
  box: { x: number; y: number; w: number; h: number };
  glow: CanvasGradient;
  aurora: CanvasGradient;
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

/**
 * 1:1 React port of the `manga_director` ("مخرج المانجا") mode entrance overlay.
 * Portaled over `/agent` with `pointer-events: none` (and dismiss control in reduced motion),
 * scoped CSS Module styles, and zero blur / blend / 3D / exit-zoom effects.
 */
export const MangaDirectorEntrance = memo(function MangaDirectorEntrance({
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
  const mangaStageRef = useRef<HTMLDivElement>(null);
  const cutFlashRef = useRef<HTMLDivElement>(null);
  const cornerRefs = useRef<(HTMLDivElement | null)[]>([]);
  const panelImgRefs = useRef<(HTMLImageElement | null)[]>([]);
  const cBackRef = useRef<HTMLCanvasElement>(null);
  const cFrontRef = useRef<HTMLCanvasElement>(null);
  const dismissFnRef = useRef<() => void>(() => {});

  const handleDismissRM = useCallback(() => {
    dismissFnRef.current();
  }, []);

  useEffect(() => {
    const card = cardRef.current;
    const stageBg = stageBgRef.current;
    const atmo = atmoRef.current;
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
    const mangaStage = mangaStageRef.current;
    const cutFlash = cutFlashRef.current;
    const cBack = cBackRef.current;
    const cFront = cFrontRef.current;

    const plateCorners = cornerRefs.current;
    const panelImgs = panelImgRefs.current;

    if (
      !card ||
      !stageBg ||
      !atmo ||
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
      !mangaStage ||
      !cutFlash ||
      !cBack ||
      !cFront ||
      plateCorners.length < 4 ||
      plateCorners.some((c) => !c) ||
      panelImgs.length < 4 ||
      panelImgs.some((im) => !im)
    ) {
      onCompleteRef.current();
      return;
    }

    const bCtx = cBack.getContext("2d", { alpha: true });
    const fCtx = cFront.getContext("2d", { alpha: true });
    if (!bCtx || !fCtx) {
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
    let dust: DustMote[] = [];
    let embers: EmberOrb[] = [];
    let sparkStreaks: SparkStreak[] = [];
    let rainRays: RainRay[] = [];
    let burstSparks: BurstSpark[] = [];
    let wcache: Record<string, string> = {};
    let lastPhase = -1;
    let litBits = -1;
    let eyeBurstOnce = false;
    let slashedOnce = false;

    const cornerEls = plateCorners as HTMLDivElement[];
    const panelEls = panelImgs as HTMLImageElement[];

    for (let i = 0; i < panelEls.length; i++) {
      panelEls[i].style.clipPath = PANEL_POLYS[i];
    }

    function seedParticles() {
      bokeh = Array.from({ length: 18 }, (_, i) => ({
        x: Math.random(),
        y: Math.random(),
        vx: (Math.random() - 0.5) * 0.004,
        vy: -0.005 - Math.random() * 0.009,
        r: 14 + Math.random() * 34,
        a: 0.028 + Math.random() * 0.042,
        ph: Math.random() * TAU,
        sway: 0.003 + Math.random() * 0.005,
        tone: i % 2 === 0 ? "232,168,108" : "200,122,62",
      }));

      dust = Array.from({ length: 78 }, (_, i) => ({
        x: Math.random(),
        y: Math.random(),
        vx: (Math.random() - 0.5) * 0.003,
        vy: -0.004 - Math.random() * 0.008,
        r: 0.45 + Math.random() * 1.15,
        a: 0.14 + Math.random() * 0.34,
        tw: 0.9 + Math.random() * 2.2,
        ph: Math.random() * TAU,
        cream: i % 4 === 0,
      }));

      rainRays = Array.from({ length: 18 }, () => ({
        x: Math.random(),
        y: Math.random(),
        spd: 0.14 + Math.random() * 0.19,
        len: 32 + Math.random() * 52,
        a: 0.032 + Math.random() * 0.055,
      }));

      embers = Array.from({ length: 30 }, (_, i) => ({
        x: Math.random(),
        y: Math.random(),
        vy: -0.015 - Math.random() * 0.025,
        r: 0.8 + Math.random() * 1.35,
        a: 0.3 + Math.random() * 0.38,
        ph: Math.random() * TAU,
        sway: 0.008 + Math.random() * 0.014,
        cream: i % 3 === 0,
      }));

      sparkStreaks = Array.from({ length: 18 }, (_, i) => ({
        x: Math.random(),
        y: Math.random(),
        vx: -0.024 - Math.random() * 0.032,
        vy: -0.038 - Math.random() * 0.048,
        len: 6 + Math.random() * 11,
        a: 0.28 + Math.random() * 0.42,
        ph: Math.random() * TAU,
        cream: i % 3 === 0,
      }));

      burstSparks = [];
    }

    function spawnEmberBurst(nx: number, ny: number, count: number, power: number) {
      if (rm || !scene) return;
      const B = scene.box;
      const ox = B.x + B.w * nx;
      const oy = B.y + B.h * ny;
      for (let i = 0; i < count; i++) {
        const a = Math.random() * TAU;
        const spd = (0.38 + Math.random() * 0.92) * power;
        burstSparks.push({
          x: ox,
          y: oy,
          vx: Math.cos(a) * spd,
          vy: Math.sin(a) * spd,
          life: 0,
          maxLife: 0.42 + Math.random() * 0.56,
          len: 4 + Math.random() * 9,
          w: 0.9 + Math.random() * 1.1,
          cream: i % 2 === 0,
        });
      }
    }

    function buildScene() {
      const heroBottom = hero!.offsetTop + hero!.offsetHeight;
      const short = H < 520;
      const bottomReserve = short ? 104 : 148;
      const availH = Math.max(120, H - bottomReserve - heroBottom - 26);
      const maxW = Math.min(W * 0.84, 360);
      let mh = availH * 0.95;
      let mw = mh * IMG_ASPECT;
      if (mw > maxW) {
        mw = maxW;
        mh = mw / IMG_ASPECT;
      }
      const mx = (W - mw) * 0.5;
      const my = heroBottom + (availH - mh) * 0.5 + 10;

      mangaStage!.style.width = `${mw.toFixed(1)}px`;
      mangaStage!.style.height = `${mh.toFixed(1)}px`;
      mangaStage!.style.top = `${my.toFixed(1)}px`;

      const cx = W * 0.5;
      const cy = my + mh * 0.5;
      const glow = bCtx!.createRadialGradient(
        cx,
        cy,
        0,
        cx,
        cy,
        Math.max(160, W * 0.74),
      );
      glow.addColorStop(0, col(200, 122, 62, 0.34));
      glow.addColorStop(0.48, col(110, 57, 20, 0.14));
      glow.addColorStop(1, col(9, 5, 2, 0));

      const aurora = bCtx!.createRadialGradient(
        W * 0.5,
        H * 0.19,
        0,
        W * 0.5,
        H * 0.19,
        Math.max(140, W * 0.68),
      );
      aurora.addColorStop(0, col(232, 168, 108, 0.16));
      aurora.addColorStop(1, col(9, 5, 2, 0));

      scene = { box: { x: mx, y: my, w: mw, h: mh }, glow, aurora };
    }

    function resize() {
      if (disposed) return;
      const rect = card!.getBoundingClientRect();
      W = Math.max(1, Math.round(rect.width));
      H = Math.max(1, Math.round(rect.height));
      dpr = Math.min(window.devicePixelRatio || 1, MAX_DPR);

      const canvasList = [cBack!, cFront!];
      for (let i = 0; i < canvasList.length; i++) {
        canvasList[i].width = Math.max(1, Math.floor(W * dpr));
        canvasList[i].height = Math.max(1, Math.floor(H * dpr));
      }

      const ctxList = [bCtx!, fCtx!];
      for (let i = 0; i < ctxList.length; i++) {
        ctxList[i].setTransform(dpr, 0, 0, dpr, 0, 0);
        ctxList[i].lineCap = "round";
        ctxList[i].lineJoin = "round";
      }

      buildScene();
    }

    function drawBackFX(t: number, dt: number, alpha: number) {
      bCtx!.clearRect(0, 0, W, H);
      if (alpha <= 0.004 || !scene) return;
      const A = easeOutQuint(seg(t, 0.08, 1.45)) * alpha;

      bCtx!.globalAlpha = A * (0.86 + 0.14 * Math.sin(t * 0.65));
      bCtx!.fillStyle = scene.glow;
      bCtx!.fillRect(0, 0, W, H);

      bCtx!.globalAlpha = A * (0.72 + 0.28 * Math.sin(t * 0.45 + 1.4));
      bCtx!.fillStyle = scene.aurora;
      bCtx!.fillRect(0, 0, W, H);

      bCtx!.globalAlpha = 1;
      bCtx!.strokeStyle = GOLD;
      bCtx!.lineWidth = 0.65;
      for (let i = 0; i < rainRays.length; i++) {
        const r = rainRays[i];
        if (!rm && dt > 0) {
          r.y += r.spd * dt;
          r.x -= r.spd * 0.34 * dt;
          if (r.y > 1.15) {
            r.y = -0.15;
            r.x = Math.random() * 1.3;
          }
        }
        const px = r.x * W;
        const py = r.y * H;
        bCtx!.globalAlpha = r.a * A;
        bCtx!.beginPath();
        bCtx!.moveTo(px, py);
        bCtx!.lineTo(px - r.len * 0.34, py + r.len);
        bCtx!.stroke();
      }

      for (let i = 0; i < bokeh.length; i++) {
        const o = bokeh[i];
        if (!rm && dt > 0) {
          o.y += o.vy * dt;
          o.x += (o.vx + Math.sin(t * 0.55 + o.ph) * o.sway) * dt;
          if (o.y < -0.12) {
            o.y = 1.12;
            o.x = Math.random();
          }
          if (o.x < -0.12) o.x = 1.12;
          if (o.x > 1.12) o.x = -0.12;
        }
        const pulse = 0.72 + 0.28 * Math.sin(t * 0.85 + o.ph);
        const px = o.x * W;
        const py = o.y * H;
        const g = bCtx!.createRadialGradient(px, py, 0, px, py, o.r);
        g.addColorStop(0, `rgba(${o.tone},${(o.a * pulse * A).toFixed(4)})`);
        g.addColorStop(
          0.55,
          `rgba(${o.tone},${(o.a * pulse * A * 0.28).toFixed(4)})`,
        );
        g.addColorStop(1, "rgba(9,5,2,0)");
        bCtx!.fillStyle = g;
        bCtx!.beginPath();
        bCtx!.arc(px, py, o.r, 0, TAU);
        bCtx!.fill();
      }

      for (let i = 0; i < dust.length; i++) {
        const p = dust[i];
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
        const tw = 0.38 + 0.62 * Math.sin(t * p.tw + p.ph);
        bCtx!.fillStyle = p.cream ? CREAM : AMBER;
        bCtx!.globalAlpha = p.a * tw * A;
        bCtx!.beginPath();
        bCtx!.arc(p.x * W, p.y * H, p.r, 0, TAU);
        bCtx!.fill();
      }

      bCtx!.globalAlpha = 1;
    }

    function drawCorners(
      x0: number,
      y0: number,
      x1: number,
      y1: number,
      arm: number,
    ) {
      fCtx!.beginPath();
      fCtx!.moveTo(x0, y0 + arm);
      fCtx!.lineTo(x0, y0);
      fCtx!.lineTo(x0 + arm, y0);
      fCtx!.moveTo(x1 - arm, y0);
      fCtx!.lineTo(x1, y0);
      fCtx!.lineTo(x1, y0 + arm);
      fCtx!.moveTo(x0, y1 - arm);
      fCtx!.lineTo(x0, y1);
      fCtx!.lineTo(x0 + arm, y1);
      fCtx!.moveTo(x1 - arm, y1);
      fCtx!.lineTo(x1, y1);
      fCtx!.lineTo(x1, y1 - arm);
      fCtx!.stroke();
    }

    function drawBorderTracer(
      B: { x: number; y: number; w: number; h: number },
      t: number,
      alpha: number,
    ) {
      const p = seg(t, 0.32, 1.95);
      if (p <= 0 || p >= 1) return;
      const pad = 6;
      const x0 = B.x - pad;
      const y0 = B.y - pad;
      const w = B.w + pad * 2;
      const h = B.h + pad * 2;
      const perim = 2 * (w + h);
      const traceLen = perim * easeSilk(p);
      const pts: [number, number][] = [
        [x0, y0],
        [x0 + w, y0],
        [x0 + w, y0 + h],
        [x0, y0 + h],
        [x0, y0],
      ];
      let rem = traceLen;
      let tip: [number, number] = pts[0];

      fCtx!.save();
      fCtx!.beginPath();
      fCtx!.moveTo(pts[0][0], pts[0][1]);
      for (let i = 0; i < 4; i++) {
        const a = pts[i];
        const b = pts[i + 1];
        const d = Math.hypot(b[0] - a[0], b[1] - a[1]);
        if (rem >= d) {
          fCtx!.lineTo(b[0], b[1]);
          rem -= d;
          tip = b;
        } else if (rem > 0) {
          const u = rem / d;
          tip = [a[0] + (b[0] - a[0]) * u, a[1] + (b[1] - a[1]) * u];
          fCtx!.lineTo(tip[0], tip[1]);
          break;
        }
      }

      const fade = Math.sin(p * Math.PI);
      fCtx!.strokeStyle = AMBER;
      fCtx!.lineWidth = 3.2;
      fCtx!.globalAlpha = 0.3 * fade * alpha;
      fCtx!.stroke();

      fCtx!.strokeStyle = CREAM;
      fCtx!.lineWidth = 1.3;
      fCtx!.globalAlpha = 0.88 * fade * alpha;
      fCtx!.stroke();

      const ng = fCtx!.createRadialGradient(tip[0], tip[1], 0, tip[0], tip[1], 11);
      ng.addColorStop(0, col(255, 244, 230, 0.94 * fade * alpha));
      ng.addColorStop(1, col(200, 122, 62, 0));
      fCtx!.fillStyle = ng;
      fCtx!.globalAlpha = 1;
      fCtx!.beginPath();
      fCtx!.arc(tip[0], tip[1], 11, 0, TAU);
      fCtx!.fill();
      fCtx!.restore();
    }

    function drawFrontFX(t: number, dt: number, alpha: number) {
      fCtx!.clearRect(0, 0, W, H);
      if (alpha <= 0.004 || !scene) return;
      const exitP = rm ? 0 : easeSilk(seg(t, EXIT_START, DURATION));
      const pA = alpha * (1 - 0.55 * exitP);
      const B = scene.box;

      drawBorderTracer(B, t, alpha);

      for (let i = 0; i < embers.length; i++) {
        const m = embers[i];
        if (!rm && dt > 0) {
          m.y += m.vy * dt;
          m.x += Math.sin(t * 0.8 + m.ph) * m.sway * dt;
          if (m.y < -0.05) {
            m.y = 1.05;
            m.x = Math.random();
          }
        }
        const tw = 0.5 + 0.5 * Math.sin(t * 1.7 + m.ph);
        const px = m.x * W;
        const py = m.y * H;
        const haloR = m.r * 4.4;
        const g = fCtx!.createRadialGradient(px, py, 0, px, py, haloR);
        const rgb = m.cream ? "255,244,230" : "232,168,108";
        g.addColorStop(0, `rgba(${rgb},${(m.a * tw * pA).toFixed(3)})`);
        g.addColorStop(0.32, `rgba(${rgb},${(m.a * tw * pA * 0.34).toFixed(3)})`);
        g.addColorStop(1, "rgba(9,5,2,0)");
        fCtx!.fillStyle = g;
        fCtx!.beginPath();
        fCtx!.arc(px, py, haloR, 0, TAU);
        fCtx!.fill();
      }

      for (let i = 0; i < sparkStreaks.length; i++) {
        const s = sparkStreaks[i];
        if (!rm && dt > 0) {
          s.x += s.vx * dt;
          s.y += s.vy * dt;
          if (s.y < -0.06 || s.x < -0.06) {
            s.x = 0.15 + Math.random() * 0.95;
            s.y = 1.04 + Math.random() * 0.1;
          }
        }
        const tw = 0.55 + 0.45 * Math.sin(t * 2.2 + s.ph);
        const px = s.x * W;
        const py = s.y * H;
        const dx = -0.52 * s.len;
        const dy = -0.85 * s.len;
        fCtx!.strokeStyle = s.cream ? CREAM : AMBER;
        fCtx!.lineWidth = 1.1;
        fCtx!.globalAlpha = s.a * tw * pA;
        fCtx!.beginPath();
        fCtx!.moveTo(px, py);
        fCtx!.lineTo(px + dx, py + dy);
        fCtx!.stroke();
      }

      for (let i = burstSparks.length - 1; i >= 0; i--) {
        const sp = burstSparks[i];
        sp.life += dt;
        if (sp.life >= sp.maxLife) {
          burstSparks.splice(i, 1);
          continue;
        }
        sp.x += sp.vx * dt;
        sp.y += sp.vy * dt;
        sp.vx *= 0.95;
        sp.vy *= 0.95;
        const fade = 1 - sp.life / sp.maxLife;
        const spd = Math.hypot(sp.vx, sp.vy) || 1;
        const nx = sp.vx / spd;
        const ny = sp.vy / spd;
        const slen = sp.len * fade;
        fCtx!.strokeStyle = sp.cream ? CREAM : AMBER;
        fCtx!.lineWidth = sp.w * fade;
        fCtx!.globalAlpha = fade * 0.96 * alpha;
        fCtx!.beginPath();
        fCtx!.moveTo(sp.x, sp.y);
        fCtx!.lineTo(sp.x - nx * slen, sp.y - ny * slen);
        fCtx!.stroke();
      }

      const lockIn = seg(t, 5.05, 5.65);
      const lockOut = seg(t, 5.82, 6.95);
      if (lockIn > 0 && lockOut < 1) {
        const snap = easeOutQuint(lockIn);
        const fadeOut = 1 - easeSilk(lockOut);
        const pad = lerp(34, 11, snap);
        const arm = 22 + 14 * snap;
        const x0 = B.x - pad;
        const y0 = B.y - pad;
        const x1 = B.x + B.w + pad;
        const y1 = B.y + B.h + pad;
        const la = Math.min(1, lockIn * 2.4) * fadeOut * alpha;

        fCtx!.strokeStyle = COPPER;
        fCtx!.lineWidth = 5.0;
        fCtx!.globalAlpha = la * 0.36;
        drawCorners(x0, y0, x1, y1, arm);

        fCtx!.strokeStyle = CREAM;
        fCtx!.lineWidth = 2.0;
        fCtx!.globalAlpha = la * 0.94;
        drawCorners(x0, y0, x1, y1, arm);

        const flare = Math.sin(seg(t, 5.35, 6.45) * Math.PI);
        if (flare > 0) {
          fCtx!.strokeStyle = AMBER;
          fCtx!.lineWidth = 4.0;
          fCtx!.globalAlpha = flare * 0.42 * alpha;
          fCtx!.strokeRect(B.x - 6, B.y - 6, B.w + 12, B.h + 12);

          fCtx!.strokeStyle = CREAM;
          fCtx!.lineWidth = 1.2;
          fCtx!.globalAlpha = flare * 0.74 * alpha;
          fCtx!.strokeRect(B.x - 6, B.y - 6, B.w + 12, B.h + 12);
        }
      }

      const gp = seg(t, 5.4, 6.2);
      if (gp > 0 && gp < 1) {
        const ga = Math.sin(gp * Math.PI) * 0.5 * alpha;
        fCtx!.save();
        fCtx!.beginPath();
        fCtx!.rect(B.x, B.y, B.w, B.h);
        fCtx!.clip();
        const sx = B.x + lerp(-B.w * 0.5, B.w * 1.5, easeSilk(gp));
        fCtx!.translate(sx, B.y + B.h * 0.5);
        fCtx!.rotate(-0.42);
        const sg = fCtx!.createLinearGradient(-56, 0, 56, 0);
        sg.addColorStop(0, "rgba(255,244,230,0)");
        sg.addColorStop(0.38, `rgba(232,168,108,${(ga * 0.36).toFixed(3)})`);
        sg.addColorStop(0.5, `rgba(255,244,230,${ga.toFixed(3)})`);
        sg.addColorStop(0.62, `rgba(232,168,108,${(ga * 0.36).toFixed(3)})`);
        sg.addColorStop(1, "rgba(255,244,230,0)");
        fCtx!.fillStyle = sg;
        fCtx!.fillRect(-56, -B.h, 112, B.h * 2);
        fCtx!.restore();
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
        const ins = (exitP * 50).toFixed(2);
        card!.style.clipPath = `inset(${ins}% 0% ${ins}% 0%)`;
        put(card!, "opacity", "cdO", (1 - exitP * 0.85).toFixed(3));
      } else {
        card!.style.clipPath = "none";
        put(card!, "opacity", "cdO", "1");
      }

      if (!eyeBurstOnce && t >= 1.52) {
        eyeBurstOnce = true;
        spawnEmberBurst(0.22, 0.3, 12, 82);
      }
      if (!slashedOnce && t >= 3.3) {
        slashedOnce = true;
        spawnEmberBurst(0.58, 0.66, 44, 210);
      }

      let sx = 0;
      let sy = 0;
      if (!rm) {
        if (t > 3.28 && t < 3.78) {
          const k = 1 - seg(t, 3.28, 3.78);
          sx += Math.sin(t * 86) * 3.6 * k;
          sy += Math.cos(t * 70) * 2.6 * k;
        }
        if (t > 5.36 && t < 5.72) {
          const k = 1 - seg(t, 5.36, 5.72);
          sx += Math.sin(t * 92) * 1.6 * k;
          sy += Math.cos(t * 74) * 1.2 * k;
        }
      }

      put(
        mangaStage!,
        "opacity",
        "msO",
        (easeOutCubic(seg(t, 0.25, 0.9)) * (1 - exitP * 0.6)).toFixed(3),
      );
      put(
        mangaStage!,
        "transform",
        "msT",
        `translate3d(calc(-50% + ${sx.toFixed(2)}px),${sy.toFixed(2)}px,0)`,
      );

      const decoO = (easeOutCubic(seg(t, 0.35, 1.35)) * (1 - exitP)).toFixed(3);
      for (let i = 0; i < 4; i++) {
        put(cornerEls[i], "opacity", `pc${i}`, decoO);
      }

      let flashPeak = 0;
      for (let i = 0; i < 4; i++) {
        const b = PANEL_BEATS[i];
        const p = rm ? 1 : easeOutQuint(seg(t, b.t0, b.t1));
        const settleScale = rm ? 1 : 1 + (1 - p) * 0.048;
        put(panelEls[i], "opacity", `piO${i}`, p.toFixed(3));
        put(
          panelEls[i],
          "transform",
          `piS${i}`,
          `scale(${settleScale.toFixed(4)})`,
        );
        if (!rm) {
          const fl = seg(t, b.t0 + 0.02, b.t0 + 0.38);
          if (fl > 0 && fl < 1) {
            flashPeak = Math.max(
              flashPeak,
              Math.sin(fl * Math.PI) * (i === 3 ? 0.38 : 0.14),
            );
          }
        }
      }
      put(cutFlash!, "opacity", "cfO", flashPeak.toFixed(3));

      put(
        hudTop!,
        "opacity",
        "htO",
        easeOutCubic(seg(t, 0.25, 1.35)).toFixed(3),
      );
      put(
        hudBottom!,
        "opacity",
        "hbO",
        easeOutCubic(seg(t, 0.35, 1.45)).toFixed(3),
      );

      const tiIn = easeOutQuint(seg(t, 0.28, 1.65));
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
        `${(seg(t, 0.9, 5.8) * 100).toFixed(1)}% 0`,
      );

      const ruIn = easeSilk(seg(t, 0.65, 1.95));
      put(ruleLine!, "opacity", "ruO", ruIn.toFixed(3));
      put(ruleLine!, "transform", "ruT", `scaleX(${ruIn.toFixed(3)})`);

      const piIn = easeOutQuint(seg(t, 1.4, 2.2));
      put(rulePip!, "opacity", "piO", piIn.toFixed(3));
      put(
        rulePip!,
        "transform",
        "piT",
        `rotate(45deg) scale(${piIn.toFixed(3)})`,
      );

      const suIn = easeOutQuint(seg(t, 0.85, 1.95));
      put(subtitle!, "opacity", "suO", suIn.toFixed(3));
      put(
        subtitle!,
        "transform",
        "suT",
        `translate3d(0,${((1 - suIn) * 8).toFixed(2)}px,0)`,
      );

      const phase = t < 1.5 ? 0 : t < 5.05 ? 1 : 2;
      if (phase !== lastPhase) {
        lastPhase = phase;
        barState!.textContent = PHASES[phase];
        flash(barState!);
        barState!.classList.toggle(styles.locked, phase === 2);
      }

      const pctP = easeSilk(seg(t, 0.45, 5.75));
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
      drawFrontFX(t, dt, liveAlpha * (1 - exitP * 0.6));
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
      cFront!.width = 0;
      cFront!.height = 0;
      bokeh = [];
      dust = [];
      embers = [];
      sparkStreaks = [];
      rainRays = [];
      burstSparks = [];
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
      eyeBurstOnce = false;
      slashedOnce = false;
      finished = false;
      elapsed = rm ? 6.0 : 0;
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

    startEntrance();

    return cleanup;
  }, []);

  if (typeof document === "undefined") return null;

  return createPortal(
    <section
      ref={cardRef}
      className={styles.card}
      dir="rtl"
      aria-label="دخولية مخرج المانجا"
      aria-hidden={!reducedMotion}
    >
      <div ref={stageBgRef} className={styles.stageBg} />
      <canvas
        ref={cBackRef}
        className={`${styles.canvas} ${styles.fxBack}`}
        aria-hidden="true"
      />
      <div ref={mangaStageRef} className={styles.mangaStage}>
        <div className={styles.plateOuter} />
        <div
          ref={(el) => {
            cornerRefs.current[0] = el;
          }}
          className={`${styles.pCorner} ${styles.pcTl}`}
        />
        <div
          ref={(el) => {
            cornerRefs.current[1] = el;
          }}
          className={`${styles.pCorner} ${styles.pcTr}`}
        />
        <div
          ref={(el) => {
            cornerRefs.current[2] = el;
          }}
          className={`${styles.pCorner} ${styles.pcBl}`}
        />
        <div
          ref={(el) => {
            cornerRefs.current[3] = el;
          }}
          className={`${styles.pCorner} ${styles.pcBr}`}
        />
        <div className={styles.mangaFrame}>
          {[0, 1, 2, 3].map((idx) => (
            // eslint-disable-next-line @next/next/no-img-element
            <img
              key={idx}
              ref={(el) => {
                panelImgRefs.current[idx] = el;
              }}
              className={styles.mangaImg}
              alt=""
              src={MANGA_SRC}
            />
          ))}
          <div ref={cutFlashRef} className={styles.cutFlash} />
        </div>
      </div>
      <div className={styles.contentWrap}>
        <div ref={hudTopRef} className={styles.hudTop}>
          <span>ORIGIN · 06</span>
          <span>MANGA DIRECTOR</span>
        </div>
        <div ref={heroRef} className={styles.hero}>
          <div ref={heroGlowRef} className={styles.heroGlow} />
          <div ref={titleBoxRef} className={styles.titleBox}>
            <h1 ref={titleTextRef} className={styles.titleText}>
              مخرج المانجا
            </h1>
          </div>
          <div className={styles.ruleWrap}>
            <div ref={ruleLineRef} className={styles.ruleLine} />
            <div ref={rulePipRef} className={styles.rulePip} />
          </div>
          <p ref={subtitleRef} className={styles.subtitle}>
            ارسم اللقطة قبل أن تُكتب
          </p>
        </div>
        <div ref={hudBottomRef} className={styles.hudBottom}>
          <div className={styles.barMeta}>
            <span
              ref={barStateRef}
              className={styles.barState}
              aria-live="polite"
            >
              STORYBOARD · SKETCHING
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
