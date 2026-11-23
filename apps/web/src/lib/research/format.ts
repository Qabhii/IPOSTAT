/**
 * Display helpers for research data. Exact (integer paise, decimal text as
 * published), signed where values can be negative, and never turning a
 * missing value into zero: callers render `null` with `MissingValue`.
 */
import { formatSignedPaise, type ResearchGmp, type ResearchIpo, type ResearchStatus } from "@ipo-stat/contracts";
import { formatCalendarDate } from "@/lib/format";

export const STATUS_LABELS: Record<ResearchStatus, string> = {
  upcoming: "Upcoming",
  open: "Open",
  closed: "Closed",
  listed: "Listed",
};

export function formatRupees(paise: number): string {
  return formatSignedPaise(paise);
}

export function formatPriceBand(band: ResearchIpo["priceBand"]): string | null {
  if (!band) return null;
  return band.minPaise === band.maxPaise
    ? formatSignedPaise(band.maxPaise)
    : `${formatSignedPaise(band.minPaise)} – ${formatSignedPaise(band.maxPaise)}`;
}

export function formatGmpAmount(gmp: ResearchGmp): string {
  const amount = formatSignedPaise(gmp.premiumPaise);
  return gmp.premiumPaise > 0 ? `+${amount}` : amount;
}

export function formatPercent(value: string): string {
  return value.startsWith("-") || value === "0" ? `${value}%` : `+${value}%`;
}

export function formatTimes(value: string): string {
  return `${value}×`;
}

export function formatCrore(value: string): string {
  return `₹${value} Cr`;
}

export function formatDate(value: string | null): string | null {
  return value === null ? null : formatCalendarDate(value);
}

const MONTHS = ["Jan", "Feb", "Mar", "Apr", "May", "Jun", "Jul", "Aug", "Sep", "Oct", "Nov", "Dec"];
const IST_OFFSET_MS = 330 * 60_000;

/**
 * An ISO-8601 instant shown in IST ("23 Nov 2026, 14:05 IST"), computed with
 * UTC arithmetic so the result never depends on the server's timezone.
 */
export function formatInstantIst(iso: string): string | null {
  const ms = Date.parse(iso);
  if (Number.isNaN(ms)) return null;
  const d = new Date(ms + IST_OFFSET_MS);
  const hh = String(d.getUTCHours()).padStart(2, "0");
  const mm = String(d.getUTCMinutes()).padStart(2, "0");
  return `${d.getUTCDate()} ${MONTHS[d.getUTCMonth()]} ${d.getUTCFullYear()}, ${hh}:${mm} IST`;
}
