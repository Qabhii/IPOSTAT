/**
 * IPO Guru API v2 response validation and normalization.
 *
 * Contract source: https://www.ipoguru.in/ipo-gmp-details-developer-api,
 * read 2026-11-23 (base /api/v2; envelope `success`/`plan`/`count`/`data`;
 * money as strings with parsed twins; "null means unknown, 0 is a reading";
 * plain dates YYYY-MM-DD; instants UTC ISO-8601; slug is the identifier).
 *
 * Validation is strict on every field IPO STAT uses and ignores the rest.
 * A malformed row is quarantined (excluded, counted, logged by slug and
 * issue code only) instead of failing the whole catalogue or being guessed.
 */
import { createHash } from "node:crypto";
import { z } from "zod";
import { toDecimalText, toPaise } from "../../research/decimal.ts";
import type {
  Board,
  GmpHistoryPoint,
  GmpReading,
  IpoDetailRecord,
  IpoRecord,
  IpoStatus,
  SubscriptionSnapshot,
} from "../../research/domain.ts";

export const IPOGURU_SLUG = /^[a-z0-9][a-z0-9-]{0,119}$/;
const ISO_DATE = /^\d{4}-\d{2}-\d{2}$/;

const nullableString = z.string().nullable().optional().transform((v) => v ?? null);
const nullableNumber = z.number().finite().nullable().optional().transform((v) => v ?? null);
const moneyLike = z.union([z.string(), z.number().finite()]).nullable().optional().transform((v) => v ?? null);
const isoDate = z
  .string()
  .regex(ISO_DATE)
  .refine((s) => !Number.isNaN(Date.parse(`${s}T00:00:00Z`)), { message: "invalid date" })
  .nullable()
  .optional()
  .transform((v) => v ?? null);
const instant = z
  .string()
  .refine((s) => !Number.isNaN(Date.parse(s)), { message: "invalid instant" })
  .nullable()
  .optional()
  .transform((v) => (v == null ? null : new Date(v).toISOString()));

const gmpBlock = z.object({
  price: moneyLike,
  percentage: moneyLike,
  updated_at: instant,
});

const ipoRow = z.object({
  slug: z.string().regex(IPOGURU_SLUG),
  name: z.string().trim().min(1).max(300),
  display_name: nullableString,
  type: z.string(),
  status: z.string(),
  dates_tba: z.boolean().optional(),
  is_listed: z.boolean(),
  open_date: isoDate,
  close_date: isoDate,
  allotment_date: isoDate,
  listing_date: isoDate,
  price_min: nullableNumber,
  price_max: nullableNumber,
  issue_price: moneyLike,
  issue_size: moneyLike,
  lot_size: z.number().int().positive().nullable().optional().transform((v) => v ?? null),
  min_investment: nullableNumber,
  gmp: gmpBlock.nullable().optional().transform((v) => v ?? null),
  subscription_total: moneyLike,
  listing_price: moneyLike,
  listing_gain_percent: moneyLike,
  web_url: z.string().url().startsWith("https://www.ipoguru.in/").nullable().optional().transform((v) => v ?? null),
});
type IpoRow = z.output<typeof ipoRow>;

const envelope = z.object({
  success: z.literal(true),
  plan: z.string().max(40).nullable().optional().transform((v) => v ?? null),
});
const listEnvelope = envelope.extend({ data: z.array(z.unknown()).max(5_000) });
const objectEnvelope = envelope.extend({ data: z.record(z.string(), z.unknown()) });

/** Thrown when a whole response (not just one row) is unusable. */
export class InvalidProviderResponse extends Error {
  readonly issues: string[];
  constructor(issues: string[]) {
    super("Provider response failed validation");
    this.name = "InvalidProviderResponse";
    this.issues = issues;
  }
}

export interface QuarantinedRow {
  /** The row's slug if it had a valid one; otherwise null. Never other values. */
  slug: string | null;
  /** Field path and issue code only. */
  issues: string[];
}

function issueCodes(error: z.ZodError): string[] {
  return error.issues.slice(0, 10).map((i) => `${i.path.map(String).join(".") || "(root)"}:${i.code}`);
}

/**
 * Stable internal id for an IPO Guru issue. Derived (SHA-256) from the
 * provider and its documented stable slug so the same issue always gets the
 * same IPO STAT id, while the URL does not expose or depend on the provider's
 * naming. A persistent store keeps this id as its key for the issue.
 */
export function internalIpoId(slug: string): string {
  const digest = createHash("sha256").update(`ipoguru\0${slug}`).digest();
  const alphabet = "abcdefghijklmnopqrstuvwxyz234567";
  let bits = 0;
  let value = 0;
  let out = "";
  for (const byte of digest) {
    value = (value << 8) | byte;
    bits += 8;
    while (bits >= 5 && out.length < 20) {
      out += alphabet[(value >>> (bits - 5)) & 31];
      bits -= 5;
    }
    if (out.length >= 20) break;
  }
  return `ipo_${out}`;
}

export const INTERNAL_IPO_ID = /^ipo_[a-z2-7]{20}$/;

class FieldError extends Error {}

function paise(raw: unknown, field: string): number | null {
  const r = toPaise(raw);
  if (!r.ok) throw new FieldError(`${field}:not_exact_rupees`);
  return r.value;
}

function decimal(raw: unknown, field: string): string | null {
  const r = toDecimalText(raw);
  if (!r.ok) throw new FieldError(`${field}:not_decimal`);
  return r.value;
}

function board(type: string): Board {
  const t = type.trim().toLowerCase();
  if (t === "mainboard") return "mainboard";
  if (t === "sme") return "sme";
  throw new FieldError("type:unknown_board");
}

/**
 * Lifecycle. IPO Guru's `is_listed` only means "the listing date has
 * passed" (documented), so it is not proof of listing: an IPO is `listed`
 * only when the provider also publishes a listing result (listing price).
 * A passed listing date without a result stays `closed` with its listing
 * date unconfirmed (owner rule: never infer listing from the date alone).
 */
function status(row: IpoRow, listingConfirmed: boolean): IpoStatus {
  if (listingConfirmed) return "listed";
  const s = row.status.trim().toLowerCase();
  if (s === "upcoming" || s === "open" || s === "closed") return s;
  throw new FieldError("status:unknown_status");
}

function gmpReading(block: IpoRow["gmp"]): GmpReading | null {
  if (block === null) return null;
  const premiumPaise = paise(block.price, "gmp.price");
  // No premium value means no reading, whatever else the block holds.
  if (premiumPaise === null) return null;
  return {
    premiumPaise,
    percentage: decimal(block.percentage, "gmp.percentage"),
    observedAt: block.updated_at,
  };
}

function toRecord(row: IpoRow): IpoRecord {
  const minPaise = paise(row.price_min, "price_min");
  const maxPaise = paise(row.price_max, "price_max");
  if ((minPaise === null) !== (maxPaise === null)) throw new FieldError("price_band:half_band");
  if (minPaise !== null && maxPaise !== null && (minPaise <= 0 || minPaise > maxPaise)) {
    throw new FieldError("price_band:inverted_or_non_positive");
  }
  if (row.open_date && row.close_date && row.open_date > row.close_date) {
    throw new FieldError("dates:close_before_open");
  }
  const listingPricePaise = paise(row.listing_price, "listing_price");
  const listingGainPercent = decimal(row.listing_gain_percent, "listing_gain_percent");
  if (listingPricePaise !== null && listingPricePaise <= 0) throw new FieldError("listing_price:non_positive");
  const listingConfirmed = row.is_listed && listingPricePaise !== null;
  return {
    id: internalIpoId(row.slug),
    name: (row.display_name ?? "").trim() || row.name,
    board: board(row.type),
    status: status(row, listingConfirmed),
    listingConfirmed,
    datesAnnounced: row.dates_tba !== true && row.open_date !== null,
    openDate: row.open_date,
    closeDate: row.close_date,
    allotmentDate: row.allotment_date,
    listingDate: row.listing_date,
    priceBand: minPaise !== null && maxPaise !== null ? { minPaise, maxPaise } : null,
    issuePricePaise: paise(row.issue_price, "issue_price"),
    lotSize: row.lot_size,
    minInvestmentPaise: paise(row.min_investment, "min_investment"),
    issueSizeCrore: decimal(row.issue_size, "issue_size"),
    gmp: gmpReading(row.gmp),
    subscriptionTotalTimes: decimal(row.subscription_total, "subscription_total"),
    listing:
      listingPricePaise === null && listingGainPercent === null ? null : { listingPricePaise, listingGainPercent },
    provenance: { provider: "ipoguru", providerRef: row.slug, sourceUrl: row.web_url },
  };
}

export interface CatalogueParse {
  plan: string | null;
  records: IpoRecord[];
  quarantined: QuarantinedRow[];
}

/** Parses `GET /ipos`. Duplicate slugs are contradictory and both rows are quarantined. */
export function parseCatalogue(body: unknown): CatalogueParse {
  const env = listEnvelope.safeParse(body);
  if (!env.success) throw new InvalidProviderResponse(issueCodes(env.error));
  const quarantined: QuarantinedRow[] = [];
  const bySlug = new Map<string, IpoRecord>();
  const duplicates = new Set<string>();
  for (const raw of env.data.data) {
    const parsed = ipoRow.safeParse(raw);
    if (!parsed.success) {
      const slug = (raw as { slug?: unknown } | null)?.slug;
      quarantined.push({
        slug: typeof slug === "string" && IPOGURU_SLUG.test(slug) ? slug : null,
        issues: issueCodes(parsed.error),
      });
      continue;
    }
    try {
      const record = toRecord(parsed.data);
      if (bySlug.has(parsed.data.slug)) duplicates.add(parsed.data.slug);
      bySlug.set(parsed.data.slug, record);
    } catch (err) {
      if (!(err instanceof FieldError)) throw err;
      quarantined.push({ slug: parsed.data.slug, issues: [err.message] });
    }
  }
  for (const slug of duplicates) {
    bySlug.delete(slug);
    quarantined.push({ slug, issues: ["slug:duplicate_in_response"] });
  }
  return { plan: env.data.plan, records: [...bySlug.values()], quarantined };
}

const detailData = z.object({
  slug: z.string().regex(IPOGURU_SLUG),
  name: z.string().trim().min(1).max(300),
  display_name: nullableString,
  type: z.string(),
  status: z.string(),
  dates_tba: z.boolean().optional(),
  is_listed: z.boolean(),
  timeline: z
    .object({
      open_date: isoDate,
      close_date: isoDate,
      allotment_date: isoDate,
      refund_date: isoDate,
      credit_to_demat_date: isoDate,
      listing_date: isoDate,
    })
    .nullable()
    .optional()
    .transform((v) => v ?? null),
  issue: z
    .object({
      issue_size: moneyLike,
      issue_price: moneyLike,
      price_min: nullableNumber,
      price_max: nullableNumber,
      face_value: moneyLike,
      lot_size: z.number().int().positive().nullable().optional().transform((v) => v ?? null),
      min_investment: nullableNumber,
      sale_type: nullableString,
      listing_on: nullableString,
      bse_scrip_code: nullableString,
      nse_symbol: nullableString,
    })
    .nullable()
    .optional()
    .transform((v) => v ?? null),
  gmp: gmpBlock.nullable().optional().transform((v) => v ?? null),
  subscription_summary: z
    .object({ total: moneyLike })
    .passthrough()
    .nullable()
    .optional()
    .transform((v) => v ?? null),
  listing: z
    .object({ listing_price: moneyLike, listing_gain_percent: moneyLike })
    .nullable()
    .optional()
    .transform((v) => v ?? null),
  web_url: z.string().url().startsWith("https://www.ipoguru.in/").nullable().optional().transform((v) => v ?? null),
});

export interface DetailParse {
  plan: string | null;
  record: Omit<IpoDetailRecord, "subscription" | "gmpHistory">;
}

/** Parses `GET /ipos/{slug}`. */
export function parseDetail(body: unknown): DetailParse {
  const env = objectEnvelope.safeParse(body);
  if (!env.success) throw new InvalidProviderResponse(issueCodes(env.error));
  const parsed = detailData.safeParse(env.data.data);
  if (!parsed.success) throw new InvalidProviderResponse(issueCodes(parsed.error));
  const d = parsed.data;
  try {
    const base = toRecord({
      slug: d.slug,
      name: d.name,
      display_name: d.display_name,
      type: d.type,
      status: d.status,
      ...(d.dates_tba === undefined ? {} : { dates_tba: d.dates_tba }),
      is_listed: d.is_listed,
      open_date: d.timeline?.open_date ?? null,
      close_date: d.timeline?.close_date ?? null,
      allotment_date: d.timeline?.allotment_date ?? null,
      listing_date: d.timeline?.listing_date ?? null,
      price_min: d.issue?.price_min ?? null,
      price_max: d.issue?.price_max ?? null,
      issue_price: d.issue?.issue_price ?? null,
      issue_size: d.issue?.issue_size ?? null,
      lot_size: d.issue?.lot_size ?? null,
      min_investment: d.issue?.min_investment ?? null,
      gmp: d.gmp,
      subscription_total: d.subscription_summary?.total ?? null,
      listing_price: d.listing?.listing_price ?? null,
      listing_gain_percent: d.listing?.listing_gain_percent ?? null,
      web_url: d.web_url,
    });
    return {
      plan: env.data.plan,
      record: {
        ...base,
        refundDate: d.timeline?.refund_date ?? null,
        creditToDematDate: d.timeline?.credit_to_demat_date ?? null,
        faceValuePaise: paise(d.issue?.face_value ?? null, "face_value"),
        saleType: d.issue?.sale_type ?? null,
        exchanges: d.issue?.listing_on ?? null,
        nseSymbol: d.issue?.nse_symbol ?? null,
        bseScripCode: d.issue?.bse_scrip_code ?? null,
      },
    };
  } catch (err) {
    if (err instanceof FieldError) throw new InvalidProviderResponse([err.message]);
    throw err;
  }
}

const historyData = z.object({
  trend: z
    .array(
      z.object({
        date: z.string().regex(ISO_DATE),
        price_value: nullableNumber,
        price: moneyLike,
        percentage: moneyLike,
      }),
    )
    .max(400),
});

/** Parses `GET /ipos/{slug}/gmp/history` (Standard+): the day-wise trend only. */
export function parseGmpHistory(body: unknown): GmpHistoryPoint[] {
  const env = objectEnvelope.safeParse(body);
  if (!env.success) throw new InvalidProviderResponse(issueCodes(env.error));
  const parsed = historyData.safeParse(env.data.data);
  if (!parsed.success) throw new InvalidProviderResponse(issueCodes(parsed.error));
  const seen = new Set<string>();
  try {
    const points = parsed.data.trend.map((p) => {
      if (seen.has(p.date)) throw new FieldError("trend:duplicate_date");
      seen.add(p.date);
      // Prefer the parsed twin as the docs advise; fall back to the raw text.
      const premiumPaise = paise(p.price_value ?? p.price, "trend.price");
      return { date: p.date, premiumPaise, percentage: decimal(p.percentage, "trend.percentage") };
    });
    return points.sort((a, b) => (a.date < b.date ? -1 : a.date > b.date ? 1 : 0));
  } catch (err) {
    if (err instanceof FieldError) throw new InvalidProviderResponse([err.message]);
    throw err;
  }
}

const subscriptionData = z.object({
  summary: z
    .object({ updated_at: instant })
    .passthrough()
    .nullable()
    .optional()
    .transform((v) => v ?? null),
  categories: z
    .array(
      z.object({
        key: z.string().regex(/^[A-Z_]{1,30}$/),
        label: z.string().trim().min(1).max(120),
        times: moneyLike,
        times_value: nullableNumber,
      }),
    )
    .max(20),
});

/** Parses `GET /ipos/{slug}/subscription` (Standard+). Categories are kept exactly as published. */
export function parseSubscription(body: unknown): SubscriptionSnapshot {
  const env = objectEnvelope.safeParse(body);
  if (!env.success) throw new InvalidProviderResponse(issueCodes(env.error));
  const parsed = subscriptionData.safeParse(env.data.data);
  if (!parsed.success) throw new InvalidProviderResponse(issueCodes(parsed.error));
  try {
    const keys = new Set<string>();
    const categories = parsed.data.categories.map((c) => {
      if (keys.has(c.key)) throw new FieldError("categories:duplicate_key");
      keys.add(c.key);
      // times_value is null where the exchange published a blank; prefer it.
      const times = decimal(c.times_value ?? (c.times === "" ? null : c.times), "categories.times");
      return { key: c.key, label: c.label, times };
    });
    return { observedAt: parsed.data.summary?.updated_at ?? null, categories };
  } catch (err) {
    if (err instanceof FieldError) throw new InvalidProviderResponse([err.message]);
    throw err;
  }
}
