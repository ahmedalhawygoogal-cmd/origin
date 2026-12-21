"use client";

import { useEffect } from "react";
import { applySettings, DEFAULT_SETTINGS, readSettings, type AppSettings } from "@/lib/settings";

export function SettingsApplier() {
  useEffect(() => {
    applySettings(readSettings());

    const sync = (event: Event) => {
      const next =
        event instanceof CustomEvent && event.detail
          ? { ...DEFAULT_SETTINGS, ...(event.detail as Partial<AppSettings>) }
          : readSettings();
      applySettings(next);
    };

    // Mobile URL-bar show/hide fires many resize events while scrolling;
    // coalesce them into one rAF-aligned pass so no DOM work hits scroll frames.
    let viewportRaf: number | null = null;
    const syncViewport = () => {
      if (viewportRaf !== null) return;
      viewportRaf = window.requestAnimationFrame(() => {
        viewportRaf = null;
        applySettings(readSettings());
      });
    };

    window.addEventListener("origin:app-settings-changed", sync);
    window.addEventListener("storage", sync);
    window.addEventListener("resize", syncViewport);
    window.addEventListener("orientationchange", syncViewport);
    return () => {
      window.removeEventListener("origin:app-settings-changed", sync);
      window.removeEventListener("storage", sync);
      window.removeEventListener("resize", syncViewport);
      window.removeEventListener("orientationchange", syncViewport);
      if (viewportRaf !== null) {
        window.cancelAnimationFrame(viewportRaf);
        viewportRaf = null;
      }
    };
  }, []);
  return null;
}
