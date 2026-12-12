"use client";

import React, { useCallback, useEffect, useRef } from "react";
import { getStroke } from "perfect-freehand";
import { cn } from "@/lib/utils";

export type InkTool = "pen" | "eraser";

export interface InkApi {
  clear: () => void;
  undo: () => void;
  hasInk: () => boolean;
  toPng: () => string | null;
}

type Point = [number, number, number];

const MIN_POINT_DISTANCE = 2;
const MAX_DPR = 1.5;
const MAX_EXPORT_DIM = 1600;
const ERASER_RADIUS = 14;
const MAX_HISTORY = 30;

const STROKE = {
  size: 4,
  thinning: 0.55,
  smoothing: 0.6,
  streamline: 0.5,
  easing: (t: number) => t,
  simulatePressure: true,
  start: { taper: 0, cap: true },
  end: { taper: 6, cap: true },
};

function isFinitePoint(point: number[]): boolean {
  return (
    point.length >= 2 &&
    Number.isFinite(point[0]) &&
    Number.isFinite(point[1]) &&
    (point.length < 3 || Number.isFinite(point[2]))
  );
}

/** Squared distance from point P to segment AB. */
function distSqPointToSegment(
  px: number,
  py: number,
  ax: number,
  ay: number,
  bx: number,
  by: number,
): number {
  const dx = bx - ax;
  const dy = by - ay;
  const lenSq = dx * dx + dy * dy;
  if (lenSq === 0) {
    const ox = px - ax;
    const oy = py - ay;
    return ox * ox + oy * oy;
  }
  const t = Math.max(0, Math.min(1, ((px - ax) * dx + (py - ay) * dy) / lenSq));
  const projX = ax + t * dx;
  const projY = ay + t * dy;
  const ox = px - projX;
  const oy = py - projY;
  return ox * ox + oy * oy;
}

/** True when any point of `stroke` comes within `radius` of eraser segment AB. */
function strokeHitsEraser(
  stroke: Point[],
  ax: number,
  ay: number,
  bx: number,
  by: number,
  radius: number,
): boolean {
  const rSq = radius * radius;
  for (let i = 0; i < stroke.length; i++) {
    const [sx, sy] = stroke[i];
    if (distSqPointToSegment(sx, sy, ax, ay, bx, by) <= rSq) {
      return true;
    }
    if (i > 0) {
      const [px, py] = stroke[i - 1];
      const midX = (px + sx) / 2;
      const midY = (py + sy) / 2;
      if (distSqPointToSegment(midX, midY, ax, ay, bx, by) <= rSq) {
        return true;
      }
    }
  }
  return false;
}

function drawStroke(ctx: CanvasRenderingContext2D, rawPoints: Point[]) {
  const valid = rawPoints.filter(isFinitePoint);
  if (valid.length === 0) return;

  if (valid.length < 2) {
    ctx.beginPath();
    ctx.arc(valid[0][0], valid[0][1], STROKE.size / 2, 0, Math.PI * 2);
    ctx.fill();
    return;
  }

  let shape: number[][];
  try {
    shape = getStroke(valid, STROKE);
  } catch {
    return;
  }

  const outline = shape.filter(
    (pt) => pt.length >= 2 && Number.isFinite(pt[0]) && Number.isFinite(pt[1]),
  );
  if (outline.length < 2) return;

  ctx.beginPath();
  ctx.moveTo(outline[0][0], outline[0][1]);
  for (let i = 0; i < outline.length; i++) {
    const curr = outline[i];
    const next = outline[(i + 1) % outline.length];
    ctx.quadraticCurveTo(
      curr[0],
      curr[1],
      (curr[0] + next[0]) / 2,
      (curr[1] + next[1]) / 2,
    );
  }
  ctx.closePath();
  ctx.fill();
}

class InkErrorBoundary extends React.Component<
  { children: React.ReactNode },
  { hasError: boolean }
> {
  constructor(props: { children: React.ReactNode }) {
    super(props);
    this.state = { hasError: false };
  }

  static getDerivedStateFromError(): { hasError: boolean } {
    return { hasError: true };
  }

  render() {
    if (this.state.hasError) return null;
    return this.props.children;
  }
}

/**
 * A transparent ink layer that sits on the notebook page itself. Strokes are
 * stored in refs during active drawing/erasing and rendered via
 * requestAnimationFrame, committing only on pointerup/pointercancel so mobile
 * touch screens never trigger per-frame React re-renders or memory spikes.
 */
function InkCanvas({
  active,
  tool = "pen",
  apiRef,
  onInkChange,
  className,
}: {
  active: boolean;
  tool?: InkTool;
  apiRef: React.RefObject<InkApi | null>;
  onInkChange?: (hasInk: boolean) => void;
  className?: string;
}) {
  const canvasRef = useRef<HTMLCanvasElement>(null);
  const strokesRef = useRef<Point[][]>([]);
  const historyRef = useRef<Point[][][]>([]);
  const activeStrokeRef = useRef<Point[] | null>(null);
  const drawingRef = useRef(false);
  const erasingRef = useRef(false);
  const eraserSnapTakenRef = useRef(false);
  const lastEraserPointRef = useRef<[number, number] | null>(null);
  const rafRef = useRef<number | null>(null);
  const onInkChangeRef = useRef(onInkChange);

  useEffect(() => {
    onInkChangeRef.current = onInkChange;
  }, [onInkChange]);

  const pushHistory = useCallback((snapshot: Point[][]) => {
    const next = [...historyRef.current, snapshot];
    historyRef.current = next.length > MAX_HISTORY ? next.slice(-MAX_HISTORY) : next;
  }, []);

  const paint = useCallback(() => {
    const canvas = canvasRef.current;
    if (!canvas) return;
    const ctx = canvas.getContext("2d");
    if (!ctx) return;

    const width = canvas.clientWidth;
    const height = canvas.clientHeight;
    if (width <= 0 || height <= 0) return;

    const ratio = Math.min(window.devicePixelRatio || 1, MAX_DPR);
    const targetW = Math.round(width * ratio);
    const targetH = Math.round(height * ratio);
    if (canvas.width !== targetW || canvas.height !== targetH) {
      canvas.width = targetW;
      canvas.height = targetH;
    }

    ctx.setTransform(ratio, 0, 0, ratio, 0, 0);
    ctx.clearRect(0, 0, width, height);
    ctx.fillStyle = "#141418";

    for (const stroke of strokesRef.current) {
      drawStroke(ctx, stroke);
    }
    if (activeStrokeRef.current) {
      drawStroke(ctx, activeStrokeRef.current);
    }
  }, []);

  const schedulePaint = useCallback(() => {
    if (rafRef.current !== null) return;
    rafRef.current = window.requestAnimationFrame(() => {
      rafRef.current = null;
      paint();
    });
  }, [paint]);

  const notifyInk = useCallback(() => {
    const has = strokesRef.current.some((stroke) => stroke.length > 0);
    onInkChangeRef.current?.(has);
  }, []);

  useEffect(() => {
    paint();
    notifyInk();
    const onResize = () => schedulePaint();
    window.addEventListener("resize", onResize);
    return () => {
      window.removeEventListener("resize", onResize);
      if (rafRef.current !== null) {
        window.cancelAnimationFrame(rafRef.current);
        rafRef.current = null;
      }
    };
  }, [notifyInk, paint, schedulePaint]);

  useEffect(() => {
    apiRef.current = {
      clear: () => {
        if (strokesRef.current.length > 0) {
          pushHistory(strokesRef.current);
        }
        activeStrokeRef.current = null;
        drawingRef.current = false;
        erasingRef.current = false;
        strokesRef.current = [];
        paint();
        notifyInk();
      },
      undo: () => {
        if (historyRef.current.length > 0) {
          const prev = historyRef.current[historyRef.current.length - 1];
          historyRef.current = historyRef.current.slice(0, -1);
          strokesRef.current = prev;
        } else if (strokesRef.current.length > 0) {
          strokesRef.current = strokesRef.current.slice(0, -1);
        } else {
          return;
        }
        paint();
        notifyInk();
      },
      hasInk: () => strokesRef.current.some((stroke) => stroke.length > 0),
      toPng: () => {
        const canvas = canvasRef.current;
        if (!canvas || canvas.width <= 0 || canvas.height <= 0) return null;
        const scale = Math.min(
          1,
          MAX_EXPORT_DIM / Math.max(canvas.width, canvas.height, 1),
        );
        const outW = Math.max(1, Math.round(canvas.width * scale));
        const outH = Math.max(1, Math.round(canvas.height * scale));
        // The page underneath is cream; the model reads ink best on cream.
        const output = document.createElement("canvas");
        output.width = outW;
        output.height = outH;
        const ctx = output.getContext("2d");
        if (!ctx) return null;
        ctx.fillStyle = "#fdfaf1";
        ctx.fillRect(0, 0, outW, outH);
        ctx.drawImage(canvas, 0, 0, outW, outH);
        return output.toDataURL("image/png");
      },
    };
  }, [apiRef, notifyInk, paint, pushHistory]);

  function point(event: React.PointerEvent<HTMLCanvasElement>): Point | null {
    const box = event.currentTarget.getBoundingClientRect();
    const x = event.clientX - box.left;
    const y = event.clientY - box.top;
    const rawPressure = event.pointerType === "mouse" ? 0.5 : event.pressure || 0.5;
    const pressure = Number.isFinite(rawPressure) ? rawPressure : 0.5;
    if (!Number.isFinite(x) || !Number.isFinite(y)) return null;
    return [x, y, pressure];
  }

  function eraseSegment(ax: number, ay: number, bx: number, by: number): boolean {
    if (strokesRef.current.length === 0) return false;
    const remaining: Point[][] = [];
    let removed = false;
    for (const stroke of strokesRef.current) {
      if (strokeHitsEraser(stroke, ax, ay, bx, by, ERASER_RADIUS)) {
        removed = true;
      } else {
        remaining.push(stroke);
      }
    }
    if (!removed) return false;
    if (!eraserSnapTakenRef.current) {
      pushHistory(strokesRef.current);
      eraserSnapTakenRef.current = true;
    }
    strokesRef.current = remaining;
    return true;
  }

  function start(event: React.PointerEvent<HTMLCanvasElement>) {
    if (!active) return;
    if (event.pointerType === "mouse" && event.button !== 0) return;
    event.preventDefault();
    try {
      event.currentTarget.setPointerCapture(event.pointerId);
    } catch {
      // Ignore synthetic or unsupported pointer capture failures on mobile browsers.
    }
    const first = point(event);
    if (!first) return;

    if (tool === "eraser") {
      erasingRef.current = true;
      eraserSnapTakenRef.current = false;
      lastEraserPointRef.current = [first[0], first[1]];
      if (eraseSegment(first[0], first[1], first[0], first[1])) {
        schedulePaint();
      }
      return;
    }

    drawingRef.current = true;
    activeStrokeRef.current = [first];
    schedulePaint();
  }

  function move(event: React.PointerEvent<HTMLCanvasElement>) {
    if (erasingRef.current) {
      event.preventDefault();
      const next = point(event);
      if (!next) return;
      const prev = lastEraserPointRef.current;
      if (prev && Math.hypot(next[0] - prev[0], next[1] - prev[1]) < MIN_POINT_DISTANCE) {
        return;
      }
      const ax = prev ? prev[0] : next[0];
      const ay = prev ? prev[1] : next[1];
      lastEraserPointRef.current = [next[0], next[1]];
      if (eraseSegment(ax, ay, next[0], next[1])) {
        schedulePaint();
      }
      return;
    }

    if (!drawingRef.current || !activeStrokeRef.current) return;
    event.preventDefault();
    const next = point(event);
    if (!next) return;
    const current = activeStrokeRef.current;
    const tail = current[current.length - 1];
    if (tail && Math.hypot(next[0] - tail[0], next[1] - tail[1]) < MIN_POINT_DISTANCE) {
      return;
    }
    current.push(next);
    schedulePaint();
  }

  function end(event?: React.PointerEvent<HTMLCanvasElement>) {
    const wasDrawing = drawingRef.current;
    const wasErasing = erasingRef.current;
    if (!wasDrawing && !wasErasing) return;

    drawingRef.current = false;
    erasingRef.current = false;
    eraserSnapTakenRef.current = false;
    lastEraserPointRef.current = null;

    if (event) {
      try {
        if (event.currentTarget.hasPointerCapture?.(event.pointerId)) {
          event.currentTarget.releasePointerCapture(event.pointerId);
        }
      } catch {
        // Ignore release failures.
      }
    }
    if (rafRef.current !== null) {
      window.cancelAnimationFrame(rafRef.current);
      rafRef.current = null;
    }
    if (wasDrawing && activeStrokeRef.current && activeStrokeRef.current.length > 0) {
      pushHistory(strokesRef.current);
      strokesRef.current = [...strokesRef.current, activeStrokeRef.current];
    }
    activeStrokeRef.current = null;
    paint();
    notifyInk();
  }

  return (
    <canvas
      ref={canvasRef}
      onPointerDown={start}
      onPointerMove={move}
      onPointerUp={end}
      onPointerLeave={end}
      onPointerCancel={end}
      aria-hidden
      style={
        active
          ? {
              touchAction: "none",
              cursor: tool === "eraser" ? "cell" : "crosshair",
            }
          : undefined
      }
      className={cn(
        "absolute inset-0 h-full w-full",
        active ? "pointer-events-auto touch-none" : "pointer-events-none",
        className,
      )}
    />
  );
}

export function InkOverlay(props: {
  active: boolean;
  tool?: InkTool;
  apiRef: React.RefObject<InkApi | null>;
  onInkChange?: (hasInk: boolean) => void;
  className?: string;
}) {
  return (
    <InkErrorBoundary>
      <InkCanvas {...props} />
    </InkErrorBoundary>
  );
}
