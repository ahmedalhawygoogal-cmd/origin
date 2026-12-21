"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import Link from "next/link";
import { useParams, usePathname } from "next/navigation";
import { Gamepad2, GripVertical, Sparkles } from "lucide-react";
import { useAppSettings, type AiPocketPosition } from "@/lib/settings";
import { cn } from "@/lib/utils";

/**
 * Focused flows where the floating action pocket stays completely hidden so
 * it never distracts or obstructs the experience.
 */
const HIDDEN_ROUTE_PREFIXES = ["/agent", "/auth", "/onboarding", "/share", "/offline"];

const SCENE_ROUTE_RE = /^\/p\/[^/]+\/scene\/[^/]+\/?$/;
const DRAG_THRESHOLD_PX = 6;
const VIEWPORT_MARGIN_PX = 8;

function clampPosition(
  x: number,
  y: number,
  width: number,
  height: number,
): AiPocketPosition {
  if (typeof window === "undefined") return { x: Math.round(x), y: Math.round(y) };
  const vw = window.visualViewport?.width ?? window.innerWidth;
  const vh = window.visualViewport?.height ?? window.innerHeight;
  const maxX = Math.max(VIEWPORT_MARGIN_PX, vw - width - VIEWPORT_MARGIN_PX);
  const maxY = Math.max(VIEWPORT_MARGIN_PX, vh - height - VIEWPORT_MARGIN_PX);
  return {
    x: Math.round(Math.min(Math.max(x, VIEWPORT_MARGIN_PX), maxX)),
    y: Math.round(Math.min(Math.max(y, VIEWPORT_MARGIN_PX), maxY)),
  };
}

export function FloatingActionPocket() {
  const pathname = usePathname();
  const params = useParams<{ projectId?: string; sceneId?: string }>();
  const { settings, update } = useAppSettings();

  const navRef = useRef<HTMLElement | null>(null);
  const dragStateRef = useRef<{
    pointerId: number;
    startX: number;
    startY: number;
    originX: number;
    originY: number;
    width: number;
    height: number;
    moved: boolean;
  } | null>(null);
  const suppressClickRef = useRef(false);
  const suppressTimerRef = useRef<number | null>(null);
  const dragRafRef = useRef<number | null>(null);
  const pendingDragPosRef = useRef<AiPocketPosition | null>(null);

  const [dragPos, setDragPos] = useState<AiPocketPosition | null>(null);
  const [dragging, setDragging] = useState(false);

  const isHiddenRoute =
    !pathname ||
    HIDDEN_ROUTE_PREFIXES.some(
      (prefix) => pathname === prefix || pathname.startsWith(`${prefix}/`),
    );

  // Re-clamp persisted custom position when the viewport resizes or rotates.
  const clampSavedPosition = useCallback(() => {
    const saved = settings.aiPocketPosition;
    const el = navRef.current;
    if (!saved || !el) return;
    const rect = el.getBoundingClientRect();
    const next = clampPosition(saved.x, saved.y, rect.width || 96, rect.height || 48);
    if (next.x !== saved.x || next.y !== saved.y) {
      update({ aiPocketPosition: next });
    }
  }, [settings.aiPocketPosition, update]);

  useEffect(() => {
    return () => {
      if (suppressTimerRef.current !== null) {
        window.clearTimeout(suppressTimerRef.current);
        suppressTimerRef.current = null;
      }
      if (dragRafRef.current !== null) {
        window.cancelAnimationFrame(dragRafRef.current);
        dragRafRef.current = null;
      }
    };
  }, []);

  useEffect(() => {
    if (!settings.showAiPocket || !settings.aiPocketPosition || isHiddenRoute) return;
    window.addEventListener("resize", clampSavedPosition);
    window.addEventListener("orientationchange", clampSavedPosition);
    return () => {
      window.removeEventListener("resize", clampSavedPosition);
      window.removeEventListener("orientationchange", clampSavedPosition);
    };
  }, [clampSavedPosition, isHiddenRoute, settings.aiPocketPosition, settings.showAiPocket]);

  if (isHiddenRoute || !settings.showAiPocket) {
    return null;
  }

  const query = new URLSearchParams();
  if (typeof params?.projectId === "string" && params.projectId) {
    query.set("projectId", params.projectId);
  }
  if (typeof params?.sceneId === "string" && params.sceneId) {
    query.set("sceneId", params.sceneId);
  }
  if (pathname.startsWith("/")) {
    query.set("from", pathname);
  }

  const search = query.toString();
  const agentHref = search ? `/agent?${search}` : "/agent";

  // On scene editing screens and /mafia, clear the sticky bottom bar so controls stay unobstructed.
  const isSceneEditor = SCENE_ROUTE_RE.test(pathname);
  const isMafiaRoute = pathname === "/mafia" || pathname.startsWith("/mafia/");
  const canDrag = settings.movableAiPocket;
  const activePos = dragPos ?? settings.aiPocketPosition;
  const useCustomPosition = activePos !== null;

  function handlePointerDown(event: React.PointerEvent<HTMLElement>) {
    if (!canDrag) return;
    if (event.pointerType === "mouse" && event.button !== 0) return;
    const el = navRef.current;
    if (!el) return;
    const rect = el.getBoundingClientRect();
    dragStateRef.current = {
      pointerId: event.pointerId,
      startX: event.clientX,
      startY: event.clientY,
      originX: rect.left,
      originY: rect.top,
      width: rect.width,
      height: rect.height,
      moved: false,
    };
    suppressClickRef.current = false;
    try {
      el.setPointerCapture(event.pointerId);
    } catch {
      // Some synthetic events cannot capture pointers; fallback still tracks move.
    }
  }

  function handlePointerMove(event: React.PointerEvent<HTMLElement>) {
    const state = dragStateRef.current;
    if (!state || state.pointerId !== event.pointerId) return;
    const dx = event.clientX - state.startX;
    const dy = event.clientY - state.startY;
    if (!state.moved && Math.hypot(dx, dy) < DRAG_THRESHOLD_PX) return;

    if (!state.moved) {
      state.moved = true;
      setDragging(true);
    }
    const clamped = clampPosition(
      state.originX + dx,
      state.originY + dy,
      state.width,
      state.height,
    );
    // Coalesce pointermove bursts into one position update per frame.
    pendingDragPosRef.current = clamped;
    if (dragRafRef.current === null) {
      dragRafRef.current = window.requestAnimationFrame(() => {
        dragRafRef.current = null;
        const next = pendingDragPosRef.current;
        pendingDragPosRef.current = null;
        if (next) setDragPos(next);
      });
    }
  }

  function finishDrag(event: React.PointerEvent<HTMLElement>) {
    const state = dragStateRef.current;
    if (!state || state.pointerId !== event.pointerId) return;
    dragStateRef.current = null;
    if (dragRafRef.current !== null) {
      window.cancelAnimationFrame(dragRafRef.current);
      dragRafRef.current = null;
    }
    pendingDragPosRef.current = null;
    try {
      if (event.currentTarget.hasPointerCapture(event.pointerId)) {
        event.currentTarget.releasePointerCapture(event.pointerId);
      }
    } catch {
      // Ignore release errors on already-detached pointers.
    }

    if (state.moved) {
      suppressClickRef.current = true;
      if (suppressTimerRef.current !== null) {
        window.clearTimeout(suppressTimerRef.current);
      }
      suppressTimerRef.current = window.setTimeout(() => {
        suppressTimerRef.current = null;
        suppressClickRef.current = false;
      }, 0);
      const dx = event.clientX - state.startX;
      const dy = event.clientY - state.startY;
      const finalPos = clampPosition(
        state.originX + dx,
        state.originY + dy,
        state.width,
        state.height,
      );
      setDragging(false);
      setDragPos(null);
      update({ aiPocketPosition: finalPos });
    } else {
      setDragging(false);
      setDragPos(null);
    }
  }

  function handleLinkClick(event: React.MouseEvent<HTMLAnchorElement>) {
    if (suppressClickRef.current) {
      event.preventDefault();
      event.stopPropagation();
      suppressClickRef.current = false;
    }
  }

  return (
    <div
      className={cn(
        "floating-action-pocket no-print pointer-events-none fixed z-50 flex",
        useCustomPosition
          ? "inset-0 items-start justify-start"
          : cn(
              "inset-x-0 px-3.5 transition-all duration-200",
              isSceneEditor || isMafiaRoute
                ? "bottom-[max(4.75rem,calc(env(safe-area-inset-bottom)+4.25rem))] justify-end"
                : "bottom-[max(1rem,env(safe-area-inset-bottom))] justify-center",
            ),
      )}
    >
      {/* Extensible action pocket: add future brand-new feature buttons (e.g., games/challenges) as siblings inside this container. */}
      <nav
        ref={navRef}
        aria-label="إجراءات سريعة"
        onPointerDown={handlePointerDown}
        onPointerMove={handlePointerMove}
        onPointerUp={finishDrag}
        onPointerCancel={finishDrag}
        style={
          useCustomPosition && activePos
            ? {
                position: "fixed",
                left: `${activePos.x}px`,
                top: `${activePos.y}px`,
              }
            : undefined
        }
        className={cn(
          "ai-pocket-surface pointer-events-auto flex select-none items-center gap-1 rounded-full border border-line bg-surface/92 p-1 shadow-[0_8px_28px_-10px_rgba(20,18,15,0.28)]",
          canDrag && "touch-none cursor-grab active:cursor-grabbing",
          dragging && "scale-[1.03] shadow-[0_14px_34px_-10px_rgba(20,18,15,0.38)]",
        )}
      >
        {canDrag ? (
          <span
            aria-hidden="true"
            className="grid h-8 w-5 shrink-0 place-items-center text-muted/80"
          >
            <GripVertical className="h-3.5 w-3.5" />
          </span>
        ) : null}
        <Link
          href={agentHref}
          prefetch
          draggable={false}
          onClick={handleLinkClick}
          aria-label="الوكيل الإبداعي"
          title="الوكيل الإبداعي"
          className="group inline-flex h-10 items-center gap-1.5 rounded-full bg-paper-2/70 px-4 text-ink outline-none transition-colors hover:bg-accent hover:text-accent-fg focus:outline-none focus-visible:outline-none active:scale-[0.97]"
        >
          <Sparkles className="h-4 w-4 shrink-0 text-accent transition-colors group-hover:text-accent-fg" />
          <span className="brand-latin text-[12px] font-bold tracking-tight">
            AI
          </span>
        </Link>
        <Link
          href="/mafia"
          prefetch
          draggable={false}
          onClick={handleLinkClick}
          aria-label="مافيا"
          aria-current={isMafiaRoute ? "page" : undefined}
          title="مافيا"
          className={cn(
            "group inline-flex h-10 shrink-0 items-center gap-1.5 rounded-full px-3.5 text-[12px] font-bold whitespace-nowrap outline-none transition-colors [-webkit-tap-highlight-color:transparent] focus:outline-none focus-visible:ring-2 focus-visible:ring-accent/45 focus-visible:ring-offset-1 focus-visible:ring-offset-surface active:scale-[0.97]",
            isMafiaRoute
              ? "bg-accent/15 text-ink ring-1 ring-accent/40"
              : "bg-paper-2/70 text-ink hover:bg-accent hover:text-accent-fg",
          )}
        >
          <Gamepad2
            strokeWidth={1.75}
            className={cn(
              "h-4 w-4 shrink-0 transition-colors",
              isMafiaRoute
                ? "text-accent"
                : "text-accent group-hover:text-accent-fg",
            )}
          />
          <span>مافيا</span>
        </Link>
      </nav>
    </div>
  );
}
