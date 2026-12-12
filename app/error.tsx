"use client";

import { useEffect } from "react";

/**
 * The route error boundary. A render error in any page under the root layout
 * lands here instead of a blank screen, and the writer keeps their data because
 * everything is already saved on the server.
 */
export default function AppError({
  error,
  reset,
}: {
  error: Error & { digest?: string };
  reset: () => void;
}) {
  useEffect(() => {
    console.error("[origin] page error", error);
  }, [error]);

  return (
    <div className="flex min-h-dvh items-center justify-center px-4">
      <div className="manga-panel w-full max-w-md px-5 py-7 text-center">
        <p className="font-manga text-[20px] leading-tight">حدث خطأ غير متوقع</p>
        <p className="mt-2 text-[13px] leading-relaxed text-muted">
          لم تُفقد بياناتك. أعد المحاولة، أو ارجع إلى لوحة العوالم.
        </p>
        <div className="mt-4 flex flex-wrap items-center justify-center gap-2">
          <button
            type="button"
            onClick={reset}
            className="inline-flex h-10 items-center border-2 border-ink bg-surface px-4 text-[12.5px] font-bold shadow-[2px_2px_0_var(--ink)]"
          >
            أعد المحاولة
          </button>
          <a
            href="/dashboard"
            className="inline-flex h-10 items-center border border-ink/20 px-4 text-[12.5px] font-bold text-muted"
          >
            لوحة العوالم
          </a>
        </div>
      </div>
    </div>
  );
}
