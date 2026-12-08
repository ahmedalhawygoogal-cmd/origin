import { ar, type Dictionary, type MessageKey } from "./messages.ar";

export type { Dictionary, MessageKey };

export const locales = ["ar"] as const;
export type Locale = (typeof locales)[number];
export const defaultLocale: Locale = "ar";

/**
 * Registering a locale here is all it takes: the `Record<Locale, Dictionary>`
 * type forces the new file to define every key the Arabic one defines.
 */
export const dictionaries: Record<Locale, Dictionary> = {
  ar,
};

export function isLocale(value: string): value is Locale {
  return (locales as readonly string[]).includes(value);
}

export function dirFor(locale: Locale): "rtl" | "ltr" {
  return locale === "ar" ? "rtl" : "ltr";
}

export function translate(
  locale: Locale,
  key: MessageKey,
  vars?: Record<string, string | number>,
): string {
  let message: string = dictionaries[locale][key] ?? ar[key];
  if (vars) {
    for (const [name, value] of Object.entries(vars)) {
      message = message.replaceAll(`{${name}}`, String(value));
    }
  }
  return message;
}

/** The app-wide translator. Swapping locales later means threading `locale` here. */
export function t(
  key: MessageKey,
  vars?: Record<string, string | number>,
): string {
  return translate(defaultLocale, key, vars);
}

export function getT(locale: Locale) {
  return (key: MessageKey, vars?: Record<string, string | number>) =>
    translate(locale, key, vars);
}
