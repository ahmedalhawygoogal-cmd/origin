"use client";

import { useCallback, useSyncExternalStore } from "react";

export const MODE_ENTRANCES_PREF_KEY = "origin_mode_entrances_enabled";
const MODE_ENTRANCES_CHANGE_EVENT = "origin:mode-entrances-pref-changed";

export function getModeEntrancesEnabled(): boolean {
  if (typeof window === "undefined") return true;
  try {
    const raw = window.localStorage.getItem(MODE_ENTRANCES_PREF_KEY);
    if (raw === "false" || raw === "0") return false;
    return true;
  } catch {
    return true;
  }
}

export function setModeEntrancesEnabled(enabled: boolean): void {
  if (typeof window === "undefined") return;
  try {
    window.localStorage.setItem(
      MODE_ENTRANCES_PREF_KEY,
      enabled ? "true" : "false",
    );
  } catch {
    // Ignore storage write errors (private mode / blocked storage).
  }
  window.dispatchEvent(new Event(MODE_ENTRANCES_CHANGE_EVENT));
}

function subscribeModeEntrancesPref(onChange: () => void) {
  if (typeof window === "undefined") return () => {};
  const handleStorage = (event: StorageEvent) => {
    if (event.key === null || event.key === MODE_ENTRANCES_PREF_KEY) {
      onChange();
    }
  };
  window.addEventListener(MODE_ENTRANCES_CHANGE_EVENT, onChange);
  window.addEventListener("storage", handleStorage);
  return () => {
    window.removeEventListener(MODE_ENTRANCES_CHANGE_EVENT, onChange);
    window.removeEventListener("storage", handleStorage);
  };
}

export function useModeEntrancesEnabled(): [boolean, (enabled: boolean) => void] {
  const enabled = useSyncExternalStore(
    subscribeModeEntrancesPref,
    getModeEntrancesEnabled,
    () => true,
  );

  const update = useCallback((next: boolean) => {
    setModeEntrancesEnabled(next);
  }, []);

  return [enabled, update];
}
