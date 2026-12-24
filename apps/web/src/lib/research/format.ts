/**
 * Display helpers for research data. Exact (integer paise, decimal text as
 * published), signed where values can be negative, and never turning a
 * missing value into zero: callers render `null` with `MissingValue`.
 */
import { formatSignedPaise, type ResearchDateBasis, type ResearchDocumentType, type ResearchIpo, type ResearchStatus } from "@ipo-stat/contracts";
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

export const DOCUMENT_LABELS: Record<ResearchDocumentType, string> = {
  drhp: "Draft red herring prospectus",
  udrhp: "Updated draft red herring prospectus",
  drhp_addendum: "Draft addendum",
  draft_abridged_prospectus: "Draft abridged prospectus",
  rhp: "Red herring prospectus",
  rhp_addendum: "Red herring addendum",
  abridged_prospectus: "Abridged prospectus",
  prospectus: "Prospectus",
  prospectus_addendum: "Prospectus addendum",
  other: "Other filing",
};

/** Names of the stored facts, for the list of where each figure was read. */
export const FACT_LABELS: Record<string, string> = {
  "schedule.open_date": "Planned opening date",
  "schedule.close_date": "Planned closing date",
  "schedule.allotment_date": "Planned allotment date",
  "schedule.refund_date": "Planned refund date",
  "schedule.demat_credit_date": "Planned demat credit date",
  "schedule.listing_date": "Planned listing date",
  "event.opened_date": "Opened",
  "event.closed_date": "Closed",
  "event.allotted_date": "Allotted",
  "event.listed_date": "Listed",
  "price_band.low": "Price band, low",
  "price_band.high": "Price band, high",
  "issue.price": "Issue price",
  "issue.face_value": "Face value",
  "issue.min_investment": "Minimum investment",
  "issue.size_crore": "Issue size",
  "issue.sale_type": "Issue type",
  "lot.shares": "Minimum bid",
  "subscription.total_times": "Total subscription",
  "subscription.times": "Subscription",
  "listing.price": "Listing price",
  "market.close_price": "Closing price",
  "ref.exchanges": "Exchanges",
  "ref.nse_symbol": "NSE symbol",
  "ref.bse_scrip_code": "BSE scrip code",
  "ref.isin": "ISIN",
};

/** "planned" marks a date from the published timetable; a confirmed date needs no mark. */
export function basisNote(basis: ResearchDateBasis): string | null {
  return basis === "scheduled" ? "planned" : null;
}

/**
 * The stated minimum investment, or the arithmetic cost of the minimum bid at
 * the issue price (else the top of the band). Null when either part is unknown.
 */
export function minimumOutlay(ipo: ResearchIpo): { paise: number; calculated: boolean } | null {
  if (ipo.minInvestmentPaise !== null) return { paise: ipo.minInvestmentPaise, calculated: false };
  const price = ipo.issuePricePaise ?? ipo.priceBand?.maxPaise ?? null;
  return price === null || ipo.lotSize === null ? null : { paise: price * ipo.lotSize, calculated: true };
}

export function formatPercent(value: string): string {
  return value.startsWith("-") || value === "0" ? `${value}%` : `+${value}%`;
}

export function formatTimes(value: string): string {
  return `${value}×`;
}

export function formatCrore(value: string): string {
  // Group the whole part in the Indian style; the decimals stay as published.
  const [whole = "", decimals] = value.split(".");
  return `₹${BigInt(whole).toLocaleString("en-IN")}${decimals ? `.${decimals}` : ""} Cr`;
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
