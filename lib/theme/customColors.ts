/**
 * Pure color utilities for Origin 2.0 custom themes.
 *
 * The writer picks two colors: the page background and the button/accent color.
 * Everything else (surfaces, ink, muted text, lines) is derived here with real
 * WCAG contrast checks, so text stays readable on dark and light backgrounds
 * without asking the writer to tune ten tokens by hand.
 */

export const DEFAULT_CUSTOM_BG = "#141210";
export const DEFAULT_CUSTOM_ACCENT = "#C9A063";

const DARK_INK = "#f7f1e6";
const LIGHT_INK = "#1c1917";
const DARK_ON_ACCENT = "#171410";
const LIGHT_ON_ACCENT = "#fffdf9";

const HEX_RE = /^#?([0-9a-fA-F]{3}|[0-9a-fA-F]{6})$/;

export const CUSTOM_CSS_VAR_KEYS = [
  "--paper",
  "--paper-2",
  "--bg",
  "--surface",
  "--surface-2",
  "--surface-3",
  "--ink",
  "--ink-soft",
  "--line",
  "--line-strong",
  "--fg",
  "--muted",
  "--accent",
  "--accent-2",
  "--accent-fg",
  "--gold",
  "--gold-bright",
] as const;

export type CustomCssVarKey = (typeof CUSTOM_CSS_VAR_KEYS)[number];

/** Accepts #rgb and #rrggbb (with or without #). Returns lowercase #rrggbb. */
export function normalizeHex(value: unknown, fallback = ""): string {
  if (typeof value !== "string") return fallback;
  const match = HEX_RE.exec(value.trim());
  if (!match) return fallback;
  let digits = match[1].toLowerCase();
  if (digits.length === 3) {
    digits = digits
      .split("")
      .map((char) => `${char}${char}`)
      .join("");
  }
  return `#${digits}`;
}

export function isValidHex(value: string): boolean {
  return normalizeHex(value, "") !== "";
}

function parseHex(hex: string): [number, number, number] {
  const value = normalizeHex(hex, "#000000");
  return [
    parseInt(value.slice(1, 3), 16),
    parseInt(value.slice(3, 5), 16),
    parseInt(value.slice(5, 7), 16),
  ];
}

function toHex(rgb: [number, number, number]): string {
  return `#${rgb
    .map((channel) =>
      Math.max(0, Math.min(255, Math.round(channel)))
        .toString(16)
        .padStart(2, "0"),
    )
    .join("")}`;
}

/** Mixes color `a` toward color `b`; `weight` is the share of `b` (0..1). */
export function mixHex(a: string, b: string, weight: number): string {
  const t = Math.max(0, Math.min(1, weight));
  const [ar, ag, ab] = parseHex(a);
  const [br, bg, bb] = parseHex(b);
  return toHex([
    ar + (br - ar) * t,
    ag + (bg - ag) * t,
    ab + (bb - ab) * t,
  ]);
}

function channelLuminance(channel: number): number {
  const value = channel / 255;
  return value <= 0.03928
    ? value / 12.92
    : Math.pow((value + 0.055) / 1.055, 2.4);
}

/** WCAG relative luminance for a #rrggbb color. */
export function relativeLuminance(hex: string): number {
  const [r, g, b] = parseHex(hex);
  return (
    0.2126 * channelLuminance(r) +
    0.7152 * channelLuminance(g) +
    0.0722 * channelLuminance(b)
  );
}

/** WCAG contrast ratio between two colors (1..21). */
export function contrastRatio(a: string, b: string): number {
  const first = relativeLuminance(a);
  const second = relativeLuminance(b);
  return (Math.max(first, second) + 0.05) / (Math.min(first, second) + 0.05);
}

function pickHigherContrast(candidates: string[], background: string): string {
  let best = candidates[0];
  let bestRatio = -1;
  for (const candidate of candidates) {
    const ratio = contrastRatio(candidate, background);
    if (ratio > bestRatio) {
      best = candidate;
      bestRatio = ratio;
    }
  }
  return best;
}

function readableMuted(ink: string, bg: string, surface: string): string {
  const inkSoft = mixHex(ink, bg, 0.24);
  for (const weight of [0.4, 0.34, 0.28, 0.22, 0.16, 0.1]) {
    const candidate = mixHex(ink, bg, weight);
    if (
      contrastRatio(candidate, bg) >= 4.5 &&
      contrastRatio(candidate, surface) >= 4.5
    ) {
      return candidate;
    }
  }
  return inkSoft;
}

export interface DerivedCustomColors {
  bg: string;
  accent: string;
  isDark: boolean;
  ink: string;
  inkSoft: string;
  muted: string;
  accentFg: string;
  surface: string;
  vars: Record<CustomCssVarKey, string>;
}

export function deriveCustomColors(
  bgInput: unknown,
  accentInput: unknown,
): DerivedCustomColors {
  const bg = normalizeHex(bgInput, DEFAULT_CUSTOM_BG);
  const accent = normalizeHex(accentInput, DEFAULT_CUSTOM_ACCENT);

  // Candidate ink with the higher real contrast tells us if the bg is dark.
  const ink = pickHigherContrast([DARK_INK, LIGHT_INK], bg);
  const isDark = ink === DARK_INK;

  const surface = isDark
    ? mixHex(bg, "#ffffff", 0.055)
    : mixHex(bg, "#ffffff", 0.55);
  const paper2 = isDark ? mixHex(bg, ink, 0.08) : mixHex(bg, ink, 0.045);
  const surface2 = mixHex(surface, ink, 0.035);
  const surface3 = mixHex(surface, ink, 0.1);
  const line = mixHex(bg, ink, isDark ? 0.16 : 0.12);
  const inkSoft = mixHex(ink, bg, 0.24);
  const muted = readableMuted(ink, bg, surface);
  const accentFg = pickHigherContrast(
    [DARK_ON_ACCENT, LIGHT_ON_ACCENT],
    accent,
  );

  const vars: Record<CustomCssVarKey, string> = {
    "--paper": bg,
    "--paper-2": paper2,
    "--bg": bg,
    "--surface": surface,
    "--surface-2": surface2,
    "--surface-3": surface3,
    "--ink": ink,
    "--ink-soft": inkSoft,
    "--line": line,
    "--line-strong": ink,
    "--fg": ink,
    "--muted": muted,
    "--accent": accent,
    "--accent-2": accent,
    "--accent-fg": accentFg,
    "--gold": accent,
    "--gold-bright": accentFg,
  };

  return { bg, accent, isDark, ink, inkSoft, muted, accentFg, surface, vars };
}

/** The `data-theme` base tone that keeps legacy dark/light rules working. */
export function themeTone(
  theme: "gold" | "crimson" | "blue" | "dark" | "obsidian" | "custom",
  derived: DerivedCustomColors,
): "gold" | "crimson" | "blue" | "dark" {
  if (theme === "obsidian") return "dark";
  if (theme === "custom") return derived.isDark ? "dark" : "gold";
  return theme;
}
