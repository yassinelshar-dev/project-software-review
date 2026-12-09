/**
 * Display helpers. Prices always come from the backend (PAY-04: EGP); never
 * compute prices in the browser, only format them.
 */

const LOCALE = "en-GB";

/** 1234.5 -> "EGP 1,234.50" */
export function formatMoney(amount: number | null | undefined, currency = "EGP"): string {
  if (amount === null || amount === undefined || Number.isNaN(amount)) return "-";
  try {
    return new Intl.NumberFormat(LOCALE, {
      style: "currency",
      currency,
      currencyDisplay: "code",
    }).format(amount);
  } catch {
    return `${currency} ${amount.toFixed(2)}`;
  }
}

/** "2026-12-01T00:00:00Z" -> "1 Dec 2026". Dates without a time are shown as UTC days. */
export function formatDate(value: string | Date | null | undefined): string {
  if (!value) return "-";
  return new Intl.DateTimeFormat(LOCALE, {
    day: "numeric",
    month: "short",
    year: "numeric",
    timeZone: "UTC",
  }).format(new Date(value));
}

/**
 * Date and time in a given time zone. GEN-06: flight times are shown in the
 * airport's local time, so pass the airport's IANA zone (e.g. "Africa/Cairo").
 * Without a zone the viewer's own time zone is used.
 */
export function formatDateTime(value: string | Date | null | undefined, timeZone?: string): string {
  if (!value) return "-";
  return new Intl.DateTimeFormat(LOCALE, {
    day: "numeric",
    month: "short",
    year: "numeric",
    hour: "2-digit",
    minute: "2-digit",
    hour12: false,
    ...(timeZone ? { timeZone } : {}),
  }).format(new Date(value));
}

/** Time only, e.g. "14:05", in the given zone (GEN-06). */
export function formatTime(value: string | Date | null | undefined, timeZone?: string): string {
  if (!value) return "-";
  return new Intl.DateTimeFormat(LOCALE, {
    hour: "2-digit",
    minute: "2-digit",
    hour12: false,
    ...(timeZone ? { timeZone } : {}),
  }).format(new Date(value));
}

/** 135 -> "2h 15m" */
export function formatDuration(minutes: number | null | undefined): string {
  if (minutes === null || minutes === undefined) return "-";
  const h = Math.floor(minutes / 60);
  const m = Math.round(minutes % 60);
  return h ? `${h}h ${m}m` : `${m}m`;
}

/** "hotel_moderator" -> "Hotel moderator" */
export function humanize(value: string | null | undefined): string {
  if (!value) return "-";
  const s = value.replace(/[_-]+/g, " ").trim();
  return s.charAt(0).toUpperCase() + s.slice(1);
}
