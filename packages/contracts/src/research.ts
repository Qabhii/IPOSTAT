/**
 * Research API wire contract, as consumed by the web app (A07/master
 * directive). Mirrors `apps/api/src/modules/research/{domain,routes}.ts`;
 * the boundary rules (D13) keep the two apps from sharing code, so the web
 * app validates every response against this definition independently.
 *
 * Every response is validated strictly. Anything that does not match is
 * rejected as an invalid response: it is never partially rendered or
 * patched with defaults, and there is no synthetic fallback.
 *
 * Conventions: money is integer paise (GMP is signed); dimensionless values
 * (percent, times, crore) are exact decimal text; null means "not known or
 * not published", never zero; dates are YYYY-MM-DD; instants are ISO-8601.
 */

export type ResearchBoard = "mainboard" | "sme";
export type ResearchStatus = "upcoming" | "open" | "closed" | "listed";

export interface ResearchGmp {
  premiumPaise: number;
  percentage: string | null;
  observedAt: string | null;
}

export interface ResearchIpo {
  id: string;
  name: string;
  board: ResearchBoard;
  status: ResearchStatus;
  datesAnnounced: boolean;
  /** True only when a listing result is published; otherwise listingDate is expected, not confirmed. */
  listingConfirmed: boolean;
  openDate: string | null;
  closeDate: string | null;
  allotmentDate: string | null;
  listingDate: string | null;
  priceBand: { minPaise: number; maxPaise: number } | null;
  issuePricePaise: number | null;
  lotSize: number | null;
  minInvestmentPaise: number | null;
  issueSizeCrore: string | null;
  gmp: ResearchGmp | null;
  subscriptionTotalTimes: string | null;
  listing: { listingPricePaise: number | null; listingGainPercent: string | null } | null;
  provenance: { provider: string; providerRef: string; sourceUrl: string | null };
}

export type ResearchSection<T> =
  | { status: "available"; value: T }
  | { status: "not-in-plan" }
  | { status: "unavailable" };

export interface ResearchSubscription {
  observedAt: string | null;
  categories: Array<{ key: string; label: string; times: string | null }>;
}

export interface ResearchGmpPoint {
  date: string;
  premiumPaise: number | null;
  percentage: string | null;
}

export interface ResearchIpoDetail extends ResearchIpo {
  refundDate: string | null;
  creditToDematDate: string | null;
  faceValuePaise: number | null;
  saleType: string | null;
  exchanges: string | null;
  nseSymbol: string | null;
  bseScripCode: string | null;
  subscription: ResearchSection<ResearchSubscription>;
  gmpHistory: ResearchSection<ResearchGmpPoint[]>;
}

export interface ResearchSource {
  provider: string;
  providerName: string;
  attributionUrl: string;
  fetchedAt: string;
  stale: boolean;
  plan: string | null;
  quarantined: number;
}

export interface ResearchCatalogue {
  data: ResearchIpo[];
  page: { page: number; pageSize: number; totalItems: number; totalPages: number };
  source: ResearchSource;
}

export interface ResearchSummary {
  data: {
    total: number;
    byStatus: Record<ResearchStatus, number>;
    byBoard: Record<ResearchBoard, number>;
    withGmp: number;
    coverage: string;
  };
  source: ResearchSource;
}

export interface ResearchDetail {
  data: ResearchIpoDetail;
  source: ResearchSource;
}

export class ResearchContractError extends Error {
  readonly path: string;
  constructor(path: string) {
    super(`Research response failed validation at ${path}`);
    this.name = "ResearchContractError";
    this.path = path;
  }
}

// ---- tiny strict validators (no dependencies) ----

type Obj = Record<string, unknown>;
const DATE = /^\d{4}-\d{2}-\d{2}$/;
const DECIMAL = /^-?\d{1,15}(\.\d{1,4})?$/;
const INSTANT = /^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}:\d{2}(\.\d{1,9})?(Z|[+-]\d{2}:\d{2})$/;
const IPO_ID = /^ipo_[a-z2-7]{20}$/;

function obj(v: unknown, path: string): Obj {
  if (typeof v !== "object" || v === null || Array.isArray(v)) throw new ResearchContractError(path);
  return v as Obj;
}
function str(v: unknown, path: string, max = 500): string {
  if (typeof v !== "string" || v.length === 0 || v.length > max) throw new ResearchContractError(path);
  return v;
}
function nstr(v: unknown, path: string, max = 500): string | null {
  return v === null ? null : str(v, path, max);
}
function bool(v: unknown, path: string): boolean {
  if (typeof v !== "boolean") throw new ResearchContractError(path);
  return v;
}
function int(v: unknown, path: string, min = Number.MIN_SAFE_INTEGER): number {
  if (typeof v !== "number" || !Number.isSafeInteger(v) || v < min) throw new ResearchContractError(path);
  return v;
}
function nint(v: unknown, path: string, min?: number): number | null {
  return v === null ? null : int(v, path, min);
}
function pattern(v: unknown, path: string, re: RegExp): string {
  if (typeof v !== "string" || !re.test(v)) throw new ResearchContractError(path);
  return v;
}
function npattern(v: unknown, path: string, re: RegExp): string | null {
  return v === null ? null : pattern(v, path, re);
}
function oneOf<T extends string>(v: unknown, path: string, values: readonly T[]): T {
  if (typeof v !== "string" || !(values as readonly string[]).includes(v)) throw new ResearchContractError(path);
  return v as T;
}
function httpsUrl(v: unknown, path: string): string {
  const s = str(v, path, 2_000);
  if (!/^https:\/\/[^\s"'<>]+$/.test(s)) throw new ResearchContractError(path);
  return s;
}
function arr(v: unknown, path: string, max: number): unknown[] {
  if (!Array.isArray(v) || v.length > max) throw new ResearchContractError(path);
  return v;
}

function gmp(v: unknown, path: string): ResearchGmp | null {
  if (v === null) return null;
  const o = obj(v, path);
  return {
    premiumPaise: int(o.premiumPaise, `${path}.premiumPaise`),
    percentage: npattern(o.percentage, `${path}.percentage`, DECIMAL),
    observedAt: npattern(o.observedAt, `${path}.observedAt`, INSTANT),
  };
}

function ipo(v: unknown, path: string): ResearchIpo {
  const o = obj(v, path);
  const band = o.priceBand === null ? null : obj(o.priceBand, `${path}.priceBand`);
  const listing = o.listing === null ? null : obj(o.listing, `${path}.listing`);
  const prov = obj(o.provenance, `${path}.provenance`);
  const priceBand =
    band === null
      ? null
      : { minPaise: int(band.minPaise, `${path}.priceBand.minPaise`, 1), maxPaise: int(band.maxPaise, `${path}.priceBand.maxPaise`, 1) };
  if (priceBand && priceBand.minPaise > priceBand.maxPaise) throw new ResearchContractError(`${path}.priceBand`);
  return {
    id: pattern(o.id, `${path}.id`, IPO_ID),
    name: str(o.name, `${path}.name`, 300),
    board: oneOf(o.board, `${path}.board`, ["mainboard", "sme"] as const),
    status: oneOf(o.status, `${path}.status`, ["upcoming", "open", "closed", "listed"] as const),
    datesAnnounced: bool(o.datesAnnounced, `${path}.datesAnnounced`),
    listingConfirmed: bool(o.listingConfirmed, `${path}.listingConfirmed`),
    openDate: npattern(o.openDate, `${path}.openDate`, DATE),
    closeDate: npattern(o.closeDate, `${path}.closeDate`, DATE),
    allotmentDate: npattern(o.allotmentDate, `${path}.allotmentDate`, DATE),
    listingDate: npattern(o.listingDate, `${path}.listingDate`, DATE),
    priceBand,
    issuePricePaise: nint(o.issuePricePaise, `${path}.issuePricePaise`, 0),
    lotSize: nint(o.lotSize, `${path}.lotSize`, 1),
    minInvestmentPaise: nint(o.minInvestmentPaise, `${path}.minInvestmentPaise`, 0),
    issueSizeCrore: npattern(o.issueSizeCrore, `${path}.issueSizeCrore`, DECIMAL),
    gmp: gmp(o.gmp, `${path}.gmp`),
    subscriptionTotalTimes: npattern(o.subscriptionTotalTimes, `${path}.subscriptionTotalTimes`, DECIMAL),
    listing:
      listing === null
        ? null
        : {
            listingPricePaise: nint(listing.listingPricePaise, `${path}.listing.listingPricePaise`, 0),
            listingGainPercent: npattern(listing.listingGainPercent, `${path}.listing.listingGainPercent`, DECIMAL),
          },
    provenance: {
      provider: str(prov.provider, `${path}.provenance.provider`, 40),
      providerRef: str(prov.providerRef, `${path}.provenance.providerRef`, 200),
      sourceUrl: prov.sourceUrl === null ? null : httpsUrl(prov.sourceUrl, `${path}.provenance.sourceUrl`),
    },
  };
}

function section<T>(v: unknown, path: string, value: (v: unknown, path: string) => T): ResearchSection<T> {
  const o = obj(v, path);
  const status = oneOf(o.status, `${path}.status`, ["available", "not-in-plan", "unavailable"] as const);
  if (status === "available") return { status, value: value(o.value, `${path}.value`) };
  return { status };
}

function source(v: unknown, path: string): ResearchSource {
  const o = obj(v, path);
  return {
    provider: str(o.provider, `${path}.provider`, 40),
    providerName: str(o.providerName, `${path}.providerName`, 100),
    attributionUrl: httpsUrl(o.attributionUrl, `${path}.attributionUrl`),
    fetchedAt: pattern(o.fetchedAt, `${path}.fetchedAt`, INSTANT),
    stale: bool(o.stale, `${path}.stale`),
    plan: nstr(o.plan, `${path}.plan`, 40),
    quarantined: int(o.quarantined, `${path}.quarantined`, 0),
  };
}

export function parseResearchCatalogue(body: unknown): ResearchCatalogue {
  const o = obj(body, "$");
  const page = obj(o.page, "$.page");
  return {
    data: arr(o.data, "$.data", 50).map((row, i) => ipo(row, `$.data[${i}]`)),
    page: {
      page: int(page.page, "$.page.page", 1),
      pageSize: int(page.pageSize, "$.page.pageSize", 1),
      totalItems: int(page.totalItems, "$.page.totalItems", 0),
      totalPages: int(page.totalPages, "$.page.totalPages", 1),
    },
    source: source(o.source, "$.source"),
  };
}

export function parseResearchDetail(body: unknown): ResearchDetail {
  const o = obj(body, "$");
  const d = obj(o.data, "$.data");
  const base = ipo(d, "$.data");
  return {
    data: {
      ...base,
      refundDate: npattern(d.refundDate, "$.data.refundDate", DATE),
      creditToDematDate: npattern(d.creditToDematDate, "$.data.creditToDematDate", DATE),
      faceValuePaise: nint(d.faceValuePaise, "$.data.faceValuePaise", 0),
      saleType: nstr(d.saleType, "$.data.saleType", 200),
      exchanges: nstr(d.exchanges, "$.data.exchanges", 200),
      nseSymbol: nstr(d.nseSymbol, "$.data.nseSymbol", 40),
      bseScripCode: nstr(d.bseScripCode, "$.data.bseScripCode", 40),
      subscription: section(d.subscription, "$.data.subscription", (v, p) => {
        const s = obj(v, p);
        return {
          observedAt: npattern(s.observedAt, `${p}.observedAt`, INSTANT),
          categories: arr(s.categories, `${p}.categories`, 20).map((c, i) => {
            const co = obj(c, `${p}.categories[${i}]`);
            return {
              key: pattern(co.key, `${p}.categories[${i}].key`, /^[A-Z_]{1,30}$/),
              label: str(co.label, `${p}.categories[${i}].label`, 120),
              times: npattern(co.times, `${p}.categories[${i}].times`, DECIMAL),
            };
          }),
        };
      }),
      gmpHistory: section(d.gmpHistory, "$.data.gmpHistory", (v, p) =>
        arr(v, p, 400).map((pt, i) => {
          const po = obj(pt, `${p}[${i}]`);
          return {
            date: pattern(po.date, `${p}[${i}].date`, DATE),
            premiumPaise: nint(po.premiumPaise, `${p}[${i}].premiumPaise`),
            percentage: npattern(po.percentage, `${p}[${i}].percentage`, DECIMAL),
          };
        }),
      ),
    },
    source: source(o.source, "$.source"),
  };
}

export function parseResearchSummary(body: unknown): ResearchSummary {
  const o = obj(body, "$");
  const d = obj(o.data, "$.data");
  const st = obj(d.byStatus, "$.data.byStatus");
  const bd = obj(d.byBoard, "$.data.byBoard");
  return {
    data: {
      total: int(d.total, "$.data.total", 0),
      byStatus: {
        upcoming: int(st.upcoming, "$.data.byStatus.upcoming", 0),
        open: int(st.open, "$.data.byStatus.open", 0),
        closed: int(st.closed, "$.data.byStatus.closed", 0),
        listed: int(st.listed, "$.data.byStatus.listed", 0),
      },
      byBoard: { mainboard: int(bd.mainboard, "$.data.byBoard.mainboard", 0), sme: int(bd.sme, "$.data.byBoard.sme", 0) },
      withGmp: int(d.withGmp, "$.data.withGmp", 0),
      coverage: str(d.coverage, "$.data.coverage", 300),
    },
    source: source(o.source, "$.source"),
  };
}

export const RESEARCH_IPO_ID = IPO_ID;
