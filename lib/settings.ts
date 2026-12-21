"use client";

import { useCallback, useEffect, useSyncExternalStore } from "react";

export type Theme = "gold" | "crimson" | "blue" | "dark";
export type UiStyle = "soft" | "comic";
export type MotionStrength = "none" | "medium" | "extra";
export type MotionType = "slide" | "fade" | "zoom" | "spring";
export type ViewportMode = "auto" | "mobile" | "desktop";
export type NotebookFont = "modern" | "literary" | "ruqaa" | "manga" | "plex";
export type NotebookFontSize = "small" | "normal" | "large";
export type NotebookLineSpacing = "compact" | "comfortable";
export type MangaReaderMode = "vertical" | "page" | "novel";
export type AiLength = "short" | "balanced" | "detailed";
export type RoleplayStyle = "cinematic" | "descriptive";
export type AiLanguage = "fusha" | "simple" | "english";

export interface AiPocketPosition {
  x: number;
  y: number;
}

export interface AppSettings {
  theme: Theme;
  uiStyle: UiStyle;
  motionStrength: MotionStrength;
  motionType: MotionType;
  wideLandscape: boolean;
  viewportMode: ViewportMode;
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
  showAiPocket: boolean;
  movableAiPocket: boolean;
  aiPocketPosition: AiPocketPosition | null;
}

export const DEFAULT_SETTINGS: AppSettings = {
  theme: "gold",
  uiStyle: "soft",
  motionStrength: "medium",
  motionType: "slide",
  wideLandscape: false,
  viewportMode: "auto",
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
  showAiPocket: true,
  movableAiPocket: false,
  aiPocketPosition: null,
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
  small: "14px",
  normal: "15.5px",
  large: "18px",
};

const NOTEBOOK_LINE_HEIGHT: Record<NotebookLineSpacing, string> = {
  compact: "24px",
  comfortable: "27px",
};

let cachedRaw: string | null | undefined = undefined;
let cachedSettings: AppSettings = DEFAULT_SETTINGS;

export function normalizeTheme(value: unknown): Theme {
  if (value === "crimson" || value === "blue" || value === "dark" || value === "gold") {
    return value;
  }
  return "gold";
}

export function normalizeUiStyle(value: unknown): UiStyle {
  return value === "comic" ? "comic" : "soft";
}

export function normalizeMotionStrength(
  value: unknown,
  legacyReduceMotion?: unknown,
): MotionStrength {
  if (value === "none" || value === "medium" || value === "extra") {
    return value;
  }
  if (legacyReduceMotion === true) {
    return "none";
  }
  return "medium";
}

export function normalizeMotionType(value: unknown): MotionType {
  if (value === "slide" || value === "fade" || value === "zoom" || value === "spring") {
    return value;
  }
  return "slide";
}

export function normalizeViewportMode(value: unknown): ViewportMode {
  if (value === "mobile" || value === "desktop" || value === "auto") {
    return value;
  }
  return "auto";
}

export function detectNativeDeviceViewport(): "mobile" | "desktop" {
  if (typeof window === "undefined") return "desktop";
  return window.screen.width < 768 ? "mobile" : "desktop";
}

export function resolveViewportMode(mode: ViewportMode): "mobile" | "desktop" {
  if (mode === "mobile" || mode === "desktop") return mode;
  return detectNativeDeviceViewport();
}

export async function setLandscapeOrientationLock(enable: boolean) {
  if (typeof window === "undefined" || typeof document === "undefined") return;
  try {
    const orientation = window.screen?.orientation as
      | (ScreenOrientation & {
          lock?: (orientation: string) => Promise<void>;
          unlock?: () => void;
        })
      | undefined;

    if (enable) {
      if (!document.fullscreenElement && document.documentElement.requestFullscreen) {
        await document.documentElement.requestFullscreen().catch(() => {});
      }
      await orientation?.lock?.("landscape")?.catch?.(() => {});
    } else {
      orientation?.unlock?.();
      if (document.fullscreenElement && document.exitFullscreen) {
        await document.exitFullscreen().catch(() => {});
      }
    }
  } catch {
    // Ignore on browsers/platforms that do not support Fullscreen / Screen Orientation lock
  }
}

function updateViewportMeta(effectiveViewport: "mobile" | "desktop", nativeDevice: "mobile" | "desktop") {
  if (typeof document === "undefined" || typeof window === "undefined") return;
  let meta = document.querySelector('meta[name="viewport"]');
  if (!meta) {
    meta = document.createElement("meta");
    meta.setAttribute("name", "viewport");
    document.head.appendChild(meta);
  }
  const next =
    effectiveViewport === "desktop" && nativeDevice === "mobile"
      ? `width=1024, initial-scale=${Math.min(1, window.screen.width / 1024).toFixed(3)}`
      : "width=device-width, initial-scale=1";
  if (meta.getAttribute("content") !== next) meta.setAttribute("content", next);
}

export function normalizeMangaReaderMode(value: unknown): MangaReaderMode {
  if (value === "page" || value === "novel" || value === "vertical") return value;
  return "vertical";
}

export function normalizeAiLength(value: unknown): AiLength {
  if (value === "short" || value === "detailed" || value === "balanced") return value;
  return "balanced";
}

export function normalizeRoleplayStyle(value: unknown): RoleplayStyle {
  return value === "descriptive" ? "descriptive" : "cinematic";
}

export function normalizeAiLanguage(value: unknown): AiLanguage {
  if (value === "simple" || value === "english" || value === "fusha") return value;
  return "fusha";
}

function normalizeAiPocketPosition(value: unknown): AiPocketPosition | null {
  if (!value || typeof value !== "object" || Array.isArray(value)) return null;
  const candidate = value as { x?: unknown; y?: unknown };
  if (
    typeof candidate.x === "number" &&
    Number.isFinite(candidate.x) &&
    typeof candidate.y === "number" &&
    Number.isFinite(candidate.y)
  ) {
    return { x: Math.round(candidate.x), y: Math.round(candidate.y) };
  }
  return null;
}

export function readSettings(): AppSettings {
  if (typeof window === "undefined") return DEFAULT_SETTINGS;
  try {
    const raw = window.localStorage.getItem(STORAGE_KEY);
    if (raw === cachedRaw) return cachedSettings;
    cachedRaw = raw;
    if (!raw) {
      cachedSettings = DEFAULT_SETTINGS;
      return cachedSettings;
    }
    const parsed = JSON.parse(raw);
    if (!parsed || typeof parsed !== "object" || Array.isArray(parsed)) {
      cachedSettings = DEFAULT_SETTINGS;
      return cachedSettings;
    }
    const partial = parsed as Partial<AppSettings> & { reduceMotion?: unknown };
    cachedSettings = {
      ...DEFAULT_SETTINGS,
      ...partial,
      theme: normalizeTheme(partial.theme),
      uiStyle: normalizeUiStyle(partial.uiStyle),
      motionStrength: normalizeMotionStrength(
        partial.motionStrength,
        partial.reduceMotion,
      ),
      motionType: normalizeMotionType(partial.motionType),
      wideLandscape: Boolean(partial.wideLandscape),
      viewportMode: normalizeViewportMode(partial.viewportMode),
      mangaReaderMode: normalizeMangaReaderMode(partial.mangaReaderMode),
      aiLength: normalizeAiLength(partial.aiLength),
      roleplayStyle: normalizeRoleplayStyle(partial.roleplayStyle),
      aiLanguage: normalizeAiLanguage(partial.aiLanguage),
      showAiPocket: partial.showAiPocket !== false,
      movableAiPocket: Boolean(partial.movableAiPocket),
      aiPocketPosition: normalizeAiPocketPosition(partial.aiPocketPosition),
    };
    return cachedSettings;
  } catch {
    cachedSettings = DEFAULT_SETTINGS;
    return cachedSettings;
  }
}

export function writeSettings(next: AppSettings) {
  cachedSettings = next;
  if (typeof window === "undefined") return;
  const serialized = JSON.stringify(next);
  try {
    window.localStorage.setItem(STORAGE_KEY, serialized);
    cachedRaw = serialized;
  } catch {
    // ignore
  }
  window.dispatchEvent(new CustomEvent(CHANGE_EVENT, { detail: next }));
}

export function applySettings(settings: AppSettings) {
  if (typeof document === "undefined") return;
  const root = document.documentElement;
  // Skip redundant DOM writes so mobile URL-bar resize events stay cheap.
  const setAttr = (name: string, value: string) => {
    if (root.getAttribute(name) !== value) root.setAttribute(name, value);
  };
  const setVar = (name: string, value: string) => {
    if (root.style.getPropertyValue(name) !== value) root.style.setProperty(name, value);
  };
  setAttr("data-theme", normalizeTheme(settings.theme));
  setAttr("data-style", normalizeUiStyle(settings.uiStyle));
  setAttr("data-motion", normalizeMotionStrength(settings.motionStrength));
  setAttr("data-motion-type", normalizeMotionType(settings.motionType));
  setAttr("data-wide-landscape", settings.wideLandscape ? "true" : "false");

  const nativeDevice = detectNativeDeviceViewport();
  const effectiveViewport = resolveViewportMode(normalizeViewportMode(settings.viewportMode));
  setAttr("data-viewport-mode", effectiveViewport);
  setAttr(
    "data-viewport-forced",
    effectiveViewport !== nativeDevice ? "true" : "false",
  );
  updateViewportMeta(effectiveViewport, nativeDevice);

  if (root.hasAttribute("data-reduce-motion")) root.removeAttribute("data-reduce-motion");
  setVar(
    "--notebook-font",
    NOTEBOOK_FONT_FAMILY[settings.notebookFont] ?? NOTEBOOK_FONT_FAMILY.modern,
  );
  setVar(
    "--notebook-font-size",
    NOTEBOOK_FONT_SIZE[settings.notebookFontSize] ?? NOTEBOOK_FONT_SIZE.normal,
  );
  setVar(
    "--notebook-line-height",
    NOTEBOOK_LINE_HEIGHT[settings.notebookLineSpacing] ?? NOTEBOOK_LINE_HEIGHT.comfortable,
  );
  setVar("--notebook-ruled", settings.notebookRuledLines ? "1" : "0");
}

function subscribeSettings(onChange: () => void) {
  if (typeof window === "undefined") return () => {};
  const handler = () => onChange();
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
    readSettings,
    () => DEFAULT_SETTINGS,
  );

  useEffect(() => {
    applySettings(settings);
  }, [settings]);

  const update = useCallback((patch: Partial<AppSettings>) => {
    writeSettings({ ...readSettings(), ...patch });
  }, []);

  const reset = useCallback(() => {
    writeSettings(DEFAULT_SETTINGS);
  }, []);

  return { settings, update, reset };
}

function subscribeViewport(onChange: () => void) {
  if (typeof window === "undefined") return () => {};
  window.addEventListener("resize", onChange);
  window.addEventListener("orientationchange", onChange);
  return () => {
    window.removeEventListener("resize", onChange);
    window.removeEventListener("orientationchange", onChange);
  };
}

export function useNativeDeviceViewport(): "mobile" | "desktop" {
  return useSyncExternalStore(
    subscribeViewport,
    detectNativeDeviceViewport,
    () => "desktop",
  );
}
