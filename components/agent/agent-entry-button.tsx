"use client";

import Link from "next/link";
import { useParams, usePathname } from "next/navigation";
import { cn } from "@/lib/utils";

/**
 * Strict allowlist: show the [AI] entry button only on active project, world
 * (bible/settings), script, and scene editing workspaces.
 */
const WORKSPACE_ROUTE_RE =
  /^\/p\/[^/]+(\/(bible|script|settings|scene\/[^/]+))?\/?$/;

export function AgentEntryButton({ className }: { className?: string }) {
  const pathname = usePathname();
  const params = useParams<{ projectId?: string; sceneId?: string }>();

  if (!pathname || !WORKSPACE_ROUTE_RE.test(pathname)) {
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
  const href = search ? `/agent?${search}` : "/agent";

  return (
    <Link
      href={href}
      prefetch
      aria-label="الوكيل الإبداعي"
      title="الوكيل الإبداعي"
      className={cn(
        "grid h-9 w-9 shrink-0 place-items-center rounded-xl border border-line bg-surface text-accent shadow-xs transition-colors hover:border-accent/40 hover:bg-paper-2 active:bg-surface-3",
        className,
      )}
    >
      <span className="brand-latin text-[12px] font-bold tracking-tight">
        AI
      </span>
    </Link>
  );
}
