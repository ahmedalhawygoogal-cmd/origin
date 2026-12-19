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
            className="inline-flex h-10 items-center rounded-full bg-accent px-5 text-[12.5px] font-bold text-accent-fg transition-opacity hover:opacity-90"
          >
            أعد المحاولة
          </button>
          <a
            href="/dashboard"
            className="inline-flex h-10 items-center rounded-full border border-line bg-surface px-5 text-[12.5px] font-bold text-ink-soft transition-colors hover:bg-paper-2"
          >
            لوحة العوالم
          </a>
        </div>
      </div>
    </div>
  );
}
