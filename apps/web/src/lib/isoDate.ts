/**
 * Strict ISO-8601 calendar-date and timestamp parsing for display.
 *
 * Every field is range-checked against the real calendar and clock. Nothing
 * is normalized: "2026-02-30" and "T24:00" are rejected, never rolled over
 * into another day the way `Date` silently does (Codex redesign review,
 * finding 3). The written fields are returned as-is, with no timezone
 * conversion, so a display can show exactly what was recorded.
 *
 * Self-contained on purpose: the same rules are the proposed fix for the
 * contracts' `parseInstant` (open item MT-01), which needs separate owner
 * authorization because it changes a shared contract.
 */

export interface CalendarDateParts {
  year: number;
  /** 1–12 */
  month: number;
  /** 1–31, valid for the month and year */
  day: number;
}

export interface TimestampParts extends CalendarDateParts {
  /** 0–23 */
  hour: number;
  /** 0–59 */
  minute: number;
  /** 0–59, or undefined when the timestamp omits seconds */
  second: number | undefined;
  /** "Z" or a "+HH:MM"/"-HH:MM" offset, exactly as written */
  zone: string;
}

const DATE_RE = /^(\d{4})-(\d{2})-(\d{2})$/;
const TIMESTAMP_RE = /^(\d{4})-(\d{2})-(\d{2})T(\d{2}):(\d{2})(?::(\d{2})(?:\.\d+)?)?(Z|[+-]\d{2}:\d{2})$/;

export function isLeapYear(year: number): boolean {
  return (year % 4 === 0 && year % 100 !== 0) || year % 400 === 0;
}

export function daysInMonth(year: number, month: number): number {
  if (month === 2) return isLeapYear(year) ? 29 : 28;
  return [4, 6, 9, 11].includes(month) ? 30 : 31;
}

function validDate(year: number, month: number, day: number): CalendarDateParts | undefined {
  if (month < 1 || month > 12) return undefined;
  if (day < 1 || day > daysInMonth(year, month)) return undefined;
  return { year, month, day };
}

/**
 * Real-world UTC offsets run from -12:00 to +14:00 with minutes 00–59.
 * "-00:00" is accepted as written (RFC 3339 "unknown local offset").
 */
function validZone(zone: string): boolean {
  if (zone === "Z") return true;
  const hours = Number(zone.slice(1, 3));
  const minutes = Number(zone.slice(4, 6));
  if (minutes > 59) return false;
  const limit = zone.startsWith("+") ? 14 : 12;
  return hours < limit || (hours === limit && minutes === 0);
}

/** Parses exactly "YYYY-MM-DD"; `undefined` if malformed or not a real date. */
export function parseCalendarDate(value: string): CalendarDateParts | undefined {
  const m = DATE_RE.exec(value);
  if (!m) return undefined;
  return validDate(Number(m[1]), Number(m[2]), Number(m[3]));
}

/**
 * Parses an ISO-8601 timestamp with an explicit zone ("Z" or ±HH:MM),
 * optional seconds and fraction. `undefined` if malformed, not a real date,
 * or any time or offset field is out of range. Hour 24 and leap second 60
 * are rejected: neither occurs in this product's data, and accepting them
 * would mean normalizing into the next minute or day.
 */
export function parseTimestamp(value: string): TimestampParts | undefined {
  const m = TIMESTAMP_RE.exec(value);
  if (!m) return undefined;
  const date = validDate(Number(m[1]), Number(m[2]), Number(m[3]));
  if (!date) return undefined;
  const hour = Number(m[4]);
  const minute = Number(m[5]);
  const second = m[6] === undefined ? undefined : Number(m[6]);
  const zone = m[7]!;
  if (hour > 23 || minute > 59 || (second !== undefined && second > 59)) return undefined;
  if (!validZone(zone)) return undefined;
  return { ...date, hour, minute, second, zone };
}
