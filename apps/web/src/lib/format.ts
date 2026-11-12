import { formatPaiseAsInr, type Paise, type PriceBandRevision } from "@ipo-stat/contracts";
import { parseCalendarDate, parseTimestamp } from "./isoDate";

const MONTHS = ["Jan", "Feb", "Mar", "Apr", "May", "Jun", "Jul", "Aug", "Sep", "Oct", "Nov", "Dec"];

/**
 * Shown in place of a date or timestamp that fails strict validation. An
 * impossible value is never displayed as if it were real (e.g. the raw
 * "2026-02-30") and never normalized into a different, real date.
 */
export const INVALID_DATE_LABEL = "Invalid date";

const pad2 = (n: number) => String(n).padStart(2, "0");

/**
 * Formats a "YYYY-MM-DD" date, or the date part of a valid ISO-8601
 * timestamp, as "10 Nov 2026", using the date exactly as written. It never
 * goes through `Date`, so the output can't shift with the server's or
 * browser's timezone. Anything that isn't a real calendar date (or a fully
 * valid timestamp) returns INVALID_DATE_LABEL.
 */
export function formatCalendarDate(value: string, { withYear = true } = {}): string {
  const parts = parseCalendarDate(value) ?? parseTimestamp(value);
  if (!parts) return INVALID_DATE_LABEL;
  const monthName = MONTHS[parts.month - 1]!;
  return withYear ? `${parts.day} ${monthName} ${parts.year}` : `${parts.day} ${monthName}`;
}

/**
 * Formats an ISO-8601 timestamp as "5 Nov 2026, 12:00 IST" (or the written
 * UTC offset when it isn't +05:30), reading the date and time exactly as
 * written — no Date parsing, so nothing shifts with the viewer's timezone.
 * Anything that fails strict validation (impossible date, out-of-range time
 * or offset, missing zone) returns INVALID_DATE_LABEL.
 */
export function formatTimestamp(value: string): string {
  const parts = parseTimestamp(value);
  if (!parts) return INVALID_DATE_LABEL;
  const zoneLabel = parts.zone === "+05:30" ? "IST" : parts.zone === "Z" ? "UTC" : `UTC${parts.zone}`;
  return `${formatCalendarDate(value)}, ${pad2(parts.hour)}:${pad2(parts.minute)} ${zoneLabel}`;
}

export function formatPriceBand(band: PriceBandRevision | undefined): string {
  if (!band) return "Not yet announced";
  return `${formatPaiseAsInr(band.priceLow)} – ${formatPaiseAsInr(band.priceHigh)}`;
}

/**
 * Like formatPaiseAsInr but drops ".00" for whole-rupee amounts, for tight
 * summary tables. Still exact: any non-zero paise are always shown, so
 * nothing is rounded.
 */
export function formatInrCompact(value: Paise): string {
  const full = formatPaiseAsInr(value);
  return full.endsWith(".00") ? full.slice(0, -3) : full;
}

export function formatPriceBandCompact(band: PriceBandRevision | undefined): string {
  if (!band) return "Not yet announced";
  return `${formatInrCompact(band.priceLow)} – ${formatInrCompact(band.priceHigh)}`;
}

/**
 * Subscription multiple with a consistent one-decimal look for whole
 * numbers ("1.0×" beside "1.1×") without rounding any value that has more
 * precision.
 */
export function formatMultiple(value: number): string {
  return Number.isInteger(value) ? `${value}.0×` : `${value}×`;
}

const STATUS_LABEL = { draft: "Upcoming", open: "Open", closed: "Closed", listed: "Listed" } as const;

export function formatStatus(status: keyof typeof STATUS_LABEL): string {
  return STATUS_LABEL[status];
}
