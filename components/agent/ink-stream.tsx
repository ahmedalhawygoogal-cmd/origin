"use client";

import React, { memo, useEffect, useState, useSyncExternalStore } from "react";
import { useAppSettings } from "@/lib/settings";
import { cn } from "@/lib/utils";
import styles from "./ink-stream.module.css";

export type InkStreamTheme = "night" | "day";

function subscribeReducedMotion(callback: () => void): () => void {
  if (typeof window === "undefined" || typeof window.matchMedia !== "function") {
    return () => {};
  }
  const mq = window.matchMedia("(prefers-reduced-motion: reduce)");
  mq.addEventListener("change", callback);
  return () => mq.removeEventListener("change", callback);
}

function getReducedMotionSnapshot(): boolean {
  if (typeof window === "undefined" || typeof window.matchMedia !== "function") {
    return false;
  }
  return window.matchMedia("(prefers-reduced-motion: reduce)").matches;
}

function getReducedMotionServerSnapshot(): boolean {
  return false;
}

export function usePrefersReducedMotion(): boolean {
  return useSyncExternalStore(
    subscribeReducedMotion,
    getReducedMotionSnapshot,
    getReducedMotionServerSnapshot,
  );
}

function subscribeDocumentTheme(callback: () => void): () => void {
  if (typeof document === "undefined" || typeof MutationObserver === "undefined") {
    return () => {};
  }
  const obs = new MutationObserver(callback);
  obs.observe(document.documentElement, {
    attributes: true,
    attributeFilter: ["data-theme"],
  });
  return () => obs.disconnect();
}

function getDocumentThemeSnapshot(): string | null {
  if (typeof document === "undefined") return null;
  return document.documentElement.getAttribute("data-theme");
}

function getDocumentThemeServerSnapshot(): string | null {
  return null;
}

/**
 * Tracks Origin's active theme (`html[data-theme]`), mapping `"dark"` to
 * `"night"` and all light themes (`"gold" | "crimson" | "blue"`) to `"day"`.
 */
export function useInkStreamTheme(): InkStreamTheme {
  const { settings } = useAppSettings();
  const attr = useSyncExternalStore(
    subscribeDocumentTheme,
    getDocumentThemeSnapshot,
    getDocumentThemeServerSnapshot,
  );
  if (attr) return attr === "dark" ? "night" : "day";
  return settings.theme === "dark" ? "night" : "day";
}

/**
 * Keeps per-word ink fade active briefly after a stream ends so the final
 * incoming tokens complete their 0.26s settle cleanly without flashing,
 * then reverts to plain text nodes (0% idle DOM/animation overhead).
 */
export function useInkSettling(streaming: boolean): boolean {
  const [prevStreaming, setPrevStreaming] = useState(streaming);
  const [settling, setSettling] = useState(false);

  if (prevStreaming !== streaming) {
    setPrevStreaming(streaming);
    setSettling(prevStreaming && !streaming);
  }

  useEffect(() => {
    if (!settling) return;
    const id = window.setTimeout(() => setSettling(false), 320);
    return () => window.clearTimeout(id);
  }, [settling]);

  return streaming || settling;
}

/**
 * Subtle RTL hairline expanding from right to left right beneath the settled
 * 44px thinking row in the active mode's exact accent color.
 */
export const InkHandoffLine = memo(function InkHandoffLine({
  animate,
}: {
  animate: boolean;
}) {
  const reduced = usePrefersReducedMotion();
  const [shown, setShown] = useState(!animate || reduced);

  useEffect(() => {
    if (shown) return;
    const id = window.setTimeout(() => setShown(true), 40);
    return () => window.clearTimeout(id);
  }, [shown]);

  return (
    <div
      aria-hidden="true"
      className={cn(styles.handoffLine, shown && styles.handoffLineShow)}
    />
  );
});

/**
 * Slim 2px mode-colored streaming caret placed right at the active insertion
 * edge. When streaming ends, applies `.inkCaretDone` to retract smoothly and
 * unmounts itself after 300ms for 0% idle CPU rest.
 */
export const InkCaret = memo(function InkCaret({
  streaming,
}: {
  streaming: boolean;
}) {
  const reduced = usePrefersReducedMotion();
  const [prevStreaming, setPrevStreaming] = useState(streaming);
  const [retiring, setRetiring] = useState(false);

  if (prevStreaming !== streaming) {
    setPrevStreaming(streaming);
    setRetiring(prevStreaming && !streaming);
  }

  useEffect(() => {
    if (!retiring) return;
    const id = window.setTimeout(() => setRetiring(false), 300);
    return () => window.clearTimeout(id);
  }, [retiring]);

  if (reduced || (!streaming && !retiring)) {
    return null;
  }

  return (
    <span
      aria-hidden="true"
      className={cn(styles.inkCaret, !streaming && styles.inkCaretDone)}
    />
  );
});

/**
 * Splits a plain text run on whitespace boundaries and wraps each word token
 * in `<span className={styles.inkW}>` so newly streamed tokens fade in softly
 * (`opacity: 0 -> 1` over `0.26s`) while already-mounted tokens stay stable.
 */
export function wrapInkTokens(
  text: string,
  keyPrefix: string,
): React.ReactNode {
  if (!text) return null;
  const parts = text.split(/(\s+)/);
  return parts.map((part, idx) => {
    if (!part) return null;
    if (/^\s+$/.test(part)) {
      return (
        <React.Fragment key={`${keyPrefix}-s-${idx}`}>{part}</React.Fragment>
      );
    }
    return (
      <span key={`${keyPrefix}-w-${idx}`} className={styles.inkW}>
        {part}
      </span>
    );
  });
}

export { styles as inkStreamStyles };
