"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import { getStroke } from "perfect-freehand";
import { cn } from "@/lib/utils";

export interface InkApi {
  clear: () => void;
  undo: () => void;
  hasInk: () => boolean;
  toPng: () => string | null;
}

type Point = [number, number, number];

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

function outlineToPath(points: number[][]): string {
  if (points.length === 0) return "";
  const rounded = points.map(([x, y], index, all) => {
    const next = all[(index + 1) % all.length];
    return `${x.toFixed(2)},${y.toFixed(2)} ${((x + next[0]) / 2).toFixed(2)},${((y + next[1]) / 2).toFixed(2)}`;
  });
  return `M${points[0][0].toFixed(2)},${points[0][1].toFixed(2)} Q${rounded.join(" ")} Z`;
}

/**
 * A transparent ink layer that sits on the notebook page itself. Strokes are
 * smoothed and tapered by perfect-freehand, so finger and stylus lines both
 * read as brush ink. The layer never scrolls the page while drawing because
 * it only takes pointer events in pen mode and sets `touch-action: none`.
 */
export function InkOverlay({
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
  const [strokes, setStrokes] = useState<Point[][]>([]);
  const drawing = useRef(false);

  const paint = useCallback(
    (list: Point[][]) => {
      const canvas = canvasRef.current;
      if (!canvas) return;
      const ctx = canvas.getContext("2d");
      if (!ctx) return;
      const ratio = Math.min(window.devicePixelRatio || 1, 2);
      const width = canvas.clientWidth;
      const height = canvas.clientHeight;
      if (canvas.width !== Math.round(width * ratio)) {
        canvas.width = Math.round(width * ratio);
        canvas.height = Math.round(height * ratio);
      }
      ctx.setTransform(ratio, 0, 0, ratio, 0, 0);
      ctx.clearRect(0, 0, width, height);
      ctx.fillStyle = "#141418";
      for (const stroke of list) {
        if (stroke.length === 0) continue;
        const shape = getStroke(stroke, STROKE);
        if (shape.length === 0) continue;
        ctx.fill(new Path2D(outlineToPath(shape)));
      }
    },
    [],
  );

  useEffect(() => {
    // One repaint per frame: a fast finger produces several pointer moves per
    // frame, and painting each one would block the scroll thread on mobile.
    const frame = window.requestAnimationFrame(() => {
      paint(strokes);
      onInkChange?.(strokes.some((stroke) => stroke.length > 0));
    });
    return () => window.cancelAnimationFrame(frame);
  }, [paint, strokes, onInkChange]);

  useEffect(() => {
    const onResize = () => paint(strokes);
    window.addEventListener("resize", onResize);
    return () => window.removeEventListener("resize", onResize);
  }, [paint, strokes]);

  useEffect(() => {
    apiRef.current = {
      clear: () => setStrokes([]),
      undo: () => setStrokes((list) => list.slice(0, -1)),
      hasInk: () => strokes.some((stroke) => stroke.length > 0),
      toPng: () => {
        const canvas = canvasRef.current;
        if (!canvas) return null;
        // The page underneath is cream; the model reads ink best on cream.
        const output = document.createElement("canvas");
        output.width = canvas.width;
        output.height = canvas.height;
        const ctx = output.getContext("2d");
        if (!ctx) return null;
        ctx.fillStyle = "#fdfaf1";
        ctx.fillRect(0, 0, output.width, output.height);
        ctx.drawImage(canvas, 0, 0);
        return output.toDataURL("image/png");
      },
    };
  }, [apiRef, strokes]);

  function point(event: React.PointerEvent<HTMLCanvasElement>): Point {
    const box = event.currentTarget.getBoundingClientRect();
    const pressure = event.pointerType === "mouse" ? 0.5 : event.pressure || 0.5;
    return [event.clientX - box.left, event.clientY - box.top, pressure];
  }

  function start(event: React.PointerEvent<HTMLCanvasElement>) {
    if (!active) return;
    if (event.pointerType === "mouse" && event.button !== 0) return;
    event.preventDefault();
    event.currentTarget.setPointerCapture(event.pointerId);
    drawing.current = true;
    setStrokes((list) => [...list, [point(event)]]);
  }

  function move(event: React.PointerEvent<HTMLCanvasElement>) {
    if (!drawing.current) return;
    event.preventDefault();
    const next = point(event);
    setStrokes((list) => {
      if (list.length === 0) return list;
      const last = list[list.length - 1];
      const tail = last[last.length - 1];
      if (tail && Math.hypot(next[0] - tail[0], next[1] - tail[1]) < 1.1) return list;
      const copy = list.slice();
      copy[copy.length - 1] = [...last, next];
      return copy;
    });
  }

  function end() {
    drawing.current = false;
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
        active ? "pointer-events-auto" : "pointer-events-none",
        className,
      )}
    />
  );
}
