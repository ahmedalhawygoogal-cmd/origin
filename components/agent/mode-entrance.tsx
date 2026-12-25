"use client";

import { memo, useEffect, useRef, useState } from "react";
import { createPortal } from "react-dom";

const DURATION_MS = 4000;
const REDUCED_DURATION_MS = 900;
const MAX_DPR = 1.5;

const DUST_COUNT = 100;
const HERO_BACK_COUNT = 68;
const FOREGROUND_COUNT = 16;
const GLINT_COUNT = 26;
const SPRAY_POOL_SIZE = 72;
const HAZE_BAND_COUNT = 3;

const COLOR_HEX = ["#FFFDF2", "#F6E4BE", "#E8C27A", "#C9A063"] as const;

type DustGrain = {
  x: number;
  y: number;
  vx: number;
  vy: number;
  size: number;
  alpha: number;
  phase: number;
  freq: number;
  colorIdx: number;
  spriteIdx: number;
};

type SandStreak = {
  x: number;
  y: number;
  vx: number;
  vy: number;
  length: number;
  width: number;
  alpha: number;
  phase: number;
  colorIdx: number;
};

type DiamondGlint = {
  x: number;
  y: number;
  vx: number;
  vy: number;
  size: number;
  alpha: number;
  phase: number;
  speed: number;
  colorIdx: number;
};

type SprayParticle = {
  active: boolean;
  x: number;
  y: number;
  vx: number;
  vy: number;
  size: number;
  life: number;
  maxLife: number;
  colorIdx: number;
  isGlint: boolean;
  alpha: number;
};

type HazeBand = {
  x: number;
  y: number;
  w: number;
  h: number;
  vx: number;
  vy: number;
  alpha: number;
  angle: number;
};

type GustSheet = {
  startSec: number;
  durationSec: number;
  yRatio: number;
  heightRatio: number;
  peakAlpha: number;
  angle: number;
};

const GUST_SHEETS: GustSheet[] = [
  { startSec: 0.0, durationSec: 0.95, yRatio: 0.56, heightRatio: 0.44, peakAlpha: 0.24, angle: -0.14 },
  { startSec: 0.42, durationSec: 1.05, yRatio: 0.48, heightRatio: 0.36, peakAlpha: 0.22, angle: -0.12 },
  { startSec: 1.32, durationSec: 1.0, yRatio: 0.42, heightRatio: 0.3, peakAlpha: 0.16, angle: -0.1 },
  { startSec: 2.15, durationSec: 0.95, yRatio: 0.58, heightRatio: 0.34, peakAlpha: 0.14, angle: -0.13 },
  { startSec: 2.75, durationSec: 1.18, yRatio: 0.5, heightRatio: 0.58, peakAlpha: 0.3, angle: -0.11 },
];

type TitleBox = {
  left: number;
  top: number;
  right: number;
  bottom: number;
  cx: number;
  cy: number;
  halfW: number;
  halfH: number;
  ready: boolean;
};

function clamp01(v: number): number {
  return v <= 0 ? 0 : v >= 1 ? 1 : v;
}

function easeOutCubic(t: number): number {
  const u = 1 - clamp01(t);
  return 1 - u * u * u;
}

function easeInOutCubic(t: number): number {
  const x = clamp01(t);
  return x < 0.5 ? 4 * x * x * x : 1 - Math.pow(-2 * x + 2, 3) / 2;
}

function easeOutQuart(t: number): number {
  const u = 1 - clamp01(t);
  return 1 - u * u * u * u;
}

function easeOutBack(t: number): number {
  const x = clamp01(t);
  const c1 = 1.45;
  const c3 = c1 + 1;
  return 1 + c3 * Math.pow(x - 1, 3) + c1 * Math.pow(x - 1, 2);
}

function randRange(min: number, max: number): number {
  return min + Math.random() * (max - min);
}

function createHazeSprite(): HTMLCanvasElement {
  const c = document.createElement("canvas");
  c.width = 256;
  c.height = 128;
  const ctx = c.getContext("2d");
  if (!ctx) return c;
  ctx.save();
  ctx.scale(2, 1);
  const grad = ctx.createRadialGradient(64, 64, 4, 64, 64, 64);
  grad.addColorStop(0, "rgba(232, 194, 122, 0.34)");
  grad.addColorStop(0.35, "rgba(201, 160, 99, 0.16)");
  grad.addColorStop(0.7, "rgba(201, 160, 99, 0.05)");
  grad.addColorStop(1, "rgba(201, 160, 99, 0)");
  ctx.fillStyle = grad;
  ctx.fillRect(0, 0, 128, 128);
  ctx.restore();
  return c;
}

function createDotSprite(hex: string): HTMLCanvasElement {
  const c = document.createElement("canvas");
  c.width = 24;
  c.height = 24;
  const ctx = c.getContext("2d");
  if (!ctx) return c;
  const grad = ctx.createRadialGradient(12, 12, 0, 12, 12, 12);
  grad.addColorStop(0, "#FFFDF2");
  grad.addColorStop(0.28, hex);
  grad.addColorStop(0.65, hex + "66");
  grad.addColorStop(1, hex + "00");
  ctx.fillStyle = grad;
  ctx.fillRect(0, 0, 24, 24);
  return c;
}

function drawTaperedStreak(
  ctx: CanvasRenderingContext2D,
  x: number,
  y: number,
  vx: number,
  vy: number,
  length: number,
  width: number,
  alpha: number,
  colorHex: string,
): void {
  if (alpha <= 0.01) return;
  const mag = Math.hypot(vx, vy) || 1;
  const nx = vx / mag;
  const ny = vy / mag;
  const px = -ny * (width * 0.5);
  const py = nx * (width * 0.5);
  const tailX = x - nx * length;
  const tailY = y - ny * length;

  // Tail (low alpha)
  ctx.globalAlpha = alpha * 0.3;
  ctx.fillStyle = colorHex;
  ctx.beginPath();
  ctx.moveTo(x + px, y + py);
  ctx.lineTo(tailX, tailY);
  ctx.lineTo(x - px, y - py);
  ctx.closePath();
  ctx.fill();

  // Bright leading head segment
  const midX = x - nx * (length * 0.38);
  const midY = y - ny * (length * 0.38);
  ctx.globalAlpha = alpha * 0.92;
  ctx.beginPath();
  ctx.moveTo(x + nx * 1.6, y + ny * 1.6);
  ctx.lineTo(x + px * 1.05, y + py * 1.05);
  ctx.lineTo(midX, midY);
  ctx.lineTo(x - px * 1.05, y - py * 1.05);
  ctx.closePath();
  ctx.fill();
}

function drawDiamondGlint(
  ctx: CanvasRenderingContext2D,
  x: number,
  y: number,
  size: number,
  alpha: number,
  colorHex: string,
): void {
  if (alpha <= 0.01 || size <= 0.5) return;
  const inner = size * 0.24;
  ctx.globalAlpha = alpha;
  ctx.fillStyle = colorHex;
  ctx.beginPath();
  ctx.moveTo(x, y - size);
  ctx.lineTo(x + inner, y - inner);
  ctx.lineTo(x + size, y);
  ctx.lineTo(x + inner, y + inner);
  ctx.lineTo(x, y + size);
  ctx.lineTo(x - inner, y + inner);
  ctx.lineTo(x - size, y);
  ctx.lineTo(x - inner, y - inner);
  ctx.closePath();
  ctx.fill();
}

/**
 * Computes vertical deflection around the live title bounding box and slight
 * alpha dimming inside it so "حُرّ" stays razor-sharp against the storm.
 */
function applyTitleWindField(
  x: number,
  y: number,
  box: TitleBox,
  padX: number,
  padY: number,
): { deflectY: number; alphaMul: number } {
  if (!box.ready) return { deflectY: 0, alphaMul: 1 };
  const dx = (x - box.cx) / (box.halfW + padX);
  const dy = (y - box.cy) / (box.halfH + padY);
  const distSq = dx * dx + dy * dy;
  if (distSq >= 1.25) return { deflectY: 0, alphaMul: 1 };

  const falloff = Math.max(0, 1 - distSq / 1.25);
  const sign = y < box.cy ? -1 : 1;
  const deflectY = sign * falloff * falloff * (box.halfH * 0.42);
  const insideCore = Math.abs(dx) < 0.88 && Math.abs(dy) < 0.78;
  const alphaMul = insideCore ? 0.24 + (1 - falloff) * 0.32 : 1 - falloff * 0.22;
  return { deflectY, alphaMul };
}

function buildFeatheredMask(progress: number): string {
  // Sweeps right-to-left: progress 0 = fully hidden, progress 1 = fully shown.
  const lead = (1 - progress) * 124 - 12;
  const softStart = Math.max(-20, lead - 10);
  const softEnd = Math.min(120, lead + 12);
  return `linear-gradient(90deg, rgba(0,0,0,0) 0%, rgba(0,0,0,0) ${softStart.toFixed(1)}%, rgba(0,0,0,0.45) ${lead.toFixed(1)}%, rgba(0,0,0,1) ${softEnd.toFixed(1)}%, rgba(0,0,0,1) 100%)`;
}

function buildDissolveMask(progress: number): string {
  // Sweeps right-to-left: progress 0 = fully visible, progress 1 = fully dissolved.
  const lead = (1 - progress) * 124 - 12;
  const softStart = Math.max(-20, lead - 12);
  const softEnd = Math.min(120, lead + 10);
  return `linear-gradient(90deg, rgba(0,0,0,1) 0%, rgba(0,0,0,1) ${softStart.toFixed(1)}%, rgba(0,0,0,0.45) ${lead.toFixed(1)}%, rgba(0,0,0,0) ${softEnd.toFixed(1)}%, rgba(0,0,0,0) 100%)`;
}

/**
 * 60fps Dual-Canvas Golden Sandstorm Title Card for `free` ("حُرّ") mode.
 * Normal alpha compositing only; zero filter:blur, zero backdrop-filter,
 * zero mix-blend-mode, zero 3D flips, zero exit zoom.
 */
export const FreeModeEntrance = memo(function FreeModeEntrance({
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
  onCompleteRef.current = onComplete;

  const rootRef = useRef<HTMLDivElement>(null);
  const bgRef = useRef<HTMLDivElement>(null);
  const backCanvasRef = useRef<HTMLCanvasElement>(null);
  const frontCanvasRef = useRef<HTMLCanvasElement>(null);
  const glowRef = useRef<HTMLDivElement>(null);
  const railTopRef = useRef<HTMLDivElement>(null);
  const railBottomRef = useRef<HTMLDivElement>(null);
  const railGlintTopRef = useRef<HTMLSpanElement>(null);
  const railGlintBottomRef = useRef<HTMLSpanElement>(null);
  const stackRef = useRef<HTMLDivElement>(null);
  const crestRef = useRef<HTMLDivElement>(null);
  const titleWrapRef = useRef<HTMLDivElement>(null);
  const titleRef = useRef<HTMLHeadingElement>(null);
  const ruleRef = useRef<HTMLDivElement>(null);
  const subtitleRef = useRef<HTMLParagraphElement>(null);

  useEffect(() => {
    if (typeof window === "undefined") return;
    const isReduced =
      typeof window.matchMedia === "function" &&
      window.matchMedia("(prefers-reduced-motion: reduce)").matches;
    if (isReduced !== reducedMotion) {
      setReducedMotion(isReduced);
    }

    if (isReduced) {
      const timer = window.setTimeout(() => {
        onCompleteRef.current();
      }, REDUCED_DURATION_MS + 40);
      return () => {
        window.clearTimeout(timer);
      };
    }

    const backCanvas = backCanvasRef.current;
    const frontCanvas = frontCanvasRef.current;
    const bgEl = bgRef.current;
    const glowEl = glowRef.current;
    const railTopEl = railTopRef.current;
    const railBottomEl = railBottomRef.current;
    const railGlintTopEl = railGlintTopRef.current;
    const railGlintBottomEl = railGlintBottomRef.current;
    const stackEl = stackRef.current;
    const crestEl = crestRef.current;
    const titleWrapEl = titleWrapRef.current;
    const titleEl = titleRef.current;
    const ruleEl = ruleRef.current;
    const subtitleEl = subtitleRef.current;

    if (!backCanvas || !frontCanvas) {
      onCompleteRef.current();
      return;
    }

    const backCtx = backCanvas.getContext("2d", { alpha: true });
    const frontCtx = frontCanvas.getContext("2d", { alpha: true });
    if (!backCtx || !frontCtx) {
      onCompleteRef.current();
      return;
    }

    let w = window.innerWidth;
    let h = window.innerHeight;
    let dpr = Math.min(window.devicePixelRatio || 1, MAX_DPR);

    const resize = () => {
      w = window.innerWidth;
      h = window.innerHeight;
      dpr = Math.min(window.devicePixelRatio || 1, MAX_DPR);
      backCanvas.width = Math.max(1, Math.floor(w * dpr));
      backCanvas.height = Math.max(1, Math.floor(h * dpr));
      frontCanvas.width = Math.max(1, Math.floor(w * dpr));
      frontCanvas.height = Math.max(1, Math.floor(h * dpr));
      backCtx.setTransform(dpr, 0, 0, dpr, 0, 0);
      frontCtx.setTransform(dpr, 0, 0, dpr, 0, 0);
    };

    const titleBox: TitleBox = {
      left: w * 0.3,
      top: h * 0.36,
      right: w * 0.7,
      bottom: h * 0.62,
      cx: w * 0.5,
      cy: h * 0.49,
      halfW: w * 0.2,
      halfH: h * 0.13,
      ready: false,
    };

    const measureTitle = () => {
      if (!titleEl) return;
      const r = titleEl.getBoundingClientRect();
      if (r.width < 10 || r.height < 10) return;
      titleBox.left = r.left;
      titleBox.top = r.top;
      titleBox.right = r.right;
      titleBox.bottom = r.bottom;
      titleBox.cx = r.left + r.width * 0.5;
      titleBox.cy = r.top + r.height * 0.52;
      titleBox.halfW = r.width * 0.5;
      titleBox.halfH = r.height * 0.42;
      titleBox.ready = true;
    };

    resize();
    measureTitle();

    if (typeof document !== "undefined" && document.fonts?.ready) {
      void document.fonts.ready.then(() => {
        if (!disposed) measureTitle();
      });
    }

    const handleResize = () => {
      resize();
      measureTitle();
    };
    window.addEventListener("resize", handleResize);

    // Pre-render soft sprites once (normal alpha compositing, zero blur filter).
    let hazeSprite: HTMLCanvasElement | null = createHazeSprite();
    let dotSprites: HTMLCanvasElement[] | null = [
      createDotSprite("#F6E4BE"),
      createDotSprite("#E8C27A"),
      createDotSprite("#C9A063"),
    ];

    // Allocate particle pools.
    let dust: DustGrain[] | null = Array.from({ length: DUST_COUNT }, () => ({
      x: Math.random() * w * 1.25,
      y: Math.random() * h * 1.15,
      vx: -randRange(75, 190),
      vy: -randRange(18, 62),
      size: randRange(1.4, 3.8),
      alpha: randRange(0.22, 0.62),
      phase: Math.random() * Math.PI * 2,
      freq: randRange(1.4, 3.4),
      colorIdx: Math.floor(Math.random() * COLOR_HEX.length),
      spriteIdx: Math.floor(Math.random() * 3),
    }));

    let heroBack: SandStreak[] | null = Array.from({ length: HERO_BACK_COUNT }, () => ({
      x: Math.random() * w * 1.4,
      y: Math.random() * h * 1.25,
      vx: -randRange(320, 680),
      vy: -randRange(68, 175),
      length: randRange(22, 68),
      width: randRange(1.1, 2.5),
      alpha: randRange(0.26, 0.68),
      phase: Math.random() * Math.PI * 2,
      colorIdx: Math.random() < 0.35 ? 1 : Math.random() < 0.72 ? 2 : 3,
    }));

    let foreground: SandStreak[] | null = Array.from({ length: FOREGROUND_COUNT }, () => ({
      x: w * randRange(0.2, 1.45),
      y: h * randRange(0.05, 1.15),
      vx: -randRange(580, 1080),
      vy: -randRange(110, 260),
      length: randRange(44, 118),
      width: randRange(1.4, 3.0),
      alpha: randRange(0.32, 0.74),
      phase: Math.random() * Math.PI * 2,
      colorIdx: Math.random() < 0.45 ? 0 : 1,
    }));

    let glints: DiamondGlint[] | null = Array.from({ length: GLINT_COUNT }, () => ({
      x: Math.random() * w * 1.15,
      y: Math.random() * h,
      vx: -randRange(110, 290),
      vy: -randRange(26, 86),
      size: randRange(3.2, 7.2),
      alpha: randRange(0.45, 0.95),
      phase: Math.random() * Math.PI * 2,
      speed: randRange(4.5, 9.2),
      colorIdx: Math.random() < 0.55 ? 0 : 1,
    }));

    let hazeBands: HazeBand[] | null = Array.from({ length: HAZE_BAND_COUNT }, (_, i) => ({
      x: w * (0.25 + i * 0.42),
      y: h * (0.28 + i * 0.22),
      w: w * randRange(0.62, 0.92),
      h: h * randRange(0.22, 0.36),
      vx: -randRange(95, 165),
      vy: -randRange(16, 36),
      alpha: randRange(0.14, 0.24),
      angle: -0.11 - i * 0.02,
    }));

    let sprayPool: SprayParticle[] | null = Array.from({ length: SPRAY_POOL_SIZE }, () => ({
      active: false,
      x: 0,
      y: 0,
      vx: 0,
      vy: 0,
      size: 2,
      life: 0,
      maxLife: 1,
      colorIdx: 1,
      isGlint: false,
      alpha: 0,
    }));

    let sprayCursor = 0;
    const spawnSpray = (edgeX: number, topY: number, bottomY: number, count: number, boost: number) => {
      if (!sprayPool) return;
      for (let i = 0; i < count; i++) {
        const slot = sprayPool[sprayCursor];
        sprayCursor = (sprayCursor + 1) % SPRAY_POOL_SIZE;
        slot.active = true;
        slot.x = edgeX + randRange(-8, 12);
        slot.y = randRange(topY, bottomY);
        slot.vx = -randRange(180, 520) * boost;
        slot.vy = randRange(-140, 70) * boost;
        slot.size = randRange(1.8, 5.2);
        slot.life = 0;
        slot.maxLife = randRange(0.42, 0.95);
        slot.colorIdx = Math.random() < 0.35 ? 0 : Math.random() < 0.72 ? 1 : 2;
        slot.isGlint = Math.random() < 0.28;
        slot.alpha = randRange(0.62, 0.98);
      }
    };

    let rafId = 0;
    let disposed = false;
    let completed = false;
    const startMs = performance.now();
    let prevMs = startMs;
    let sprayAccumulator = 0;

    const cleanup = () => {
      if (disposed) return;
      disposed = true;
      if (rafId) {
        window.cancelAnimationFrame(rafId);
        rafId = 0;
      }
      window.removeEventListener("resize", handleResize);
      // Release both canvas backing stores completely.
      backCanvas.width = 0;
      backCanvas.height = 0;
      frontCanvas.width = 0;
      frontCanvas.height = 0;
      hazeSprite = null;
      dotSprites = null;
      dust = null;
      heroBack = null;
      foreground = null;
      glints = null;
      hazeBands = null;
      sprayPool = null;
    };

    const tick = (nowMs: number) => {
      if (disposed) return;
      const elapsedMs = nowMs - startMs;
      const dt = Math.min(0.05, Math.max(0.001, (nowMs - prevMs) * 0.001));
      prevMs = nowMs;
      const sec = elapsedMs * 0.001;

      if (elapsedMs >= DURATION_MS) {
        cleanup();
        if (!completed) {
          completed = true;
          onCompleteRef.current();
        }
        return;
      }

      // Compute storm speed multiplier across the 4.0s timeline.
      let gustMul = 1.0;
      if (sec < 0.45) {
        gustMul = 1.15 + (1 - sec / 0.45) * 0.65;
      } else if (sec >= 2.75) {
        gustMul = 1.0 + easeInOutCubic((sec - 2.75) / 0.65) * 1.45;
      }

      // Global particle fade-out cleanly over final 0.55s.
      const stormFadeIn = easeOutCubic(sec / 0.36);
      const stormFadeOut = sec > 3.35 ? 1 - easeInOutCubic((sec - 3.35) / 0.62) : 1;
      const stormAlpha = stormFadeIn * stormFadeOut;

      // ── 1) Obsidian stage bg: fade in (0–0.45s), feathered RTL wipe exit (2.75–4.00s) ──
      if (bgEl) {
        const bgIn = easeOutCubic(sec / 0.45);
        if (sec < 2.75) {
          bgEl.style.opacity = bgIn.toFixed(3);
          bgEl.style.maskPosition = "0% 0%";
          bgEl.style.webkitMaskPosition = "0% 0%";
        } else {
          const wipeP = easeInOutCubic((sec - 2.75) / 1.15);
          bgEl.style.opacity = "1";
          const pos = `${(wipeP * 100).toFixed(2)}% 0%`;
          bgEl.style.maskPosition = pos;
          bgEl.style.webkitMaskPosition = pos;
        }
      }

      // ── 2) Champagne radial glow pulsing gently once during foil sweep ──
      if (glowEl) {
        const glowIn = easeOutCubic((sec - 0.35) / 0.85);
        const pulse =
          sec >= 1.18 && sec <= 2.65
            ? Math.sin(((sec - 1.18) / 1.47) * Math.PI) * 0.35
            : 0;
        const glowOut = sec > 2.75 ? 1 - easeInOutCubic((sec - 2.75) / 0.95) : 1;
        glowEl.style.opacity = ((0.65 * glowIn + pulse) * glowOut).toFixed(3);
      }

      // ── 3) Lateral exit shift (-52px left, CONSTANT scale(1) — NO zoom!) ──
      const exitP = sec > 2.75 ? easeInOutCubic((sec - 2.75) / 1.18) : 0;
      const driftX = -52 * exitP;

      if (stackEl) {
        stackEl.style.transform = `translate3d(${driftX.toFixed(2)}px, 0, 0)`;
        const stackOut = sec > 3.25 ? 1 - easeInOutCubic((sec - 3.25) / 0.65) : 1;
        stackEl.style.opacity = stackOut.toFixed(3);
      }

      // ── 4) Top & bottom gold hairline rails with traveling glint ──
      const railDraw = easeOutCubic((sec - 0.14) / 0.72);
      const railFade = sec > 2.78 ? 1 - easeInOutCubic((sec - 2.78) / 0.92) : 1;
      const railTransform = `translate3d(${driftX.toFixed(2)}px, 0, 0) scaleX(${railDraw.toFixed(4)})`;
      if (railTopEl) {
        railTopEl.style.opacity = (railDraw * railFade).toFixed(3);
        railTopEl.style.transform = railTransform;
      }
      if (railBottomEl) {
        railBottomEl.style.opacity = (railDraw * railFade).toFixed(3);
        railBottomEl.style.transform = railTransform;
      }
      if (railGlintTopEl && railGlintBottomEl) {
        const gp = clamp01((sec - 1.05) / 1.55);
        const glintAlpha = sec >= 1.05 && sec <= 2.6 ? Math.sin(gp * Math.PI) : 0;
        const gx = `${(110 - gp * 120).toFixed(1)}%`;
        railGlintTopEl.style.left = gx;
        railGlintTopEl.style.opacity = glintAlpha.toFixed(3);
        railGlintBottomEl.style.left = `${(-10 + gp * 120).toFixed(1)}%`;
        railGlintBottomEl.style.opacity = glintAlpha.toFixed(3);
      }

      // ── 5) Crest pop, horizon rule, subtitle settle ──
      if (crestEl) {
        const cp = clamp01((sec - 0.42) / 0.52);
        const scale = cp === 0 ? 0.2 : easeOutBack(cp);
        const alpha = easeOutCubic(cp) * (sec > 2.78 ? 1 - easeInOutCubic((sec - 2.78) / 0.65) : 1);
        crestEl.style.opacity = alpha.toFixed(3);
        crestEl.style.transform = `translate3d(0, ${((1 - easeOutCubic(cp)) * 10).toFixed(2)}px, 0) scale(${scale.toFixed(3)})`;
      }

      if (ruleEl) {
        const rp = easeOutQuart((sec - 0.72) / 0.64);
        const rFade = sec > 2.8 ? 1 - easeInOutCubic((sec - 2.8) / 0.72) : 1;
        ruleEl.style.opacity = (rp * rFade).toFixed(3);
        ruleEl.style.transform = `scaleX(${rp.toFixed(4)})`;
      }

      if (subtitleEl) {
        const sp = easeOutCubic((sec - 0.88) / 0.56);
        const sFade = sec > 2.82 ? 1 - easeInOutCubic((sec - 2.82) / 0.74) : 1;
        subtitleEl.style.opacity = (sp * sFade).toFixed(3);
        subtitleEl.style.transform = `translate3d(0, ${((1 - sp) * 12).toFixed(2)}px, 0)`;
      }

      // ── 6) Title «حُرّ» right-to-left erosion reveal, foil sheen & dissolve ──
      if (titleWrapEl && titleEl) {
        if (sec < 0.4) {
          titleWrapEl.style.opacity = "0";
        } else if (sec <= 1.42) {
          titleWrapEl.style.opacity = "1";
          const revP = easeOutCubic((sec - 0.4) / 1.0);
          const mask = buildFeatheredMask(revP);
          titleWrapEl.style.maskImage = mask;
          titleWrapEl.style.webkitMaskImage = mask;

          // Emit golden spray stripped right off the moving reveal edge!
          if (titleBox.ready && revP > 0.04 && revP < 0.98) {
            sprayAccumulator += dt * 42;
            const emitCount = Math.floor(sprayAccumulator);
            if (emitCount > 0) {
              sprayAccumulator -= emitCount;
              const edgeX = titleBox.right - revP * (titleBox.right - titleBox.left);
              spawnSpray(edgeX, titleBox.top + 8, titleBox.bottom - 8, emitCount, 0.9);
            }
          }
        } else if (sec < 2.75) {
          titleWrapEl.style.opacity = "1";
          titleWrapEl.style.maskImage = "none";
          titleWrapEl.style.webkitMaskImage = "none";
        } else {
          const disP = easeInOutCubic((sec - 2.75) / 0.96);
          const mask = buildDissolveMask(disP);
          titleWrapEl.style.opacity = (1 - Math.max(0, (disP - 0.85) / 0.15)).toFixed(3);
          titleWrapEl.style.maskImage = mask;
          titleWrapEl.style.webkitMaskImage = mask;

          // Emit strong golden exit spray off the moving dissolve edge!
          if (titleBox.ready && disP > 0.02 && disP < 0.95) {
            sprayAccumulator += dt * 62;
            const emitCount = Math.floor(sprayAccumulator);
            if (emitCount > 0) {
              sprayAccumulator -= emitCount;
              const edgeX =
                titleBox.right + driftX - disP * (titleBox.right - titleBox.left);
              spawnSpray(edgeX, titleBox.top + 6, titleBox.bottom - 6, emitCount, 1.35);
            }
          }
        }

        // Metallic champagne foil sweep across «حُرّ» (1.18s – 2.62s)
        if (sec >= 1.18 && sec <= 2.62) {
          const fp = (sec - 1.18) / 1.44;
          const pos = (115 - easeInOutCubic(fp) * 215).toFixed(1);
          titleEl.style.backgroundPosition = `${pos}% 0%`;
        } else if (sec < 1.18) {
          titleEl.style.backgroundPosition = "115% 0%";
        } else {
          titleEl.style.backgroundPosition = "-100% 0%";
        }
      }

      // ── 7) BACK CANVAS: haze bands, gust sheets, far dust, hero back streaks ──
      backCtx.clearRect(0, 0, w, h);

      if (hazeSprite && hazeBands) {
        for (let i = 0; i < hazeBands.length; i++) {
          const b = hazeBands[i];
          b.x += b.vx * gustMul * dt;
          b.y += b.vy * gustMul * dt;
          if (b.x + b.w * 0.6 < 0) b.x = w + b.w * 0.45;
          if (b.y + b.h * 0.6 < 0) b.y = h + b.h * 0.3;
          backCtx.save();
          backCtx.translate(b.x, b.y);
          backCtx.rotate(b.angle);
          backCtx.globalAlpha = b.alpha * stormAlpha;
          backCtx.drawImage(hazeSprite, -b.w * 0.5, -b.h * 0.5, b.w, b.h);
          backCtx.restore();
        }
      }

      // Scheduled gust sheets surging across the canvas
      if (hazeSprite) {
        for (let i = 0; i < GUST_SHEETS.length; i++) {
          const g = GUST_SHEETS[i];
          const local = (sec - g.startSec) / g.durationSec;
          if (local <= 0 || local >= 1) continue;
          const envelope = Math.sin(local * Math.PI);
          const gx = w * (1.32 - easeOutCubic(local) * 1.9);
          const gy = h * (g.yRatio + (0.5 - local) * 0.14);
          const gw = w * 1.15;
          const gh = h * g.heightRatio;
          backCtx.save();
          backCtx.translate(gx, gy);
          backCtx.rotate(g.angle);
          backCtx.globalAlpha = g.peakAlpha * envelope * stormAlpha;
          backCtx.drawImage(hazeSprite, -gw * 0.5, -gh * 0.5, gw, gh);
          backCtx.restore();
        }
      }

      // Far fine dust grains (title-parting wind field)
      if (dust && dotSprites) {
        const showBox = sec > 0.35 && sec < 3.7;
        for (let i = 0; i < dust.length; i++) {
          const p = dust[i];
          const turb = Math.sin(sec * p.freq + p.phase) * 16;
          p.x += p.vx * gustMul * dt;
          p.y += (p.vy * gustMul + turb) * dt;
          if (p.x < -16) {
            p.x = w + randRange(8, 80);
            p.y = randRange(0, h * 1.15);
          }
          if (p.y < -16) {
            p.y = h + randRange(8, 50);
          }

          let drawY = p.y;
          let alphaMul = 1;
          if (showBox) {
            const wf = applyTitleWindField(p.x, p.y, titleBox, 48, 30);
            drawY += wf.deflectY;
            alphaMul = wf.alphaMul;
          }

          const sprite = dotSprites[p.spriteIdx];
          const r = p.size * 2.2;
          backCtx.globalAlpha = p.alpha * alphaMul * stormAlpha;
          backCtx.drawImage(sprite, p.x - r, drawY - r, r * 2, r * 2);
        }
      }

      // Hero back sand streaks with tapered velocity tails
      if (heroBack) {
        const showBox = sec > 0.35 && sec < 3.7;
        for (let i = 0; i < heroBack.length; i++) {
          const s = heroBack[i];
          const wave = Math.sin(sec * 2.4 + s.phase) * 14;
          s.x += s.vx * gustMul * dt;
          s.y += (s.vy * gustMul + wave) * dt;
          if (s.x < -s.length - 30 || s.y < -s.length - 30) {
            s.x = w + randRange(20, w * 0.45);
            s.y = randRange(h * 0.08, h * 1.28);
          }

          let drawY = s.y;
          let alphaMul = 1;
          if (showBox) {
            const wf = applyTitleWindField(s.x, s.y, titleBox, 64, 38);
            drawY += wf.deflectY;
            alphaMul = wf.alphaMul;
          }

          drawTaperedStreak(
            backCtx,
            s.x,
            drawY,
            s.vx * gustMul,
            s.vy * gustMul,
            s.length * (0.85 + gustMul * 0.25),
            s.width,
            s.alpha * alphaMul * stormAlpha,
            COLOR_HEX[s.colorIdx],
          );
        }
      }

      // ── 8) FRONT CANVAS: fast foreground streaks, diamond glints, pooled spray ──
      frontCtx.clearRect(0, 0, w, h);

      if (foreground) {
        for (let i = 0; i < foreground.length; i++) {
          const f = foreground[i];
          f.x += f.vx * gustMul * dt;
          f.y += f.vy * gustMul * dt;
          if (f.x < -f.length - 60 || f.y < -f.length - 60) {
            f.x = w + randRange(40, w * 0.55);
            f.y = randRange(h * 0.15, h * 1.25);
          }
          drawTaperedStreak(
            frontCtx,
            f.x,
            f.y,
            f.vx * gustMul,
            f.vy * gustMul,
            f.length * (0.85 + gustMul * 0.28),
            f.width,
            f.alpha * stormAlpha,
            COLOR_HEX[f.colorIdx],
          );
        }
      }

      if (glints) {
        for (let i = 0; i < glints.length; i++) {
          const g = glints[i];
          g.x += g.vx * gustMul * dt;
          g.y += (g.vy * gustMul + Math.sin(sec * 2.2 + g.phase) * 12) * dt;
          if (g.x < -20 || g.y < -20) {
            g.x = w + randRange(12, 120);
            g.y = randRange(0, h * 1.05);
          }
          const twinkle = 0.25 + Math.pow(0.5 + 0.5 * Math.sin(sec * g.speed + g.phase), 2) * 0.75;
          drawDiamondGlint(
            frontCtx,
            g.x,
            g.y,
            g.size * (0.72 + twinkle * 0.42),
            g.alpha * twinkle * stormAlpha,
            COLOR_HEX[g.colorIdx],
          );
        }
      }

      // Pooled 72-particle erosion & exit spray emitted directly from «حُرّ» edge
      if (sprayPool) {
        for (let i = 0; i < sprayPool.length; i++) {
          const p = sprayPool[i];
          if (!p.active) continue;
          p.life += dt;
          if (p.life >= p.maxLife) {
            p.active = false;
            continue;
          }
          p.x += p.vx * dt;
          p.y += p.vy * dt;
          p.vy += -18 * dt; // subtle upward wind lift
          const lifeRatio = 1 - p.life / p.maxLife;
          const a = p.alpha * lifeRatio * lifeRatio;

          if (p.isGlint) {
            drawDiamondGlint(
              frontCtx,
              p.x,
              p.y,
              p.size * (0.65 + lifeRatio * 0.45),
              a,
              COLOR_HEX[p.colorIdx],
            );
          } else {
            drawTaperedStreak(
              frontCtx,
              p.x,
              p.y,
              p.vx,
              p.vy,
              p.size * 5.2,
              Math.max(1.2, p.size * 0.55),
              a,
              COLOR_HEX[p.colorIdx],
            );
          }
        }
      }

      rafId = window.requestAnimationFrame(tick);
    };

    rafId = window.requestAnimationFrame(tick);
    return cleanup;
  }, [reducedMotion]);

  if (typeof document === "undefined") return null;

  return createPortal(
    <div
      ref={rootRef}
      dir="rtl"
      className={
        reducedMotion
          ? "agent-free-entrance agent-free-reduced"
          : "agent-free-entrance"
      }
      data-agent-mode="free"
      aria-hidden="true"
    >
      <div ref={bgRef} className="agent-free-bg" />

      {!reducedMotion ? (
        <canvas ref={backCanvasRef} id="sandBack" className="agent-free-sand-back" />
      ) : null}

      <div ref={glowRef} className="agent-free-glow" />

      <div ref={railTopRef} className="agent-free-rail agent-free-rail-top">
        <span ref={railGlintTopRef} className="agent-free-rail-glint" />
      </div>

      <div ref={railBottomRef} className="agent-free-rail agent-free-rail-bottom">
        <span ref={railGlintBottomRef} className="agent-free-rail-glint" />
      </div>

      <div ref={stackRef} className="agent-free-stack">
        <div ref={crestRef} className="agent-free-crest">
          <svg viewBox="0 0 28 28" aria-hidden="true" focusable="false">
            <path
              d="M14 1 L17.4 10.6 L27 14 L17.4 17.4 L14 27 L10.6 17.4 L1 14 L10.6 10.6 Z"
              fill="#F6E4BE"
            />
          </svg>
        </div>

        <div ref={titleWrapRef} className="agent-free-title-wrap">
          <h2 ref={titleRef} className="agent-free-title">
            حُرّ
          </h2>
        </div>

        <div ref={ruleRef} className="agent-free-rule">
          <span className="agent-free-rule-cap agent-free-rule-cap-start" />
          <span className="agent-free-rule-line" />
          <span className="agent-free-rule-cap agent-free-rule-cap-end" />
        </div>

        <p ref={subtitleRef} className="agent-free-subtitle">
          ابدأ حكايتك
        </p>
      </div>

      {!reducedMotion ? (
        <canvas ref={frontCanvasRef} id="sandFront" className="agent-free-sand-front" />
      ) : null}
    </div>,
    document.body,
  );
});
