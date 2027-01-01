import { formatDistanceToNowStrict } from "date-fns";

export function money(cents: number, currency = "USD", opts: { compact?: boolean } = {}) {
  return new Intl.NumberFormat("en-US", {
    style: "currency", currency,
    ...(opts.compact && Math.abs(cents) >= 1_000_000 ? { notation: "compact", maximumFractionDigits: 1 } : {}),
    ...(opts.compact && Math.abs(cents) < 1_000_000 ? { maximumFractionDigits: 0 } : {}),
  }).format(cents / 100);
}

/** Calendar dates are stored as UTC midnight, so they are always shown in UTC. */
export function date(d: Date | string | null | undefined, style: "short" | "long" = "short") {
  if (!d) return "—";
  return new Intl.DateTimeFormat("en-US", {
    timeZone: "UTC", month: style === "long" ? "long" : "short", day: "numeric", year: "numeric",
  }).format(new Date(d));
}

export function dateTime(d: Date | string, timeZone = "UTC") {
  return new Intl.DateTimeFormat("en-US", { timeZone, dateStyle: "medium", timeStyle: "short" }).format(new Date(d));
}

export const ago = (d: Date | string) => formatDistanceToNowStrict(new Date(d), { addSuffix: true });
export const inputDate = (d: Date | string | null | undefined) => (d ? new Date(d).toISOString().slice(0, 10) : "");

export function todayUtc() {
  const n = new Date();
  return new Date(Date.UTC(n.getUTCFullYear(), n.getUTCMonth(), n.getUTCDate()));
}
export const addDays = (d: Date, n: number) => new Date(d.getTime() + n * 86_400_000);
export const isPastDue = (d: Date | string | null | undefined) => !!d && new Date(d) < todayUtc();

export function bytes(n: number) {
  if (n < 1024) return `${n} B`;
  if (n < 1024 ** 2) return `${Math.round(n / 1024)} KB`;
  if (n < 1024 ** 3) return `${(n / 1024 ** 2).toFixed(1)} MB`;
  return `${(n / 1024 ** 3).toFixed(1)} GB`;
}

export function hours(minutes: number) {
  const h = minutes / 60;
  return `${Number.isInteger(h) ? h : h.toFixed(1)}h`;
}
export const percent = (part: number, whole: number) => (whole > 0 ? Math.round((part / whole) * 100) : 0);
