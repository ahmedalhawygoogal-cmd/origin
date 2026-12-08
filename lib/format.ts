/**
 * All date/quota-day math for Origin runs in Africa/Cairo, so a "day" is the
 * same for every user and matches the Settings copy.
 */
export const QUOTA_TIMEZONE = "Africa/Cairo";

/** YYYY-MM-DD for the given instant, in Cairo. Used as the quota day key. */
export function cairoDayKey(date: Date = new Date()): string {
  return new Intl.DateTimeFormat("en-CA", {
    timeZone: QUOTA_TIMEZONE,
    year: "numeric",
    month: "2-digit",
    day: "2-digit",
  }).format(date);
}

/** The reset moment, named in the same words Settings uses. */
export function quotaResetLabel(): string {
  return "منتصف الليل بتوقيت القاهرة (Africa/Cairo)";
}

const arabicNumber = new Intl.NumberFormat("ar-EG-u-nu-latn");

export function formatNumber(value: number): string {
  return arabicNumber.format(value);
}

const dateFormatter = new Intl.DateTimeFormat("ar-EG-u-nu-latn", {
  timeZone: QUOTA_TIMEZONE,
  day: "numeric",
  month: "long",
  year: "numeric",
});

export function formatDate(iso: string): string {
  return dateFormatter.format(new Date(iso));
}

const relativeFormatter = new Intl.RelativeTimeFormat("ar", {
  numeric: "auto",
});

export function formatRelative(iso: string): string {
  const diffMs = Date.now() - new Date(iso).getTime();
  const minutes = Math.round(diffMs / 60000);
  if (Math.abs(minutes) < 1) return "الآن";
  if (Math.abs(minutes) < 60) return relativeFormatter.format(-minutes, "minute");
  const hours = Math.round(minutes / 60);
  if (Math.abs(hours) < 24) return relativeFormatter.format(-hours, "hour");
  const days = Math.round(hours / 24);
  return relativeFormatter.format(-days, "day");
}

/** Quota counters always show Latin digits, per the plan's readability call. */
export function formatCounter(used: number, limit: number): string {
  return `${used}/${limit}`;
}
