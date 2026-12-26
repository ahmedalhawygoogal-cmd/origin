"use client";

import { memo, useEffect, useRef, useState } from "react";
import { createPortal } from "react-dom";
import styles from "./opponent-move-entrance.module.css";

const TOTAL = 6.2;
const REDUCED_DURATION_MS = 900;
const MAX_DPR = 1.5;

type MoteTone = "lilac" | "orchid" | "violet";

type Mote = {
  x: number;
  y: number;
  vx: number;
  vy: number;
  len: number;
  width: number;
  alpha: number;
  phase: number;
  tone: MoteTone;
};

type Crosshair = {
  x: number;
  y: number;
  p: number;
};

type GridCoord = {
  c: number;
  r: number;
};

type MoveSpec = {
  from: GridCoord;
  to: GridCoord;
  bendX: number;
  bendY: number;
  start: number;
  end: number;
  tone: "orchid" | "soft" | "strike";
  code: string;
  delta: string;
  align: "top" | "bottom";
};

type BoardState = {
  cols: number;
  rows: number;
  cell: number;
  ox: number;
  oy: number;
  moves: MoveSpec[];
};

const clamp = (v: number, min: number, max: number) =>
  Math.max(min, Math.min(max, v));
const clamp01 = (v: number) => clamp(v, 0, 1);
const easeOutQuint = (k: number) => 1 - Math.pow(1 - k, 5);
const easeSilk = (k: number) =>
  k < 0.5 ? 8 * k * k * k * k : 1 - Math.pow(-2 * k + 2, 4) / 2;
const seg = (t: number, a: number, b: number, easing = (x: number) => x) =>
  easing(clamp01((t - a) / (b - a)));

/**
 * 1:1 React port of the `opponent_move` ("حركة الخصم") mode entrance overlay.
 * Portaled over `/agent` with `pointer-events: none` and scoped CSS Module styles.
 */
export const OpponentMoveEntrance = memo(function OpponentMoveEntrance({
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
  const lightVeilRef = useRef<HTMLDivElement>(null);
  const canvasRef = useRef<HTMLCanvasElement>(null);
  const boxTopRef = useRef<HTMLDivElement>(null);
  const boxBottomRef = useRef<HTMLDivElement>(null);
  const hudTopRef = useRef<HTMLDivElement>(null);
  const hudBottomRef = useRef<HTMLDivElement>(null);
  const hudStatusRef = useRef<HTMLSpanElement>(null);
  const hudMoveRef = useRef<HTMLSpanElement>(null);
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
    const lightVeil = lightVeilRef.current;
    const canvas = canvasRef.current;
    const boxTop = boxTopRef.current;
    const boxBottom = boxBottomRef.current;
    const hudTop = hudTopRef.current;
    const hudBottom = hudBottomRef.current;
    const hudStatus = hudStatusRef.current;
    const hudMove = hudMoveRef.current;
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
      !lightVeil ||
      !canvas ||
      !boxTop ||
      !boxBottom ||
      !hudTop ||
      !hudBottom ||
      !hudStatus ||
      !hudMove ||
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
    let motes: Mote[] = [];
    let crosshairs: Crosshair[] = [];
    let board: BoardState | null = null;
    let rafId = 0;
    let cleaned = false;

    function seedEffects() {
      const cols = 6;
      const cell = W / cols;
      const rows = Math.ceil(H / cell) + 1;
      const oy = (H - rows * cell) * 0.5;
      const rLow = Math.min(rows - 2, Math.max(4, Math.floor((H * 0.81 - oy) / cell)));
      const rMid = rLow - 1;
      const rHigh = rLow - 2;

      board = {
        cols,
        rows,
        cell,
        ox: 0,
        oy,
        moves: [
          {
            from: { c: 0, r: rLow },
            to: { c: 2, r: rMid },
            bendX: -0.45,
            bendY: -0.65,
            start: 0.5,
            end: 1.52,
            tone: "orchid",
            code: "C2",
            delta: "−0.42",
            align: "bottom",
          },
          {
            from: { c: 5, r: rLow },
            to: { c: 4, r: rHigh },
            bendX: 0.65,
            bendY: -0.25,
            start: 1.24,
            end: 2.24,
            tone: "soft",
            code: "E3",
            delta: "+0.18",
            align: "top",
          },
          {
            from: { c: 2, r: rLow },
            to: { c: 1, r: rHigh },
            bendX: -0.75,
            bendY: -0.2,
            start: 2.02,
            end: 3.0,
            tone: "orchid",
            code: "B3",
            delta: "−1.18",
            align: "top",
          },
          {
            from: { c: 4, r: rLow },
            to: { c: 3, r: rMid },
            bendX: 0.35,
            bendY: -0.75,
            start: 2.76,
            end: 3.76,
            tone: "strike",
            code: "D2",
            delta: "−2.84",
            align: "bottom",
          },
        ],
      };

      crosshairs = [
        { x: cell * 1, y: oy + cell * 2, p: 0.4 },
        { x: cell * 5, y: oy + cell * 2, p: 1.5 },
        { x: cell * 1, y: oy + cell * (rows - 3), p: 2.4 },
        { x: cell * 5, y: oy + cell * (rows - 2), p: 3.1 },
      ];

      motes = Array.from({ length: 130 }, (_, i) => {
        const layer = i % 3 === 0 ? 1.25 : i % 2 === 0 ? 0.85 : 0.52;
        return {
          x: Math.random() * W,
          y: Math.random() * H,
          vx: -(14 + Math.random() * 28) * layer,
          vy: -(3 + Math.random() * 8) * layer,
          len: (4 + Math.random() * 16) * layer,
          width: layer > 1 ? 1.2 : 0.72,
          alpha: (0.08 + Math.random() * 0.24) * (layer > 1 ? 1.15 : 0.9),
          phase: Math.random() * Math.PI * 2,
          tone: i % 5 === 0 ? "lilac" : i % 2 === 0 ? "orchid" : "violet",
        };
      });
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

    function cellCenter(c: number, r: number) {
      return {
        x: board!.ox + (c + 0.5) * board!.cell,
        y: board!.oy + (r + 0.5) * board!.cell,
      };
    }

    function qPoint(
      p0: { x: number; y: number },
      cp: { x: number; y: number },
      p1: { x: number; y: number },
      u: number,
    ) {
      const omt = 1 - u;
      return {
        x: omt * omt * p0.x + 2 * omt * u * cp.x + u * u * p1.x,
        y: omt * omt * p0.y + 2 * omt * u * cp.y + u * u * p1.y,
      };
    }

    function drawSideRulers(fade: number) {
      const a = 0.14 * fade;
      if (a <= 0.005) return;
      const count = 16;
      const top = H * 0.14;
      const span = H * 0.72;
      ctx!.save();
      ctx!.strokeStyle = `rgba(195,142,224,${a.toFixed(3)})`;
      ctx!.lineWidth = 0.75;
      ctx!.beginPath();
      for (let i = 0; i <= count; i++) {
        const y = top + (span * i) / count;
        const major = i % 8 === 0 ? 7 : i % 2 === 0 ? 4 : 2.2;
        ctx!.moveTo(9, y);
        ctx!.lineTo(9 + major, y);
        ctx!.moveTo(W - 9, y);
        ctx!.lineTo(W - 9 - major, y);
      }
      ctx!.stroke();
      ctx!.restore();
    }

    function drawBackdropDetails(t: number, fade: number) {
      const { cols, rows, cell, ox, oy, moves } = board!;
      ctx!.save();

      for (let r = 0; r < rows; r++) {
        for (let c = 0; c < cols; c++) {
          if ((r + c) % 2 !== 0) continue;
          const ny = (oy + (r + 0.5) * cell) / H;
          const nx = (ox + (c + 0.5) * cell) / W;
          const vMask = clamp01(1 - Math.pow((ny - 0.55) * 1.65, 2));
          const hMask = clamp01(1 - Math.pow((nx - 0.5) * 1.5, 2) * 0.45);
          const a = 0.068 * vMask * hMask * fade;
          if (a <= 0.004) continue;
          ctx!.fillStyle = `rgba(195,142,224,${a.toFixed(3)})`;
          ctx!.fillRect(ox + c * cell, oy + r * cell, cell, cell);
        }
      }

      ctx!.strokeStyle = `rgba(195,142,224,${(0.06 * fade).toFixed(3)})`;
      ctx!.lineWidth = 0.75;
      ctx!.beginPath();
      for (let c = 0; c <= cols; c++) {
        const x = ox + c * cell;
        ctx!.moveTo(x, 0);
        ctx!.lineTo(x, H);
      }
      for (let r = 0; r <= rows; r++) {
        const y = oy + r * cell;
        ctx!.moveTo(0, y);
        ctx!.lineTo(W, y);
      }
      ctx!.stroke();

      const cx = W * 0.5;
      const cy = H * 0.44;
      const baseR = Math.min(W, H) * 0.45;
      const spin1 = t * 0.045;
      ctx!.strokeStyle = `rgba(195,142,224,${(0.085 * fade).toFixed(3)})`;
      ctx!.lineWidth = 0.9;
      for (let i = 0; i < 3; i++) {
        const a0 = spin1 + i * ((Math.PI * 2) / 3);
        ctx!.beginPath();
        ctx!.arc(cx, cy, baseR, a0, a0 + 1.0);
        ctx!.stroke();
      }

      ctx!.strokeStyle = `rgba(195,142,224,${(0.11 * fade).toFixed(3)})`;
      ctx!.lineWidth = 0.75;
      ctx!.beginPath();
      for (let i = 0; i < 24; i++) {
        const ang = -t * 0.02 + (i * Math.PI * 2) / 24;
        const r0 = baseR * 0.84;
        const r1 = r0 + (i % 6 === 0 ? 7 : 3.5);
        ctx!.moveTo(cx + Math.cos(ang) * r0, cy + Math.sin(ang) * r0);
        ctx!.lineTo(cx + Math.cos(ang) * r1, cy + Math.sin(ang) * r1);
      }
      ctx!.stroke();

      const spin2 = -t * 0.032;
      ctx!.strokeStyle = `rgba(142,68,173,${(0.09 * fade).toFixed(3)})`;
      ctx!.lineWidth = 0.8;
      ctx!.setLineDash([3, 8]);
      ctx!.beginPath();
      ctx!.arc(cx, cy, baseR * 0.76, spin2, spin2 + Math.PI * 2);
      ctx!.stroke();
      ctx!.setLineDash([]);

      ctx!.lineWidth = 0.85;
      for (let i = 0; i < crosshairs.length; i++) {
        const ch = crosshairs[i];
        const pulse = 0.55 + 0.45 * Math.sin(t * 1.2 + ch.p);
        ctx!.strokeStyle = `rgba(195,142,224,${(0.18 * pulse * fade).toFixed(3)})`;
        ctx!.beginPath();
        ctx!.moveTo(ch.x - 4.5, ch.y);
        ctx!.lineTo(ch.x + 4.5, ch.y);
        ctx!.moveTo(ch.x, ch.y - 4.5);
        ctx!.lineTo(ch.x, ch.y + 4.5);
        ctx!.stroke();
      }

      const topY = H * 0.14;
      ctx!.strokeStyle = `rgba(142,68,173,${(0.22 * fade).toFixed(3)})`;
      ctx!.lineWidth = 0.85;
      ctx!.beginPath();
      ctx!.moveTo(cx - 82, topY);
      ctx!.lineTo(cx - 42, topY);
      ctx!.moveTo(cx + 42, topY);
      ctx!.lineTo(cx + 82, topY);
      ctx!.stroke();

      for (let i = 0; i < 4; i++) {
        const px = cx + (i - 1.5) * 18;
        const lit = seg(t, moves[i].end - 0.22, moves[i].end + 0.22, easeOutQuint);
        const r = 4.0 + lit * 0.8;
        ctx!.strokeStyle = `rgba(195,142,224,${((0.32 + 0.6 * lit) * fade).toFixed(3)})`;
        ctx!.lineWidth = 1;
        ctx!.beginPath();
        ctx!.moveTo(px, topY - r);
        ctx!.lineTo(px + r, topY);
        ctx!.lineTo(px, topY + r);
        ctx!.lineTo(px - r, topY);
        ctx!.closePath();
        if (lit > 0.05) {
          ctx!.fillStyle =
            i === 3
              ? `rgba(244,232,252,${(0.9 * lit * fade).toFixed(3)})`
              : `rgba(195,142,224,${(0.74 * lit * fade).toFixed(3)})`;
          ctx!.fill();
        }
        ctx!.stroke();
      }

      const evalProg =
        0.12 * seg(t, 0.5, 1.52, easeSilk) -
        0.05 * seg(t, 1.24, 2.24, easeSilk) +
        0.28 * seg(t, 2.02, 3.0, easeSilk) +
        0.55 * seg(t, 2.76, 3.76, easeSilk);
      const barW = 148;
      const barX = cx - barW * 0.5;
      const barY = topY + 15;
      ctx!.fillStyle = `rgba(255,255,255,${(0.09 * fade).toFixed(3)})`;
      ctx!.fillRect(barX, barY, barW, 2.5);
      const fillW = barW * clamp01(0.15 + evalProg * 0.74);
      ctx!.fillStyle = `rgba(195,142,224,${(0.82 * fade).toFixed(3)})`;
      ctx!.fillRect(barX, barY, fillW, 2.5);
      ctx!.fillStyle = `rgba(244,232,252,${(0.96 * fade).toFixed(3)})`;
      ctx!.fillRect(barX + fillW - 1.5, barY - 2, 2.5, 6.5);

      const scoreVal =
        0.42 * seg(t, 0.5, 1.52, easeSilk) -
        0.18 * seg(t, 1.24, 2.24, easeSilk) +
        0.94 * seg(t, 2.02, 3.0, easeSilk) +
        1.66 * seg(t, 2.76, 3.76, easeSilk);
      const winPct = Math.min(89.4, 50 + scoreVal * 13.8);
      ctx!.font = "500 8px ui-monospace, SFMono-Regular, Menlo, monospace";
      ctx!.fillStyle = `rgba(244,232,252,${(0.62 * fade).toFixed(3)})`;
      ctx!.textAlign = "left";
      ctx!.textBaseline = "top";
      ctx!.fillText(`EVAL −${scoreVal.toFixed(2)}`, barX, barY + 6);
      ctx!.textAlign = "right";
      ctx!.fillStyle = `rgba(195,142,224,${(0.68 * fade).toFixed(3)})`;
      ctx!.fillText(`${winPct.toFixed(1)}%`, barX + barW, barY + 6);

      ctx!.textAlign = "center";
      ctx!.textBaseline = "bottom";
      ctx!.fillStyle = `rgba(195,142,224,${(0.24 * fade).toFixed(3)})`;
      const files = ["A", "B", "C", "D", "E", "F"];
      for (let c = 0; c < cols; c++) {
        ctx!.fillText(files[c], ox + (c + 0.5) * cell, H * 0.905);
      }

      ctx!.restore();
    }

    function drawTrapConstellation(t: number, fade: number) {
      const p = seg(t, 3.45, 4.22, easeOutQuint);
      const exit = 1 - seg(t, 4.55, 5.35, easeSilk);
      const a = p * exit * fade;
      if (a <= 0.005) return;
      const order = [0, 2, 1, 3];
      ctx!.save();
      ctx!.lineCap = "round";
      ctx!.lineJoin = "round";
      ctx!.strokeStyle = `rgba(244,232,252,${(0.22 * a).toFixed(3)})`;
      ctx!.lineWidth = 0.9;
      ctx!.setLineDash([4, 6]);
      ctx!.beginPath();
      for (let i = 0; i < order.length; i++) {
        const m = board!.moves[order[i]];
        const pt = cellCenter(m.to.c, m.to.r);
        if (i === 0) ctx!.moveTo(pt.x, pt.y);
        else ctx!.lineTo(pt.x, pt.y);
      }
      ctx!.closePath();
      ctx!.stroke();
      ctx!.setLineDash([]);
      ctx!.restore();
    }

    function drawCurvedMove(move: MoveSpec, t: number, fade: number) {
      const p = seg(t, move.start, move.end, easeSilk);
      if (p <= 0) return;
      const exit = 1 - seg(t, 4.55, 5.45, easeSilk);
      const alpha = fade * exit;
      if (alpha <= 0.005) return;

      const { cell, ox, oy } = board!;
      const p0 = cellCenter(move.from.c, move.from.r);
      const p1 = cellCenter(move.to.c, move.to.r);
      const cp = {
        x: (p0.x + p1.x) * 0.5 + move.bendX * cell,
        y: (p0.y + p1.y) * 0.5 + move.bendY * cell,
      };

      ctx!.save();
      ctx!.lineCap = "round";
      ctx!.lineJoin = "round";

      const origA = seg(t, move.start - 0.12, move.start + 0.28, easeOutQuint) * alpha;
      ctx!.fillStyle =
        move.tone === "soft"
          ? `rgba(244,232,252,${(0.06 * origA).toFixed(3)})`
          : `rgba(142,68,173,${(0.15 * origA).toFixed(3)})`;
      ctx!.fillRect(
        ox + move.from.c * cell + 2,
        oy + move.from.r * cell + 2,
        cell - 4,
        cell - 4,
      );
      ctx!.strokeStyle =
        move.tone === "soft"
          ? `rgba(244,232,252,${(0.5 * origA).toFixed(3)})`
          : `rgba(195,142,224,${(0.65 * origA).toFixed(3)})`;
      ctx!.lineWidth = 1.05;
      ctx!.beginPath();
      ctx!.arc(p0.x, p0.y, 3.8, 0, Math.PI * 2);
      ctx!.stroke();

      const guideSegs = 28;
      ctx!.strokeStyle =
        move.tone === "soft"
          ? `rgba(244,232,252,${(0.2 * alpha).toFixed(3)})`
          : `rgba(195,142,224,${(0.22 * alpha).toFixed(3)})`;
      ctx!.lineWidth = 0.85;
      ctx!.setLineDash([3, 6]);
      ctx!.beginPath();
      ctx!.moveTo(p0.x, p0.y);
      for (let i = 1; i <= guideSegs; i++) {
        const pt = qPoint(p0, cp, p1, (p * i) / guideSegs);
        ctx!.lineTo(pt.x, pt.y);
      }
      ctx!.stroke();
      ctx!.setLineDash([]);

      const tailSpan = move.tone === "strike" ? 0.58 : 0.46;
      const uStart = Math.max(0, p - tailSpan);
      const tailSegs = 24;
      for (let i = 0; i < tailSegs; i++) {
        const f0 = i / tailSegs;
        const f1 = (i + 1) / tailSegs;
        const a0 = qPoint(p0, cp, p1, uStart + (p - uStart) * f0);
        const a1 = qPoint(p0, cp, p1, uStart + (p - uStart) * f1);
        const segA =
          f1 *
          f1 *
          (move.tone === "soft" ? 0.58 : move.tone === "strike" ? 0.94 : 0.8) *
          alpha;
        ctx!.strokeStyle =
          move.tone === "strike" || move.tone === "soft"
            ? `rgba(244,232,252,${segA.toFixed(3)})`
            : `rgba(195,142,224,${segA.toFixed(3)})`;
        ctx!.lineWidth = 0.8 + f1 * (move.tone === "strike" ? 2.5 : 1.9);
        ctx!.beginPath();
        ctx!.moveTo(a0.x, a0.y);
        ctx!.lineTo(a1.x, a1.y);
        ctx!.stroke();
      }

      const head = qPoint(p0, cp, p1, p);
      const ds = move.tone === "strike" ? 6.2 : 5.0;
      ctx!.fillStyle =
        move.tone === "soft"
          ? `rgba(244,232,252,${(0.88 * alpha).toFixed(3)})`
          : `rgba(244,232,252,${(0.98 * alpha).toFixed(3)})`;
      ctx!.beginPath();
      ctx!.moveTo(head.x, head.y - ds);
      ctx!.lineTo(head.x + ds, head.y);
      ctx!.lineTo(head.x, head.y + ds);
      ctx!.lineTo(head.x - ds, head.y);
      ctx!.closePath();
      ctx!.fill();
      ctx!.strokeStyle = `rgba(142,68,173,${(0.85 * alpha).toFixed(3)})`;
      ctx!.lineWidth = 1.05;
      ctx!.stroke();

      const lock = seg(t, move.end - 0.22, move.end + 0.26, easeOutQuint);
      if (lock > 0) {
        const tx = ox + move.to.c * cell;
        const ty = oy + move.to.r * cell;
        const ringCount = move.tone === "strike" ? 2 : 1;
        for (let w = 0; w < ringCount; w++) {
          const ringK = seg(
            t,
            move.end - 0.16 + w * 0.18,
            move.end + 0.96 + w * 0.18,
            easeOutQuint,
          );
          if (ringK > 0 && ringK < 1) {
            ctx!.strokeStyle =
              move.tone === "strike"
                ? `rgba(244,232,252,${((1 - ringK) * (w === 0 ? 0.7 : 0.44) * alpha).toFixed(3)})`
                : `rgba(195,142,224,${((1 - ringK) * 0.48 * alpha).toFixed(3)})`;
            ctx!.lineWidth = move.tone === "strike" && w === 0 ? 1.35 : 0.95;
            ctx!.beginPath();
            ctx!.arc(
              p1.x,
              p1.y,
              7 + ringK * (cell * (move.tone === "strike" ? 0.84 : 0.56)),
              0,
              Math.PI * 2,
            );
            ctx!.stroke();
          }
        }

        if (move.tone === "strike") {
          const sk = seg(t, move.end - 0.06, move.end + 0.78, easeOutQuint);
          if (sk > 0 && sk < 1) {
            const sr = 12 + sk * (cell * 0.55);
            ctx!.fillStyle = `rgba(244,232,252,${((1 - sk) * 0.85 * alpha).toFixed(3)})`;
            for (let q = 0; q < 4; q++) {
              const ang = q * (Math.PI / 2) + Math.PI / 4;
              ctx!.beginPath();
              ctx!.arc(
                p1.x + Math.cos(ang) * sr,
                p1.y + Math.sin(ang) * sr,
                1.5,
                0,
                Math.PI * 2,
              );
              ctx!.fill();
            }
          }
        }

        ctx!.fillStyle =
          move.tone === "soft"
            ? `rgba(244,232,252,${(0.11 * lock * alpha).toFixed(3)})`
            : move.tone === "strike"
              ? `rgba(142,68,173,${(0.38 * lock * alpha).toFixed(3)})`
              : `rgba(142,68,173,${(0.22 * lock * alpha).toFixed(3)})`;
        ctx!.fillRect(tx + 2, ty + 2, cell - 4, cell - 4);
        ctx!.strokeStyle =
          move.tone === "strike"
            ? `rgba(244,232,252,${(0.88 * lock * alpha).toFixed(3)})`
            : `rgba(195,142,224,${(0.54 * lock * alpha).toFixed(3)})`;
        ctx!.lineWidth = move.tone === "strike" ? 1.35 : 1;
        ctx!.strokeRect(tx + 2, ty + 2, cell - 4, cell - 4);

        if (move.tone === "strike") {
          const pad = 6;
          const tk = 5.5;
          ctx!.strokeStyle = `rgba(244,232,252,${(0.95 * lock * alpha).toFixed(3)})`;
          ctx!.lineWidth = 1.25;
          ctx!.beginPath();
          ctx!.moveTo(tx + pad, ty + pad + tk);
          ctx!.lineTo(tx + pad, ty + pad);
          ctx!.lineTo(tx + pad + tk, ty + pad);
          ctx!.moveTo(tx + cell - pad - tk, ty + pad);
          ctx!.lineTo(tx + cell - pad, ty + pad);
          ctx!.lineTo(tx + cell - pad, ty + pad + tk);
          ctx!.moveTo(tx + pad, ty + cell - pad - tk);
          ctx!.lineTo(tx + pad, ty + cell - pad);
          ctx!.lineTo(tx + pad + tk, ty + cell - pad);
          ctx!.moveTo(tx + cell - pad - tk, ty + cell - pad);
          ctx!.lineTo(tx + cell - pad, ty + cell - pad);
          ctx!.lineTo(tx + cell - pad, ty + cell - pad - tk);
          ctx!.stroke();
        }

        const tagA = seg(t, move.end - 0.05, move.end + 0.36, easeOutQuint) * alpha;
        const ly = move.align === "top" ? ty - 7 : ty + cell + 9;
        ctx!.textAlign = "center";
        ctx!.textBaseline = move.align === "top" ? "bottom" : "top";
        ctx!.font = "600 8px ui-monospace, SFMono-Regular, Menlo, monospace";
        ctx!.fillStyle = `rgba(244,232,252,${(0.84 * tagA).toFixed(3)})`;
        ctx!.fillText(`${move.code}  ${move.delta}`, p1.x, ly);
      }

      ctx!.restore();
    }

    function drawMotes(t: number, dt: number, fade: number) {
      ctx!.save();
      ctx!.lineCap = "round";
      for (let i = 0; i < motes.length; i++) {
        const d = motes[i];
        d.x += d.vx * dt;
        d.y += (d.vy + Math.sin(t * 1.0 + d.phase) * 3.2) * dt;
        if (d.x < -28) {
          d.x = W + 24;
          d.y = Math.random() * H;
        }
        if (d.y < -18) d.y = H + 14;
        if (d.y > H + 18) d.y = -14;

        const twinkle = 0.66 + 0.34 * Math.sin(t * 1.9 + d.phase);
        const a = d.alpha * twinkle * fade;
        if (a <= 0.008) continue;

        ctx!.strokeStyle =
          d.tone === "lilac"
            ? `rgba(244,232,252,${a.toFixed(3)})`
            : d.tone === "orchid"
              ? `rgba(195,142,224,${a.toFixed(3)})`
              : `rgba(142,68,173,${a.toFixed(3)})`;
        ctx!.lineWidth = d.width;
        ctx!.beginPath();
        ctx!.moveTo(d.x, d.y);
        ctx!.lineTo(d.x + d.len, d.y + d.len * 0.16);
        ctx!.stroke();
      }
      ctx!.restore();
    }

    function render(t: number, dt: number): boolean {
      const fadeIn = seg(t, 0, 0.62, easeOutQuint);
      const letterIn = seg(t, 0.2, 1.08, easeSilk);
      const letterOut = seg(t, 4.55, 6.02, easeSilk);
      const exitWipe = seg(t, 4.55, 6.2, easeSilk);
      const exitFade = 1 - seg(t, 4.58, 6.06, easeSilk);

      stage!.style.opacity = fadeIn.toFixed(3);
      const wipeCut = (exitWipe * 100).toFixed(3) + "%";
      stage!.style.clipPath = `inset(0 ${wipeCut} 0 0)`;
      canvas!.style.clipPath = `inset(0 ${wipeCut} 0 0)`;

      const veilPos = 120 - seg(t, 1.2, 4.6, easeSilk) * 140;
      lightVeil!.style.opacity = (
        Math.sin(seg(t, 1.2, 4.6) * Math.PI) *
        0.9 *
        exitFade
      ).toFixed(3);
      lightVeil!.style.backgroundPosition = `${veilPos.toFixed(2)}% 0`;

      const barShift = (1 - letterIn + letterOut) * 100;
      const barAlpha = clamp01(letterIn * (1 - letterOut) * 1.15);
      boxTop!.style.opacity = barAlpha.toFixed(3);
      boxTop!.style.transform = `translate3d(0,${(-barShift).toFixed(2)}%,0)`;
      boxBottom!.style.opacity = barAlpha.toFixed(3);
      boxBottom!.style.transform = `translate3d(0,${barShift.toFixed(2)}%,0)`;

      const hudAlpha = seg(t, 0.44, 1.06, easeOutQuint) * exitFade;
      for (let i = 0; i < huds.length; i++) {
        huds[i].style.opacity = hudAlpha.toFixed(3);
      }

      if (t < 1.24) {
        hudStatus!.textContent = "BLACK TO MOVE";
        hudMove!.textContent = "1. … Na1–c2";
      } else if (t < 2.02) {
        hudStatus!.textContent = "COUNTER PLAY";
        hudMove!.textContent = "2. Bf1–e3";
      } else if (t < 2.76) {
        hudStatus!.textContent = "PRESSURE BUILD";
        hudMove!.textContent = "3. … Qc1–b3";
      } else if (t < 3.76) {
        hudStatus!.textContent = "STRIKE INCOMING";
        hudMove!.textContent = "4. … Re1–d2";
      } else {
        hudStatus!.textContent = "CHECK // LOCKED";
        hudMove!.textContent = "4. … Re1–d2! (−2.84)";
      }

      const reveal = seg(t, 0.42, 2.22, easeSilk) * 100;
      titleWrap!.style.clipPath = `inset(0 0 0 ${Math.max(0, 100 - reveal).toFixed(3)}%)`;

      const bracketIn = seg(t, 0.75, 1.68, easeOutQuint);
      const bracketOut = seg(t, 4.5, 5.48, easeSilk);
      const spread = (1 - bracketIn) * 22 + bracketOut * 16;
      const bracketAlpha = bracketIn * (1 - bracketOut) * exitFade;
      const transforms = [
        `translate3d(${(-spread).toFixed(2)}px,${(-spread).toFixed(2)}px,0)`,
        `translate3d(${spread.toFixed(2)}px,${(-spread).toFixed(2)}px,0)`,
        `translate3d(${(-spread).toFixed(2)}px,${spread.toFixed(2)}px,0)`,
        `translate3d(${spread.toFixed(2)}px,${spread.toFixed(2)}px,0)`,
      ];
      for (let i = 0; i < bracketEls.length; i++) {
        bracketEls[i].style.transform = transforms[i];
        bracketEls[i].style.opacity = bracketAlpha.toFixed(3);
      }

      const badgeIn = seg(t, 1.5, 2.28, easeOutQuint);
      badge!.style.opacity = (badgeIn * exitFade).toFixed(3);
      badge!.style.transform = `translate3d(0,${((1 - badgeIn) * -6).toFixed(2)}px,0) scale(${(0.97 + 0.03 * badgeIn).toFixed(3)})`;

      const ruleIn = seg(t, 1.35, 2.18, easeOutQuint);
      rule!.style.opacity = (ruleIn * exitFade).toFixed(3);
      rule!.style.transform = `scaleX(${(0.12 + 0.88 * ruleIn).toFixed(3)})`;

      const subIn = seg(t, 1.72, 2.54, easeOutQuint);
      sub!.style.opacity = (subIn * exitFade).toFixed(3);
      sub!.style.transform = `translate3d(0,${((1 - subIn) * 7).toFixed(2)}px,0)`;

      const sheen = seg(t, 2.15, 4.35, easeSilk);
      title!.style.backgroundPosition = `${(100 - sheen * 100).toFixed(2)}% 0`;

      const exitShift = seg(t, 4.56, 6.02, easeSilk) * -18;
      stack!.style.opacity = exitFade.toFixed(3);
      stack!.style.transform = `translate3d(${exitShift.toFixed(2)}px,0,0)`;

      ctx!.clearRect(0, 0, W, H);
      if (fadeIn * exitFade > 0.005 && board) {
        drawSideRulers(fadeIn * exitFade);
        drawBackdropDetails(t, fadeIn * exitFade);
        drawMotes(t, dt, fadeIn * exitFade);
        drawTrapConstellation(t, fadeIn * exitFade);
        for (let i = 0; i < board.moves.length; i++) {
          drawCurvedMove(board.moves[i], t, fadeIn * exitFade);
        }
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
      motes = [];
      crosshairs = [];
      board = null;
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
      <div ref={lightVeilRef} className={styles.lightVeil} aria-hidden="true" />
      {!reducedMotion ? (
        <canvas ref={canvasRef} className={styles.fxCanvas} aria-hidden="true" />
      ) : null}
      <div
        ref={boxTopRef}
        className={`${styles.letterbox} ${styles.letterboxTop}`}
        aria-hidden="true"
      />
      <div
        ref={boxBottomRef}
        className={`${styles.letterbox} ${styles.letterboxBottom}`}
        aria-hidden="true"
      />
      <div ref={hudTopRef} className={`${styles.hud} ${styles.hudTop}`}>
        <span className={styles.hudLabel}>
          <i className={styles.hudDot} />
          <span ref={hudStatusRef}>BLACK TO MOVE</span>
        </span>
        <span>OPPONENT_MOVE</span>
      </div>
      <div ref={hudBottomRef} className={`${styles.hud} ${styles.hudBottom}`}>
        <span>ORIGIN // EVAL</span>
        <span ref={hudMoveRef} className={styles.hudMove}>
          1. … Na1–c2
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
              d="M2.5 11.8L4.2 5.2L8 8.3L11.8 5.2L13.5 11.8Z"
              stroke="#C38EE0"
              strokeWidth="1.25"
              strokeLinejoin="round"
            />
            <path
              d="M3 13.4H13"
              stroke="#F4E8FC"
              strokeWidth="1.2"
              strokeLinecap="round"
            />
          </svg>
          نقلة في الظل
        </span>
        <div ref={titleWrapRef} className={styles.titleWrap}>
          <h1 ref={titleRef} className={styles.title}>
            حركة الخصم
          </h1>
        </div>
        <div ref={ruleRef} className={styles.rule} aria-hidden="true">
          <i className={styles.ruleDiamond} />
          <b className={styles.ruleLine} />
          <i className={styles.ruleDiamond} />
        </div>
        <p ref={subRef} className={styles.sub}>
          اقرأ الخطوة القادمة
        </p>
      </div>
    </section>,
    document.body,
  );
});
