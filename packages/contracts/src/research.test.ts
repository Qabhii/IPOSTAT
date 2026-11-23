import { describe, expect, it } from "vitest";
import { formatSignedPaise } from "./money";
import { parseResearchCatalogue, parseResearchDetail, ResearchContractError } from "./research";

const source = {
  provider: "ipoguru",
  providerName: "IPO Guru",
  attributionUrl: "https://www.ipoguru.in",
  fetchedAt: "2026-11-23T08:30:00.000Z",
  stale: false,
  plan: null,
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
  priceBand: { minPaise: 14_000, maxPaise: 14_800 },
  issuePricePaise: null,
  lotSize: 101,
  minInvestmentPaise: null,
  issueSizeCrore: "708.02",
  gmp: { premiumPaise: -1_250, percentage: "-8.45", observedAt: null },
  subscriptionTotalTimes: null,
  listing: null,
  provenance: { provider: "ipoguru", providerRef: "fixture-alpha", sourceUrl: null },
};
const catalogue = { data: [ipo], page: { page: 1, pageSize: 10, totalItems: 1, totalPages: 1 }, source };

describe("research wire contract", () => {
  it("accepts a valid catalogue, keeping signed GMP and nulls", () => {
    const parsed = parseResearchCatalogue(catalogue);
    expect(parsed.data[0]!.gmp).toEqual({ premiumPaise: -1_250, percentage: "-8.45", observedAt: null });
    expect(parsed.data[0]!.minInvestmentPaise).toBeNull();
  });

  it.each([
    ["float paise", { ...ipo, lotSize: 1.5 }],
    ["inverted band", { ...ipo, priceBand: { minPaise: 2, maxPaise: 1 } }],
    ["bad board", { ...ipo, board: "debt" }],
    ["bad id", { ...ipo, id: "demo-mb-01" }],
    ["bad date", { ...ipo, openDate: "20/11/2026" }],
    ["number as decimal text", { ...ipo, issueSizeCrore: 708.02 }],
    ["missing field", Object.fromEntries(Object.entries(ipo).filter(([k]) => k !== "gmp"))],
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
        subscription: { status: "not-in-plan" },
        gmpHistory: { status: "available", value: [{ date: "2026-11-20", premiumPaise: null, percentage: null }] },
      },
      source,
    };
    expect(parseResearchDetail(detail).data.gmpHistory).toEqual({
      status: "available",
      value: [{ date: "2026-11-20", premiumPaise: null, percentage: null }],
    });
    expect(() =>
      parseResearchDetail({ ...detail, data: { ...detail.data, subscription: { status: "empty" } } }),
    ).toThrow(ResearchContractError);
  });

  it("formats signed paise exactly", () => {
    expect(formatSignedPaise(750)).toBe("₹7.50");
    expect(formatSignedPaise(3_200)).toBe("₹32");
    expect(formatSignedPaise(-1_250)).toBe("-₹12.50");
    expect(formatSignedPaise(0)).toBe("₹0");
    expect(formatSignedPaise(10_000_005)).toBe("₹1,00,000.05");
  });
});
