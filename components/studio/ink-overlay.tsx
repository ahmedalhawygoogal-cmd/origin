"use client";

import React, { useCallback, useEffect, useRef } from "react";
import { getStroke } from "perfect-freehand";
import { cn } from "@/lib/utils";

export type InkTool = "pen" | "eraser" | "pan";

export interface InkApi {
  clear: () => void;
  undo: () => void;
  hasInk: () => boolean;
  toPng: () => string | null;
}

type Point = [number, number, number];

/**
 * Ink is one ordered list of operations, not one list of strokes: a pen op and
 * an erase op are replayed in the order they were made. That is what makes the
 * eraser a true pixel eraser. Deleting a whole stroke on touch was wrong — it
 * removed a full word when the writer meant to rub out one letter.
 */
type Op =
  | { kind: "pen"; points: Point[] }
  | { kind: "erase"; points: Point[] };

const MIN_POINT_DISTANCE = 2;
const MAX_DPR = 1.5;
const MAX_EXPORT_DIM = 1600;
/** Eraser tip radius in CSS pixels; the drawn width is twice this. */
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

/**
 * The partial eraser. `destination-out` removes only the pixels the tip
 * touches, so half a word survives when the writer drags across half a word.
 */
function drawErase(ctx: CanvasRenderingContext2D, rawPoints: Point[]) {
  const points = rawPoints.filter(isFinitePoint);
  if (points.length === 0) return;

  ctx.save();
  ctx.globalCompositeOperation = "destination-out";
  ctx.lineCap = "round";
  ctx.lineJoin = "round";
  ctx.lineWidth = ERASER_RADIUS * 2;

  if (points.length === 1) {
    ctx.beginPath();
    ctx.arc(points[0][0], points[0][1], ERASER_RADIUS, 0, Math.PI * 2);
    ctx.fill();
  } else {
    ctx.beginPath();
    ctx.moveTo(points[0][0], points[0][1]);
    for (let i = 1; i < points.length; i++) {
      ctx.lineTo(points[i][0], points[i][1]);
    }
    ctx.stroke();
  }

  ctx.restore();
}

function applyOp(ctx: CanvasRenderingContext2D, op: Op) {
  if (op.kind === "pen") drawStroke(ctx, op.points);
  else drawErase(ctx, op.points);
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
 * A transparent ink layer that sits on the notebook page itself. Operations are
 * stored in refs during active drawing/erasing and rendered via
 * requestAnimationFrame, committing only on pointerup/pointercancel so mobile
 * touch screens never trigger per-frame React re-renders or memory spikes.
 *
 * Supports:
 * - `"pan"` (`تحريك ↕️`): `pointer-events: none` / `touch-action: pan-y` for 1-finger scrolling.
 * - `"pen"` / `"eraser"`: 1-finger ink + automatic 2-finger vertical scroll.
 */
function InkCanvas({
  active,
  tool = "pen",
  apiRef,
  scrollContainerRef,
  onInkChange,
  className,
}: {
  active: boolean;
  tool?: InkTool;
  apiRef: React.RefObject<InkApi | null>;
  scrollContainerRef?: React.RefObject<HTMLElement | null>;
  onInkChange?: (hasInk: boolean) => void;
  className?: string;
}) {
  const canvasRef = useRef<HTMLCanvasElement>(null);
  const opsRef = useRef<Op[]>([]);
  const historyRef = useRef<Op[][]>([]);
  const activeOpRef = useRef<Op | null>(null);
  const drawingRef = useRef(false);
  const erasingRef = useRef(false);
  const pushedHistoryForStrokeRef = useRef(false);
  const pointerPositionsRef = useRef<Map<number, number>>(new Map());
  const twoFingerPanningRef = useRef(false);
  const lastAvgYRef = useRef<number | null>(null);
  const rafRef = useRef<number | null>(null);
  const onInkChangeRef = useRef(onInkChange);

  useEffect(() => {
    onInkChangeRef.current = onInkChange;
  }, [onInkChange]);

  const pushHistory = useCallback((snapshot: Op[]) => {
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
    ctx.globalCompositeOperation = "source-over";
    ctx.fillStyle = "#141418";

    for (const op of opsRef.current) {
      applyOp(ctx, op);
    }
    if (activeOpRef.current) {
      applyOp(ctx, activeOpRef.current);
    }
    ctx.globalCompositeOperation = "source-over";
  }, []);

  const schedulePaint = useCallback(() => {
    if (rafRef.current !== null) return;
    rafRef.current = window.requestAnimationFrame(() => {
      rafRef.current = null;
      paint();
    });
  }, [paint]);

  const notifyInk = useCallback(() => {
    const has = opsRef.current.some(
      (op) => op.kind === "pen" && op.points.length > 0,
    );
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
        if (opsRef.current.length > 0) {
          pushHistory(opsRef.current);
        }
        activeOpRef.current = null;
        drawingRef.current = false;
        erasingRef.current = false;
        pushedHistoryForStrokeRef.current = false;
        opsRef.current = [];
        paint();
        notifyInk();
      },
      undo: () => {
        if (historyRef.current.length > 0) {
          const prev = historyRef.current[historyRef.current.length - 1];
          historyRef.current = historyRef.current.slice(0, -1);
          opsRef.current = prev;
        } else if (opsRef.current.length > 0) {
          opsRef.current = opsRef.current.slice(0, -1);
        } else {
          return;
        }
        paint();
        notifyInk();
      },
      hasInk: () =>
        opsRef.current.some((op) => op.kind === "pen" && op.points.length > 0),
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

  function averagePointerY(): number {
    const values = Array.from(pointerPositionsRef.current.values());
    if (values.length === 0) return 0;
    return values.reduce((sum, y) => sum + y, 0) / values.length;
  }

  function panVertically(deltaY: number) {
    if (!Number.isFinite(deltaY) || deltaY === 0) return;
    const container = scrollContainerRef?.current;
    if (container && container.scrollHeight > container.clientHeight) {
      const before = container.scrollTop;
      container.scrollBy({ top: -deltaY, behavior: "auto" });
      if (container.scrollTop !== before) return;
    }
    window.scrollBy(0, -deltaY);
  }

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
    if (!active || tool === "pan") return;
    if (event.pointerType === "mouse" && event.button !== 0) return;

    pointerPositionsRef.current.set(event.pointerId, event.clientY);

    // 2-finger gesture while قلم / ممحاة is active -> scroll instead of drawing
    if (pointerPositionsRef.current.size >= 2) {
      twoFingerPanningRef.current = true;
      lastAvgYRef.current = averagePointerY();
      if (drawingRef.current || erasingRef.current) {
        drawingRef.current = false;
        erasingRef.current = false;
        activeOpRef.current = null;
        if (pushedHistoryForStrokeRef.current && historyRef.current.length > 0) {
          opsRef.current = historyRef.current[historyRef.current.length - 1];
          historyRef.current = historyRef.current.slice(0, -1);
        }
        pushedHistoryForStrokeRef.current = false;
        paint();
      }
      event.preventDefault();
      return;
    }

    if (twoFingerPanningRef.current) return;

    event.preventDefault();
    try {
      event.currentTarget.setPointerCapture(event.pointerId);
    } catch {
      // Ignore synthetic or unsupported pointer capture failures on mobile browsers.
    }
    const first = point(event);
    if (!first) return;

    // One snapshot per drag, so undo removes the drag and not the page.
    pushHistory(opsRef.current);
    pushedHistoryForStrokeRef.current = true;

    if (tool === "eraser") {
      erasingRef.current = true;
      activeOpRef.current = { kind: "erase", points: [first] };
      schedulePaint();
      return;
    }

    drawingRef.current = true;
    activeOpRef.current = { kind: "pen", points: [first] };
    schedulePaint();
  }

  function move(event: React.PointerEvent<HTMLCanvasElement>) {
    if (pointerPositionsRef.current.has(event.pointerId)) {
      pointerPositionsRef.current.set(event.pointerId, event.clientY);
    }

    if (twoFingerPanningRef.current) {
      if (pointerPositionsRef.current.size >= 2) {
        event.preventDefault();
        const nextAvgY = averagePointerY();
        const prevAvgY = lastAvgYRef.current ?? nextAvgY;
        lastAvgYRef.current = nextAvgY;
        panVertically(nextAvgY - prevAvgY);
      }
      return;
    }

    if (!erasingRef.current && !drawingRef.current) return;
    event.preventDefault();
    const next = point(event);
    if (!next) return;
    const op = activeOpRef.current;
    if (!op) return;
    const tail = op.points[op.points.length - 1];
    if (tail && Math.hypot(next[0] - tail[0], next[1] - tail[1]) < MIN_POINT_DISTANCE) {
      return;
    }
    op.points.push(next);
    schedulePaint();
  }

  function end(event?: React.PointerEvent<HTMLCanvasElement>) {
    if (event) {
      pointerPositionsRef.current.delete(event.pointerId);
    }
    if (pointerPositionsRef.current.size === 0) {
      twoFingerPanningRef.current = false;
      lastAvgYRef.current = null;
    }

    const wasDrawing = drawingRef.current;
    const wasErasing = erasingRef.current;
    const op = activeOpRef.current;
    if (!wasDrawing && !wasErasing) return;

    drawingRef.current = false;
    erasingRef.current = false;
    activeOpRef.current = null;
    pushedHistoryForStrokeRef.current = false;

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
    if (op && op.points.length > 0) {
      opsRef.current = [...opsRef.current, op];
    }
    paint();
    notifyInk();
  }

  const isCapturingInk = active && (tool === "pen" || tool === "eraser");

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
        !isCapturingInk
          ? { touchAction: "pan-y", width: "100%", height: "100%", maxWidth: "100%" }
          : {
              touchAction: "none",
              cursor: tool === "eraser" ? "cell" : "crosshair",
              width: "100%",
              height: "100%",
              maxWidth: "100%",
            }
      }
      className={cn(
        "absolute inset-0 block h-full w-full max-w-full",
        !isCapturingInk ? "pointer-events-none touch-pan-y" : "pointer-events-auto touch-none",
        className,
      )}
    />
  );
}

export function InkOverlay(props: {
  active: boolean;
  tool?: InkTool;
  apiRef: React.RefObject<InkApi | null>;
  scrollContainerRef?: React.RefObject<HTMLElement | null>;
  onInkChange?: (hasInk: boolean) => void;
  className?: string;
}) {
  return (
    <InkErrorBoundary>
      <InkCanvas {...props} />
    </InkErrorBoundary>
  );
}
