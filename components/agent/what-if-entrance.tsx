"use client";

import { memo, useEffect, useRef, useState } from "react";
import { createPortal } from "react-dom";
import styles from "./what-if-entrance.module.css";

// Deeply calm, unhurried cinema pacing
const DURATION = 9.0;
const EXIT_START = 7.7;
const REDUCED_DURATION_MS = 900;
const MAX_DPR = 1.5;
const TAU = Math.PI * 2;

// Exact measured node positions inside the 420x508 transparent tree image
const NODES = [
  { nx: 0.202, ny: 0.142, trigger: 4.85 }, // Upper-Left
  { nx: 0.134, ny: 0.338, trigger: 4.15 }, // Lower-Left
  { nx: 0.789, ny: 0.18, trigger: 5.05 }, // Upper-Right
  { nx: 0.872, ny: 0.357, trigger: 4.35 }, // Lower-Right
] as const;

type DustMote = {
  x: number;
  y: number;
  vx: number;
  vy: number;
  r: number;
  len: number;
  a: number;
  ph: number;
  front: boolean;
  ice: boolean;
};

const clamp01 = (v: number) => (v < 0 ? 0 : v > 1 ? 1 : v);
const seg = (t: number, a: number, b: number) => clamp01((t - a) / (b - a));
const easeSilk = (t: number) => {
  const x = clamp01(t);
  return x < 0.5 ? 8 * x * x * x * x : 1 - Math.pow(-2 * x + 2, 4) / 2;
};
const easeOutQuint = (t: number) => 1 - Math.pow(1 - clamp01(t), 5);
const easeOutCubic = (t: number) => 1 - Math.pow(1 - clamp01(t), 3);

/**
 * 1:1 React port of the `what_if` ("ماذا لو؟") mode entrance overlay.
 * Portaled over `/agent` with `pointer-events: none`, scoped CSS Module styles,
 * and zero blur / blend / 3D / zoom effects.
 */
export const WhatIfEntrance = memo(function WhatIfEntrance({
  onComplete,
}: {
  onComplete: () => void;
}) {
  const [reducedMotion] = useState<boolean>(() => {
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
  const contentWrapRef = useRef<HTMLDivElement>(null);
  const frameRef = useRef<HTMLDivElement>(null);
  const hudTopRef = useRef<HTMLDivElement>(null);
  const titleBoxRef = useRef<HTMLDivElement>(null);
  const titleTextRef = useRef<HTMLHeadingElement>(null);
  const ruleLineRef = useRef<HTMLDivElement>(null);
  const rulePipRef = useRef<HTMLDivElement>(null);
  const subtitleRef = useRef<HTMLParagraphElement>(null);
  const treeLayerRef = useRef<HTMLDivElement>(null);
  const treeImgRef = useRef<HTMLImageElement>(null);
  const hudBottomRef = useRef<HTMLDivElement>(null);
  const barStateRef = useRef<HTMLSpanElement>(null);
  const barPctRef = useRef<HTMLSpanElement>(null);
  const barFillRef = useRef<HTMLDivElement>(null);
  const fxBackRef = useRef<HTMLCanvasElement>(null);
  const fxFrontRef = useRef<HTMLCanvasElement>(null);

  useEffect(() => {
    const card = cardRef.current;
    const stageBg = stageBgRef.current;
    const contentWrap = contentWrapRef.current;
    const frame = frameRef.current;
    const hudTop = hudTopRef.current;
    const titleBox = titleBoxRef.current;
    const titleText = titleTextRef.current;
    const ruleLine = ruleLineRef.current;
    const rulePip = rulePipRef.current;
    const subtitle = subtitleRef.current;
    const treeLayer = treeLayerRef.current;
    const treeImg = treeImgRef.current;
    const hudBottom = hudBottomRef.current;
    const barState = barStateRef.current;
    const barPct = barPctRef.current;
    const barFill = barFillRef.current;
    const cBack = fxBackRef.current;
    const cFront = fxFrontRef.current;

    if (
      !card ||
      !stageBg ||
      !contentWrap ||
      !frame ||
      !hudTop ||
      !titleBox ||
      !titleText ||
      !ruleLine ||
      !rulePip ||
      !subtitle ||
      !treeLayer ||
      !treeImg ||
      !hudBottom ||
      !barState ||
      !barPct ||
      !barFill ||
      !cBack ||
      !cFront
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

    let W = 0;
    let H = 0;
    let dpr = 1;
    let rafId: number | null = null;
    let rmTimer: number | null = null;
    let lastTime = 0;
    let elapsed = 0;
    let finished = false;
    let cleaned = false;
    let dust: DustMote[] = [];
    let lastPhase = -1;
    let ro: ResizeObserver | null = null;

    const rm = reducedMotion;

    function seedDust() {
      dust = Array.from({ length: 110 }, (_, i) => {
        const front = i >= 74;
        const streak = i % 6 === 0;
        return {
          x: Math.random(),
          y: Math.random(),
          vx: (front ? -0.022 : -0.009) - Math.random() * 0.012,
          vy: -0.004 - Math.random() * 0.008,
          r: front ? 1.05 + Math.random() * 1.1 : 0.6 + Math.random() * 0.9,
          len: streak ? (front ? 18 : 10) + Math.random() * 14 : 0,
          a: (front ? 0.22 : 0.14) + Math.random() * 0.2,
          ph: Math.random() * TAU,
          front,
          ice: i % 5 === 0,
        };
      });
    }

    function resize() {
      if (cleaned) return;
      const rect = card!.getBoundingClientRect();
      W = Math.max(1, Math.round(rect.width));
      H = Math.max(1, Math.round(rect.height));
      dpr = Math.min(window.devicePixelRatio || 1, MAX_DPR);
      cBack!.width = Math.max(1, Math.floor(W * dpr));
      cBack!.height = Math.max(1, Math.floor(H * dpr));
      cFront!.width = Math.max(1, Math.floor(W * dpr));
      cFront!.height = Math.max(1, Math.floor(H * dpr));
      bCtx!.setTransform(dpr, 0, 0, dpr, 0, 0);
      fCtx!.setTransform(dpr, 0, 0, dpr, 0, 0);
    }

    function drawBackFX(t: number, dt: number, alpha: number) {
      bCtx!.clearRect(0, 0, W, H);
      if (alpha <= 0.004) return;
      const fadeIn = easeOutQuint(seg(t, 0.08, 1.8));
      const a = fadeIn * alpha;

      // Pure soft breathing radial glow behind the tree (zero geometric shapes)
      const breathe = 0.86 + 0.14 * Math.sin(t * 0.55);
      const g = bCtx!.createRadialGradient(
        W * 0.5,
        H * 0.57,
        0,
        W * 0.5,
        H * 0.57,
        W * 0.54,
      );
      g.addColorStop(0, `rgba(27,154,170,${(0.16 * a * breathe).toFixed(4)})`);
      g.addColorStop(0.5, `rgba(14,90,102,${(0.06 * a).toFixed(4)})`);
      g.addColorStop(1, "rgba(3,9,12,0)");
      bCtx!.fillStyle = g;
      bCtx!.fillRect(0, 0, W, H);

      // Back slow-floating luminous motes
      for (let i = 0; i < dust.length; i++) {
        const d = dust[i];
        if (!rm) {
          d.x += d.vx * dt;
          d.y += d.vy * dt;
          if (d.x < -0.06) d.x = 1.06;
          if (d.y < -0.04) d.y = 1.04;
        }
        if (d.front) continue;
        const tw = 0.65 + 0.35 * Math.sin(t * 1.4 + d.ph);
        const px = d.x * W;
        const py = d.y * H;
        const col = d.ice ? "228,252,255" : "79,209,222";
        if (d.len > 0) {
          bCtx!.beginPath();
          bCtx!.moveTo(px, py);
          bCtx!.lineTo(px + d.len, py + d.len * 0.14);
          bCtx!.strokeStyle = `rgba(${col},${(d.a * tw * a * 0.58).toFixed(3)})`;
          bCtx!.lineWidth = 0.9;
          bCtx!.stroke();
        } else {
          bCtx!.beginPath();
          bCtx!.arc(px, py, d.r, 0, TAU);
          bCtx!.fillStyle = `rgba(${col},${(d.a * tw * a).toFixed(3)})`;
          bCtx!.fill();
        }
      }
    }

    function drawFrontFX(t: number, alpha: number) {
      fCtx!.clearRect(0, 0, W, H);
      if (alpha <= 0.004) return;

      // Gentle expanding pulse rings on the 4 exact node tips as the tree finishes growing
      const cardRect = card!.getBoundingClientRect();
      const treeRect = treeLayer!.getBoundingClientRect();
      const ox = treeRect.left - cardRect.left;
      const oy = treeRect.top - cardRect.top;
      const tw = treeRect.width;
      const th = treeRect.height;

      for (let i = 0; i < NODES.length; i++) {
        const nd = NODES[i];
        const p = seg(t, nd.trigger, nd.trigger + 1.35);
        if (p <= 0 || p >= 1) continue;
        const nx = ox + nd.nx * tw;
        const ny = oy + nd.ny * th;
        const e = easeOutQuint(p);
        fCtx!.beginPath();
        fCtx!.arc(nx, ny, 8 + e * 28, 0, TAU);
        fCtx!.strokeStyle = `rgba(228,252,255,${((1 - p) * 0.5 * alpha).toFixed(3)})`;
        fCtx!.lineWidth = 1.2;
        fCtx!.stroke();
      }

      // Subtle front floating motes (softly stretched only during lateral wind exit)
      const exitBoost = 1 + 1.65 * easeSilk(seg(t, EXIT_START, DURATION));
      for (let i = 0; i < dust.length; i++) {
        const d = dust[i];
        if (!d.front) continue;
        const px = d.x * W;
        const py = d.y * H;
        const col = d.ice ? "228,252,255" : "79,209,222";
        const op = Math.min(1, d.a * alpha * 0.68);
        if (d.len > 0) {
          fCtx!.beginPath();
          fCtx!.moveTo(px, py);
          fCtx!.lineTo(px + d.len * exitBoost, py + d.len * 0.12);
          fCtx!.strokeStyle = `rgba(${col},${op.toFixed(3)})`;
          fCtx!.lineWidth = 1;
          fCtx!.stroke();
        } else {
          fCtx!.beginPath();
          fCtx!.arc(px, py, d.r, 0, TAU);
          fCtx!.fillStyle = `rgba(${col},${op.toFixed(3)})`;
          fCtx!.fill();
        }
      }
    }

    function render(t: number, dt: number) {
      const enterO = easeOutCubic(seg(t, 0, 0.75));
      const exitP = rm ? 0 : easeSilk(seg(t, EXIT_START, DURATION));
      const liveAlpha = enterO * (1 - exitP * 0.12);

      stageBg!.style.opacity = enterO.toFixed(3);
      if (exitP > 0.002) {
        const wipe = (exitP * 130).toFixed(2) + "%";
        stageBg!.classList.add(styles.masking);
        contentWrap!.classList.add(styles.masking);
        stageBg!.style.setProperty("--w", wipe);
        contentWrap!.style.setProperty("--w", wipe);
      } else {
        stageBg!.classList.remove(styles.masking);
        contentWrap!.classList.remove(styles.masking);
      }

      const hudIn = easeOutCubic(seg(t, 0.25, 1.55));
      frame!.style.opacity = hudIn.toFixed(3);
      hudTop!.style.opacity = hudIn.toFixed(3);
      hudBottom!.style.opacity = easeOutCubic(seg(t, 0.4, 1.65)).toFixed(3);

      const tiIn = easeOutQuint(seg(t, 0.3, 1.95));
      titleBox!.style.opacity = tiIn.toFixed(3);
      titleBox!.style.transform = `translate3d(0,${((1 - tiIn) * 12).toFixed(2)}px,0)`;

      const sheen = seg(t, 1.0, 6.2) * 100;
      titleText!.style.backgroundPosition = `${sheen.toFixed(1)}% 0`;

      const ruIn = easeSilk(seg(t, 0.75, 2.35));
      ruleLine!.style.opacity = ruIn.toFixed(3);
      ruleLine!.style.transform = `scaleX(${ruIn.toFixed(3)})`;

      const piIn = easeOutQuint(seg(t, 1.6, 2.45));
      rulePip!.style.opacity = piIn.toFixed(3);
      rulePip!.style.transform = `rotate(45deg) scale(${piIn.toFixed(3)})`;

      const subIn = easeOutQuint(seg(t, 0.95, 2.25));
      subtitle!.style.opacity = subIn.toFixed(3);
      subtitle!.style.transform = `translate3d(0,${((1 - subIn) * 8).toFixed(2)}px,0)`;

      // Slow, hypnotic tree growth from roots -> trunk -> canopy
      const growP = easeSilk(seg(t, 0.45, 5.55));
      const topClip = ((1 - growP) * 100).toFixed(2);
      treeImg!.style.opacity = Math.min(1, growP * 2.0).toFixed(3);
      treeImg!.style.clipPath = `inset(${topClip}% 0 0 0)`;

      const phase = t < 2.1 ? 0 : t < 5.3 ? 1 : 2;
      if (phase !== lastPhase) {
        lastPhase = phase;
        barState!.textContent =
          phase === 0
            ? "ORIGIN LINE · STABLE"
            : phase === 1
              ? "BRANCHING · ACTIVE"
              : "YGGDRASIL · LOCKED";
      }

      const pctP = easeSilk(seg(t, 0.6, 6.35));
      barFill!.style.transform = `scaleX(${pctP.toFixed(4)})`;
      barPct!.textContent = `${Math.round(pctP * 100)}%`;

      drawBackFX(t, dt, liveAlpha * (1 - exitP));
      drawFrontFX(t, liveAlpha);
    }

    function stopLoop() {
      if (rafId !== null) {
        window.cancelAnimationFrame(rafId);
        rafId = null;
      }
    }

    const onWindowResize = () => {
      if (cleaned) return;
      resize();
      if (finished && rm) render(elapsed, 0);
    };

    function cleanup() {
      if (cleaned) return;
      cleaned = true;
      stopLoop();
      if (rmTimer !== null) {
        window.clearTimeout(rmTimer);
        rmTimer = null;
      }
      if (ro) {
        ro.disconnect();
        ro = null;
      } else {
        window.removeEventListener("resize", onWindowResize);
      }
      cBack!.width = 0;
      cBack!.height = 0;
      cFront!.width = 0;
      cFront!.height = 0;
      dust = [];
    }

    function tick(now: number) {
      if (cleaned) return;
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

    lastPhase = -1;
    finished = false;
    elapsed = rm ? 6.4 : 0;
    lastTime = 0;
    seedDust();
    stageBg.classList.remove(styles.masking);
    contentWrap.classList.remove(styles.masking);
    resize();

    if (typeof ResizeObserver !== "undefined") {
      ro = new ResizeObserver(() => {
        if (cleaned) return;
        resize();
        if (finished && rm) render(elapsed, 0);
      });
      ro.observe(card);
    } else {
      window.addEventListener("resize", onWindowResize);
    }

    if (rm) {
      render(elapsed, 0);
      finished = true;
      rmTimer = window.setTimeout(() => {
        cleanup();
        onCompleteRef.current();
      }, REDUCED_DURATION_MS + 40);
      return cleanup;
    }

    rafId = window.requestAnimationFrame(tick);
    return cleanup;
  }, [reducedMotion]);

  if (typeof document === "undefined") return null;

  return createPortal(
    <section
      ref={cardRef}
      className={reducedMotion ? `${styles.card} ${styles.reduced}` : styles.card}
      dir="rtl"
      aria-label="دخولية ماذا لو؟"
      aria-hidden="true"
    >
      <div ref={stageBgRef} className={styles.stageBg} />
      <canvas
        ref={fxBackRef}
        className={`${styles.canvas} ${styles.fxBack}`}
        aria-hidden="true"
      />
      <div ref={contentWrapRef} className={styles.contentWrap}>
        <div ref={frameRef} className={styles.frame}>
          <div className={`${styles.corner} ${styles.cTl}`} />
          <div className={`${styles.corner} ${styles.cTr}`} />
          <div className={`${styles.corner} ${styles.cBl}`} />
          <div className={`${styles.corner} ${styles.cBr}`} />
        </div>
        <div ref={hudTopRef} className={styles.hudTop}>
          <span>ORIGIN · 04</span>
          <span>4 REALMS</span>
        </div>
        <div className={styles.hero}>
          <div ref={titleBoxRef} className={styles.titleBox}>
            <h1 ref={titleTextRef} className={styles.titleText}>
              ماذا لو؟
            </h1>
          </div>
          <div className={styles.ruleWrap}>
            <div ref={ruleLineRef} className={styles.ruleLine} />
            <div ref={rulePipRef} className={styles.rulePip} />
          </div>
          <p ref={subtitleRef} className={styles.subtitle}>
            شجرة العوالم تتفرّع من لحظة قرار واحدة
          </p>
        </div>
        <div ref={treeLayerRef} className={styles.treeLayer}>
          {/* eslint-disable-next-line @next/next/no-img-element */}
          <img
            ref={treeImgRef}
            className={styles.treeImg}
            alt="شجرة العوالم"
            src="/whatif-tree.webp"
          />
        </div>
        <div ref={hudBottomRef} className={styles.hudBottom}>
          <div className={styles.barMeta}>
            <span ref={barStateRef}>ORIGIN LINE · STABLE</span>
            <span ref={barPctRef} className={styles.barPct}>
              0%
            </span>
          </div>
          <div className={styles.barTrack}>
            <div ref={barFillRef} className={styles.barFill} />
          </div>
        </div>
      </div>
      <canvas
        ref={fxFrontRef}
        className={`${styles.canvas} ${styles.fxFront}`}
        aria-hidden="true"
      />
    </section>,
    document.body,
  );
});
