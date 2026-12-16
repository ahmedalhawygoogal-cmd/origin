"use client";

import Link from "next/link";
import { useParams, usePathname } from "next/navigation";
import { cn } from "@/lib/utils";

export function AgentEntryButton({ className }: { className?: string }) {
  const pathname = usePathname();
  const params = useParams<{ projectId?: string; sceneId?: string }>();

  if (pathname === "/agent") return null;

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
        "inline-flex h-7 sm:h-8 shrink-0 items-center gap-1 whitespace-nowrap rounded-full border-2 border-[#1C1B18] bg-[#FAF6EE] px-2 sm:px-2.5 text-[11px] sm:text-[11.5px] font-bold text-[#1C1B18] shadow-[1px_1px_0_#1C1B18] sm:shadow-[1.5px_1.5px_0_#1C1B18] transition-all hover:bg-[#C58B2A]/18 active:translate-x-[1px] active:translate-y-[1px] active:shadow-none [html[data-theme='dark']_&]:border-ink [html[data-theme='dark']_&]:bg-surface [html[data-theme='dark']_&]:text-ink [html[data-theme='dark']_&]:shadow-none",
        className,
      )}
    >
      <span aria-hidden="true" className="text-[12px] leading-none text-[#C58B2A]">
        ✨
      </span>
      <span>الوكيل</span>
    </Link>
  );
}
