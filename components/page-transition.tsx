"use client";

import { usePathname } from "next/navigation";

export function PageTransition({ children }: { children: React.ReactNode }) {
  const pathname = usePathname();
  return (
    <div key={pathname} className="app-shell-frame page-transition min-w-0 max-w-full">
      {children}
    </div>
  );
}
