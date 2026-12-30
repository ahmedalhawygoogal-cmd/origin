"use client";

import type { CSSProperties, ReactNode } from "react";
import { useEffect, useRef, useState } from "react";
import type { AgentMode } from "@/lib/ai/agent/types";
import { useInkStreamTheme, usePrefersReducedMotion } from "./ink-stream";
import styles from "./mode-empty-state.module.css";

const TAU = Math.PI * 2;
const MAX_DPR = 2;

const MOTES = Array.from({ length: 12 }, (_, i) => ({
  x: (i * 0.6180339887) % 1,
  y: (i * 0.371) % 1,
  r: 0.9 + (i % 3) * 0.5,
  spd: 0.032 + (i % 3) * 0.014,
  ph: i * 1.5,
}));

const MODE_OFFSETS: Record<AgentMode, number> = {
  free: 0,
  gap_detector: 0.9,
  opponent_move: 1.8,
  what_if: 2.7,
  reader_lens: 3.6,
  manga_director: 4.5,
};

type IconKey =
  | "spark"
  | "layers"
  | "scale"
  | "crack"
  | "alert"
  | "shield"
  | "target"
  | "swords"
  | "crown"
  | "branch"
  | "bolt"
  | "flip"
  | "eye"
  | "pulse"
  | "chat"
  | "frame"
  | "camera"
  | "moon";

const SUGGESTION_ICONS: Record<IconKey, ReactNode> = {
  spark: (
    <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
      <path d="M12 3l1.9 5.3L19 10.2l-5.1 1.9L12 17.5l-1.9-5.4L5 10.2l5.1-1.9z" />
    </svg>
  ),
  layers: (
    <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
      <polygon points="12 3 2 8.5 12 14 22 8.5 12 3" />
      <polyline points="2 13.5 12 19 22 13.5" />
    </svg>
  ),
  scale: (
    <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
      <path d="M12 4v16M7 20h10M4 8h16" />
      <path d="M6 8l-2 5h4l-2-5zM18 8l-2 5h4l-2-5z" />
    </svg>
  ),
  crack: (
    <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
      <circle cx="11" cy="11" r="7" />
      <line x1="20" y1="20" x2="16.2" y2="16.2" />
      <path d="M10.8 7.5l-1.5 3.2 2.4 1.2-1.2 2.8" />
    </svg>
  ),
  alert: (
    <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
      <path d="M12 3.5l9.5 16.5h-19L12 3.5z" />
      <line x1="12" y1="10" x2="12" y2="14" />
      <circle cx="12" cy="17" r="0.6" fill="currentColor" />
    </svg>
  ),
  shield: (
    <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
      <path d="M12 3l7 3v5.5c0 4.5-3 7.9-7 9.5-4-1.6-7-5-7-9.5V6l7-3z" />
      <path d="M9 12l2 2 4-4" />
    </svg>
  ),
  target: (
    <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8" aria-hidden="true">
      <circle cx="12" cy="12" r="8" />
      <circle cx="12" cy="12" r="4" />
      <circle cx="12" cy="12" r="1.2" fill="currentColor" />
    </svg>
  ),
  swords: (
    <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
      <path d="M14.5 17.5L3 6V3h3l11.5 11.5" />
      <path d="M13 19l6-6M16 16l4 4M19 21l2-2" />
    </svg>
  ),
  crown: (
    <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
      <path d="M3 18h18l-1.5-9.5-4.5 3.5L12 6l-3 6-4.5-3.5L3 18z" />
    </svg>
  ),
  branch: (
    <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
      <circle cx="6" cy="18" r="2.2" />
      <circle cx="18" cy="6" r="2.2" />
      <circle cx="18" cy="18" r="2.2" />
      <path d="M8.2 18h7.6M8 16.5c2.5-2.5 3.8-8.5 7.8-10.2" />
    </svg>
  ),
  bolt: (
    <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
      <polygon points="13 2 4 14 11.5 14 10.5 22 20 10 12.5 10 13 2" />
    </svg>
  ),
  flip: (
    <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
      <path d="M3 12a9 9 0 0 1 15.5-6.3L21 8" />
      <path d="M21 3v5h-5" />
      <path d="M21 12a9 9 0 0 1-15.5 6.3L3 16" />
      <path d="M3 21v-5h5" />
    </svg>
  ),
  eye: (
    <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinejoin="round" aria-hidden="true">
      <path d="M2.5 12c2.2-4 5.5-6 9.5-6s7.3 2 9.5 6c-2.2 4-5.5 6-9.5 6s-7.3-2-9.5-6z" />
      <circle cx="12" cy="12" r="2.8" />
    </svg>
  ),
  pulse: (
    <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
      <polyline points="3 12 7 12 10 5 14 19 17 12 21 12" />
    </svg>
  ),
  chat: (
    <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
      <path d="M21 11.5a8 8 0 0 1-8.5 8 8.3 8.3 0 0 1-3.8-.9L3 20l1.4-5.2A7.9 7.9 0 0 1 3.5 11.5a8 8 0 0 1 8.5-8 8 8 0 0 1 9 8z" />
    </svg>
  ),
  frame: (
    <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinejoin="round" aria-hidden="true">
      <rect x="3" y="4" width="18" height="16" rx="2" />
      <line x1="11" y1="4" x2="11" y2="20" />
      <line x1="11" y1="12" x2="21" y2="12" />
    </svg>
  ),
  camera: (
    <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
      <path d="M4 8h3l2-2.5h6L17 8h3a1.5 1.5 0 0 1 1.5 1.5v8.5A1.5 1.5 0 0 1 20 19.5H4A1.5 1.5 0 0 1 2.5 18V9.5A1.5 1.5 0 0 1 4 8z" />
      <circle cx="12" cy="13.5" r="3.4" />
    </svg>
  ),
  moon: (
    <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
      <path d="M20.5 14.5A8.5 8.5 0 1 1 9.5 3.5a7 7 0 0 0 11 11z" />
    </svg>
  ),
};

interface EmptyModeConfig {
  id: AgentMode;
  accent: string;
  hi: string;
  dayTxt: string;
  rgb: string;
  orbGrad: string;
  orbGlow: string;
  title: string;
  sub: string;
  icon: ReactNode;
  items: ReadonlyArray<{ i: IconKey; t: string }>;
}

const EMPTY_MODES: Record<AgentMode, EmptyModeConfig> = {
  free: {
    id: "free",
    accent: "#DFB059",
    hi: "#FCE4A2",
    dayTxt: "#8F610C",
    rgb: "223,176,89",
    orbGrad: "linear-gradient(145deg, #FCE4A2 0%, #DFB059 54%, #7A5414 100%)",
    orbGlow: "rgba(223,176,89,0.56)",
    title: "فكّر بصوت عالي",
    sub: "اكتب فكرتك أو اختار بداية سريعة",
    icon: (
      <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.6" aria-hidden="true">
        <circle cx="12" cy="12" r="7.5" strokeOpacity="0.9" />
        <ellipse cx="12" cy="12" rx="7.5" ry="3.2" transform="rotate(-32 12 12)" strokeOpacity="0.72" />
        <path d="M12 6.8l1.2 3.8 3.8 1.4-3.8 1.4-1.2 3.8-1.2-3.8L7 12l3.8-1.4z" fill="currentColor" stroke="none" />
      </svg>
    ),
    items: [
      { i: "spark", t: "طوّرلي فكرة جديدة من الصفر" },
      { i: "layers", t: "رتّبلي أفكاري المبعثرة" },
      { i: "scale", t: "قارنلي بين اختيارين بصراحة" },
    ],
  },
  gap_detector: {
    id: "gap_detector",
    accent: "#D93855",
    hi: "#FF859E",
    dayTxt: "#A81E38",
    rgb: "217,56,85",
    orbGrad: "linear-gradient(145deg, #FF99AD 0%, #D93855 54%, #6D1126 100%)",
    orbGlow: "rgba(217,56,85,0.56)",
    title: "نكشف الثغرة بدقّة",
    sub: "ابعت خطتك أو قصتك نفحص نقط الضعف",
    icon: (
      <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.7" strokeLinecap="round" aria-hidden="true">
        <circle cx="12" cy="12" r="7.2" strokeOpacity="0.88" />
        <path d="M12 3.2v3.1M12 17.7v3.1M3.2 12h3.1M17.7 12h3.1" />
        <path d="M12 8.7l2.5 3.3-2.5 3.3-2.5-3.3z" fill="currentColor" stroke="none" />
      </svg>
    ),
    items: [
      { i: "crack", t: "اكشف الثغرات في الحبكة دي" },
      { i: "alert", t: "اختبر خطة مشروعي بقسوة" },
      { i: "shield", t: "راجع العرض ده قبل ما أبعته" },
    ],
  },
  opponent_move: {
    id: "opponent_move",
    accent: "#9B52BA",
    hi: "#D3A2EC",
    dayTxt: "#723091",
    rgb: "155,82,186",
    orbGrad: "linear-gradient(145deg, #D5A6EE 0%, #8E44AD 54%, #4B1D61 100%)",
    orbGlow: "rgba(142,68,173,0.56)",
    title: "اسبق الخصم بخطوة",
    sub: "اعرض خطوتك وشوف ردّه المضاد",
    icon: (
      <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.6" strokeLinejoin="round" strokeLinecap="round" aria-hidden="true">
        <path d="M18 19H6.5v-1.8l2-1.8v-2.6l-1.9-.6c-.8-.25-1.15-1-.75-1.7l2.5-4.1c.3-.5.8-.9 1.35-1.05L10.3 3.8l1.6 1.2h1.6c2.6 0 4.2 2.1 4.2 4.8 0 2.3-1.05 4.25-2.75 5.45L18 17.2V19z" fill="currentColor" fillOpacity="0.22" />
        <path d="M6.2 19h12" strokeWidth="1.8" />
        <circle cx="11.4" cy="8.2" r="0.95" fill="currentColor" stroke="none" />
      </svg>
    ),
    items: [
      { i: "target", t: "رد الخصم على قراري إيه؟" },
      { i: "swords", t: "تدرّب معايا على مفاوضة صعبة" },
      { i: "crown", t: "ازاي يوقعني في الفخ في القصة؟" },
    ],
  },
  what_if: {
    id: "what_if",
    accent: "#1B9AAA",
    hi: "#5FE0EB",
    dayTxt: "#0E6E7A",
    rgb: "27,154,170",
    orbGrad: "linear-gradient(145deg, #6CE3EE 0%, #1B9AAA 54%, #0B4D57 100%)",
    orbGlow: "rgba(27,154,170,0.54)",
    title: "فرّع الاحتمالات",
    sub: "غيّر تفصيلة واحدة وشوف 3 مسارات",
    icon: (
      <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
        <path d="M12 18.8V12" />
        <path d="M12 12c0-2.6-2.4-3.8-4.7-5.6" />
        <path d="M12 12c0-2.6 2.4-3.8 4.7-5.6" />
        <circle cx="12" cy="19" r="1.9" fill="currentColor" stroke="none" />
        <circle cx="6.7" cy="5.9" r="1.9" fill="currentColor" stroke="none" />
        <circle cx="17.3" cy="5.9" r="1.9" fill="currentColor" stroke="none" />
        <circle cx="12" cy="11.7" r="1.25" fill="currentColor" stroke="none" />
      </svg>
    ),
    items: [
      { i: "branch", t: "ماذا لو البطل فشل في أول محاولة؟" },
      { i: "bolt", t: "لو الخطة الأساسية وقفت فجأة" },
      { i: "flip", t: "لو عكسنا القاعدة الأساسية تماماً" },
    ],
  },
  reader_lens: {
    id: "reader_lens",
    accent: "#3B82C4",
    hi: "#7CC0FA",
    dayTxt: "#1F5C96",
    rgb: "59,130,196",
    orbGrad: "linear-gradient(145deg, #86C3FA 0%, #3B82C4 54%, #1A4670 100%)",
    orbGlow: "rgba(59,130,196,0.54)",
    title: "اقرأ بعيون الجمهور",
    sub: "ابعت فقرتك أقيسلك إحساس القارئ",
    icon: (
      <svg viewBox="0 0 24 24" fill="none" aria-hidden="true">
        <path d="M3.2 12c2.1-3.9 5.2-5.7 8.8-5.7s6.7 1.8 8.8 5.7c-2.1 3.9-5.2 5.7-8.8 5.7s-6.7-1.8-8.8-5.7z" stroke="currentColor" strokeWidth="1.7" strokeLinejoin="round" fill="currentColor" fillOpacity="0.16" />
        <circle cx="12" cy="12" r="3.4" stroke="currentColor" strokeWidth="1.5" fill="currentColor" fillOpacity="0.28" />
        <circle cx="12" cy="12" r="1.45" fill="currentColor" />
        <circle cx="13.2" cy="10.8" r="0.85" fill="#FFFFFF" />
      </svg>
    ),
    items: [
      { i: "eye", t: "قيّم إحساس أول 3 أسطر" },
      { i: "pulse", t: "فين القارئ ممكن يملّ أو يتوه؟" },
      { i: "chat", t: "هل الحوار طالع طبيعي؟" },
    ],
  },
  manga_director: {
    id: "manga_director",
    accent: "#C87A3E",
    hi: "#F4C892",
    dayTxt: "#924D18",
    rgb: "200,122,62",
    orbGrad: "linear-gradient(145deg, #F4C892 0%, #C87A3E 54%, #663412 100%)",
    orbGlow: "rgba(200,122,62,0.56)",
    title: "أخرج المشهد كادر بكادر",
    sub: "احكيلي اللحظة أقسّمها بانلز وكاميرا",
    icon: (
      <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.5" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
        <circle cx="12" cy="12" r="7.8" strokeWidth="1.7" />
        <path d="M14.3 4.6l-2.6 5.2M19.3 9.4l-5.7-.1M17.8 16.5l-2.9-4.9M11.6 19.8l1.2-5.6M5.4 16.2l4.7-3.1M6.1 7.6l4.4 3.6" strokeOpacity="0.88" />
        <circle cx="12" cy="12" r="2.3" fill="currentColor" stroke="none" />
      </svg>
    ),
    items: [
      { i: "frame", t: "حوّل المشهد لتخطيط بانلز" },
      { i: "camera", t: "اقترح زاوية كاميرا تخطف العين" },
      { i: "moon", t: "وظّف الصمت والظلال في المشهد" },
    ],
  },
};

function drawStar(
  ctx: CanvasRenderingContext2D,
  x: number,
  y: number,
  len: number,
  alpha: number,
  col: string,
) {
  const w = len * 0.17;
  ctx.save();
  ctx.translate(x, y);
  ctx.globalAlpha = alpha;
  ctx.fillStyle = col;
  ctx.beginPath();
  ctx.moveTo(0, -len);
  ctx.quadraticCurveTo(w, -w, len, 0);
  ctx.quadraticCurveTo(w, w, 0, len);
  ctx.quadraticCurveTo(-w, w, -len, 0);
  ctx.quadraticCurveTo(-w, -w, 0, -len);
  ctx.closePath();
  ctx.fill();
  ctx.restore();
}

function drawFrame(
  ctx: CanvasRenderingContext2D,
  W: number,
  H: number,
  cfg: EmptyModeConfig,
  offset: number,
  time: number,
  night: boolean,
) {
  ctx.clearRect(0, 0, W, H);
  const col = night ? cfg.hi : cfg.accent;
  for (let i = 0; i < MOTES.length; i++) {
    const mt = MOTES[i];
    let ny = (mt.y - time * mt.spd) % 1;
    if (ny < 0) ny += 1;
    const px = mt.x * W + Math.sin(time * 0.9 + mt.ph + offset) * 6;
    const py = ny * H * 0.62;
    const fade = Math.sin(ny * Math.PI);
    ctx.globalAlpha = fade * (night ? 0.48 : 0.3);
    ctx.fillStyle = i % 3 === 0 ? (night ? "#FFFFFF" : col) : col;
    ctx.beginPath();
    ctx.arc(px, py, mt.r, 0, TAU);
    ctx.fill();
  }
  const tw = Math.pow(0.5 + 0.5 * Math.sin(time * 1.6 + offset), 2.2);
  if (tw > 0.14) {
    drawStar(ctx, W * 0.24, 50, 5.0 * tw, tw * (night ? 0.72 : 0.48), col);
  }
  const tw2 = Math.pow(0.5 + 0.5 * Math.sin(time * 1.4 + 2.4 + offset), 2.2);
  if (tw2 > 0.14) {
    drawStar(ctx, W * 0.78, 64, 4.2 * tw2, tw2 * (night ? 0.66 : 0.42), col);
  }
  ctx.globalAlpha = 1;
}

export interface AgentModeEmptyStateProps {
  mode: AgentMode;
  disabled?: boolean;
  onSelectPrompt: (prompt: string, mode: AgentMode) => void;
}

export function AgentModeEmptyState({
  mode,
  disabled = false,
  onSelectPrompt,
}: AgentModeEmptyStateProps) {
  const theme = useInkStreamTheme();
  const reduceMotion = usePrefersReducedMotion();
  const cfg = EMPTY_MODES[mode];
  const [selectedPrompt, setSelectedPrompt] = useState<string | null>(null);

  const stageRef = useRef<HTMLElement | null>(null);
  const canvasRef = useRef<HTMLCanvasElement | null>(null);

  const stateRef = useRef({
    W: 360,
    H: 290,
    t: 0,
    cfg,
    offset: MODE_OFFSETS[mode],
    night: theme === "night",
    reduceMotion,
    ctx: null as CanvasRenderingContext2D | null,
  });

  useEffect(() => {
    const st = stateRef.current;
    st.cfg = cfg;
    st.offset = MODE_OFFSETS[mode];
    st.night = theme === "night";
    st.reduceMotion = reduceMotion;
    if (st.ctx && (reduceMotion || document.hidden)) {
      drawFrame(st.ctx, st.W, st.H, st.cfg, st.offset, reduceMotion ? 1.2 : st.t, st.night);
    }
  }, [cfg, mode, theme, reduceMotion]);

  useEffect(() => {
    const stage = stageRef.current;
    const canvas = canvasRef.current;
    if (!stage || !canvas) return;
    const ctx = canvas.getContext("2d");
    if (!ctx) return;

    const st = stateRef.current;
    st.ctx = ctx;

    const resize = () => {
      const dpr = Math.min(window.devicePixelRatio || 1, MAX_DPR);
      const r = stage.getBoundingClientRect();
      st.W = Math.max(160, r.width);
      st.H = Math.max(160, r.height);
      canvas.width = Math.round(st.W * dpr);
      canvas.height = Math.round(st.H * dpr);
      ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
      if (st.reduceMotion || document.hidden) {
        drawFrame(ctx, st.W, st.H, st.cfg, st.offset, st.reduceMotion ? 1.2 : st.t, st.night);
      }
    };

    resize();
    const ro = typeof ResizeObserver !== "undefined" ? new ResizeObserver(resize) : null;
    ro?.observe(stage);
    window.addEventListener("resize", resize);

    let rafId = 0;
    let last = performance.now();
    let disposed = false;

    const tick = (now: number) => {
      rafId = 0;
      if (disposed) return;
      const dt = Math.min(0.028, Math.max(0, (now - last) / 1000));
      last = now;
      st.t += dt;
      drawFrame(ctx, st.W, st.H, st.cfg, st.offset, st.t, st.night);
      if (!st.reduceMotion && !document.hidden) {
        rafId = window.requestAnimationFrame(tick);
      }
    };

    const start = () => {
      if (disposed) return;
      if (st.reduceMotion) {
        drawFrame(ctx, st.W, st.H, st.cfg, st.offset, 1.2, st.night);
        return;
      }
      if (!rafId && !document.hidden) {
        last = performance.now();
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

  const cssVars = {
    "--accent": cfg.accent,
    "--accent-hi": cfg.hi,
    "--accent-day": cfg.dayTxt,
    "--orb-grad": cfg.orbGrad,
    "--orb-glow": cfg.orbGlow,
    "--stage-bg-n": `radial-gradient(ellipse 80% 52% at 50% 0%, rgba(${cfg.rgb},0.17) 0%, transparent 72%), #080C15`,
    "--stage-bg-d": `radial-gradient(ellipse 80% 52% at 50% 0%, rgba(${cfg.rgb},0.14) 0%, transparent 72%), #FFFFFF`,
    "--bd-n": `rgba(${cfg.rgb},0.28)`,
    "--bd-d": `rgba(${cfg.rgb},0.22)`,
    "--btn-bd-n": `rgba(${cfg.rgb},0.16)`,
    "--btn-bd-d": `rgba(${cfg.rgb},0.18)`,
    "--ic-bg": `rgba(${cfg.rgb},0.14)`,
  } as CSSProperties;

  return (
    <section
      ref={stageRef}
      className={styles.stage}
      data-mode={cfg.id}
      data-theme={theme}
      style={cssVars}
    >
      <span className={styles.rim} aria-hidden="true" />
      <canvas ref={canvasRef} className={styles.fxCanvas} aria-hidden="true" />
      <div className={styles.heroOrb}>{cfg.icon}</div>
      <h1 className={styles.title}>{cfg.title}</h1>
      <p className={styles.sub}>{cfg.sub}</p>
      <div className={styles.btns}>
        {cfg.items.map((item) => {
          const isActive = selectedPrompt === item.t;
          return (
            <button
              key={item.t}
              type="button"
              disabled={disabled}
              onClick={() => {
                setSelectedPrompt(item.t);
                onSelectPrompt(item.t, mode);
              }}
              className={
                isActive ? `${styles.promptBtn} ${styles.promptBtnActive}` : styles.promptBtn
              }
            >
              <span className={styles.pbIc}>{SUGGESTION_ICONS[item.i]}</span>
              <span className={styles.pbTxt}>{item.t}</span>
              <span className={styles.pbArrow}>
                <svg
                  viewBox="0 0 24 24"
                  fill="none"
                  stroke="currentColor"
                  strokeWidth="2.2"
                  strokeLinecap="round"
                  strokeLinejoin="round"
                  aria-hidden="true"
                >
                  <polyline points="15 18 9 12 15 6" />
                </svg>
              </span>
            </button>
          );
        })}
      </div>
    </section>
  );
}
