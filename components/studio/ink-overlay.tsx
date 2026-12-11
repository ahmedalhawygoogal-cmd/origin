"use client";

import React, { useCallback, useEffect, useRef } from "react";
import { getStroke } from "perfect-freehand";
import { cn } from "@/lib/utils";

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
 * stored in refs during active drawing and rendered via requestAnimationFrame,
 * committing only on pointerup/pointercancel so mobile touch screens never
 * trigger per-frame React re-renders or memory spikes.
 */
function InkCanvas({
  active,
  apiRef,
  onInkChange,
  className,
}: {
  active: boolean;
  apiRef: React.RefObject<InkApi | null>;
  onInkChange?: (hasInk: boolean) => void;
  className?: string;
}) {
  const canvasRef = useRef<HTMLCanvasElement>(null);
  const strokesRef = useRef<Point[][]>([]);
  const activeStrokeRef = useRef<Point[] | null>(null);
  const drawingRef = useRef(false);
  const rafRef = useRef<number | null>(null);
  const onInkChangeRef = useRef(onInkChange);

  useEffect(() => {
    onInkChangeRef.current = onInkChange;
  }, [onInkChange]);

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
        activeStrokeRef.current = null;
        drawingRef.current = false;
        strokesRef.current = [];
        paint();
        notifyInk();
      },
      undo: () => {
        if (strokesRef.current.length === 0) return;
        strokesRef.current = strokesRef.current.slice(0, -1);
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
  }, [apiRef, notifyInk, paint]);

  function point(event: React.PointerEvent<HTMLCanvasElement>): Point | null {
    const box = event.currentTarget.getBoundingClientRect();
    const x = event.clientX - box.left;
    const y = event.clientY - box.top;
    const rawPressure = event.pointerType === "mouse" ? 0.5 : event.pressure || 0.5;
    const pressure = Number.isFinite(rawPressure) ? rawPressure : 0.5;
    if (!Number.isFinite(x) || !Number.isFinite(y)) return null;
    return [x, y, pressure];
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
    drawingRef.current = true;
    activeStrokeRef.current = [first];
    schedulePaint();
  }

  function move(event: React.PointerEvent<HTMLCanvasElement>) {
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
    if (!drawingRef.current) return;
    drawingRef.current = false;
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
    if (activeStrokeRef.current && activeStrokeRef.current.length > 0) {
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
      style={active ? { touchAction: "none", cursor: "crosshair" } : undefined}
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
