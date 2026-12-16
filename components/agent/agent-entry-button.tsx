"use client";

import Link from "next/link";
import { useParams, usePathname } from "next/navigation";
import { cn } from "@/lib/utils";

export function AgentEntryButton({ className }: { className?: string }) {
  const pathname = usePathname();
  const params = useParams<{ projectId?: string; sceneId?: string }>();

  if (
    pathname === "/agent" ||
    pathname === "/settings" ||
    pathname === "/onboarding"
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
  if (pathname && pathname.startsWith("/")) {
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
        "grid h-8 w-8 sm:h-9 sm:w-9 shrink-0 place-items-center rounded-xl border-2 border-ink bg-surface text-ink shadow-[2px_2px_0_var(--ink)] transition-transform hover:bg-paper-2 active:translate-x-[2px] active:translate-y-[2px] active:shadow-none",
        className,
      )}
    >
      <span className="brand-latin text-[12.5px] font-black tracking-tighter text-[#C58B2A]">
        AI
      </span>
    </Link>
  );
}
