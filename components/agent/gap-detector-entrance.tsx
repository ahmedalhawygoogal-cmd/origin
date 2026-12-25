"use client";

import { memo, useEffect, useRef, useState } from "react";
import { createPortal } from "react-dom";
import styles from "./gap-detector-entrance.module.css";

const TOTAL = 5.0;
const REDUCED_DURATION_MS = 900;
const MAX_DPR = 1.5;

type DustTone = "bone" | "rose" | "crimson";

type DustParticle = {
  x: number;
  y: number;
  vx: number;
  vy: number;
  len: number;
  width: number;
  alpha: number;
  phase: number;
  tone: DustTone;
};

type ManuscriptLine = {
  y: number;
  w: number;
  align: "right" | "left";
  flagged: boolean;
};

type Crosshair = {
  x: number;
  y: number;
  p: number;
};

type GapPing = {
  x: number;
  y: number;
  at: number;
  radius: number;
  code: string;
  align: "right" | "left";
};

const clamp = (v: number, min: number, max: number) =>
  Math.max(min, Math.min(max, v));
const clamp01 = (v: number) => clamp(v, 0, 1);
const easeOut = (k: number) => 1 - Math.pow(1 - k, 3);
const easeInOut = (k: number) =>
  k < 0.5 ? 4 * k * k * k : 1 - Math.pow(-2 * k + 2, 3) / 2;
const seg = (t: number, a: number, b: number, easing = (x: number) => x) =>
  easing(clamp01((t - a) / (b - a)));

/**
 * 1:1 React port of the `gap_detector` ("كاشف الثغرات") mode entrance overlay.
 * Portaled over `/agent` with `pointer-events: none` and scoped CSS Module styles.
 */
export const GapDetectorEntrance = memo(function GapDetectorEntrance({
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
  const stageRef = useRef<HTMLDivElement>(null);
  const gridRef = useRef<HTMLDivElement>(null);
  const canvasRef = useRef<HTMLCanvasElement>(null);
  const scannerRef = useRef<HTMLDivElement>(null);
  const hudTopRef = useRef<HTMLDivElement>(null);
  const hudBottomRef = useRef<HTMLDivElement>(null);
  const hudStatusRef = useRef<HTMLSpanElement>(null);
  const pctRef = useRef<HTMLSpanElement>(null);
  const stackRef = useRef<HTMLDivElement>(null);
  const bracketTlRef = useRef<HTMLElement>(null);
  const bracketTrRef = useRef<HTMLElement>(null);
  const bracketBlRef = useRef<HTMLElement>(null);
  const bracketBrRef = useRef<HTMLElement>(null);
  const badgeRef = useRef<HTMLSpanElement>(null);
  const titleWrapRef = useRef<HTMLDivElement>(null);
  const titleRef = useRef<HTMLHeadingElement>(null);
  const ruleRef = useRef<HTMLDivElement>(null);
  const subRef = useRef<HTMLParagraphElement>(null);

  useEffect(() => {
    if (reducedMotion) {
      const timer = window.setTimeout(() => {
        onCompleteRef.current();
      }, REDUCED_DURATION_MS + 40);
      return () => {
        window.clearTimeout(timer);
      };
    }

    const card = cardRef.current;
    const stage = stageRef.current;
    const grid = gridRef.current;
    const canvas = canvasRef.current;
    const scanner = scannerRef.current;
    const hudTop = hudTopRef.current;
    const hudBottom = hudBottomRef.current;
    const hudStatus = hudStatusRef.current;
    const pctEl = pctRef.current;
    const stack = stackRef.current;
    const badge = badgeRef.current;
    const titleWrap = titleWrapRef.current;
    const title = titleRef.current;
    const rule = ruleRef.current;
    const sub = subRef.current;
    const brackets = [
      bracketTlRef.current,
      bracketTrRef.current,
      bracketBlRef.current,
      bracketBrRef.current,
    ];

    if (
      !card ||
      !stage ||
      !grid ||
      !canvas ||
      !scanner ||
      !hudTop ||
      !hudBottom ||
      !hudStatus ||
      !pctEl ||
      !stack ||
      !badge ||
      !titleWrap ||
      !title ||
      !rule ||
      !sub ||
      brackets.some((el) => !el)
    ) {
      onCompleteRef.current();
      return;
    }

    const ctx = canvas.getContext("2d");
    if (!ctx) {
      onCompleteRef.current();
      return;
    }

    const huds = [hudTop, hudBottom];
    const bracketEls = brackets as HTMLElement[];

    let W = 0;
    let H = 0;
    let dpr = 1;
    let dust: DustParticle[] = [];
    let pings: GapPing[] = [];
    let manuscriptLines: ManuscriptLine[] = [];
    let crosshairs: Crosshair[] = [];
    let rafId = 0;
    let cleaned = false;

    function seedEffects() {
      dust = Array.from({ length: 115 }, (_, i) => {
        const layer = i % 3 === 0 ? 1.2 : i % 2 === 0 ? 0.85 : 0.55;
        return {
          x: Math.random() * W,
          y: Math.random() * H,
          vx: -(18 + Math.random() * 34) * layer,
          vy: -(3 + Math.random() * 9) * layer,
          len: (4 + Math.random() * 14) * layer,
          width: layer > 1 ? 1.15 : 0.75,
          alpha: (0.1 + Math.random() * 0.26) * (layer > 1 ? 1.15 : 0.9),
          phase: Math.random() * Math.PI * 2,
          tone: i % 5 === 0 ? "bone" : i % 2 === 0 ? "rose" : "crimson",
        };
      });

      manuscriptLines = [
        { y: H * 0.14, w: 0.44, align: "right", flagged: false },
        { y: H * 0.165, w: 0.32, align: "right", flagged: true },
        { y: H * 0.19, w: 0.26, align: "right", flagged: false },
        { y: H * 0.8, w: 0.38, align: "left", flagged: false },
        { y: H * 0.825, w: 0.46, align: "left", flagged: true },
        { y: H * 0.85, w: 0.24, align: "left", flagged: false },
      ];

      crosshairs = [
        { x: W * 0.16, y: H * 0.22, p: 0.2 },
        { x: W * 0.84, y: H * 0.18, p: 1.4 },
        { x: W * 0.12, y: H * 0.5, p: 2.3 },
        { x: W * 0.88, y: H * 0.52, p: 0.9 },
        { x: W * 0.17, y: H * 0.82, p: 3.1 },
        { x: W * 0.83, y: H * 0.79, p: 2.0 },
      ];

      pings = [
        { x: W * 0.2, y: H * 0.31, at: 1.15, radius: 22, code: "01", align: "right" },
        { x: W * 0.8, y: H * 0.29, at: 1.42, radius: 24, code: "02", align: "left" },
        { x: W * 0.78, y: H * 0.7, at: 1.72, radius: 22, code: "03", align: "left" },
        { x: W * 0.22, y: H * 0.72, at: 1.98, radius: 23, code: "04", align: "right" },
      ];
    }

    function resizeCanvas() {
      const rect = card!.getBoundingClientRect();
      W = Math.max(1, rect.width);
      H = Math.max(1, rect.height);
      dpr = Math.min(window.devicePixelRatio || 1, MAX_DPR);
      canvas!.width = Math.round(W * dpr);
      canvas!.height = Math.round(H * dpr);
      canvas!.style.width = `${W}px`;
      canvas!.style.height = `${H}px`;
      ctx!.setTransform(dpr, 0, 0, dpr, 0, 0);
      seedEffects();
    }

    function drawBackdropDetails(t: number, fade: number) {
      if (fade <= 0.01) return;
      const cx = W * 0.5;
      const cy = H * 0.5;
      const baseR = Math.min(W, H) * 0.42;

      ctx!.save();

      const spin1 = t * 0.065;
      ctx!.strokeStyle = `rgba(242,107,131,${(0.085 * fade).toFixed(3)})`;
      ctx!.lineWidth = 0.9;
      for (let i = 0; i < 3; i++) {
        const a0 = spin1 + i * ((Math.PI * 2) / 3);
        ctx!.beginPath();
        ctx!.arc(cx, cy, baseR, a0, a0 + 1.05);
        ctx!.stroke();
      }

      const spin2 = -t * 0.042;
      ctx!.strokeStyle = `rgba(184,41,66,${(0.09 * fade).toFixed(3)})`;
      ctx!.lineWidth = 0.8;
      ctx!.setLineDash([3, 8]);
      ctx!.beginPath();
      ctx!.arc(cx, cy, baseR * 0.78, spin2, spin2 + Math.PI * 2);
      ctx!.stroke();
      ctx!.setLineDash([]);

      const marginX = W * 0.09;
      for (let i = 0; i < manuscriptLines.length; i++) {
        const ln = manuscriptLines[i];
        const lineW = W * ln.w;
        const x0 = ln.align === "right" ? W - marginX - lineW : marginX;
        const alpha = (ln.flagged ? 0.12 : 0.055) * fade;
        ctx!.fillStyle = ln.flagged
          ? `rgba(242,107,131,${alpha.toFixed(3)})`
          : `rgba(255,240,243,${alpha.toFixed(3)})`;
        ctx!.fillRect(x0, ln.y, lineW, ln.flagged ? 2 : 1.5);
      }

      ctx!.lineWidth = 0.85;
      for (let i = 0; i < crosshairs.length; i++) {
        const ch = crosshairs[i];
        const pulse = 0.55 + 0.45 * Math.sin(t * 1.4 + ch.p);
        ctx!.strokeStyle = `rgba(242,107,131,${(0.16 * pulse * fade).toFixed(3)})`;
        ctx!.beginPath();
        ctx!.moveTo(ch.x - 4, ch.y);
        ctx!.lineTo(ch.x + 4, ch.y);
        ctx!.moveTo(ch.x, ch.y - 4);
        ctx!.lineTo(ch.x, ch.y + 4);
        ctx!.stroke();
      }

      ctx!.restore();
    }

    function drawDust(t: number, dt: number, fade: number) {
      ctx!.save();
      ctx!.lineCap = "round";
      for (let i = 0; i < dust.length; i++) {
        const d = dust[i];
        d.x += d.vx * dt;
        d.y += (d.vy + Math.sin(t * 1.1 + d.phase) * 4) * dt;
        if (d.x < -28) {
          d.x = W + 24;
          d.y = Math.random() * H;
        }
        if (d.y < -18) d.y = H + 14;
        if (d.y > H + 18) d.y = -14;

        const twinkle = 0.68 + 0.32 * Math.sin(t * 2.2 + d.phase);
        const a = d.alpha * twinkle * fade;
        if (a <= 0.008) continue;

        ctx!.strokeStyle =
          d.tone === "bone"
            ? `rgba(255,240,243,${a.toFixed(3)})`
            : d.tone === "rose"
              ? `rgba(242,107,131,${a.toFixed(3)})`
              : `rgba(184,41,66,${a.toFixed(3)})`;
        ctx!.lineWidth = d.width;
        ctx!.beginPath();
        ctx!.moveTo(d.x, d.y);
        ctx!.lineTo(d.x + d.len, d.y + d.len * 0.16);
        ctx!.stroke();
      }
      ctx!.restore();
    }

    function drawPings(t: number, fade: number) {
      ctx!.save();
      ctx!.font = "500 9px ui-monospace, SFMono-Regular, Menlo, monospace";
      ctx!.textBaseline = "middle";

      for (let i = 0; i < pings.length; i++) {
        const p = pings[i];
        const age = t - p.at;
        if (age < 0 || age > 1.9) continue;

        const lock = easeOut(clamp01(age / 0.42));
        const exitA = age > 1.3 ? clamp01(1 - (age - 1.3) / 0.6) : 1;
        const alpha = exitA * fade;

        const wk = clamp01(age / 1.25);
        if (wk < 1) {
          const wa = (1 - wk) * 0.42 * fade;
          const wr = 10 + p.radius * 1.1 * easeOut(wk);
          ctx!.strokeStyle = `rgba(242,107,131,${wa.toFixed(3)})`;
          ctx!.lineWidth = 0.9;
          ctx!.beginPath();
          ctx!.arc(p.x, p.y, wr, 0, Math.PI * 2);
          ctx!.stroke();
        }

        const ringR = 13 + (1 - lock) * 11;
        const spin = (1 - lock) * 0.9 + age * 0.28;
        ctx!.strokeStyle = `rgba(242,107,131,${(0.74 * alpha).toFixed(3)})`;
        ctx!.lineWidth = 1.15;
        for (let q = 0; q < 4; q++) {
          const a0 = spin + q * (Math.PI / 2) + 0.28;
          const a1 = a0 + Math.PI / 2 - 0.56;
          ctx!.beginPath();
          ctx!.arc(p.x, p.y, ringR, a0, a1);
          ctx!.stroke();
        }

        const dm = 7.8 * (0.78 + 0.22 * lock);
        ctx!.fillStyle = `rgba(184,41,66,${(0.9 * alpha).toFixed(3)})`;
        ctx!.strokeStyle = `rgba(255,240,243,${(0.88 * alpha).toFixed(3)})`;
        ctx!.lineWidth = 1.05;
        ctx!.beginPath();
        ctx!.moveTo(p.x, p.y - dm);
        ctx!.lineTo(p.x + dm, p.y);
        ctx!.lineTo(p.x, p.y + dm);
        ctx!.lineTo(p.x - dm, p.y);
        ctx!.closePath();
        ctx!.fill();
        ctx!.stroke();

        ctx!.strokeStyle = `rgba(255,240,243,${(0.96 * alpha).toFixed(3)})`;
        ctx!.lineWidth = 1.25;
        ctx!.lineCap = "round";
        ctx!.beginPath();
        ctx!.moveTo(p.x, p.y - 3.2);
        ctx!.lineTo(p.x, p.y + 0.5);
        ctx!.stroke();

        ctx!.fillStyle = `rgba(255,240,243,${(0.96 * alpha).toFixed(3)})`;
        ctx!.beginPath();
        ctx!.arc(p.x, p.y + 2.9, 0.95, 0, Math.PI * 2);
        ctx!.fill();
        ctx!.lineCap = "butt";

        if (lock > 0.55) {
          const tagA = ((lock - 0.55) / 0.45) * 0.74 * alpha;
          ctx!.fillStyle = `rgba(255,240,243,${tagA.toFixed(3)})`;
          ctx!.textAlign = p.align === "left" ? "right" : "left";
          const tx = p.align === "left" ? p.x - ringR - 8 : p.x + ringR + 8;
          ctx!.fillText(`GAP ${p.code}`, tx, p.y);
        }
      }

      ctx!.restore();
    }

    function render(t: number, dt: number): boolean {
      const fadeIn = seg(t, 0, 0.48, easeOut);
      const firstScan = seg(t, 0.32, 2.02, easeInOut);
      const exitScan = seg(t, 3.55, 5.0, easeInOut);
      const exitFade = 1 - seg(t, 3.58, 4.9, easeInOut);

      stage!.style.opacity = fadeIn.toFixed(3);
      const revealCut = (exitScan * 100).toFixed(2) + "%";
      stage!.style.clipPath = `inset(${revealCut} 0 0 0)`;
      grid!.style.clipPath = `inset(${revealCut} 0 0 0)`;
      canvas!.style.clipPath = `inset(${revealCut} 0 0 0)`;
      grid!.style.opacity = (0.85 * fadeIn * exitFade).toFixed(3);

      let laserY = -18;
      let laserAlpha = 0;
      if (t >= 0.32 && t <= 2.02) {
        laserY = firstScan * (H + 18) - 9;
        laserAlpha = Math.sin(seg(t, 0.32, 2.02) * Math.PI);
      } else if (t >= 3.55 && t <= 5.0) {
        laserY = exitScan * (H + 18) - 9;
        laserAlpha = Math.sin(seg(t, 3.55, 5.0) * Math.PI);
      }
      scanner!.style.opacity = Math.min(1, laserAlpha * 1.15).toFixed(3);
      scanner!.style.transform = `translate3d(0,${laserY.toFixed(1)}px,0)`;

      const hudAlpha = seg(t, 0.36, 0.84, easeOut) * exitFade;
      for (let i = 0; i < huds.length; i++) {
        huds[i].style.opacity = hudAlpha.toFixed(3);
      }
      pctEl!.textContent =
        String(Math.min(100, Math.round(firstScan * 100))).padStart(2, "0") + "%";
      hudStatus!.textContent = t >= 2.02 ? "4 GAPS LOCKED" : "SCAN ACTIVE";

      if (t < 0.32) {
        titleWrap!.style.clipPath = "inset(0 0 100% 0)";
      } else if (t <= 2.02) {
        const rect = titleWrap!.getBoundingClientRect();
        const localProgress = clamp01(
          (laserY - rect.top + 1) / Math.max(1, rect.height),
        );
        titleWrap!.style.clipPath = `inset(0 0 ${Math.max(0, 100 - localProgress * 100).toFixed(2)}% 0)`;
      } else {
        titleWrap!.style.clipPath = "inset(0 0 0 0)";
      }

      const bracketIn = seg(t, 0.62, 1.32, easeOut);
      const bracketOut = seg(t, 3.5, 4.35, easeInOut);
      const spread = (1 - bracketIn) * 22 + bracketOut * 18;
      const bracketAlpha = bracketIn * (1 - bracketOut) * exitFade;
      const transforms = [
        `translate3d(${-spread}px,${-spread}px,0)`,
        `translate3d(${spread}px,${-spread}px,0)`,
        `translate3d(${-spread}px,${spread}px,0)`,
        `translate3d(${spread}px,${spread}px,0)`,
      ];
      for (let i = 0; i < bracketEls.length; i++) {
        bracketEls[i].style.transform = transforms[i];
        bracketEls[i].style.opacity = bracketAlpha.toFixed(3);
      }

      const badgeIn = seg(t, 1.25, 1.85, easeOut);
      badge!.style.opacity = (badgeIn * exitFade).toFixed(3);
      badge!.style.transform = `translate3d(0,${((1 - badgeIn) * -6).toFixed(1)}px,0) scale(${(0.97 + 0.03 * badgeIn).toFixed(3)})`;

      const ruleIn = seg(t, 1.12, 1.78, easeOut);
      rule!.style.opacity = (ruleIn * exitFade).toFixed(3);
      rule!.style.transform = `scaleX(${(0.12 + 0.88 * ruleIn).toFixed(3)})`;

      const subIn = seg(t, 1.42, 2.08, easeOut);
      sub!.style.opacity = (subIn * exitFade).toFixed(3);
      sub!.style.transform = `translate3d(0,${((1 - subIn) * 7).toFixed(1)}px,0)`;

      const sheen = seg(t, 1.78, 3.45, easeInOut);
      title!.style.backgroundPosition = `${(100 - sheen * 100).toFixed(1)}% 0`;

      const exitShift = seg(t, 3.56, 4.82, easeInOut) * 16;
      stack!.style.opacity = exitFade.toFixed(3);
      stack!.style.transform = `translate3d(0,${exitShift.toFixed(1)}px,0)`;

      ctx!.clearRect(0, 0, W, H);
      if (fadeIn * exitFade > 0.005 && dust.length > 0) {
        drawBackdropDetails(t, fadeIn * exitFade);
        drawDust(t, dt, fadeIn * exitFade);
        drawPings(t, fadeIn * exitFade);
      }

      return t < TOTAL;
    }

    const resizeObserver = new ResizeObserver(() => {
      if (!cleaned) resizeCanvas();
    });

    function cleanup() {
      if (cleaned) return;
      cleaned = true;
      if (rafId) {
        window.cancelAnimationFrame(rafId);
        rafId = 0;
      }
      resizeObserver.disconnect();
      canvas!.width = 0;
      canvas!.height = 0;
      dust = [];
      pings = [];
      manuscriptLines = [];
      crosshairs = [];
    }

    resizeCanvas();
    resizeObserver.observe(card);

    const start = performance.now();
    let last = start;

    const tick = (now: number) => {
      if (cleaned) return;
      const t = (now - start) / 1000;
      const dt = Math.min(0.05, Math.max(0, (now - last) / 1000));
      last = now;
      const keepGoing = render(t, dt);
      if (keepGoing) {
        rafId = window.requestAnimationFrame(tick);
      } else {
        cleanup();
        onCompleteRef.current();
      }
    };

    render(0, 0);
    rafId = window.requestAnimationFrame(tick);

    return cleanup;
  }, [reducedMotion]);

  if (typeof document === "undefined") return null;

  return createPortal(
    <section
      ref={cardRef}
      className={reducedMotion ? `${styles.card} ${styles.reduced}` : styles.card}
      dir="rtl"
      aria-hidden="true"
    >
      <div ref={stageRef} className={styles.stageBg} />
      <div ref={gridRef} className={styles.gridOverlay} />
      {!reducedMotion ? (
        <canvas ref={canvasRef} className={styles.fxCanvas} aria-hidden="true" />
      ) : null}
      <div ref={scannerRef} className={styles.scanner} aria-hidden="true" />
      <div ref={hudTopRef} className={`${styles.hud} ${styles.hudTop}`}>
        <span className={styles.hudLabel}>
          <i className={styles.hudDot} />
          <span ref={hudStatusRef}>SCAN ACTIVE</span>
        </span>
        <span>GAP_DETECTOR</span>
      </div>
      <div ref={hudBottomRef} className={`${styles.hud} ${styles.hudBottom}`}>
        <span>ORIGIN // AUDIT</span>
        <span ref={pctRef} className={styles.pct}>
          00%
        </span>
      </div>
      <div ref={stackRef} className={styles.heroStack}>
        <i
          ref={bracketTlRef}
          className={`${styles.bracket} ${styles.bracketTl}`}
          aria-hidden="true"
        />
        <i
          ref={bracketTrRef}
          className={`${styles.bracket} ${styles.bracketTr}`}
          aria-hidden="true"
        />
        <i
          ref={bracketBlRef}
          className={`${styles.bracket} ${styles.bracketBl}`}
          aria-hidden="true"
        />
        <i
          ref={bracketBrRef}
          className={`${styles.bracket} ${styles.bracketBr}`}
          aria-hidden="true"
        />
        <span ref={badgeRef} className={styles.badge}>
          <svg
            className={styles.badgeIcon}
            viewBox="0 0 16 16"
            fill="none"
            aria-hidden="true"
          >
            <path
              d="M8 1.4L14.6 8L8 14.6L1.4 8Z"
              stroke="#F26B83"
              strokeWidth="1.3"
            />
            <path
              d="M8 5v3.4"
              stroke="#FFF0F3"
              strokeWidth="1.35"
              strokeLinecap="round"
            />
            <circle cx="8" cy="11" r=".95" fill="#FFF0F3" />
          </svg>
          تم رصد ثغرة محتملة
        </span>
        <div ref={titleWrapRef} className={styles.titleWrap}>
          <h1 ref={titleRef} className={styles.title}>
            كاشف الثغرات
          </h1>
        </div>
        <div ref={ruleRef} className={styles.rule} aria-hidden="true">
          <i className={styles.ruleDiamond} />
          <b className={styles.ruleLine} />
          <i className={styles.ruleDiamond} />
        </div>
        <p ref={subRef} className={styles.sub}>
          اكتشف ما فاتك
        </p>
      </div>
    </section>,
    document.body,
  );
});
