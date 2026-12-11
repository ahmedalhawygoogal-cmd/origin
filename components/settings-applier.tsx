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

    window.addEventListener("origin:app-settings-changed", sync);
    window.addEventListener("storage", sync);
    return () => {
      window.removeEventListener("origin:app-settings-changed", sync);
      window.removeEventListener("storage", sync);
    };
  }, []);
  return null;
}
