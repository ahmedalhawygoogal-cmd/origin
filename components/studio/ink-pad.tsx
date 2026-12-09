"use client";

import {
  useCallback,
  useEffect,
  useRef,
  useState,
  useSyncExternalStore,
} from "react";
import { Download, Eraser, Undo2, Wand2 } from "lucide-react";
import { Button } from "@/components/ui/button";
import { cn } from "@/lib/utils";

type Point = { x: number; y: number };

const INK_EVENT = "origin:ink-change";

/** The attached sketch lives in localStorage, so read it as external state. */
function subscribeInk(onChange: () => void) {
  window.addEventListener(INK_EVENT, onChange);
  window.addEventListener("storage", onChange);
  return () => {
    window.removeEventListener(INK_EVENT, onChange);
    window.removeEventListener("storage", onChange);
  };
}

/** Catmull-Rom-ish resampling keeps the curve even when the pointer jumps. */
function smoothPoints(points: Point[], samples = 8): Point[] {
  if (points.length < 3) return points;
  const out: Point[] = [points[0]];
  for (let i = 0; i < points.length - 1; i += 1) {
    const p0 = points[i - 1] ?? points[i];
    const p1 = points[i];
    const p2 = points[i + 1];
    const p3 = points[i + 2] ?? p2;
    for (let s = 1; s <= samples; s += 1) {
      const t = s / samples;
      const t2 = t * t;
      const t3 = t2 * t;
      out.push({
        x:
          0.5 *
          (2 * p1.x +
            (-p0.x + p2.x) * t +
            (2 * p0.x - 5 * p1.x + 4 * p2.x - p3.x) * t2 +
            (-p0.x + 3 * p1.x - 3 * p2.x + p3.x) * t3),
        y:
          0.5 *
          (2 * p1.y +
            (-p0.y + p2.y) * t +
            (2 * p0.y - 5 * p1.y + 4 * p2.y - p3.y) * t2 +
            (-p0.y + 3 * p1.y - 3 * p2.y + p3.y) * t3),
      });
    }
  }
  return out;
}

/**
 * Draws one stroke. `taper` narrows the ends and swells the middle, which is
 * what makes a raw finger/blurry stylus line read as a manga ink brush.
 */
function drawStroke(
  ctx: CanvasRenderingContext2D,
  raw: Point[],
  width: number,
  smooth: boolean,
  taper: boolean,
) {
  const points = smooth ? smoothPoints(raw) : raw;
  ctx.strokeStyle = "#141418";
  ctx.fillStyle = "#141418";
  ctx.lineCap = "round";
  ctx.lineJoin = "round";

  if (points.length === 1) {
    ctx.beginPath();
    ctx.arc(points[0].x, points[0].y, Math.max(width / 2, 0.75), 0, Math.PI * 2);
    ctx.fill();
    return;
  }

  if (!smooth) {
    ctx.lineWidth = width;
    ctx.beginPath();
    ctx.moveTo(points[0].x, points[0].y);
    for (const point of points.slice(1)) ctx.lineTo(point.x, point.y);
    ctx.stroke();
    return;
  }

  // Midpoint quadratic smoothing, one short segment per step, so the line
  // width can follow the taper.
  const mids: Point[] = [];
  for (let i = 0; i < points.length - 1; i += 1) {
    mids.push({
      x: (points[i].x + points[i + 1].x) / 2,
      y: (points[i].y + points[i + 1].y) / 2,
    });
  }

  for (let i = 0; i < mids.length; i += 1) {
    const from = i === 0 ? points[0] : mids[i - 1];
    const to = mids[i];
    const control = points[i];
    const progress = (i + 1) / mids.length;
    const envelope = taper
      ? 0.35 + 0.65 * Math.sin(Math.PI * Math.min(1, Math.max(0, progress)))
      : 1;
    ctx.lineWidth = Math.max(0.6, width * envelope);
    ctx.beginPath();
    ctx.moveTo(from.x, from.y);
    ctx.quadraticCurveTo(control.x, control.y, to.x, to.y);
    ctx.stroke();
  }

  const last = points[points.length - 1];
  ctx.beginPath();
  ctx.arc(last.x, last.y, Math.max(0.6, (width * 0.35) / 2), 0, Math.PI * 2);
  ctx.fill();
}

export function InkPad({
  storageKey,
  onAttach,
  onSmooth,
  className,
}: {
  /** Where the attached PNG is kept when there is no upload route. */
  storageKey: string;
  onAttach?: (dataUrl: string | null) => void;
  onSmooth?: () => void;
  className?: string;
}) {
  const canvasRef = useRef<HTMLCanvasElement>(null);
  const [strokes, setStrokes] = useState<Point[][]>([[]]);
  const [width, setWidth] = useState(3.5);
  const [smoothed, setSmoothed] = useState(false);
  const attached = useSyncExternalStore(
    subscribeInk,
    () => {
      try {
        return window.localStorage.getItem(storageKey);
      } catch {
        return null;
      }
    },
    () => null,
  );
  const drawing = useRef(false);

  const paint = useCallback(() => {
    const canvas = canvasRef.current;
    if (!canvas) return;
    const ctx = canvas.getContext("2d");
    if (!ctx) return;
    ctx.clearRect(0, 0, canvas.width, canvas.height);
    for (const stroke of strokes) {
      if (stroke.length === 0) continue;
      drawStroke(ctx, stroke, width, smoothed, smoothed);
    }
  }, [strokes, width, smoothed]);

  useEffect(() => {
    paint();
  }, [paint]);

  useEffect(() => {
    const canvas = canvasRef.current;
    if (!canvas) return;
    const ratio = Math.min(window.devicePixelRatio || 1, 2);
    const box = canvas.getBoundingClientRect();
    canvas.width = Math.max(1, Math.round(box.width * ratio));
    canvas.height = Math.max(1, Math.round(box.height * ratio));
    const ctx = canvas.getContext("2d");
    ctx?.scale(ratio, ratio);
    paint();
    // Size is set once per mount; the CSS box controls the visible size.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  function point(event: React.PointerEvent<HTMLCanvasElement>): Point {
    const box = event.currentTarget.getBoundingClientRect();
    return { x: event.clientX - box.left, y: event.clientY - box.top };
  }

  function start(event: React.PointerEvent<HTMLCanvasElement>) {
    if (event.button !== 0 && event.pointerType === "mouse") return;
    event.currentTarget.setPointerCapture(event.pointerId);
    drawing.current = true;
    const p = point(event);
    setStrokes((previous) => {
      const next = previous.slice();
      // A new stroke after smoothing starts from the current inked state.
      next.push([p]);
      return next;
    });
  }

  function move(event: React.PointerEvent<HTMLCanvasElement>) {
    if (!drawing.current) return;
    event.preventDefault();
    const p = point(event);
    setStrokes((previous) => {
      const next = previous.slice();
      const current = next[next.length - 1] ?? [];
      const last = current[current.length - 1];
      if (last && Math.hypot(p.x - last.x, p.y - last.y) < 1.2) return previous;
      next[next.length - 1] = [...current, p];
      return next;
    });
  }

  function end() {
    drawing.current = false;
  }

  const hasInk = strokes.some((stroke) => stroke.length > 0);

  function download() {
    const canvas = canvasRef.current;
    if (!canvas) return;
    const link = document.createElement("a");
    link.href = canvas.toDataURL("image/png");
    link.download = `origin-sketch-${Date.now()}.png`;
    link.click();
  }

  function attach() {
    const canvas = canvasRef.current;
    if (!canvas) return;
    const dataUrl = canvas.toDataURL("image/png");
    try {
      window.localStorage.setItem(storageKey, dataUrl);
      window.dispatchEvent(new Event(INK_EVENT));
    } catch {
      // Full storage or private mode: the attachment stays optional.
    }
    onAttach?.(dataUrl);
  }

  function removeAttachment() {
    try {
      window.localStorage.removeItem(storageKey);
      window.dispatchEvent(new Event(INK_EVENT));
    } catch {
      // Nothing to clean up.
    }
    onAttach?.(null);
  }

  return (
    <div className={cn("space-y-2.5", className)}>
      <div className="relative border-2 border-ink bg-surface shadow-[3px_3px_0_var(--ink)]">
        <canvas
          ref={canvasRef}
          onPointerDown={start}
          onPointerMove={move}
          onPointerUp={end}
          onPointerLeave={end}
          onPointerCancel={end}
          style={{ touchAction: "none" }}
          className="block h-[240px] w-full max-w-full cursor-crosshair touch-none sm:h-[300px]"
          aria-label="لوحة الرسم بالقلم"
        />
        {!hasInk ? (
          <p className="screentone-soft pointer-events-none absolute inset-0 flex items-center justify-center px-6 text-center text-[12px] text-muted">
            ارسم هنا بإصبعك أو بقلمك
          </p>
        ) : null}
      </div>

      <div className="flex flex-wrap items-center gap-2">
        <label className="flex min-w-0 flex-1 items-center gap-2 text-[11.5px] font-bold text-ink-soft">
          <span className="shrink-0">سُمك الحبر</span>
          <input
            type="range"
            min={1}
            max={12}
            step={0.5}
            value={width}
            onChange={(event) => setWidth(Number(event.target.value))}
            className="h-1.5 min-w-0 flex-1 accent-[var(--accent)]"
            aria-label="سُمك الحبر"
          />
          <span className="w-7 shrink-0 text-end tabular-nums">{width}</span>
        </label>

        <Button
          size="sm"
          variant="secondary"
          onClick={() => setStrokes((previous) => (previous.length > 1 ? previous.slice(0, -1) : [[]]))}
          disabled={!hasInk}
        >
          <Undo2 className="h-3.5 w-3.5" />
          تراجع
        </Button>
        <Button
          size="sm"
          variant="secondary"
          onClick={() => setStrokes([[]])}
          disabled={!hasInk}
        >
          <Eraser className="h-3.5 w-3.5" />
          مسح
        </Button>
        <Button
          size="sm"
          variant="primary"
          onClick={() => {
            setSmoothed(true);
            onSmooth?.();
          }}
          disabled={!hasInk || smoothed}
        >
          <Wand2 className="h-3.5 w-3.5" />
          حسّن الخط
        </Button>
      </div>

      <div className="flex flex-wrap items-center gap-2">
        <Button size="sm" variant="secondary" onClick={download} disabled={!hasInk}>
          <Download className="h-3.5 w-3.5" />
          نزّل الصورة
        </Button>
        <Button size="sm" variant="outline" onClick={attach} disabled={!hasInk}>
          ألحقها بالمشهد
        </Button>
        {attached ? (
          <>
            <span className="text-[11px] text-muted">الملاحظة ملحقة بهذا المشهد.</span>
            <button
              type="button"
              onClick={removeAttachment}
              className="text-[11px] font-bold text-accent underline underline-offset-2"
            >
              أزل الملاحظة
            </button>
          </>
        ) : null}
      </div>

      {attached ? (
        <div className="border-2 border-ink bg-paper-2 p-2">
          {/* eslint-disable-next-line @next/next/no-img-element */}
          <img
            src={attached}
            alt="ملاحظة مرسومة بالقلم"
            className="mx-auto max-h-40 w-auto max-w-full object-contain"
          />
        </div>
      ) : null}
    </div>
  );
}
