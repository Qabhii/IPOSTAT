/**
 * Provider contract tests: IPO Guru v2 documented example responses
 * (test/fixtures/ipoguru, test-only) through validation and normalization.
 */
import { readFileSync } from "node:fs";
import { describe, expect, it } from "vitest";
import { toDecimalText, toPaise } from "../../../src/modules/ingest/decimal.ts";
import {
  INTERNAL_IPO_ID,
  InvalidProviderResponse,
  internalIpoId,
  parseCatalogue,
  parseDetail,
  parseGmpHistory,
  parseSubscription,
} from "../../../src/modules/legacy-gmp/ipoguru/normalize.ts";

function fixture(name: string): Record<string, unknown> {
  return JSON.parse(readFileSync(new URL(`../../fixtures/ipoguru/${name}.json`, import.meta.url), "utf8")) as Record<
    string,
    unknown
  >;
}

function catalogueWith(rows: unknown[]) {
  return { success: true, plan: "standard", count: rows.length, data: rows };
}

const baseRow = () => structuredClone((fixture("catalogue").data as unknown[])[0]) as Record<string, unknown>;

describe("exact decimal conversion", () => {
  it("converts rupee text and numbers to integer paise exactly", () => {
    expect(toPaise("7.5")).toEqual({ ok: true, value: 750 });
    expect(toPaise("1,00,000.05")).toEqual({ ok: true, value: 10_000_005 });
    expect(toPaise(155.5)).toEqual({ ok: true, value: 15_550 });
    expect(toPaise(0.1)).toEqual({ ok: true, value: 10 });
    expect(toPaise("-12")).toEqual({ ok: true, value: -1_200 });
    expect(toPaise("+3.25")).toEqual({ ok: true, value: 325 });
  });

  it("keeps zero distinct from missing", () => {
    expect(toPaise("0")).toEqual({ ok: true, value: 0 });
    expect(toPaise("-0")).toEqual({ ok: true, value: 0 });
    expect(toPaise(null)).toEqual({ ok: true, value: null });
    expect(toPaise("")).toEqual({ ok: true, value: null });
    expect(toPaise("  ")).toEqual({ ok: true, value: null });
  });

  it("rejects, never rounds, values that are not exact rupees", () => {
    for (const bad of ["7.555", "1e3", "abc", "7.5.1", "₹7", Number.NaN, Infinity, {}, true, "9".repeat(30)]) {
      expect(toPaise(bad)).toEqual({ ok: false });
    }
  });

  it("canonicalizes dimensionless decimals as text", () => {
    expect(toDecimalText("071.250")).toEqual({ ok: true, value: "71.25" });
    expect(toDecimalText(-10.14)).toEqual({ ok: true, value: "-10.14" });
    expect(toDecimalText("0.00")).toEqual({ ok: true, value: "0" });
    expect(toDecimalText("")).toEqual({ ok: true, value: null });
    expect(toDecimalText("1.23456")).toEqual({ ok: false });
  });
});

describe("GET /ipos (catalogue)", () => {
  it("normalizes the documented example exactly", () => {
    const { plan, records, quarantined } = parseCatalogue(fixture("catalogue"));
    expect(plan).toBe("standard");
    expect(quarantined).toEqual([]);
    expect(records).toHaveLength(1);
    const r = records[0]!;
    expect(r.id).toMatch(INTERNAL_IPO_ID);
    expect(r).toMatchObject({
      name: "Varmora Granito",
      board: "mainboard",
      status: "open",
      datesAnnounced: true,
      openDate: "2026-09-22",
      closeDate: "2026-09-24",
      allotmentDate: "2026-09-25",
      listingDate: "2026-09-29",
      priceBand: { minPaise: 14_000, maxPaise: 14_800 },
      issuePricePaise: 14_800,
      lotSize: 101,
      minInvestmentPaise: 1_494_800,
      issueSizeCrore: "708.02",
      gmp: { premiumPaise: 750, percentage: "5.07", observedAt: "2026-09-22T07:06:09.000Z" },
      subscriptionTotalTimes: "0.07",
      listing: null,
      provenance: {
        provider: "ipoguru",
        providerRef: "varmora-granito-ipo",
        sourceUrl: "https://www.ipoguru.in/ipo/varmora-granito-ipo",
      },
    });
  });

  it("keeps signed and zero GMP, and treats a null premium as no reading", () => {
    const negative = { ...baseRow(), slug: "a-ipo", gmp: { price: "-12.5", percentage: "-8.45", updated_at: null } };
    const zero = { ...baseRow(), slug: "b-ipo", gmp: { price: "0", percentage: "0", updated_at: null } };
    const missing = { ...baseRow(), slug: "c-ipo", gmp: { price: null, percentage: null, updated_at: null } };
    const { records } = parseCatalogue(catalogueWith([negative, zero, missing]));
    const bySlug = Object.fromEntries(records.map((r) => [r.provenance.providerRef, r]));
    expect(bySlug["a-ipo"]!.gmp).toEqual({ premiumPaise: -1_250, percentage: "-8.45", observedAt: null });
    expect(bySlug["b-ipo"]!.gmp).toEqual({ premiumPaise: 0, percentage: "0", observedAt: null });
    expect(bySlug["c-ipo"]!.gmp).toBeNull();
  });

  it("maps is_listed to listed and accepts unannounced (dates_tba) issues with null terms", () => {
    const listed = { ...baseRow(), slug: "l-ipo", status: "Closed", is_listed: true, listing_price: "124", listing_gain_percent: -10.14 };
    const tba = {
      ...baseRow(),
      slug: "t-ipo",
      status: "Upcoming",
      dates_tba: true,
      open_date: null,
      close_date: null,
      allotment_date: null,
      listing_date: null,
      price_min: null,
      price_max: null,
      issue_price: null,
      lot_size: null,
      min_investment: null,
    };
    const { records, quarantined } = parseCatalogue(catalogueWith([listed, tba]));
    expect(quarantined).toEqual([]);
    const bySlug = Object.fromEntries(records.map((r) => [r.provenance.providerRef, r]));
    expect(bySlug["l-ipo"]!.status).toBe("listed");
    expect(bySlug["l-ipo"]!.listing).toEqual({ listingPricePaise: 12_400, listingGainPercent: "-10.14" });
    expect(bySlug["t-ipo"]).toMatchObject({ status: "upcoming", datesAnnounced: false, priceBand: null, lotSize: null });
  });

  it("never marks an IPO listed from the date alone: is_listed without a listing result stays closed", () => {
    const pending = { ...baseRow(), slug: "pending-ipo", status: "Closed", is_listed: true, listing_price: null, listing_gain_percent: null };
    const confirmed = { ...baseRow(), slug: "confirmed-ipo", status: "Closed", is_listed: true, listing_price: "124", listing_gain_percent: -10.14 };
    const { records } = parseCatalogue(catalogueWith([pending, confirmed]));
    const bySlug = Object.fromEntries(records.map((r) => [r.provenance.providerRef, r]));
    expect(bySlug["pending-ipo"]).toMatchObject({ status: "closed", listingConfirmed: false, listingDate: "2026-09-29" });
    expect(bySlug["confirmed-ipo"]).toMatchObject({ status: "listed", listingConfirmed: true });
  });

  it("quarantines malformed and contradictory rows without failing the catalogue", () => {
    const good = baseRow();
    const rows = [
      good,
      { ...baseRow(), slug: "bad-date-ipo", open_date: "22/09/2026" },
      { ...baseRow(), slug: "bad-board-ipo", type: "Debt" },
      { ...baseRow(), slug: "half-band-ipo", price_min: null },
      { ...baseRow(), slug: "inverted-ipo", price_min: 150, price_max: 148 },
      { ...baseRow(), slug: "fraction-ipo", gmp: { price: "7.555", percentage: null, updated_at: null } },
      { ...baseRow(), slug: "close-before-open-ipo", open_date: "2026-09-25", close_date: "2026-09-24" },
      { ...baseRow(), slug: "BAD SLUG" },
      { ...baseRow(), slug: "evil-ipo", web_url: "https://evil.example/ipo" },
      { ...baseRow(), slug: "dup-ipo" },
      { ...baseRow(), slug: "dup-ipo", name: "Different name" },
      "not an object",
    ];
    const { records, quarantined } = parseCatalogue(catalogueWith(rows));
    expect(records.map((r) => r.provenance.providerRef)).toEqual(["varmora-granito-ipo"]);
    expect(quarantined.map((q) => q.slug).sort()).toEqual(
      [
        "bad-date-ipo",
        "bad-board-ipo",
        "half-band-ipo",
        "inverted-ipo",
        "fraction-ipo",
        "close-before-open-ipo",
        null,
        "evil-ipo",
        "dup-ipo",
        null,
      ].sort(),
    );
    // Quarantine records carry slugs and issue codes only, never values.
    expect(JSON.stringify(quarantined)).not.toContain("Different name");
    expect(JSON.stringify(quarantined)).not.toContain("7.555");
  });

  it("rejects an unusable envelope as a whole", () => {
    expect(() => parseCatalogue({ success: false, error: "invalid_key" })).toThrow(InvalidProviderResponse);
    expect(() => parseCatalogue({ success: true, data: {} })).toThrow(InvalidProviderResponse);
    expect(() => parseCatalogue(null)).toThrow(InvalidProviderResponse);
  });

  it("derives a stable, opaque internal id from the provider slug", () => {
    expect(internalIpoId("varmora-granito-ipo")).toBe(internalIpoId("varmora-granito-ipo"));
    expect(internalIpoId("varmora-granito-ipo")).not.toBe(internalIpoId("skyways-air-services-ipo"));
    expect(internalIpoId("x")).toMatch(INTERNAL_IPO_ID);
    expect(internalIpoId("varmora-granito-ipo")).not.toContain("varmora");
  });
});

describe("GET /ipos/{slug} (detail)", () => {
  it("normalizes the documented example, including a negative listing gain", () => {
    const { plan, record } = parseDetail(fixture("detail"));
    expect(plan).toBe("basic");
    expect(record).toMatchObject({
      name: "Skyways Air Services",
      board: "mainboard",
      status: "listed",
      openDate: "2026-08-24",
      refundDate: "2026-08-31",
      creditToDematDate: "2026-08-31",
      priceBand: { minPaise: 13_100, maxPaise: 13_800 },
      issuePricePaise: 13_800,
      faceValuePaise: 1_000,
      lotSize: 100,
      minInvestmentPaise: 1_380_000,
      issueSizeCrore: "582.8",
      saleType: "Fresh capital cum OFS",
      exchanges: "BSE, NSE",
      nseSymbol: "SKYWAYS.NS",
      bseScripCode: "7903",
      gmp: null,
      subscriptionTotalTimes: null,
      listing: { listingPricePaise: 12_400, listingGainPercent: "-10.14" },
    });
  });

  it("rejects a detail document that fails validation", () => {
    const body = fixture("detail");
    (body.data as Record<string, unknown>).timeline = { open_date: "yesterday" };
    expect(() => parseDetail(body)).toThrow(InvalidProviderResponse);
  });
});

describe("GET /ipos/{slug}/gmp/history", () => {
  it("returns the day-wise trend, oldest first, using the parsed twin", () => {
    expect(parseGmpHistory(fixture("gmp-history"))).toEqual([
      { date: "2026-08-31", premiumPaise: 3_200, percentage: "23.19" },
    ]);
  });

  it("keeps a day without a numeric premium as null (a gap), never zero, and sorts by date", () => {
    const body = fixture("gmp-history");
    (body.data as { trend: unknown[] }).trend = [
      { date: "2026-09-02", price: "30", price_value: 30, percentage: null },
      { date: "2026-08-31", price: null, price_value: null, percentage: null },
      { date: "2026-09-01", price: "0", price_value: 0, percentage: "0" },
    ];
    expect(parseGmpHistory(body)).toEqual([
      { date: "2026-08-31", premiumPaise: null, percentage: null },
      { date: "2026-09-01", premiumPaise: 0, percentage: "0" },
      { date: "2026-09-02", premiumPaise: 3_000, percentage: null },
    ]);
  });

  it("rejects duplicate days as contradictory", () => {
    const body = fixture("gmp-history");
    const point = { date: "2026-08-31", price: "32", price_value: 32, percentage: null };
    (body.data as { trend: unknown[] }).trend = [point, { ...point, price_value: 40 }];
    expect(() => parseGmpHistory(body)).toThrow(InvalidProviderResponse);
  });
});

describe("GET /ipos/{slug}/subscription", () => {
  it("keeps only the published categories, with the observation time", () => {
    expect(parseSubscription(fixture("subscription"))).toEqual({
      observedAt: "2026-09-01T13:01:00.000Z",
      categories: [{ key: "QIB", label: "Qualified Institutional Buyers (QIB)", times: "139.69" }],
    });
  });

  it("treats a blank published multiple as unknown, not zero", () => {
    const body = fixture("subscription");
    (body.data as { categories: unknown[] }).categories = [
      { key: "RETAIL", label: "Retail", times: "", times_value: null },
      { key: "EMPLOYEE", label: "Employee", times: "0", times_value: 0 },
    ];
    expect(parseSubscription(body).categories).toEqual([
      { key: "RETAIL", label: "Retail", times: null },
      { key: "EMPLOYEE", label: "Employee", times: "0" },
    ]);
  });
});
