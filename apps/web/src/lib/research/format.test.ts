import { describe, expect, it } from "vitest";
import { fixtureIpo } from "@/test-support/researchFixtures";
import { basisNote, formatCrore, minimumOutlay } from "./format";

describe("research formatting", () => {
  it("groups issue sizes the Indian way and keeps the published decimals", () => {
    expect(formatCrore("3409.5")).toBe("₹3,409.5 Cr");
    expect(formatCrore("39.0096")).toBe("₹39.0096 Cr");
    expect(formatCrore("123456")).toBe("₹1,23,456 Cr");
  });

  it("prefers the stated minimum investment, else calculates it, else leaves it unknown", () => {
    expect(minimumOutlay(fixtureIpo())).toEqual({ paise: 1_494_800, calculated: false });
    expect(minimumOutlay(fixtureIpo({ minInvestmentPaise: null, issuePricePaise: 14_000 }))).toEqual({ paise: 1_414_000, calculated: true });
    expect(minimumOutlay(fixtureIpo({ minInvestmentPaise: null, lotSize: null }))).toBeNull();
    expect(minimumOutlay(fixtureIpo({ minInvestmentPaise: null, priceBand: null }))).toBeNull();
  });

  it("marks only scheduled dates as planned", () => {
    expect([basisNote("scheduled"), basisNote("confirmed"), basisNote(null)]).toEqual(["planned", null, null]);
  });
});
