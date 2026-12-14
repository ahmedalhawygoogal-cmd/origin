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

    const syncViewport = () => {
      applySettings(readSettings());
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
    };
  }, []);
  return null;
}
