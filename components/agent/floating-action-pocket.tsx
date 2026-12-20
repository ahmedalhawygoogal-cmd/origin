"use client";

import Link from "next/link";
import { useParams, usePathname } from "next/navigation";
import { Sparkles } from "lucide-react";
import { cn } from "@/lib/utils";

/**
 * Focused flows where the floating action pocket stays completely hidden so
 * it never distracts or obstructs the experience.
 */
const HIDDEN_ROUTE_PREFIXES = ["/agent", "/auth", "/onboarding", "/share", "/offline"];

const SCENE_ROUTE_RE = /^\/p\/[^/]+\/scene\/[^/]+\/?$/;

export function FloatingActionPocket() {
  const pathname = usePathname();
  const params = useParams<{ projectId?: string; sceneId?: string }>();

  if (
    !pathname ||
    HIDDEN_ROUTE_PREFIXES.some(
      (prefix) => pathname === prefix || pathname.startsWith(`${prefix}/`),
    )
  ) {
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

  // On scene editing screens, clear the sticky bottom notebook/roleplay bar
  // and tuck softly to the edge so the writing area stays unobstructed.
  const isSceneEditor = SCENE_ROUTE_RE.test(pathname);

  return (
    <div
      className={cn(
        "floating-action-pocket no-print pointer-events-none fixed inset-x-0 z-50 flex px-3.5 transition-all duration-200",
        isSceneEditor
          ? "bottom-[max(4.75rem,calc(env(safe-area-inset-bottom)+4.25rem))] justify-end"
          : "bottom-[max(1rem,env(safe-area-inset-bottom))] justify-center",
      )}
    >
      {/* Extensible action pocket: add future brand-new feature buttons (e.g., games/challenges) as siblings inside this container. */}
      <nav
        aria-label="إجراءات سريعة"
        className="pointer-events-auto flex items-center gap-1 rounded-full border border-line bg-surface/92 p-1 shadow-[0_8px_28px_-10px_rgba(20,18,15,0.28)] backdrop-blur-md"
      >
        <Link
          href={agentHref}
          prefetch
          aria-label="الوكيل الإبداعي"
          title="الوكيل الإبداعي"
          className="group inline-flex h-10 items-center gap-1.5 rounded-full bg-paper-2/70 px-4 text-ink transition-colors hover:bg-accent hover:text-accent-fg active:scale-[0.97]"
        >
          <Sparkles className="h-4 w-4 shrink-0 text-accent transition-colors group-hover:text-accent-fg" />
          <span className="brand-latin text-[12px] font-bold tracking-tight">
            AI
          </span>
        </Link>
      </nav>
    </div>
  );
}
