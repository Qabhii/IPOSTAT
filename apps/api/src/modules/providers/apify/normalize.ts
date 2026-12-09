/**
 * Normalizes rows of the Apify actor data_daemon/india-ipo-tracker ("gmp"
 * report) into provider-neutral collected records (A08).
 *
 * Rules:
 *   - a row failing validation is quarantined with issue codes (never the
 *     row's text) and never partially stored;
 *   - GMP: the actor prints "₹--" when no premium is published and then also
 *     reports gmp = 0. That is "unavailable", not a zero premium. A genuine
 *     zero is reported with a real gmpText and is stored as zero;
 *   - money is exact integer paise; more than two decimals is rejected;
 *   - a field the actor did not include is not stored; null is "unavailable"
 *     only for GMP, elsewhere it is simply not stored.
 */
import { toDecimalText, toPaise } from "../../research/decimal.ts";
import type { CollectedIpo, CollectedObservation, QuarantinedRecord } from "../../ingest/types.ts";
import { istDate } from "../../ingest/time.ts";

const STATUS: Record<string, string> = { U: "upcoming", O: "open", C: "closed", L: "listed" };
const STATUS_LABEL: Record<string, string> = { upcoming: "upcoming", open: "open", closed: "closed", listed: "listed" };
const DATE = /^(\d{4})-(\d{2})-(\d{2})$/;

class Issue extends Error {}

function dateOrNull(raw: unknown, field: string): string | null {
  if (raw === null || raw === undefined || raw === "") return null;
  if (typeof raw !== "string") throw new Issue(`${field}:not_date`);
  const m = DATE.exec(raw);
  if (!m) throw new Issue(`${field}:not_date`);
  const d = new Date(`${raw}T00:00:00Z`);
  if (Number.isNaN(d.getTime()) || d.toISOString().slice(0, 10) !== raw) throw new Issue(`${field}:not_date`);
  return raw;
}

function paise(raw: unknown, field: string): number | null {
  const r = toPaise(raw);
  if (!r.ok) throw new Issue(`${field}:not_exact_rupees`);
  return r.value;
}

function decimal(raw: unknown, field: string): string | null {
  const r = toDecimalText(raw);
  if (!r.ok) throw new Issue(`${field}:not_decimal`);
  return r.value;
}

function boardOf(raw: unknown): "mainboard" | "sme" {
  const v = typeof raw === "string" ? raw.toLowerCase() : "";
  if (v.includes("sme")) return "sme";
  if (v.includes("main")) return "mainboard";
  throw new Issue("category:unknown");
}

function statusOf(row: Record<string, unknown>): string | null {
  if (typeof row.status === "string" && STATUS[row.status.toUpperCase()]) return STATUS[row.status.toUpperCase()]!;
  if (typeof row.statusLabel === "string" && STATUS_LABEL[row.statusLabel.toLowerCase()]) return STATUS_LABEL[row.statusLabel.toLowerCase()]!;
  return null;
}

const MONTHS = ["jan", "feb", "mar", "apr", "may", "jun", "jul", "aug", "sep", "oct", "nov", "dec"];

/**
 * The actor reports `updatedOn` as "8-Dec 16:10" (IST wall clock, no year) in
 * the response structure observed on 2026-12-08; an ISO timestamp is also
 * accepted. The year is taken from the collection day, going back one year if
 * that would put the time in the future. Anything else is "not published".
 */
export function parseUpdatedOn(raw: unknown, collectedAt: Date): string | null {
  if (typeof raw !== "string") return null;
  if (/^\d{4}-\d{2}-\d{2}T/.test(raw)) {
    const t = Date.parse(raw);
    return Number.isNaN(t) ? null : new Date(t).toISOString();
  }
  const m = /^(\d{1,2})-([A-Za-z]{3}) (\d{2}):(\d{2})$/.exec(raw.trim());
  if (!m) return null;
  const month = MONTHS.indexOf(m[2]!.toLowerCase());
  if (month < 0) return null;
  const istNow = new Date(collectedAt.getTime() + 330 * 60_000);
  const build = (year: number) => Date.UTC(year, month, Number(m[1]), Number(m[3]), Number(m[4])) - 330 * 60_000;
  let t = build(istNow.getUTCFullYear());
  if (t > collectedAt.getTime() + 86_400_000) t = build(istNow.getUTCFullYear() - 1);
  const d = new Date(t);
  // Reject impossible calendar dates (e.g. 31-Feb rolls over).
  if (Number.isNaN(t) || (d.getTime() + 330 * 60_000 > 0 && new Date(t + 330 * 60_000).getUTCDate() !== Number(m[1]))) return null;
  return d.toISOString();
}

export function normalizeRow(row: unknown, collectedAt: Date): CollectedIpo {
  if (typeof row !== "object" || row === null || Array.isArray(row)) throw new Issue("row:not_object");
  const r = row as Record<string, unknown>;
  const slug = r.slug;
  if (typeof slug !== "string" || !/^[a-z0-9][a-z0-9-]{1,118}$/.test(slug)) throw new Issue("slug:invalid");
  const name = r.ipoName;
  if (typeof name !== "string" || name.trim() === "" || name.length > 200) throw new Issue("ipoName:invalid");
  const board = boardOf(r.category);
  const today = istDate(collectedAt);
  const observedAt = parseUpdatedOn(r.updatedOn, collectedAt);

  const obs: CollectedObservation[] = [];
  const add = (o: Omit<CollectedObservation, "state">) => obs.push({ state: "available", ...o });

  const status = statusOf(r);
  if (status) add({ fieldId: "lifecycle.status", text: status });
  for (const [key, fieldId] of [
    ["openDate", "schedule.open_date"],
    ["closeDate", "schedule.close_date"],
    ["allotmentDate", "schedule.allotment_date"],
    ["listingDate", "schedule.listing_date"],
  ] as const) {
    const d = dateOrNull(r[key], key);
    if (d) add({ fieldId, date: d });
  }

  const issue = paise(r.issuePrice, "issuePrice");
  if (issue !== null) add({ fieldId: "issue.price", int: issue });
  if (r.lotSize !== null && r.lotSize !== undefined) {
    if (typeof r.lotSize !== "number" || !Number.isInteger(r.lotSize) || r.lotSize <= 0) throw new Issue("lotSize:invalid");
    add({ fieldId: "lot.shares", int: r.lotSize });
    if (issue !== null) add({ fieldId: "issue.min_investment", int: issue * r.lotSize });
  }
  const size = decimal(r.issueSizeCr, "issueSizeCr");
  if (size !== null) add({ fieldId: "issue.size_crore", num: size });
  if (typeof r.exchange === "string" && r.exchange.trim() !== "") add({ fieldId: "ref.exchanges", text: r.exchange.trim().slice(0, 100) });
  const sub = decimal(r.subscriptionX, "subscriptionX");
  if (sub !== null) add({ fieldId: "subscription.total_times", num: sub, observedAt });
  const listingPrice = paise(r.listingPrice, "listingPrice");
  if (listingPrice !== null) add({ fieldId: "listing.price", int: listingPrice });
  const listingGain = decimal(r.listingGainPercent, "listingGainPercent");
  if (listingGain !== null) add({ fieldId: "listing.gain_percent", num: listingGain });

  // GMP: "₹--" means the actor had no premium to report (its gmp = 0 is a placeholder).
  const gmpText = typeof r.gmpText === "string" ? r.gmpText.trim() : null;
  const placeholder = gmpText !== null && /^₹?\s*-{1,3}$/.test(gmpText.replace(/\s+/g, ""));
  if (placeholder) {
    obs.push({ fieldId: "gmp.value", seriesKey: today, state: "unavailable", observedAt });
    obs.push({ fieldId: "gmp.percent", seriesKey: today, state: "unavailable", observedAt });
  } else if (r.gmp !== null && r.gmp !== undefined) {
    const value = paise(r.gmp, "gmp");
    if (value !== null) add({ fieldId: "gmp.value", seriesKey: today, int: value, observedAt });
    const pct = decimal(r.gmpPercent, "gmpPercent");
    if (pct !== null) add({ fieldId: "gmp.percent", seriesKey: today, num: pct, observedAt });
  }
  return { providerRef: slug, name: name.trim(), board, observations: obs };
}

export function normalizeRows(rows: unknown[], collectedAt: Date): { records: CollectedIpo[]; quarantined: QuarantinedRecord[] } {
  const records: CollectedIpo[] = [];
  const quarantined: QuarantinedRecord[] = [];
  const seen = new Set<string>();
  for (const row of rows) {
    try {
      const rec = normalizeRow(row, collectedAt);
      if (seen.has(rec.providerRef)) {
        quarantined.push({ providerRef: rec.providerRef, issues: ["slug:duplicate_in_batch"] });
        continue;
      }
      seen.add(rec.providerRef);
      records.push(rec);
    } catch (err) {
      if (!(err instanceof Issue)) throw err;
      const ref = typeof row === "object" && row !== null && typeof (row as { slug?: unknown }).slug === "string" ? (row as { slug: string }).slug.slice(0, 120) : null;
      quarantined.push({ providerRef: ref, issues: [err.message] });
    }
  }
  return { records, quarantined };
}
