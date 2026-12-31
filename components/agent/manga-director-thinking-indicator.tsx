"use client";

import { memo, useEffect, useId, useMemo, useRef, useState } from "react";
import type { AgentStep } from "@/lib/ai/agent/types";
import { formatStepLabel } from "@/components/agent/agent-labels";
import { useAppSettings } from "@/lib/settings";
import styles from "./manga-director-thinking-indicator.module.css";

export type MangaDirectorThinkingTheme = "night" | "day";
export type MangaDirectorThinkingStepState = "idle" | "active" | "done";

export interface MangaDirectorThinkingStep {
  id: string;
  title: string;
  durationSec?: number;
  state: MangaDirectorThinkingStepState;
}

export interface MangaDirectorThinkingIndicatorProps {
  steps: MangaDirectorThinkingStep[];
  activeLabel: string;
  progress?: number;
  elapsedSec?: number;
  isDone: boolean;
  theme?: MangaDirectorThinkingTheme;
  defaultOpen?: boolean;
  className?: string;
}

interface Palette {
  copper: string;
  copperDark: string;
  amber: string;
  gold: string;
  cream: string;
  deep: string;
  obsidian: string;
  bladeShadow: string;
  glowCore: string;
  glassTop: string;
  glassBounce: string;
}

interface BokehMote {
  a: number;
  r: number;
  sz: number;
  spd: number;
  ph: number;
}

const TAU = Math.PI * 2;
const MAX_DPR = 2;
const SIZE = 36;
const THINK_DURATION = 4.2;
const SETTLE_DURATION = 1.15;
const DONE_LABEL = "اكتمل التفكير";

const PAL_NIGHT: Palette = {
  copper: "#C87A3E",
  copperDark: "#8B4B1E",
  amber: "#E8A86C",
  gold: "#F4C892",
  cream: "#FFF4E6",
  deep: "#3D1E0B",
  obsidian: "#120803",
  bladeShadow: "rgba(8, 3, 1, 0.50)",
  glowCore: "rgba(244, 200, 146, 0.22)",
  glassTop: "rgba(255, 244, 230, 0.16)",
  glassBounce: "rgba(232, 168, 108, 0.15)",
};

const PAL_DAY: Palette = {
  copper: "#A85E26",
  copperDark: "#6E3914",
  amber: "#C87A3E",
  gold: "#E4A360",
  cream: "#FFF9F0",
  deep: "#47230D",
  obsidian: "#231208",
  bladeShadow: "rgba(22, 10, 4, 0.36)",
  glowCore: "rgba(200, 122, 62, 0.18)",
  glassTop: "rgba(255, 250, 242, 0.40)",
  glassBounce: "rgba(200, 122, 62, 0.16)",
};

// 6 soft parallax warm bokeh motes inside the optical chamber
const MOTES: BokehMote[] = [
  { a: 0.35, r: 0.32, sz: 0.023, spd: 0.44, ph: 0.2 },
  { a: 1.55, r: 0.21, sz: 0.016, spd: -0.36, ph: 1.4 },
  { a: 2.65, r: 0.39, sz: 0.02, spd: 0.31, ph: 2.6 },
  { a: 3.85, r: 0.27, sz: 0.015, spd: -0.49, ph: 3.9 },
  { a: 4.95, r: 0.17, sz: 0.021, spd: 0.39, ph: 5.0 },
  { a: 5.85, r: 0.34, sz: 0.014, spd: -0.28, ph: 5.9 },
];

function fmtSec(v: number): string {
  return `${Math.max(0, v).toFixed(1)}ث`;
}

function clamp01(v: number): number {
  if (!Number.isFinite(v)) return 0;
  return v < 0 ? 0 : v > 1 ? 1 : v;
}

function lerp(a: number, b: number, t: number): number {
  return a + (b - a) * t;
}

function easeInOutSine(t: number): number {
  return -(Math.cos(Math.PI * clamp01(t)) - 1) / 2;
}

function easeOutQuart(t: number): number {
  return 1 - Math.pow(1 - clamp01(t), 4);
}

function detectDocumentTheme(
  fallbackTheme: string,
): MangaDirectorThinkingTheme {
  if (typeof document !== "undefined") {
    const attr = document.documentElement.getAttribute("data-theme");
    if (attr) return attr === "dark" ? "night" : "day";
  }
  return fallbackTheme === "dark" ? "night" : "day";
}

function activeOpenFrac(t: number): number {
  const focusHunt =
    0.5 +
    0.3 * Math.sin(t * 2.05) +
    0.13 * Math.sin(t * 3.95 + 0.85) +
    0.07 * Math.cos(t * 5.6);
  return 0.22 + 0.27 * clamp01(focusHunt);
}

function activeRot(t: number): number {
  return t * 0.28 + Math.sin(t * 1.38) * 0.14;
}

// Calm, luxury Leica-lens precision settle (no flash, no sparks, no pop)
function drawIris(
  ctx: CanvasRenderingContext2D,
  t: number,
  doneP: number,
  settledNow: boolean,
  p: Palette,
  lockStartOpen: number,
  lockStartRot: number,
): void {
  const S = SIZE;
  ctx.clearRect(0, 0, S, S);
  const cx = S / 2;
  const cy = S / 2;
  const R = S * 0.382;

  // Smooth damped focus lock to exact balanced octagonal opening (0.37)
  let openFrac: number;
  let baseRot: number;
  if (doneP <= 0) {
    openFrac = activeOpenFrac(t);
    baseRot = activeRot(t);
  } else {
    const settleE = easeOutQuart(doneP);
    // Gentle close-to-center poise before resting smoothly open
    const calmDip = Math.sin(clamp01(doneP) * Math.PI) * 0.045;
    openFrac = lerp(lockStartOpen, 0.365, settleE) - calmDip;
    baseRot = lerp(lockStartRot, lockStartRot + 0.22, settleE);
  }

  // 1. Subtle warm ambient glow around barrel
  const auraAlpha = settledNow ? 0.56 : 0.72 + 0.2 * Math.sin(t * 2.1);
  const aura = ctx.createRadialGradient(cx, cy, R * 0.44, cx, cy, S * 0.495);
  aura.addColorStop(0, p.glowCore);
  aura.addColorStop(1, "rgba(0,0,0,0)");
  ctx.globalAlpha = auraAlpha;
  ctx.fillStyle = aura;
  ctx.beginPath();
  ctx.arc(cx, cy, S * 0.495, 0, TAU);
  ctx.fill();
  ctx.globalAlpha = 1;

  // 2. Machined outer barrel ring
  const rimW = Math.max(1.3, S * 0.058);
  const rimG = ctx.createLinearGradient(cx - R, cy - R, cx + R, cy + R);
  rimG.addColorStop(0, p.gold);
  rimG.addColorStop(0.32, p.amber);
  rimG.addColorStop(0.68, p.copper);
  rimG.addColorStop(1, p.copperDark);
  ctx.beginPath();
  ctx.arc(cx, cy, R, 0, TAU);
  ctx.strokeStyle = rimG;
  ctx.lineWidth = rimW;
  ctx.stroke();

  // Recessed dark lip + fine inner brass chamfer
  const innerR = R - rimW * 0.52;
  ctx.beginPath();
  ctx.arc(cx, cy, innerR, 0, TAU);
  ctx.strokeStyle = p.obsidian;
  ctx.lineWidth = Math.max(0.85, S * 0.028);
  ctx.stroke();

  ctx.beginPath();
  ctx.arc(cx, cy, innerR - S * 0.012, 0, TAU);
  ctx.strokeStyle = p.gold;
  ctx.globalAlpha = settledNow ? 0.3 : 0.26 + 0.14 * Math.sin(t * 1.9);
  ctx.lineWidth = 0.55;
  ctx.stroke();
  ctx.globalAlpha = 1;

  // Dual counter-rotating specular glints fade gently as lens settles
  const glintFade = 1 - easeInOutSine(doneP);
  if (glintFade > 0.02) {
    const g1 = t * 1.4 - Math.PI * 0.7;
    const g2 = -t * 0.85 + Math.PI * 0.35;
    ctx.lineCap = "round";

    ctx.beginPath();
    ctx.arc(cx, cy, R, g1 - 0.48, g1 + 0.48);
    ctx.strokeStyle = p.cream;
    ctx.globalAlpha = 0.62 * glintFade;
    ctx.lineWidth = rimW * 0.46;
    ctx.stroke();

    ctx.beginPath();
    ctx.arc(cx, cy, R, g2 - 0.28, g2 + 0.28);
    ctx.strokeStyle = p.gold;
    ctx.globalAlpha = 0.34 * glintFade;
    ctx.lineWidth = rimW * 0.36;
    ctx.stroke();

    ctx.globalAlpha = 1;
  }

  // 3. Clipped optical chamber
  ctx.save();
  ctx.beginPath();
  ctx.arc(cx, cy, innerR - S * 0.014, 0, TAU);
  ctx.clip();

  const backG = ctx.createRadialGradient(cx, cy, 0, cx, cy, innerR);
  backG.addColorStop(0, p.deep);
  backG.addColorStop(1, p.obsidian);
  ctx.fillStyle = backG;
  ctx.fillRect(cx - innerR, cy - innerR, innerR * 2, innerR * 2);

  // Warm optical core behind blades
  const coreGlowR = innerR * (0.48 + openFrac * 0.66);
  const coreG = ctx.createRadialGradient(cx, cy, 0, cx, cy, coreGlowR);
  coreG.addColorStop(0, p.cream);
  coreG.addColorStop(0.28, p.gold);
  coreG.addColorStop(0.64, p.copper);
  coreG.addColorStop(1, "rgba(20, 10, 4, 0)");
  ctx.globalAlpha = 0.84 + 0.1 * doneP;
  ctx.fillStyle = coreG;
  ctx.beginPath();
  ctx.arc(cx, cy, coreGlowR, 0, TAU);
  ctx.fill();
  ctx.globalAlpha = 1;

  // Soft warm bokeh motes drift to stillness during settle
  if (glintFade > 0.04) {
    for (let i = 0; i < MOTES.length; i++) {
      const m = MOTES[i];
      const a = m.a + t * m.spd;
      const dist = innerR * (m.r + 0.05 * Math.sin(t * 1.9 + m.ph));
      const mx = cx + Math.cos(a) * dist;
      const my = cy + Math.sin(a) * dist;
      const tw = 0.26 + 0.64 * (0.5 + 0.5 * Math.sin(t * 3.2 + m.ph));
      ctx.globalAlpha = tw * glintFade;
      ctx.fillStyle = i % 2 === 0 ? p.cream : p.gold;
      ctx.beginPath();
      ctx.arc(mx, my, Math.max(0.55, S * m.sz), 0, TAU);
      ctx.fill();
    }
    ctx.globalAlpha = 1;
  }

  // 4. Eight silky curved overlapping aperture blades
  const BLADES = 8;
  const xIn = innerR * Math.max(0.18, openFrac);
  const bladeBevel = Math.max(0.6, S * 0.017);

  for (let i = 0; i < BLADES; i++) {
    const a = baseRot + i * (TAU / BLADES);
    ctx.save();
    ctx.translate(cx, cy);
    ctx.rotate(a);

    ctx.beginPath();
    ctx.moveTo(xIn, -innerR * 0.03);
    ctx.quadraticCurveTo(
      innerR * 0.68,
      innerR * 0.36,
      innerR * 1.18,
      innerR * 0.74,
    );
    ctx.lineTo(innerR * 1.24, -innerR * 0.88);
    ctx.lineTo(xIn * 0.94, -innerR * 0.68);
    ctx.closePath();

    const lightShift = 0.5 + 0.5 * Math.cos(a - Math.PI * 0.75);
    const bg = ctx.createLinearGradient(
      xIn,
      -innerR * 0.04,
      innerR,
      innerR * 0.42,
    );
    bg.addColorStop(0, lightShift > 0.52 ? p.gold : p.amber);
    bg.addColorStop(0.46, p.copper);
    bg.addColorStop(1, p.deep);
    ctx.fillStyle = bg;
    ctx.fill();

    // Depth contact shadow edge
    ctx.beginPath();
    ctx.moveTo(xIn, -innerR * 0.03);
    ctx.quadraticCurveTo(
      innerR * 0.68,
      innerR * 0.36,
      innerR * 1.18,
      innerR * 0.74,
    );
    ctx.strokeStyle = p.bladeShadow;
    ctx.lineWidth = bladeBevel * 1.65;
    ctx.stroke();

    // Crisp leading bevel highlight
    ctx.beginPath();
    ctx.moveTo(xIn + bladeBevel * 0.3, -innerR * 0.04);
    ctx.quadraticCurveTo(
      innerR * 0.66,
      innerR * 0.32,
      innerR * 1.04,
      innerR * 0.6,
    );
    ctx.strokeStyle = p.cream;
    ctx.globalAlpha = 0.34 + 0.38 * lightShift;
    ctx.lineWidth = bladeBevel * 0.76;
    ctx.lineCap = "round";
    ctx.stroke();
    ctx.globalAlpha = 1;

    ctx.restore();
  }

  // 5. Calm warm core highlight inside opening
  const pinR = innerR * Math.max(0.24, openFrac * 0.94);
  const pinG = ctx.createRadialGradient(cx, cy, 0, cx, cy, pinR);
  pinG.addColorStop(0, p.cream);
  pinG.addColorStop(0.36, p.gold);
  pinG.addColorStop(1, "rgba(232,168,108,0)");
  ctx.globalAlpha = 0.74 + 0.14 * doneP;
  ctx.fillStyle = pinG;
  ctx.beginPath();
  ctx.arc(cx, cy, pinR, 0, TAU);
  ctx.fill();
  ctx.globalAlpha = 1;

  // 6. Multi-coated curved glass reflections
  const sheenG = ctx.createLinearGradient(
    cx - innerR,
    cy - innerR,
    cx + innerR * 0.4,
    cy + innerR * 0.4,
  );
  sheenG.addColorStop(0, p.glassTop);
  sheenG.addColorStop(0.45, "rgba(255,244,230,0.03)");
  sheenG.addColorStop(1, "rgba(0,0,0,0)");
  ctx.fillStyle = sheenG;
  ctx.beginPath();
  ctx.ellipse(
    cx - innerR * 0.16,
    cy - innerR * 0.28,
    innerR * 0.68,
    innerR * 0.4,
    -0.45,
    0,
    TAU,
  );
  ctx.fill();

  ctx.fillStyle = p.glassBounce;
  ctx.beginPath();
  ctx.ellipse(
    cx + innerR * 0.28,
    cy + innerR * 0.34,
    innerR * 0.34,
    innerR * 0.16,
    -0.42,
    0,
    TAU,
  );
  ctx.fill();

  // 7. Single quiet diagonal glass sheen sweep on completion
  if (doneP > 0.1 && doneP < 0.88) {
    const sp = easeInOutSine(clamp01((doneP - 0.1) / 0.72));
    const sx = cx + lerp(-innerR * 1.4, innerR * 1.4, sp);
    const sw = innerR * 0.44;
    const sweepG = ctx.createLinearGradient(sx - sw, cy, sx + sw, cy);
    sweepG.addColorStop(0, "rgba(255,244,230,0)");
    sweepG.addColorStop(0.5, "rgba(255,244,230,0.40)");
    sweepG.addColorStop(1, "rgba(255,244,230,0)");
    ctx.save();
    ctx.translate(cx, cy);
    ctx.rotate(-0.45);
    ctx.translate(-cx, -cy);
    ctx.fillStyle = sweepG;
    ctx.fillRect(sx - sw, cy - innerR * 1.4, sw * 2, innerR * 2.8);
    ctx.restore();
  }

  ctx.restore(); // end lens clip

  // 8. Quiet resting center diamond glint fading smoothly into place (zero ripples/sparks)
  if (doneP > 0.2) {
    const gIn = easeOutQuart(clamp01((doneP - 0.2) / 0.65));
    const ds = S * 0.064 * gIn;
    ctx.save();
    ctx.translate(cx, cy);
    ctx.rotate(Math.PI / 4);
    ctx.globalAlpha = 0.88 * gIn;
    ctx.fillStyle = p.cream;
    ctx.fillRect(-ds / 2, -ds / 2, ds, ds);
    ctx.restore();
  }
}

function stepTitleFromAgentStep(step: AgentStep): string {
  const base = formatStepLabel(step);
  return base.replace(/…+$/, "").trim() || base;
}

function estimateMangaDirectorProgress(
  steps: AgentStep[],
  running: boolean,
): number {
  if (!running) return 1;
  if (steps.length === 0) return 0.14;

  let highest = 0.18;
  for (let i = 0; i < steps.length; i++) {
    const s = steps[i];
    const doneBias = s.status === "done" ? 0.08 : 0;
    if (s.kind === "thinking") {
      highest = Math.max(highest, 0.24 + doneBias);
    } else if (s.kind === "tool") {
      highest = Math.max(highest, 0.46 + doneBias + Math.min(0.16, i * 0.04));
    } else if (s.kind === "writing") {
      highest = Math.max(highest, 0.78 + doneBias);
    }
  }
  return Math.min(0.95, highest);
}

export const MangaDirectorThinkingIndicator = memo(
  function MangaDirectorThinkingIndicator({
    steps,
    activeLabel,
    progress,
    elapsedSec,
    isDone,
    theme,
    defaultOpen = false,
    className,
  }: MangaDirectorThinkingIndicatorProps) {
    const { settings } = useAppSettings();
    const drawerId = useId();
    const [open, setOpen] = useState(defaultOpen);
    const [detectedTheme, setDetectedTheme] =
      useState<MangaDirectorThinkingTheme>(() =>
        detectDocumentTheme(settings.theme),
      );

    const resolvedTheme: MangaDirectorThinkingTheme = theme ?? detectedTheme;

    const canvasRef = useRef<HTMLCanvasElement | null>(null);
    const microFillRef = useRef<HTMLSpanElement | null>(null);
    const railFillRef = useRef<HTMLDivElement | null>(null);
    const timeRef = useRef<HTMLSpanElement | null>(null);

    const latestRef = useRef({
      isDone,
      progress,
      elapsedSec,
      theme: resolvedTheme,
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
      };
      controllerRef.current?.wake();
      controllerRef.current?.redraw();
    }, [isDone, progress, elapsedSec, resolvedTheme]);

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

    // Decoupled Canvas + rAF loop (mounts once, settles cleanly to 0% CPU)
    useEffect(() => {
      const cv = canvasRef.current;
      if (!cv) return;
      const ctx = cv.getContext("2d");
      if (!ctx) return;

      const mediaReduced =
        typeof window.matchMedia === "function"
          ? window.matchMedia("(prefers-reduced-motion: reduce)")
          : null;

      const initiallySettled =
        latestRef.current.isDone && latestRef.current.elapsedSec === undefined;

      const st = {
        reduced: mediaReduced?.matches ?? false,
        elapsed: initiallySettled ? THINK_DURATION : 0,
        done: latestRef.current.isDone,
        settled: initiallySettled,
        startedLive: !latestRef.current.isDone,
        settleElapsed: initiallySettled ? SETTLE_DURATION : 0,
        capturedLock: initiallySettled,
        lockStartOpen: 0.32,
        lockStartRot: activeRot(THINK_DURATION),
        overall: initiallySettled ? 1 : 0,
        rafId: 0,
        lastNow: 0,
        lastDomTick: 0,
        lastTimeStr: "",
        lastMicroKey: -1,
        lastRailKey: -1,
      };

      const resizeCanvas = () => {
        const dpr = Math.min(window.devicePixelRatio || 1, MAX_DPR);
        const px = Math.round(SIZE * dpr);
        if (cv.width !== px || cv.height !== px) {
          cv.width = px;
          cv.height = px;
        }
        ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
      };
      resizeCanvas();

      const writeDom = (forceTime = false) => {
        const latest = latestRef.current;
        const val = st.done ? 1 : st.overall;

        const microKey = Math.round(val * 1000);
        if (microKey !== st.lastMicroKey) {
          st.lastMicroKey = microKey;
          if (microFillRef.current) {
            microFillRef.current.style.transform = `scaleX(${val.toFixed(3)})`;
          }
        }

        const railKey = Math.round(val * 1000);
        if (railKey !== st.lastRailKey) {
          st.lastRailKey = railKey;
          if (railFillRef.current) {
            railFillRef.current.style.transform = `scaleY(${val.toFixed(3)})`;
          }
        }

        let nextTime = "";
        if (st.done) {
          if (typeof latest.elapsedSec === "number") {
            nextTime = fmtSec(latest.elapsedSec);
          } else if (st.startedLive) {
            nextTime = fmtSec(st.elapsed);
          } else {
            nextTime = "";
          }
        } else {
          nextTime = fmtSec(st.elapsed);
        }

        if (forceTime || nextTime !== st.lastTimeStr) {
          st.lastTimeStr = nextTime;
          if (timeRef.current) {
            timeRef.current.textContent = nextTime;
          }
        }
      };

      const renderFrame = () => {
        const pal = latestRef.current.theme === "day" ? PAL_DAY : PAL_NIGHT;
        const doneP = st.done
          ? clamp01(st.settleElapsed / SETTLE_DURATION)
          : 0;
        drawIris(
          ctx,
          st.elapsed,
          doneP,
          st.settled,
          pal,
          st.lockStartOpen,
          st.lockStartRot,
        );
      };

      const tick = (now: number) => {
        st.rafId = 0;
        const rawDt = (now - st.lastNow) / 1000;
        st.lastNow = now;
        const dt = Math.min(0.028, Math.max(0, rawDt));

        const latest = latestRef.current;

        if (!st.done) {
          st.elapsed += dt;
          const fallbackTarget =
            1 - Math.exp(-st.elapsed / (THINK_DURATION * 0.55));
          const target =
            typeof latest.progress === "number"
              ? clamp01(latest.progress)
              : fallbackTarget;
          st.overall = st.overall + (target - st.overall) * Math.min(1, dt * 4.5);

          if (latest.isDone) {
            st.done = true;
            st.overall = 1;
            if (!st.capturedLock) {
              st.lockStartOpen = activeOpenFrac(st.elapsed);
              st.lockStartRot = activeRot(st.elapsed);
              st.capturedLock = true;
            }
            if (st.reduced) {
              st.settleElapsed = SETTLE_DURATION;
              st.settled = true;
            } else {
              st.settleElapsed = 0;
            }
            writeDom(true);
          } else if (now - st.lastDomTick > 60) {
            st.lastDomTick = now;
            writeDom(false);
          }
        } else {
          if (!latest.isDone) {
            // Re-arm cleanly if turn returns to running
            st.done = false;
            st.settled = false;
            st.startedLive = true;
            st.elapsed = 0;
            st.settleElapsed = 0;
            st.capturedLock = false;
            st.overall = 0;
            writeDom(true);
          } else {
            st.settleElapsed = Math.min(SETTLE_DURATION, st.settleElapsed + dt);
            if (st.settleElapsed >= SETTLE_DURATION) {
              st.settled = true;
            }
          }
        }

        renderFrame();

        if (!st.settled) {
          st.rafId = requestAnimationFrame(tick);
        }
      };

      const startLoop = () => {
        if (st.reduced && st.done) {
          st.settleElapsed = SETTLE_DURATION;
          st.settled = true;
          if (!st.capturedLock) {
            st.lockStartOpen = 0.32;
            st.lockStartRot = activeRot(st.elapsed || THINK_DURATION);
            st.capturedLock = true;
          }
          writeDom(true);
          renderFrame();
          return;
        }
        if (!st.rafId && !st.settled && !document.hidden) {
          st.lastNow = performance.now();
          st.rafId = requestAnimationFrame(tick);
        }
      };

      const stopLoop = () => {
        if (st.rafId) {
          cancelAnimationFrame(st.rafId);
          st.rafId = 0;
        }
      };

      const syncExternal = () => {
        const latest = latestRef.current;
        if (latest.isDone && !st.done) {
          st.done = true;
          st.overall = 1;
          if (!st.capturedLock) {
            st.lockStartOpen = activeOpenFrac(st.elapsed);
            st.lockStartRot = activeRot(st.elapsed);
            st.capturedLock = true;
          }
          if (st.reduced) {
            st.settleElapsed = SETTLE_DURATION;
            st.settled = true;
          } else {
            st.settleElapsed = 0;
          }
          writeDom(true);
        } else if (!latest.isDone && st.done) {
          st.done = false;
          st.settled = false;
          st.startedLive = true;
          st.elapsed = 0;
          st.settleElapsed = 0;
          st.capturedLock = false;
          st.overall = 0;
          writeDom(true);
        } else if (latest.isDone && st.done) {
          writeDom(true);
        }

        if (!st.settled) {
          startLoop();
        }
      };

      controllerRef.current = {
        wake: syncExternal,
        redraw: renderFrame,
      };

      const onVisibilityChange = () => {
        if (document.hidden) {
          stopLoop();
        } else if (!st.settled) {
          startLoop();
        }
      };

      const onReducedChange = (e: MediaQueryListEvent) => {
        st.reduced = e.matches;
        if (st.reduced && st.done) {
          st.settleElapsed = SETTLE_DURATION;
          st.settled = true;
          stopLoop();
        }
        renderFrame();
      };

      const onResize = () => {
        resizeCanvas();
        renderFrame();
      };

      document.addEventListener("visibilitychange", onVisibilityChange);
      mediaReduced?.addEventListener("change", onReducedChange);
      window.addEventListener("resize", onResize);

      writeDom(true);
      renderFrame();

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
        className={
          className ? `${styles.mdInline} ${className}` : styles.mdInline
        }
        data-theme={resolvedTheme}
        data-open={open ? "true" : "false"}
        data-phase={isDone ? "done" : "thinking"}
        dir="rtl"
      >
        <button
          type="button"
          className={styles.mdTrigger}
          aria-expanded={open}
          aria-controls={drawerId}
          onClick={() => setOpen((prev) => !prev)}
        >
          <span className={styles.mdEmblem} aria-hidden="true">
            <canvas
              ref={canvasRef}
              className={styles.mdCanvas}
              width={72}
              height={72}
            />
          </span>

          <span className={styles.mdLabelWrap}>
            <span className={styles.mdLabel}>{displayLabel}</span>
            <span className={styles.mdMicrobar} aria-hidden="true">
              <span ref={microFillRef} className={styles.mdMicrobarFill} />
            </span>
          </span>

          <span className={styles.mdMeta}>
            <span ref={timeRef} className={styles.mdTime} />
            <svg
              className={styles.mdChev}
              viewBox="0 0 24 24"
              fill="none"
              stroke="currentColor"
              strokeWidth="2.1"
              strokeLinecap="round"
              strokeLinejoin="round"
              aria-hidden="true"
            >
              <path d="M6 9l6 6 6-6" />
            </svg>
          </span>
        </button>

        <div className={styles.mdDrawer} id={drawerId}>
          <div className={styles.mdDrawerInner}>
            <div className={styles.mdStepsWrap}>
              <div className={styles.mdRail} aria-hidden="true">
                <div ref={railFillRef} className={styles.mdRailFill} />
              </div>
              <ol className={styles.mdSteps}>
                {steps.map((step) => (
                  <li
                    key={step.id}
                    className={styles.mdStep}
                    data-state={step.state}
                  >
                    <span className={styles.mdMark} aria-hidden="true" />
                    <span className={styles.mdStepTitle}>{step.title}</span>
                    <span className={styles.mdStepDur}>
                      {typeof step.durationSec === "number"
                        ? fmtSec(step.durationSec)
                        : step.state === "idle"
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
 * to the decoupled `MangaDirectorThinkingIndicator` strictly for `manga_director`.
 */
export const MangaDirectorThinkingTracker = memo(
  function MangaDirectorThinkingTracker({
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

    const mappedSteps = useMemo<MangaDirectorThinkingStep[]>(() => {
      if (steps.length === 0) {
        return running
          ? [
              {
                id: "initial-frame",
                title: "تحديد زاوية الكاميرا ونقطة التركيز",
                state: "active",
              },
            ]
          : [];
      }

      return steps.map((step) => {
        const state: MangaDirectorThinkingStepState = !running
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
        : "بيحدّد مركز المشهد…"
      : DONE_LABEL;

    const progress = useMemo(
      () => estimateMangaDirectorProgress(steps, running),
      [steps, running],
    );

    return (
      <MangaDirectorThinkingIndicator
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
