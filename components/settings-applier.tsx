"use client";

import { useEffect } from "react";
import { applySettings, readSettings } from "@/lib/settings";

export function SettingsApplier() {
  useEffect(() => {
    applySettings(readSettings());
  }, []);
  return null;
}
