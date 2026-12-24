import { describe, expect, it } from "vitest";
import { formatSignedPaise } from "./money";
import { parseResearchCatalogue, parseResearchDetail, parseResearchFilings, ResearchContractError } from "./research";

const source = {
  provider: "official_documents",
  providerName: "Official offer documents",
  attributionUrl: "https://www.sebi.gov.in/",
  fetchedAt: "2026-11-23T08:30:00.000Z",
  stale: false,
  quarantined: 0,
};

// Invented, test-only values in the wire format.
const ipo = {
  id: "ipo_aaaaaaaaaaaaaaaaaaaa",
  name: "Fixture Alpha Test Ltd",
  board: "mainboard",
  status: "open",
  datesAnnounced: true,
  listingConfirmed: false,
  openDate: "2026-11-20",
  closeDate: "2026-11-24",
  allotmentDate: null,
  listingDate: null,
  dateBasis: { open: "confirmed", close: "scheduled", allotment: null, listing: null },
  priceBand: { minPaise: 14_000, maxPaise: 14_800 },
  issuePricePaise: null,
  lotSize: 101,
  minInvestmentPaise: null,
  issueSizeCrore: "708.02",
  subscriptionTotalTimes: null,
  listing: null,
  lastClose: null,
  provenance: { provider: "official_documents", providerRef: "fixture-alpha", sourceUrl: null },
};
const filing = {
  type: "rhp",
  title: "Fixture Alpha Test Ltd - RHP",
  url: "https://www.sebi.gov.in/filings/fixture-alpha.html",
  filedOn: "2026-11-18",
  version: 1,
  acquisition: "linked",
  sourceName: "SEBI public issue filings",
  firstSeenAt: "2026-11-23T08:30:00.000Z",
  lastSeenAt: "2026-11-23T08:30:00.000Z",
};
const catalogue = { data: [ipo], page: { page: 1, pageSize: 10, totalItems: 1, totalPages: 1 }, source };

describe("research wire contract", () => {
  it("accepts a valid catalogue, keeping nulls and date basis", () => {
    const parsed = parseResearchCatalogue(catalogue);
    expect(parsed.data[0]!.dateBasis).toEqual(ipo.dateBasis);
    expect(parsed.data[0]!.minInvestmentPaise).toBeNull();
  });

  it.each([
    ["float paise", { ...ipo, lotSize: 1.5 }],
    ["inverted band", { ...ipo, priceBand: { minPaise: 2, maxPaise: 1 } }],
    ["bad board", { ...ipo, board: "debt" }],
    ["bad id", { ...ipo, id: "demo-mb-01" }],
    ["bad date", { ...ipo, openDate: "20/11/2026" }],
    ["number as decimal text", { ...ipo, issueSizeCrore: 708.02 }],
    ["missing field", Object.fromEntries(Object.entries(ipo).filter(([k]) => k !== "lastClose"))],
    ["unknown date basis", { ...ipo, dateBasis: { ...ipo.dateBasis, open: "guessed" } }],
    ["close without a trading day", { ...ipo, lastClose: { pricePaise: 100, tradingDate: null } }],
    ["javascript url", { ...ipo, provenance: { ...ipo.provenance, sourceUrl: "javascript:alert(1)" } }],
  ])("rejects %s", (_label, row) => {
    expect(() => parseResearchCatalogue({ ...catalogue, data: [row] })).toThrow(ResearchContractError);
  });

  it("validates detail sections", () => {
    const detail = {
      data: {
        ...ipo,
        refundDate: null,
        creditToDematDate: null,
        faceValuePaise: 1_000,
        saleType: null,
        exchanges: null,
        nseSymbol: null,
        bseScripCode: null,
        isin: null,
        subscription: { status: "unavailable" },
        documents: [filing],
        citations: [{ field: "issue.price", url: filing.url, locator: "Cover page" }],
      },
      source,
    };
    expect(parseResearchDetail(detail).data).toMatchObject({ documents: [{ type: "rhp", acquisition: "linked" }], citations: [{ locator: "Cover page" }] });
    const bad = (data: object) => () => parseResearchDetail({ ...detail, data: { ...detail.data, ...data } });
    expect(bad({ subscription: { status: "empty" } })).toThrow(ResearchContractError);
    expect(bad({ documents: [{ ...filing, url: "http://insecure.example/x" }] })).toThrow(ResearchContractError);
  });

  it("validates filings", () => {
    const body = { data: [{ ...filing, company: "Fixture Alpha Test Ltd", ipoId: null }], page: catalogue.page, source };
    expect(parseResearchFilings(body).data[0]).toMatchObject({ company: "Fixture Alpha Test Ltd", ipoId: null });
    expect(() => parseResearchFilings({ ...body, data: [filing] })).toThrow(ResearchContractError);
  });

  it("formats signed paise exactly", () => {
    expect(formatSignedPaise(750)).toBe("₹7.50");
    expect(formatSignedPaise(3_200)).toBe("₹32");
    expect(formatSignedPaise(-1_250)).toBe("-₹12.50");
    expect(formatSignedPaise(0)).toBe("₹0");
    expect(formatSignedPaise(10_000_005)).toBe("₹1,00,000.05");
  });
});
