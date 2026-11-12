import { formatPaiseAsInr, type Paise, type PriceBandRevision } from "@ipo-stat/contracts";

const MONTHS = ["Jan", "Feb", "Mar", "Apr", "May", "Jun", "Jul", "Aug", "Sep", "Oct", "Nov", "Dec"];

/**
 * Formats the calendar date at the start of a "YYYY-MM-DD" or ISO-8601
 * string as "10 Nov 2026", using the date exactly as written. It never goes
 * through `Date`, so the output can't shift with the server's or browser's
 * timezone. Returns the input unchanged if it doesn't start with a
 * well-formed date, rather than inventing one.
 */
export function formatCalendarDate(value: string, { withYear = true } = {}): string {
  const match = /^(\d{4})-(\d{2})-(\d{2})/.exec(value);
  if (!match) return value;
  const [, year, month, day] = match;
  const monthName = MONTHS[Number(month) - 1];
  if (!monthName) return value;
  return withYear ? `${Number(day)} ${monthName} ${year}` : `${Number(day)} ${monthName}`;
}

/**
 * Formats an ISO-8601 timestamp as "5 Nov 2026, 12:00 IST" (or the written
 * UTC offset when it isn't +05:30), reading the date and time exactly as
 * written — no Date parsing, so nothing shifts with the viewer's timezone.
 * Returns the input unchanged if it isn't a well-formed timestamp.
 */
export function formatTimestamp(value: string): string {
  const match = /^(\d{4}-\d{2}-\d{2})T(\d{2}):(\d{2})(?::\d{2}(?:\.\d+)?)?(Z|[+-]\d{2}:\d{2})$/.exec(value);
  if (!match) return value;
  const [, date, hh, mm, zone] = match;
  const formattedDate = formatCalendarDate(date!);
  if (formattedDate === date) return value;
  const zoneLabel = zone === "+05:30" ? "IST" : zone === "Z" ? "UTC" : `UTC${zone}`;
  return `${formattedDate}, ${hh}:${mm} ${zoneLabel}`;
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
