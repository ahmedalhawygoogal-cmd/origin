"use client";

import type { CSSProperties, ChangeEvent, KeyboardEvent, ReactNode, RefObject } from "react";
import { useEffect, useRef } from "react";
import type { AgentMode } from "@/lib/ai/agent/types";
import { useInkStreamTheme, usePrefersReducedMotion } from "./ink-stream";
import styles from "./mode-composer.module.css";

const TAU = Math.PI * 2;
const MAX_DPR = 2;

interface ComposerModeVisual {
  id: AgentMode;
  accent: string;
  accentHi: string;
  bright: string;
  rgb: string;
  bdNight: string;
  bdDay: string;
  orbGrad: string;
  orbGlow: string;
  imgN: string;
  imgD: string;
  icon: ReactNode;
}

interface Seed {
  dx: number;
  y: number;
  r: number;
  spd: number;
  ph: number;
  star: boolean;
}

interface Spark {
  x: number;
  y: number;
  vx: number;
  vy: number;
  life: number;
  maxLife: number;
  sz: number;
}

const SEEDS: Seed[] = Array.from({ length: 24 }, (_, i) => ({
  dx: (i * 0.6180339887 - Math.floor(i * 0.6180339887) - 0.5) * 0.56,
  y: (i * 0.371) % 1,
  r: 0.75 + (i % 3) * 0.52,
  spd: 0.08 + (i % 4) * 0.025,
  ph: i * 1.37,
  star: i % 5 === 0,
}));

const SKY_STARS = [
  { x: 0.14, y: 0.24, sz: 5.2, ph: 0.3 },
  { x: 0.24, y: 0.54, sz: 3.8, ph: 1.9 },
  { x: 0.64, y: 0.22, sz: 4.8, ph: 3.2 },
  { x: 0.78, y: 0.44, sz: 3.6, ph: 4.7 },
];

const COMPOSER_MODES: Record<AgentMode, ComposerModeVisual> = {
  free: {
    id: "free",
    accent: "#DFB059",
    accentHi: "#FCE4A2",
    bright: "#FFF5CC",
    rgb: "223,176,89",
    bdNight: "rgba(252,228,162,0.44)",
    bdDay: "rgba(181,129,30,0.34)",
    orbGrad: "linear-gradient(145deg, #FCE4A2 0%, #DFB059 54%, #7A5414 100%)",
    orbGlow: "rgba(223,176,89,0.62)",
    imgN: "/images/composer-free-night.webp",
    imgD: "/images/composer-free-day.webp",
    icon: (
      <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.6" aria-hidden="true">
        <circle cx="12" cy="12" r="7.5" strokeOpacity="0.9" />
        <ellipse
          cx="12"
          cy="12"
          rx="7.5"
          ry="3.2"
          transform="rotate(-32 12 12)"
          strokeOpacity="0.72"
        />
        <path
          d="M12 6.8l1.2 3.8 3.8 1.4-3.8 1.4-1.2 3.8-1.2-3.8L7 12l3.8-1.4z"
          fill="currentColor"
          stroke="none"
        />
      </svg>
    ),
  },
  gap_detector: {
    id: "gap_detector",
    accent: "#D93855",
    accentHi: "#FF859E",
    bright: "#FFE8EE",
    rgb: "217,56,85",
    bdNight: "rgba(255,133,158,0.44)",
    bdDay: "rgba(184,34,64,0.34)",
    orbGrad: "linear-gradient(145deg, #FF99AD 0%, #D93855 54%, #6D1126 100%)",
    orbGlow: "rgba(217,56,85,0.62)",
    imgN: "/images/composer-gap_detector-night.webp",
    imgD: "/images/composer-gap_detector-day.webp",
    icon: (
      <svg
        viewBox="0 0 24 24"
        fill="none"
        stroke="currentColor"
        strokeWidth="1.7"
        strokeLinecap="round"
        aria-hidden="true"
      >
        <circle cx="12" cy="12" r="7.2" strokeOpacity="0.88" />
        <path d="M12 3.2v3.1M12 17.7v3.1M3.2 12h3.1M17.7 12h3.1" />
        <path d="M12 8.7l2.5 3.3-2.5 3.3-2.5-3.3z" fill="currentColor" stroke="none" />
      </svg>
    ),
  },
  opponent_move: {
    id: "opponent_move",
    accent: "#9B52BA",
    accentHi: "#D3A2EC",
    bright: "#F3E3FC",
    rgb: "155,82,186",
    bdNight: "rgba(195,142,224,0.44)",
    bdDay: "rgba(122,54,153,0.34)",
    orbGrad: "linear-gradient(145deg, #D5A6EE 0%, #8E44AD 54%, #4B1D61 100%)",
    orbGlow: "rgba(142,68,173,0.62)",
    imgN: "/images/composer-opponent_move-night.webp",
    imgD: "/images/composer-opponent_move-day.webp",
    icon: (
      <svg
        viewBox="0 0 24 24"
        fill="none"
        stroke="currentColor"
        strokeWidth="1.6"
        strokeLinejoin="round"
        strokeLinecap="round"
        aria-hidden="true"
      >
        <path
          d="M18 19H6.5v-1.8l2-1.8v-2.6l-1.9-.6c-.8-.25-1.15-1-.75-1.7l2.5-4.1c.3-.5.8-.9 1.35-1.05L10.3 3.8l1.6 1.2h1.6c2.6 0 4.2 2.1 4.2 4.8 0 2.3-1.05 4.25-2.75 5.45L18 17.2V19z"
          fill="currentColor"
          fillOpacity="0.22"
        />
        <path d="M6.2 19h12" strokeWidth="1.8" />
        <circle cx="11.4" cy="8.2" r="0.95" fill="currentColor" stroke="none" />
      </svg>
    ),
  },
  what_if: {
    id: "what_if",
    accent: "#1B9AAA",
    accentHi: "#5FE0EB",
    bright: "#DBFCFF",
    rgb: "27,154,170",
    bdNight: "rgba(79,209,222,0.44)",
    bdDay: "rgba(18,121,135,0.34)",
    orbGrad: "linear-gradient(145deg, #6CE3EE 0%, #1B9AAA 54%, #0B4D57 100%)",
    orbGlow: "rgba(27,154,170,0.60)",
    imgN: "/images/composer-what_if-night.webp",
    imgD: "/images/composer-what_if-day.webp",
    icon: (
      <svg
        viewBox="0 0 24 24"
        fill="none"
        stroke="currentColor"
        strokeWidth="1.8"
        strokeLinecap="round"
        strokeLinejoin="round"
        aria-hidden="true"
      >
        <path d="M12 18.8V12" />
        <path d="M12 12c0-2.6-2.4-3.8-4.7-5.6" />
        <path d="M12 12c0-2.6 2.4-3.8 4.7-5.6" />
        <circle cx="12" cy="19" r="1.9" fill="currentColor" stroke="none" />
        <circle cx="6.7" cy="5.9" r="1.9" fill="currentColor" stroke="none" />
        <circle cx="17.3" cy="5.9" r="1.9" fill="currentColor" stroke="none" />
        <circle cx="12" cy="11.7" r="1.25" fill="currentColor" stroke="none" />
      </svg>
    ),
  },
  reader_lens: {
    id: "reader_lens",
    accent: "#3B82C4",
    accentHi: "#7CC0FA",
    bright: "#E3F2FF",
    rgb: "59,130,196",
    bdNight: "rgba(111,179,242,0.44)",
    bdDay: "rgba(47,111,170,0.34)",
    orbGrad: "linear-gradient(145deg, #86C3FA 0%, #3B82C4 54%, #1A4670 100%)",
    orbGlow: "rgba(59,130,196,0.60)",
    imgN: "/images/composer-reader_lens-night.webp",
    imgD: "/images/composer-reader_lens-day.webp",
    icon: (
      <svg viewBox="0 0 24 24" fill="none" aria-hidden="true">
        <path
          d="M3.2 12c2.1-3.9 5.2-5.7 8.8-5.7s6.7 1.8 8.8 5.7c-2.1 3.9-5.2 5.7-8.8 5.7s-6.7-1.8-8.8-5.7z"
          stroke="currentColor"
          strokeWidth="1.7"
          strokeLinejoin="round"
          fill="currentColor"
          fillOpacity="0.16"
        />
        <circle
          cx="12"
          cy="12"
          r="3.4"
          stroke="currentColor"
          strokeWidth="1.5"
          fill="currentColor"
          fillOpacity="0.28"
        />
        <circle cx="12" cy="12" r="1.45" fill="currentColor" />
        <circle cx="13.2" cy="10.8" r="0.85" fill="#FFFFFF" />
      </svg>
    ),
  },
  manga_director: {
    id: "manga_director",
    accent: "#C87A3E",
    accentHi: "#F4C892",
    bright: "#FFF2E0",
    rgb: "200,122,62",
    bdNight: "rgba(232,168,108,0.44)",
    bdDay: "rgba(168,94,38,0.34)",
    orbGrad: "linear-gradient(145deg, #F4C892 0%, #C87A3E 54%, #663412 100%)",
    orbGlow: "rgba(200,122,62,0.62)",
    imgN: "/images/composer-manga_director-night.webp",
    imgD: "/images/composer-manga_director-day.webp",
    icon: (
      <svg
        viewBox="0 0 24 24"
        fill="none"
        stroke="currentColor"
        strokeWidth="1.5"
        strokeLinecap="round"
        strokeLinejoin="round"
        aria-hidden="true"
      >
        <circle cx="12" cy="12" r="7.8" strokeWidth="1.7" />
        <path
          d="M14.3 4.6l-2.6 5.2M19.3 9.4l-5.7-.1M17.8 16.5l-2.9-4.9M11.6 19.8l1.2-5.6M5.4 16.2l4.7-3.1M6.1 7.6l4.4 3.6"
          strokeOpacity="0.88"
        />
        <circle cx="12" cy="12" r="2.3" fill="currentColor" stroke="none" />
      </svg>
    ),
  },
};

function drawStar4(
  ctx: CanvasRenderingContext2D,
  cx: number,
  cy: number,
  len: number,
  alpha: number,
  color: string,
  coreCol: string,
  rot = 0,
) {
  const w = len * 0.16;
  ctx.save();
  ctx.translate(cx, cy);
  if (rot) ctx.rotate(rot);
  ctx.globalAlpha = alpha;
  ctx.fillStyle = color;
  ctx.beginPath();
  ctx.moveTo(0, -len);
  ctx.quadraticCurveTo(w, -w, len, 0);
  ctx.quadraticCurveTo(w, w, 0, len);
  ctx.quadraticCurveTo(-w, w, -len, 0);
  ctx.quadraticCurveTo(-w, -w, 0, -len);
  ctx.closePath();
  ctx.fill();
  ctx.fillStyle = coreCol;
  ctx.beginPath();
  ctx.arc(0, 0, Math.max(0.7, len * 0.14), 0, TAU);
  ctx.fill();
  ctx.restore();
}

function drawSheen(
  ctx: CanvasRenderingContext2D,
  W: number,
  H: number,
  t: number,
  night: boolean,
  offset: number,
) {
  const cyc = (t * 0.13 + offset) % 1;
  if (cyc >= 0.34) return;
  const u = cyc / 0.34;
  const gx = -90 + u * (W + 210);
  ctx.save();
  ctx.transform(1, 0, -0.34, 1, 0, 0);
  const gg = ctx.createLinearGradient(gx - 48, 0, gx + 48, 0);
  gg.addColorStop(0, "rgba(255,255,255,0)");
  gg.addColorStop(0.5, night ? "rgba(255,255,255,0.085)" : "rgba(255,255,255,0.42)");
  gg.addColorStop(1, "rgba(255,255,255,0)");
  ctx.fillStyle = gg;
  ctx.fillRect(gx - 48, -10, 96, H + 20);
  ctx.restore();
}

function drawModeFx(
  ctx: CanvasRenderingContext2D,
  W: number,
  H: number,
  m: ComposerModeVisual,
  focus: number,
  sparks: Spark[],
  t: number,
  dt: number,
  night: boolean,
) {
  const b = 1 + focus * 0.28;
  const cx = m.id === "gap_detector" ? W * 0.295 : W * 0.45;
  const cy = m.id === "gap_detector" ? H * 0.49 : H * 0.5;
  ctx.clearRect(0, 0, W, H);

  const pulse = 0.5 + 0.5 * Math.sin(t * (m.id === "gap_detector" ? 2.1 : 1.9));
  const hg = ctx.createRadialGradient(cx, cy, 4, cx, cy, 42 + pulse * 14);
  hg.addColorStop(0, `rgba(${m.rgb}, ${night ? 0.2 + pulse * 0.12 : 0.14 + pulse * 0.09})`);
  hg.addColorStop(1, `rgba(${m.rgb}, 0)`);
  ctx.globalAlpha = b;
  ctx.fillStyle = hg;
  ctx.beginPath();
  ctx.arc(cx, cy, 42 + pulse * 14, 0, TAU);
  ctx.fill();

  if (m.id === "free") {
    const twC = Math.pow(0.5 + 0.5 * Math.sin(t * 1.85 + 0.4), 2.1);
    if (twC > 0.12) {
      drawStar4(
        ctx,
        cx,
        cy,
        6.6 * (0.6 + twC * 0.5),
        twC * (night ? 0.96 : 0.84) * b,
        night ? "#FFF5CC" : "#FFFFFF",
        "#FFFFFF",
        0,
      );
    }
    for (let i = 0; i < 24; i++) {
      const d = SEEDS[i];
      let ny = (d.y - t * d.spd) % 1;
      if (ny < 0) ny += 1;
      const px = cx + d.dx * W + Math.sin(t * 1.4 + d.ph) * 6;
      const py = ny * H;
      const fade = Math.sin(ny * Math.PI);
      const tw = 0.4 + 0.6 * Math.sin(t * 2.2 + d.ph);
      if (d.star) {
        drawStar4(
          ctx,
          px,
          py,
          3.8 + d.r,
          fade * tw * (night ? 0.92 : 0.72) * b,
          night ? "#FCE4A2" : "#B5811E",
          "#FFFFFF",
          t * 0.5 + d.ph,
        );
      } else {
        ctx.globalAlpha = fade * tw * (night ? 0.84 : 0.58) * b;
        ctx.fillStyle =
          i % 3 === 0 ? (night ? "#FFF9E2" : "#FFFFFF") : night ? "#FCE4A2" : "#B5811E";
        ctx.beginPath();
        ctx.arc(px, py, d.r, 0, TAU);
        ctx.fill();
      }
    }
    for (let i = 0; i < SKY_STARS.length; i++) {
      const s = SKY_STARS[i];
      const tw = Math.pow(0.5 + 0.5 * Math.sin(t * 1.6 + s.ph), 2.0);
      if (tw < 0.08) continue;
      drawStar4(
        ctx,
        s.x * W,
        s.y * H + Math.sin(t * 0.8 + s.ph) * 2,
        s.sz * (0.6 + tw * 0.45),
        tw * (night ? 0.88 : 0.66) * b,
        night ? "#FCE4A2" : "#C98F22",
        "#FFFFFF",
        Math.sin(t * 0.4 + s.ph) * 0.18,
      );
    }
    const shootCyc = (t * 0.17 + (night ? 0.15 : 0.6)) % 1;
    if (shootCyc < 0.22) {
      const u = shootCyc / 0.22;
      const sx = W * 0.86 - u * W * 0.68;
      const sy = H * 0.1 + u * H * 0.28;
      const tx = sx + 48;
      const ty = sy - 20;
      const fade = Math.sin(u * Math.PI);
      const lg = ctx.createLinearGradient(sx, sy, tx, ty);
      lg.addColorStop(0, night ? "#FFFDF0" : "#FFFFFF");
      lg.addColorStop(0.35, night ? "rgba(252,228,162,0.72)" : "rgba(201,143,34,0.56)");
      lg.addColorStop(1, "rgba(223,176,89,0)");
      ctx.globalAlpha = fade * (night ? 0.9 : 0.76) * b;
      ctx.strokeStyle = lg;
      ctx.lineWidth = 1.5;
      ctx.lineCap = "round";
      ctx.beginPath();
      ctx.moveTo(sx, sy);
      ctx.lineTo(tx, ty);
      ctx.stroke();
      drawStar4(ctx, sx, sy, 4.2, fade * b, "#FFFFFF", "#FFFFFF", 0);
    }
    drawSheen(ctx, W, H, t, night, 0.04);
  } else if (m.id === "gap_detector") {
    const tw1 = Math.pow(0.5 + 0.5 * Math.sin(t * 2.0 + 0.3), 2.3);
    if (tw1 > 0.1) {
      drawStar4(
        ctx,
        cx,
        cy,
        5.8 * (0.6 + tw1 * 0.5),
        tw1 * (night ? 0.92 : 0.72) * b,
        night ? "#FFE8EE" : "#FFFFFF",
        "#FFFFFF",
      );
    }
    for (let i = 0; i < 20; i++) {
      const e = SEEDS[i];
      let ny = (e.y - t * (e.spd * 1.15)) % 1;
      if (ny < 0) ny += 1;
      const px = cx + e.dx * 0.42 * W + Math.sin(t * 1.9 + e.ph) * 5;
      const py = H * 0.62 - (1 - ny) * (H * 0.58);
      const fade = Math.sin(ny * Math.PI);
      ctx.globalAlpha = fade * (night ? 0.85 : 0.6) * b;
      ctx.fillStyle =
        i % 3 === 0 ? (night ? "#FFF2F5" : "#FFFFFF") : night ? "#FF8EA6" : "#D93855";
      ctx.beginPath();
      ctx.arc(px, py, e.r, 0, TAU);
      ctx.fill();
    }
    drawSheen(ctx, W, H, t, night, 0.22);
  } else if (m.id === "opponent_move") {
    for (let i = 0; i < 16; i++) {
      const s = SEEDS[i];
      let ny = (s.y - t * s.spd) % 1;
      if (ny < 0) ny += 1;
      const px = cx + s.dx * W + Math.sin(t * 1.3 + s.ph) * 5;
      const py = ny * H;
      const fade = Math.sin(ny * Math.PI);
      ctx.save();
      ctx.translate(px, py);
      ctx.rotate(Math.PI / 4);
      ctx.globalAlpha = fade * (night ? 0.85 : 0.62) * b;
      ctx.fillStyle = i % 3 === 0 ? (night ? m.bright : "#FFFFFF") : m.accentHi;
      const sz = 2.0 + s.r * 1.6;
      ctx.fillRect(-sz / 2, -sz / 2, sz, sz);
      ctx.restore();
    }
    const tw = Math.pow(0.5 + 0.5 * Math.sin(t * 2.0 + 0.8), 2.2);
    if (tw > 0.12) {
      drawStar4(ctx, cx + 10, cy - 22, 5.2 * tw, tw * 0.9 * b, m.accentHi, "#FFFFFF");
    }
    drawSheen(ctx, W, H, t, night, 0.12);
  } else if (m.id === "what_if") {
    for (let i = 0; i < 20; i++) {
      const s = SEEDS[i];
      let ny = (s.y - t * (s.spd * 0.85)) % 1;
      if (ny < 0) ny += 1;
      const px = cx + s.dx * W * 1.1 + Math.sin(t * 1.5 + s.ph) * 7;
      const py = ny * H;
      const fade = Math.sin(ny * Math.PI);
      const tw = 0.45 + 0.55 * Math.sin(t * 2.2 + s.ph);
      ctx.globalAlpha = fade * tw * (night ? 0.88 : 0.64) * b;
      ctx.fillStyle = i % 3 === 0 ? "#FFFFFF" : night ? m.accentHi : m.accent;
      ctx.beginPath();
      ctx.arc(px, py, s.r * 1.15, 0, TAU);
      ctx.fill();
    }
    const tw = Math.pow(0.5 + 0.5 * Math.sin(t * 1.8), 2.0);
    if (tw > 0.12) {
      drawStar4(ctx, cx - 8, cy - 16, 5.6 * tw, tw * 0.92 * b, m.bright, "#FFFFFF");
    }
    drawSheen(ctx, W, H, t, night, 0.36);
  } else if (m.id === "reader_lens") {
    for (let i = 0; i < 10; i++) {
      const s = SEEDS[i + 2];
      const px = cx + s.dx * W * 1.2 + Math.sin(t * 0.6 + s.ph) * 6;
      const py = 18 + s.y * (H - 36) + Math.cos(t * 0.7 + s.ph) * 4;
      const rad = 4.2 + (i % 3) * 3.8;
      const tw = 0.4 + 0.6 * Math.sin(t * 1.5 + s.ph);
      ctx.globalAlpha = tw * (night ? 0.22 : 0.18) * b;
      ctx.fillStyle = night ? m.accentHi : m.accent;
      ctx.beginPath();
      ctx.arc(px, py, rad, 0, TAU);
      ctx.fill();
      ctx.strokeStyle = night ? "#FFFFFF" : m.accent;
      ctx.lineWidth = 0.6;
      ctx.globalAlpha = tw * (night ? 0.34 : 0.26) * b;
      ctx.beginPath();
      ctx.arc(px, py, rad, 0, TAU);
      ctx.stroke();
    }
    const tw = Math.pow(0.5 + 0.5 * Math.sin(t * 1.7 + 1.1), 2.1);
    if (tw > 0.1) {
      drawStar4(ctx, cx - 10, cy - 8, 6.0 * tw, tw * 0.94 * b, "#FFFFFF", "#FFFFFF");
    }
    drawSheen(ctx, W, H, t, night, 0.6);
  } else if (m.id === "manga_director") {
    for (let i = 0; i < 18; i++) {
      const s = SEEDS[i];
      let ny = (s.y - t * (s.spd * 1.28)) % 1;
      if (ny < 0) ny += 1;
      const drift = Math.sin(t * 2.0 + s.ph);
      const px = cx + s.dx * W * 1.06 + drift * 6.5;
      const py = ny * H;
      const fade = Math.sin(ny * Math.PI);
      const hot = i % 3 === 0;
      const col = hot ? (night ? "#FFF3DE" : "#FFFFFF") : night ? m.accentHi : m.accent;
      const tailLen = hot ? 14 : 9 + (i % 3) * 3;
      const tailDx = -drift * 2.4;
      const tg = ctx.createLinearGradient(px, py, px + tailDx, py + tailLen);
      tg.addColorStop(0, col);
      tg.addColorStop(1, "rgba(200,122,62,0)");
      ctx.strokeStyle = tg;
      ctx.lineWidth = hot ? 1.8 : Math.max(0.95, s.r * 0.92);
      ctx.lineCap = "round";
      ctx.globalAlpha = fade * (night ? 0.68 : 0.46) * b;
      ctx.beginPath();
      ctx.moveTo(px, py);
      ctx.lineTo(px + tailDx, py + tailLen);
      ctx.stroke();
      ctx.fillStyle = col;
      ctx.globalAlpha = fade * (night ? 0.96 : 0.8) * b;
      ctx.beginPath();
      ctx.arc(px, py, hot ? 1.7 : s.r * 1.05, 0, TAU);
      ctx.fill();
    }
    const tw = Math.pow(0.5 + 0.5 * Math.sin(t * 2.0 + 1.6), 2.4);
    if (tw > 0.12) {
      drawStar4(ctx, cx + 6, cy - 10, 6.4 * tw, tw * 0.95 * b, m.bright, "#FFFFFF");
    }
    drawSheen(ctx, W, H, t, night, 0.84);
  }

  for (let i = sparks.length - 1; i >= 0; i--) {
    const sp = sparks[i];
    sp.life += dt;
    if (sp.life >= sp.maxLife) {
      sparks.splice(i, 1);
      continue;
    }
    sp.x += sp.vx * dt;
    sp.y += sp.vy * dt;
    sp.vx *= 0.94;
    sp.vy *= 0.94;
    const u = 1 - sp.life / sp.maxLife;
    drawStar4(
      ctx,
      sp.x,
      sp.y,
      sp.sz * (0.5 + u * 0.6),
      u * (night ? 0.96 : 0.86),
      night ? m.accentHi : m.accent,
      "#FFFFFF",
    );
  }
  ctx.globalAlpha = 1;
}

export interface AgentModeComposerProps {
  mode: AgentMode;
  modeLabel: string;
  modeMenuOpen: boolean;
  btnPulseKey: number;
  draft: string;
  placeholder: string;
  streaming: boolean;
  loadingConversation: boolean;
  textareaRef: RefObject<HTMLTextAreaElement | null>;
  onToggleModeMenu: () => void;
  onDraftChange: (value: string) => void;
  onKeyDown: (event: KeyboardEvent<HTMLTextAreaElement>) => void;
  onStop: () => void;
}

export function AgentModeComposer({
  mode,
  modeLabel,
  modeMenuOpen,
  btnPulseKey,
  draft,
  placeholder,
  streaming,
  loadingConversation,
  textareaRef,
  onToggleModeMenu,
  onDraftChange,
  onKeyDown,
  onStop,
}: AgentModeComposerProps) {
  const theme = useInkStreamTheme();
  const reduceMotion = usePrefersReducedMotion();
  const visual = COMPOSER_MODES[mode];

  const boxRef = useRef<HTMLDivElement | null>(null);
  const canvasRef = useRef<HTMLCanvasElement | null>(null);

  const fxStateRef = useRef<{
    W: number;
    H: number;
    focus: number;
    targetFocus: number;
    sparks: Spark[];
    elapsed: number;
    mode: ComposerModeVisual;
    night: boolean;
    reduceMotion: boolean;
    ctx: CanvasRenderingContext2D | null;
  }>({
    W: 380,
    H: 138,
    focus: 0,
    targetFocus: 0,
    sparks: [],
    elapsed: 0,
    mode: visual,
    night: theme === "night",
    reduceMotion,
    ctx: null,
  });

  // Sync latest mode/theme/motion preferences into ref without restarting the rAF loop.
  useEffect(() => {
    const st = fxStateRef.current;
    const modeChanged = st.mode.id !== visual.id;
    st.mode = visual;
    st.night = theme === "night";
    st.reduceMotion = reduceMotion;
    if (modeChanged) {
      st.sparks.length = 0;
    }
    if (st.ctx && (reduceMotion || document.hidden)) {
      drawModeFx(
        st.ctx,
        st.W,
        st.H,
        st.mode,
        st.focus,
        st.sparks,
        reduceMotion ? 1.4 : st.elapsed,
        0,
        st.night,
      );
    }
  }, [visual, theme, reduceMotion]);

  useEffect(() => {
    const box = boxRef.current;
    const canvas = canvasRef.current;
    if (!box || !canvas) return;
    const ctx = canvas.getContext("2d");
    if (!ctx) return;

    const st = fxStateRef.current;
    st.ctx = ctx;

    const resize = () => {
      const dpr = Math.min(window.devicePixelRatio || 1, MAX_DPR);
      const r = box.getBoundingClientRect();
      st.W = Math.max(120, r.width);
      st.H = Math.max(100, r.height);
      canvas.width = Math.round(st.W * dpr);
      canvas.height = Math.round(st.H * dpr);
      ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
      if (st.reduceMotion || document.hidden) {
        drawModeFx(
          ctx,
          st.W,
          st.H,
          st.mode,
          st.focus,
          st.sparks,
          st.reduceMotion ? 1.4 : st.elapsed,
          0,
          st.night,
        );
      }
    };

    resize();

    const ro = typeof ResizeObserver !== "undefined" ? new ResizeObserver(resize) : null;
    ro?.observe(box);
    window.addEventListener("resize", resize);

    let rafId = 0;
    let lastNow = performance.now();
    let disposed = false;

    const tick = (now: number) => {
      rafId = 0;
      if (disposed) return;
      const dt = Math.min(0.028, Math.max(0, (now - lastNow) / 1000));
      lastNow = now;
      st.elapsed += dt;
      st.focus += (st.targetFocus - st.focus) * Math.min(1, dt * 7);
      drawModeFx(ctx, st.W, st.H, st.mode, st.focus, st.sparks, st.elapsed, dt, st.night);
      if (!st.reduceMotion && !document.hidden) {
        rafId = window.requestAnimationFrame(tick);
      }
    };

    const start = () => {
      if (disposed) return;
      if (st.reduceMotion) {
        drawModeFx(ctx, st.W, st.H, st.mode, st.focus, st.sparks, 1.4, 0, st.night);
        return;
      }
      if (!rafId && !document.hidden) {
        lastNow = performance.now();
        rafId = window.requestAnimationFrame(tick);
      }
    };

    const onVisibility = () => {
      if (document.hidden && rafId) {
        window.cancelAnimationFrame(rafId);
        rafId = 0;
      } else if (!document.hidden) {
        start();
      }
    };

    document.addEventListener("visibilitychange", onVisibility);
    start();

    return () => {
      disposed = true;
      if (rafId) window.cancelAnimationFrame(rafId);
      document.removeEventListener("visibilitychange", onVisibility);
      window.removeEventListener("resize", resize);
      ro?.disconnect();
      st.ctx = null;
    };
  }, [reduceMotion]);

  const spawnBurst = (count: number, fromTyping: boolean) => {
    const st = fxStateRef.current;
    if (st.reduceMotion) return;
    const cx = st.mode.id === "gap_detector" ? st.W * 0.295 : st.W * 0.45;
    for (let i = 0; i < count; i++) {
      const sx = fromTyping
        ? st.W - 36 - Math.random() * (st.W * 0.46)
        : cx + (Math.random() - 0.5) * 44;
      const sy = fromTyping
        ? 20 + Math.random() * 28
        : st.H * 0.5 + (Math.random() - 0.5) * 28;
      const ang = -Math.PI * 0.5 + (Math.random() - 0.5) * Math.PI * 1.2;
      const spd = 16 + Math.random() * 30;
      st.sparks.push({
        x: sx,
        y: sy,
        vx: Math.cos(ang) * spd,
        vy: Math.sin(ang) * spd - 8,
        life: 0,
        maxLife: 0.55 + Math.random() * 0.34,
        sz: 2.6 + Math.random() * 2.6,
      });
    }
    if (st.sparks.length > 36) {
      st.sparks.splice(0, st.sparks.length - 36);
    }
  };

  const handleChange = (event: ChangeEvent<HTMLTextAreaElement>) => {
    onDraftChange(event.target.value);
    spawnBurst(3, true);
  };

  const cssVars = {
    "--accent": visual.accent,
    "--accent-hi": visual.accentHi,
    "--bd-night": visual.bdNight,
    "--bd-day": visual.bdDay,
    "--orb-grad": visual.orbGrad,
    "--orb-glow": visual.orbGlow,
  } as CSSProperties;

  const canSend = Boolean(draft.trim()) && !loadingConversation;

  return (
    <div
      ref={boxRef}
      className={styles.composer}
      data-mode={visual.id}
      data-theme={theme}
      style={cssVars}
    >
      <img
        className={styles.artBg}
        src={theme === "night" ? visual.imgN : visual.imgD}
        alt=""
        aria-hidden="true"
        draggable={false}
      />
      <span className={styles.readScrim} aria-hidden="true" />
      <canvas ref={canvasRef} className={styles.fxCanvas} aria-hidden="true" />
      <span className={styles.rimTop} aria-hidden="true" />
      <span className={styles.rimBottom} aria-hidden="true" />

      <textarea
        ref={textareaRef}
        dir="auto"
        rows={1}
        value={draft}
        onChange={handleChange}
        onFocus={() => {
          fxStateRef.current.targetFocus = 1;
          spawnBurst(5, false);
        }}
        onBlur={() => {
          fxStateRef.current.targetFocus = 0;
        }}
        onKeyDown={onKeyDown}
        placeholder={placeholder}
        aria-label="رسالتك للوكيل الإبداعي"
        className={`${styles.compInput} bidi`}
      />

      <div className={styles.compBar}>
        <div className={styles.compRight}>
          <div className={styles.orbWrap}>
            {btnPulseKey ? (
              <span
                key={`btn-ripple-${btnPulseKey}`}
                aria-hidden="true"
                className="agent-mode-btn-ripple pointer-events-none absolute inset-0 rounded-full"
              />
            ) : null}
            <button
              type="button"
              onClick={onToggleModeMenu}
              aria-expanded={modeMenuOpen}
              aria-label="اختيار وضع الوكيل"
              title={`الوضع الحالي: ${modeLabel}`}
              className={styles.modeOrb}
            >
              <span
                key={btnPulseKey ? `icon-pop-${btnPulseKey}` : "icon-rest"}
                className={btnPulseKey > 0 ? "agent-mode-btn-pop inline-flex" : "inline-flex"}
              >
                {visual.icon}
              </span>
            </button>
          </div>
        </div>

        {streaming ? (
          <button
            type="button"
            onClick={onStop}
            aria-label="إيقاف التوليد"
            title="إيقاف التوليد"
            className={styles.stopPill}
          >
            <span>إيقاف</span>
            <svg viewBox="0 0 16 16" aria-hidden="true">
              <rect x="3" y="3" width="10" height="10" rx="2" />
            </svg>
          </button>
        ) : (
          <button
            type="submit"
            disabled={!canSend}
            aria-label="إرسال"
            className={styles.sendPill}
          >
            <span>إرسال</span>
            <svg
              viewBox="0 0 24 24"
              fill="none"
              stroke="currentColor"
              strokeWidth="2.5"
              strokeLinecap="round"
              strokeLinejoin="round"
              aria-hidden="true"
            >
              <line x1="12" y1="19" x2="12" y2="5" />
              <polyline points="6 11 12 5 18 11" />
            </svg>
          </button>
        )}
      </div>
    </div>
  );
}
