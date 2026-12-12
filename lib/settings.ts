"use client";

import { useCallback, useEffect, useSyncExternalStore } from "react";

export type Theme = "warm" | "dark" | "crisp";
export type NotebookFont = "modern" | "literary" | "ruqaa" | "manga" | "plex";
export type NotebookFontSize = "small" | "normal" | "large";
export type NotebookLineSpacing = "compact" | "comfortable";
export type MangaReaderMode = "vertical" | "page";
export type AiLength = "short" | "balanced" | "detailed";
export type RoleplayStyle = "cinematic" | "descriptive";
export type AiLanguage = "fusha" | "simple" | "english";

export interface AppSettings {
  theme: Theme;
  reduceMotion: boolean;
  notebookFont: NotebookFont;
  notebookFontSize: NotebookFontSize;
  notebookLineSpacing: NotebookLineSpacing;
  notebookRuledLines: boolean;
  notebookAutosave: boolean;
  mangaReaderMode: MangaReaderMode;
  mangaAutoBubbles: boolean;
  aiLength: AiLength;
  roleplayStyle: RoleplayStyle;
  aiLanguage: AiLanguage;
  showDailySpark: boolean;
  showQuotaPill: boolean;
}

export const DEFAULT_SETTINGS: AppSettings = {
  theme: "warm",
  reduceMotion: false,
  notebookFont: "modern",
  notebookFontSize: "normal",
  notebookLineSpacing: "comfortable",
  notebookRuledLines: true,
  notebookAutosave: true,
  mangaReaderMode: "vertical",
  mangaAutoBubbles: true,
  aiLength: "balanced",
  roleplayStyle: "cinematic",
  aiLanguage: "fusha",
  showDailySpark: true,
  showQuotaPill: true,
};

const STORAGE_KEY = "origin:app-settings";
const CHANGE_EVENT = "origin:app-settings-changed";

const NOTEBOOK_FONT_FAMILY: Record<NotebookFont, string> = {
  modern: "var(--font-cairo)",
  literary: "var(--font-amiri)",
  ruqaa: "var(--font-aref)",
  manga: "var(--font-lalezar)",
  plex: "var(--font-plex)",
};

const NOTEBOOK_FONT_SIZE: Record<NotebookFontSize, string> = {
  small: "15px",
  normal: "17px",
  large: "20px",
};

const NOTEBOOK_LINE_HEIGHT: Record<NotebookLineSpacing, string> = {
  compact: "28px",
  comfortable: "34px",
};

export function readSettings(): AppSettings {
  if (typeof window === "undefined") return DEFAULT_SETTINGS;
  try {
    const raw = window.localStorage.getItem(STORAGE_KEY);
    if (!raw) return DEFAULT_SETTINGS;
    return { ...DEFAULT_SETTINGS, ...JSON.parse(raw) };
  } catch {
    return DEFAULT_SETTINGS;
  }
}

export function writeSettings(next: AppSettings) {
  if (typeof window === "undefined") return;
  try {
    window.localStorage.setItem(STORAGE_KEY, JSON.stringify(next));
  } catch {
    // ignore
  }
  window.dispatchEvent(new CustomEvent(CHANGE_EVENT, { detail: next }));
}

export function applySettings(settings: AppSettings) {
  if (typeof document === "undefined") return;
  const root = document.documentElement;
  root.setAttribute("data-theme", settings.theme);
  if (settings.reduceMotion) {
    root.setAttribute("data-reduce-motion", "true");
  } else {
    root.removeAttribute("data-reduce-motion");
  }
  root.style.setProperty("--notebook-font", NOTEBOOK_FONT_FAMILY[settings.notebookFont]);
  root.style.setProperty("--notebook-font-size", NOTEBOOK_FONT_SIZE[settings.notebookFontSize]);
  root.style.setProperty("--notebook-line-height", NOTEBOOK_LINE_HEIGHT[settings.notebookLineSpacing]);
  root.style.setProperty("--notebook-ruled", settings.notebookRuledLines ? "1" : "0");
}

/**
 * One cached snapshot per tab. `useSyncExternalStore` calls `getSnapshot` on
 * every render, so it must return the same object until the settings change;
 * parsing localStorage each time would loop forever.
 */
let cachedSettings: AppSettings | null = null;

function readSnapshot(): AppSettings {
  if (!cachedSettings) cachedSettings = readSettings();
  return cachedSettings;
}

function subscribeSettings(onChange: () => void) {
  if (typeof window === "undefined") return () => {};
  const handler = () => {
    cachedSettings = null;
    onChange();
  };
  window.addEventListener(CHANGE_EVENT, handler);
  window.addEventListener("storage", handler);
  return () => {
    window.removeEventListener(CHANGE_EVENT, handler);
    window.removeEventListener("storage", handler);
  };
}

/**
 * Reads the writer's settings without a hydration mismatch.
 *
 * The server snapshot is always the defaults, so the prerendered HTML and the
 * first client render agree. Once hydrated, React swaps in the stored settings
 * and re-renders, which is exactly the one frame a saved theme may differ.
 */
export function useAppSettings() {
  const settings = useSyncExternalStore(
    subscribeSettings,
    readSnapshot,
    () => DEFAULT_SETTINGS,
  );

  useEffect(() => {
    applySettings(settings);
  }, [settings]);

  const update = useCallback((patch: Partial<AppSettings>) => {
    writeSettings({ ...readSnapshot(), ...patch });
  }, []);

  const reset = useCallback(() => {
    writeSettings(DEFAULT_SETTINGS);
  }, []);

  return { settings, update, reset };
}
