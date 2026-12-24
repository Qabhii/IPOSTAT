/**
 * TEST-ONLY research API responses in the wire format. Names are obviously
 * artificial ("Fixture ... Test Ltd") and every value is invented. Runtime
 * code cannot import this folder (ESLint no-restricted-imports).
 */
import type { ResearchCatalogue, ResearchDetail, ResearchFiling, ResearchFilings, ResearchIpo, ResearchSource, ResearchSummary } from "@ipo-stat/contracts";
import type { ResearchClient, ResearchFailure, ResearchResult } from "@/lib/research/client";

export const FIXTURE_SOURCE: ResearchSource = {
  provider: "official_documents",
  providerName: "Offer documents filed with SEBI",
  attributionUrl: "https://www.sebi.gov.in/filings/public-issues.html",
  fetchedAt: "2026-11-23T08:30:00.000Z",
  stale: false,
  quarantined: 0,
};

export const FIXTURE_RHP_URL = "https://www.sebi.gov.in/filings/public-issues/nov-2026/alpha-test-rhp_1.html";

export function fixtureIpo(overrides: Partial<ResearchIpo> = {}): ResearchIpo {
  return {
    id: "ipo_aaaaaaaaaaaaaaaaaaaa",
    name: "Fixture Alpha Test Ltd",
    board: "mainboard",
    status: "open",
    datesAnnounced: true,
    listingConfirmed: false,
    openDate: "2026-11-20",
    closeDate: "2026-11-24",
    allotmentDate: "2026-11-25",
    listingDate: "2026-11-27",
    dateBasis: { open: "scheduled", close: "scheduled", allotment: "scheduled", listing: "scheduled" },
    priceBand: { minPaise: 14_000, maxPaise: 14_800 },
    issuePricePaise: null,
    lotSize: 101,
    minInvestmentPaise: 1_494_800,
    issueSizeCrore: "708.02",
    subscriptionTotalTimes: "1.5",
    listing: null,
    lastClose: null,
    provenance: { provider: "official_documents", providerRef: "fixture-alpha-test", sourceUrl: FIXTURE_RHP_URL },
    ...overrides,
  };
}

const FIXTURE_DOCUMENT = {
  filedOn: "2026-11-16",
  version: 1,
  acquisition: "linked",
  sourceName: "SEBI",
  firstSeenAt: "2026-11-17T04:00:00.000Z",
  lastSeenAt: "2026-11-23T04:00:00.000Z",
} as const;

export function fixtureFiling(overrides: Partial<ResearchFiling> = {}): ResearchFiling {
  return { ...FIXTURE_DOCUMENT, type: "rhp", title: "Fixture Alpha Test Ltd - RHP", url: FIXTURE_RHP_URL, company: "Fixture Alpha Test Ltd", ipoId: "ipo_aaaaaaaaaaaaaaaaaaaa", ...overrides };
}

export function fixtureFilings(data: ResearchFiling[] = [fixtureFiling()]): ResearchFilings {
  return { data, page: { page: 1, pageSize: 25, totalItems: data.length, totalPages: 1 }, source: FIXTURE_SOURCE };
}

export function fixtureCatalogue(data: ResearchIpo[] = [fixtureIpo()], source = FIXTURE_SOURCE): ResearchCatalogue {
  return {
    data,
    page: { page: 1, pageSize: 10, totalItems: data.length, totalPages: 1 },
    source,
  };
}

export function fixtureDetail(overrides: Partial<ResearchDetail["data"]> = {}): ResearchDetail {
  return {
    data: {
      ...fixtureIpo(),
      refundDate: null,
      creditToDematDate: null,
      faceValuePaise: 1_000,
      saleType: "Fresh issue",
      exchanges: "BSE, NSE",
      nseSymbol: null,
      bseScripCode: null,
      isin: null,
      subscription: {
        status: "available",
        value: {
          observedAt: "2026-11-23T12:00:00.000Z",
          categories: [
            { key: "QIB", label: "Qualified Institutional Buyers (QIB)", times: "0.5" },
            { key: "RETAIL", label: "Retail", times: null },
            { key: "TOTAL", label: "Total", times: "1.5" },
          ],
        },
      },
      documents: [
        { ...FIXTURE_DOCUMENT, type: "rhp", title: "Fixture Alpha Test Ltd - RHP", url: FIXTURE_RHP_URL },
        { ...FIXTURE_DOCUMENT, type: "drhp", title: "Fixture Alpha Test Ltd - DRHP", url: FIXTURE_RHP_URL.replace("rhp_1", "drhp_1"), filedOn: "2026-06-10", version: 2 },
      ],
      citations: [
        { field: "schedule.open_date", url: FIXTURE_RHP_URL, locator: "Cover page, offer programme" },
        { field: "price_band.high", url: FIXTURE_RHP_URL, locator: null },
      ],
      ...overrides,
    },
    source: FIXTURE_SOURCE,
  };
}

/** A ResearchClient stub returning fixed results, for page tests. */
export function stubClient(options: {
  catalogue?: ResearchCatalogue | ResearchFailure;
  detail?: ResearchDetail | ResearchFailure;
  filings?: ResearchFilings | ResearchFailure;
  summary?: ResearchSummary | ResearchFailure;
}): ResearchClient & { requests: unknown[] } {
  const requests: unknown[] = [];
  function wrap<T extends object>(v: T | ResearchFailure | undefined): ResearchResult<T> {
    if (v === undefined) return { ok: false, failure: "not-connected" };
    if (typeof v === "string") return { ok: false, failure: v };
    return { ok: true, value: v };
  }
  return {
    requests,
    async catalogue(request) {
      requests.push(request);
      return wrap(options.catalogue);
    },
    async detail(id) {
      requests.push(id);
      return wrap(options.detail);
    },
    async filings(request) {
      requests.push({ filings: request });
      return wrap(options.filings);
    },
    async summary() {
      requests.push("summary");
      return wrap(options.summary);
    },
  };
}

export function fixtureSummary(): ResearchSummary {
  return {
    data: {
      total: 12,
      byStatus: { upcoming: 3, open: 3, closed: 3, listed: 3 },
      byBoard: { mainboard: 8, sme: 4 },
      coverage: "issues entered from offer documents filed with SEBI; not every issue in the market",
    },
    source: FIXTURE_SOURCE,
  };
}
