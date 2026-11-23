/**
 * TEST-ONLY research API responses in the wire format. Names are obviously
 * artificial ("Fixture ... Test Ltd") and every value is invented. Runtime
 * code cannot import this folder (ESLint no-restricted-imports).
 */
import type { ResearchCatalogue, ResearchDetail, ResearchIpo, ResearchSource, ResearchSummary } from "@ipo-stat/contracts";
import type { ResearchClient, ResearchFailure, ResearchResult } from "@/lib/research/client";

export const FIXTURE_SOURCE: ResearchSource = {
  provider: "ipoguru",
  providerName: "IPO Guru",
  attributionUrl: "https://www.ipoguru.in",
  fetchedAt: "2026-11-23T08:30:00.000Z",
  stale: false,
  plan: "standard",
  quarantined: 0,
};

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
    priceBand: { minPaise: 14_000, maxPaise: 14_800 },
    issuePricePaise: null,
    lotSize: 101,
    minInvestmentPaise: 1_494_800,
    issueSizeCrore: "708.02",
    gmp: { premiumPaise: -1_250, percentage: "-8.45", observedAt: "2026-11-23T07:06:09.000Z" },
    subscriptionTotalTimes: "1.5",
    listing: null,
    provenance: { provider: "ipoguru", providerRef: "fixture-alpha-test-ipo", sourceUrl: "https://www.ipoguru.in/ipo/fixture-alpha-test-ipo" },
    ...overrides,
  };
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
      gmpHistory: {
        status: "available",
        value: [
          { date: "2026-11-20", premiumPaise: 500, percentage: "3.38" },
          { date: "2026-11-21", premiumPaise: null, percentage: null },
          { date: "2026-11-22", premiumPaise: 0, percentage: "0" },
          { date: "2026-11-23", premiumPaise: -1_250, percentage: "-8.45" },
        ],
      },
      ...overrides,
    },
    source: FIXTURE_SOURCE,
  };
}

/** A ResearchClient stub returning fixed results, for page tests. */
export function stubClient(options: {
  catalogue?: ResearchCatalogue | ResearchFailure;
  detail?: ResearchDetail | ResearchFailure;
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
      withGmp: 9,
      coverage: "IPOs that opened in the last 6 months, plus announced upcoming issues, as covered by IPO Guru",
    },
    source: FIXTURE_SOURCE,
  };
}
