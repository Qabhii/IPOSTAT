/**
 * Controlled manual import of facts from official documents.
 *
 * Exchanges do not authorize automated collection, so the terms of an issue
 * are read from its published offer document and entered in an import file.
 * Every value cites the document it was read from and where in it. The file
 * goes through the same worker as any source: one transaction, change
 * detection, append-only history. Importing the same file again is a no-op.
 *
 * An issue that breaks a rule is quarantined whole; it is never partly stored
 * or corrected here. `null` means the document was checked and has no value.
 */
import { readFile } from "node:fs/promises";
import { z } from "zod";
import { toDecimalText, toPaise } from "./decimal.ts";
import { istDate } from "./time.ts";
import { CollectionFailed, type CollectedBatch, type CollectedIpo, type CollectedObservation, type CollectionProvider, type QuarantinedRecord } from "./types.ts";

export const OFFICIAL_SOURCE_ID = "src_official_documents";

/** Hosts whose documents may be cited. Issuer sites must be named in the file's `issuerHosts`. */
const OFFICIAL_HOSTS = ["sebi.gov.in", "nseindia.com", "bseindia.com", "bsesme.com"];

type Kind = "paise" | "count" | "number" | "date" | "text";
const FIELDS: Record<string, Kind> = {
  "schedule.open_date": "date",
  "schedule.close_date": "date",
  "schedule.allotment_date": "date",
  "schedule.refund_date": "date",
  "schedule.demat_credit_date": "date",
  "schedule.listing_date": "date",
  "event.opened_date": "date",
  "event.closed_date": "date",
  "event.allotted_date": "date",
  "event.listed_date": "date",
  "price_band.low": "paise",
  "price_band.high": "paise",
  "issue.price": "paise",
  "issue.face_value": "paise",
  "issue.min_investment": "paise",
  "issue.size_crore": "number",
  "issue.sale_type": "text",
  "lot.shares": "count",
  "subscription.total_times": "number",
  "subscription.times": "number",
  "listing.price": "paise",
  "market.close_price": "paise",
  "ref.exchanges": "text",
  "ref.nse_symbol": "text",
  "ref.bse_scrip_code": "text",
  "ref.isin": "text",
};
/** field, field:CATEGORY (subscription) or field@YYYY-MM-DD (closing price). */
const FACT_KEY = /^([a-z_]+\.[a-z_]+)(?::([A-Z_]{2,30}))?(?:@(\d{4}-\d{2}-\d{2}))?$/;

const isoDate = z.string().regex(/^\d{4}-\d{2}-\d{2}$/);
/** [value, document key, location in the document] */
const fact = z.tuple([z.string().min(1).max(300).nullable(), z.string(), z.string().min(1).max(200)]);

const fileSchema = z
  .object({
    schema: z.literal("ipostat.official-import/1"),
    transcribedBy: z.string().min(1).max(100),
    transcribedOn: isoDate,
    issuerHosts: z.array(z.string().regex(/^[a-z0-9.-]{4,100}$/)).max(200).default([]),
    aliases: z.array(z.object({ name: z.string().min(1).max(200), company: z.string().min(1).max(200) }).strict()).max(200).default([]),
    issues: z
      .array(
        z
          .object({
            ref: z.string().regex(/^[a-z0-9-]{3,120}$/),
            company: z.string().min(1).max(200),
            board: z.enum(["mainboard", "sme"]),
            documents: z.record(z.string(), z.string().max(1_000)),
            facts: z.record(z.string(), fact),
          })
          .strict(),
      )
      .min(1)
      .max(1_000),
  })
  .strict();

export type OfficialImportFile = z.infer<typeof fileSchema>;
type Issue = OfficialImportFile["issues"][number];

function isAllowedUrl(raw: string, issuerHosts: readonly string[]): boolean {
  let url: URL;
  try {
    url = new URL(raw);
  } catch {
    return false;
  }
  if (url.protocol !== "https:" || url.username !== "" || url.port !== "" || /\s/.test(raw)) return false;
  return [...OFFICIAL_HOSTS, ...issuerHosts].some((h) => url.hostname === h || url.hostname.endsWith(`.${h}`));
}

function isRealDate(text: string): boolean {
  const d = new Date(`${text}T00:00:00Z`);
  return !Number.isNaN(d.getTime()) && d.toISOString().slice(0, 10) === text;
}

function convert(kind: Kind, raw: string): Partial<CollectedObservation> | null {
  if (kind === "paise") {
    const r = toPaise(raw);
    return r.ok && r.value !== null && r.value > 0 ? { int: r.value } : null;
  }
  if (kind === "count") return /^[1-9]\d{0,8}$/.test(raw) ? { int: Number(raw) } : null;
  if (kind === "number") {
    const r = toDecimalText(raw);
    return r.ok && r.value !== null && !r.value.startsWith("-") ? { num: r.value } : null;
  }
  if (kind === "date") return isRealDate(raw) ? { date: raw } : null;
  return { text: raw };
}

/** Rules across the facts of one issue. Returns issue codes; empty means consistent. */
function crossChecks(obs: CollectedObservation[], transcribedOn: string): string[] {
  const issues: string[] = [];
  const get = (f: string) => obs.find((o) => o.fieldId === f && o.state === "available");
  const date = (f: string) => get(f)?.date;
  const int = (f: string) => get(f)?.int;
  const open = date("event.opened_date") ?? date("schedule.open_date");
  const close = date("event.closed_date") ?? date("schedule.close_date");
  if (open && close && open > close) issues.push("close_before_open");
  for (const f of ["schedule.allotment_date", "event.allotted_date", "schedule.listing_date", "event.listed_date"]) {
    const d = date(f);
    if (d && close && d < close) issues.push(`${f.replace(/[._]/g, "-")}_before_close`);
  }
  for (const o of obs) if (o.fieldId.startsWith("event.") && o.date && o.date > transcribedOn) issues.push("event_in_future");
  const low = int("price_band.low");
  const high = int("price_band.high");
  const price = int("issue.price");
  if ((low === undefined) !== (high === undefined)) issues.push("incomplete_price_band");
  if (low !== undefined && high !== undefined && low > high) issues.push("price_band_reversed");
  if (price !== undefined && low !== undefined && high !== undefined && (price < low || price > high)) issues.push("price_outside_band");
  return issues;
}

export function toRecord(issue: Issue, file: Pick<OfficialImportFile, "issuerHosts" | "transcribedOn">): CollectedIpo | QuarantinedRecord {
  const issues: string[] = [];
  const observations: CollectedObservation[] = [];
  for (const [key, [raw, docKey, locator]] of Object.entries(issue.facts)) {
    const m = FACT_KEY.exec(key);
    const kind = m ? FIELDS[m[1]!] : undefined;
    if (!m || !kind) {
      issues.push("unknown_field");
      continue;
    }
    const [, fieldId, dimensionKey, seriesKey] = m;
    if ((fieldId === "subscription.times") !== (dimensionKey !== undefined)) issues.push("category_mismatch");
    if ((fieldId === "market.close_price") !== (seriesKey !== undefined)) issues.push("trading_date_mismatch");
    const url = issue.documents[docKey];
    if (!url || !isAllowedUrl(url, file.issuerHosts)) {
      issues.push("citation_not_official");
      continue;
    }
    const base = { fieldId: fieldId!, ...(dimensionKey ? { dimensionKey } : {}), ...(seriesKey ? { seriesKey } : {}), sourceUrl: url, sourceLocator: locator };
    if (raw === null) {
      observations.push({ ...base, state: "unavailable" });
      continue;
    }
    const value = convert(kind, raw);
    if (!value) issues.push(`invalid_${kind}`);
    else observations.push({ ...base, state: "available", ...value });
  }
  issues.push(...crossChecks(observations, file.transcribedOn));
  if (issues.length > 0) return { providerRef: issue.ref, issues: [...new Set(issues)] };
  return { providerRef: issue.ref, name: issue.company, board: issue.board, observations };
}

export function createOfficialImport(options: { path: string; now?: () => Date }): CollectionProvider {
  return {
    sourceId: OFFICIAL_SOURCE_ID,
    billable: false,
    dailySlot: false,
    maxChargeUsd: 0,
    async collect(): Promise<CollectedBatch> {
      let file: OfficialImportFile;
      try {
        file = fileSchema.parse(JSON.parse(await readFile(options.path, "utf8")));
      } catch {
        throw new CollectionFailed("invalid_import_file");
      }
      const collectedAt = (options.now ?? (() => new Date()))();
      if (file.transcribedOn > istDate(collectedAt)) throw new CollectionFailed("transcribed_in_future");
      if (new Set(file.issues.map((i) => i.ref)).size !== file.issues.length) throw new CollectionFailed("duplicate_issue_ref");
      const records: CollectedIpo[] = [];
      const quarantined: QuarantinedRecord[] = [];
      for (const issue of file.issues) {
        const r = toRecord(issue, file);
        if ("issues" in r) quarantined.push(r);
        else records.push(r);
      }
      return { sourceId: OFFICIAL_SOURCE_ID, collectedAt, records, quarantined, aliases: file.aliases };
    },
  };
}
