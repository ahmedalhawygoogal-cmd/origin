"use client";

export function PageTransition({ children }: { children: React.ReactNode }) {
  // Keep one stable wrapper. Keying it on the pathname remounted the whole
  // page subtree, wiping input/scroll state and causing a visible jank on
  // mobile navigation. The CSS transition stays compositor-only.
  return (
    <div className="app-shell-frame page-transition min-w-0 max-w-full">
      {children}
    </div>
  );
}
