import { describe, expect, it } from "vitest";
import type { GmpObservation, IpoSummary, PriceBandRevision } from "./ipo";
import { available, parseInrToPaise, unavailableValue } from "./money";
import {
  compareInstants,
  compareOptionalStrings,
  DEFAULT_PAGE_SIZE,
  explorerQueryToSearchParams,
  filterIpos,
  MAX_PAGE_SIZE,
  MAX_SEARCH_LENGTH,
  paginate,
  parseExplorerQuery,
  selectLatestPriceBand,
  sortGmpHistoryChronologically,
  sortIpos,
} from "./query";

function ipo(overrides: Partial<IpoSummary>): IpoSummary {
  return {
    id: "demo-00",
    name: "Demo",
    offeringType: "mainboard",
    status: "open",
    openDate: "2026-11-10",
    closeDate: "2026-11-13",
    lotSize: 10,
    isSynthetic: true,
    asOf: "2026-11-12T00:00:00+05:30",
    ...overrides,
  };
}

describe("parseExplorerQuery", () => {
  it("defaults every field when given no input", () => {
    const query = parseExplorerQuery({});
    expect(query).toEqual({
      offeringType: "all",
      status: "all",
      search: "",
      sortBy: "openDate",
      sortDirection: "desc",
      page: 1,
      pageSize: DEFAULT_PAGE_SIZE,
    });
  });

  it("accepts valid values", () => {
    const query = parseExplorerQuery({
      offeringType: "sme",
      status: "listed",
      search: "  demo   corp  ",
      sortBy: "name",
      sortDirection: "asc",
      page: "3",
      pageSize: "20",
    });
    expect(query.offeringType).toBe("sme");
    expect(query.status).toBe("listed");
    expect(query.search).toBe("demo corp");
    expect(query.sortBy).toBe("name");
    expect(query.sortDirection).toBe("asc");
    expect(query.page).toBe(3);
    expect(query.pageSize).toBe(20);
  });

  it("rejects invalid enum values back to their default rather than passing them through", () => {
    const query = parseExplorerQuery({
      offeringType: "crypto",
      status: "pending",
      sortBy: "price",
      sortDirection: "sideways",
    });
    expect(query.offeringType).toBe("all");
    expect(query.status).toBe("all");
    expect(query.sortBy).toBe("openDate");
    expect(query.sortDirection).toBe("desc");
  });

  it("clamps out-of-range page/pageSize instead of passing them through unchecked", () => {
    expect(parseExplorerQuery({ page: "-5" }).page).toBe(1);
    expect(parseExplorerQuery({ page: "0" }).page).toBe(1);
    expect(parseExplorerQuery({ page: "abc" }).page).toBe(1);
    expect(parseExplorerQuery({ pageSize: "0" }).pageSize).toBe(1);
    expect(parseExplorerQuery({ pageSize: "9999" }).pageSize).toBe(MAX_PAGE_SIZE);
    expect(parseExplorerQuery({ pageSize: "not-a-number" }).pageSize).toBe(DEFAULT_PAGE_SIZE);
  });

  it("takes the first value when a param repeats (array form)", () => {
    expect(parseExplorerQuery({ offeringType: ["sme", "mainboard"] }).offeringType).toBe("sme");
  });

  it("rejects a page/pageSize value with trailing garbage rather than truncating it (M2 additional correction 1)", () => {
    // Number.parseInt("2junk", 10) === 2 and Number.parseInt("5e1", 10) === 5 —
    // both would silently "succeed" with the wrong value under a naive
    // parseInt-based validator. Both must fall back to the default instead.
    expect(parseExplorerQuery({ page: "2junk" }).page).toBe(1);
    expect(parseExplorerQuery({ pageSize: "5e1" }).pageSize).toBe(DEFAULT_PAGE_SIZE);
    expect(parseExplorerQuery({ page: "3.5" }).page).toBe(1);
    expect(parseExplorerQuery({ pageSize: "0x10" }).pageSize).toBe(DEFAULT_PAGE_SIZE);
  });

  it("caps an arbitrarily long search value instead of carrying it through unbounded (M2 additional correction 2)", () => {
    const tooLong = "a".repeat(MAX_SEARCH_LENGTH + 50);
    const query = parseExplorerQuery({ search: tooLong });
    expect(query.search.length).toBe(MAX_SEARCH_LENGTH);
    expect(query.search).toBe("a".repeat(MAX_SEARCH_LENGTH));
  });

  it("enforces the search length cap even via a direct URL-style request, not just well-behaved input", () => {
    const raw: Record<string, string> = { search: "x".repeat(10_000) };
    expect(parseExplorerQuery(raw).search.length).toBeLessThanOrEqual(MAX_SEARCH_LENGTH);
  });
});

describe("explorerQueryToSearchParams", () => {
  it("omits default values for cleaner links", () => {
    const params = explorerQueryToSearchParams({
      offeringType: "all",
      status: "all",
      search: "",
      sortBy: "openDate",
      sortDirection: "desc",
      page: 1,
      pageSize: DEFAULT_PAGE_SIZE,
    });
    expect(params.toString()).toBe("");
  });

  it("includes only the non-default values", () => {
    const params = explorerQueryToSearchParams({ offeringType: "sme", page: 2 });
    expect(params.get("offeringType")).toBe("sme");
    expect(params.get("page")).toBe("2");
    expect(params.get("status")).toBeNull();
  });
});

describe("filterIpos", () => {
  const ipos = [
    ipo({ id: "a", name: "Alpha Mainboard", offeringType: "mainboard", status: "open" }),
    ipo({ id: "b", name: "Beta SME", offeringType: "sme", status: "closed" }),
    ipo({ id: "c", name: "Gamma Mainboard", offeringType: "mainboard", status: "listed" }),
  ];

  it("filters by offering type", () => {
    const base = parseExplorerQuery({ offeringType: "sme" });
    expect(filterIpos(ipos, base).map((i) => i.id)).toEqual(["b"]);
  });

  it("filters by status", () => {
    const base = parseExplorerQuery({ status: "listed" });
    expect(filterIpos(ipos, base).map((i) => i.id)).toEqual(["c"]);
  });

  it("matches search case-insensitively and trims/normalizes whitespace", () => {
    const base = parseExplorerQuery({ search: "  ALPHA   mainboard  " });
    expect(filterIpos(ipos, base).map((i) => i.id)).toEqual(["a"]);
  });

  it("returns an empty array when nothing matches, never throwing", () => {
    const base = parseExplorerQuery({ search: "nonexistent" });
    expect(filterIpos(ipos, base)).toEqual([]);
  });
});

describe("compareOptionalStrings", () => {
  it("always sorts a missing value after a defined one, regardless of direction", () => {
    expect(compareOptionalStrings(undefined, "2026-11-10", "asc")).toBeGreaterThan(0);
    expect(compareOptionalStrings(undefined, "2026-11-10", "desc")).toBeGreaterThan(0);
    expect(compareOptionalStrings("2026-11-10", undefined, "asc")).toBeLessThan(0);
    expect(compareOptionalStrings("2026-11-10", undefined, "desc")).toBeLessThan(0);
  });

  it("returns 0 for equal or both-missing values, leaving tiebreaking to the caller", () => {
    expect(compareOptionalStrings(undefined, undefined, "asc")).toBe(0);
    expect(compareOptionalStrings("x", "x", "asc")).toBe(0);
  });
});

describe("sortIpos", () => {
  it("sorts deterministically and breaks ties by id, independent of input order", () => {
    const ipos = [
      ipo({ id: "b", openDate: "2026-11-10" }),
      ipo({ id: "a", openDate: "2026-11-10" }),
      ipo({ id: "c", openDate: "2026-11-12" }),
    ];
    const sorted = sortIpos(ipos, "openDate", "asc");
    expect(sorted.map((i) => i.id)).toEqual(["a", "b", "c"]);

    const reversedInput = [...ipos].reverse();
    expect(sortIpos(reversedInput, "openDate", "asc").map((i) => i.id)).toEqual(["a", "b", "c"]);
  });

  it("produces the same relative order for a missing value regardless of asc/desc", () => {
    const ipos = [
      ipo({ id: "defined", openDate: "2026-11-10" }),
      ipo({ id: "missing", openDate: undefined as unknown as string }),
    ];
    expect(sortIpos(ipos, "openDate", "asc").map((i) => i.id)).toEqual(["defined", "missing"]);
    expect(sortIpos(ipos, "openDate", "desc").map((i) => i.id)).toEqual(["defined", "missing"]);
  });
});

describe("paginate", () => {
  it("slices items for the requested page", () => {
    const items = Array.from({ length: 25 }, (_, i) => i);
    const page2 = paginate(items, 2, 10);
    expect(page2.items).toEqual([10, 11, 12, 13, 14, 15, 16, 17, 18, 19]);
    expect(page2.totalItems).toBe(25);
    expect(page2.totalPages).toBe(3);
  });

  it("clamps a page beyond the last page down to the last page, rather than returning empty", () => {
    const items = Array.from({ length: 5 }, (_, i) => i);
    const result = paginate(items, 99, 10);
    expect(result.page).toBe(1);
    expect(result.items).toEqual([0, 1, 2, 3, 4]);
  });

  it("handles an empty input without dividing by zero or erroring", () => {
    const result = paginate([], 1, 10);
    expect(result.items).toEqual([]);
    expect(result.totalPages).toBe(1);
  });
});

describe("compareInstants (M2-02)", () => {
  it("compares actual UTC instants, not ISO string order", () => {
    // 03:30 UTC == "...T03:30:00+00:00". 04:00 in +05:30 == "...T04:00:00+05:30"
    // == 22:30 UTC the *previous* day — earlier, even though the string
    // "04:00...+05:30" sorts after "03:30...+00:00" lexicographically.
    const earlierUtc = "2026-01-01T03:30:00+00:00";
    const earlierLocal = "2026-01-01T04:00:00+05:30";
    expect(compareInstants(earlierLocal, earlierUtc, "asc")).toBeLessThan(0);
    expect(compareInstants(earlierUtc, earlierLocal, "asc")).toBeGreaterThan(0);
    // Confirms string order really is misleading here: lexicographically
    // "T04:00...+05:30" > "T03:30...+00:00" even though the first instant
    // is chronologically *earlier* — the opposite of the correct answer.
    expect(earlierLocal > earlierUtc).toBe(true);
  });

  it("treats equal instants expressed with different offsets as equal", () => {
    expect(compareInstants("2026-01-01T03:30:00+00:00", "2026-01-01T09:00:00+05:30", "asc")).toBe(0);
  });

  it("defines a deterministic policy for an invalid/unparseable timestamp: always sorts last", () => {
    expect(compareInstants("not-a-date", "2026-01-01T00:00:00Z", "asc")).toBeGreaterThan(0);
    expect(compareInstants("not-a-date", "2026-01-01T00:00:00Z", "desc")).toBeGreaterThan(0);
    expect(compareInstants("2026-01-01T00:00:00Z", "not-a-date", "asc")).toBeLessThan(0);
    expect(compareInstants("not-a-date", "also-not-a-date", "asc")).toBe(0);
  });
});

describe("sortGmpHistoryChronologically", () => {
  function gmp(ipoId: string, observedAt: string, value: string | null): GmpObservation {
    return {
      ipoId,
      observedAt,
      gmp: value === null ? unavailableValue("test fixture") : available(parseInrToPaise(value)),
      methodologyNote: "test",
      isSynthetic: true,
    };
  }

  it("sorts chronologically ascending regardless of input order", () => {
    const observations = [
      gmp("x", "2026-11-12T00:00:00+05:30", "20.00"),
      gmp("x", "2026-11-10T00:00:00+05:30", "10.00"),
      gmp("x", "2026-11-11T00:00:00+05:30", "15.00"),
    ];
    const sorted = sortGmpHistoryChronologically(observations);
    expect(sorted.map((o) => o.observedAt)).toEqual([
      "2026-11-10T00:00:00+05:30",
      "2026-11-11T00:00:00+05:30",
      "2026-11-12T00:00:00+05:30",
    ]);
  });

  it("compares by actual instant, not string order, across differing offsets (M2-02)", () => {
    const observations = [
      gmp("x", "2026-01-01T04:00:00+05:30", "20.00"), // earlier instant
      gmp("x", "2026-01-01T03:30:00+00:00", "10.00"), // later instant
    ];
    const sorted = sortGmpHistoryChronologically(observations);
    expect(sorted.map((o) => (o.gmp.status === "available" ? o.gmp.value : null))).toEqual([20_00, 10_00]);
  });

  it("never treats a missing observation as zero, and preserves its temporal position instead of moving it to the end (M2-03)", () => {
    const observations = [
      gmp("x", "2026-11-10T00:00:00+05:30", "10.00"), // available
      gmp("x", "2026-11-11T00:00:00+05:30", null), // unavailable, mid-sequence
      gmp("x", "2026-11-12T00:00:00+05:30", "12.00"), // available
    ];
    const sorted = sortGmpHistoryChronologically(observations);
    expect(sorted.map((o) => o.gmp.status)).toEqual(["available", "unavailable", "available"]);
    expect(sorted.map((o) => o.observedAt)).toEqual([
      "2026-11-10T00:00:00+05:30",
      "2026-11-11T00:00:00+05:30",
      "2026-11-12T00:00:00+05:30",
    ]);
  });

  it("breaks duplicate-timestamp ties deterministically by original array position", () => {
    const observations = [
      gmp("x", "2026-11-10T00:00:00+05:30", "10.00"),
      gmp("x", "2026-11-10T00:00:00+05:30", "11.00"),
    ];
    const sorted = sortGmpHistoryChronologically(observations);
    expect(sorted.map((o) => (o.gmp.status === "available" ? o.gmp.value : null))).toEqual([10_00, 11_00]);

    // Same inputs, same order, every time — not engine- or call-dependent.
    const sortedAgain = sortGmpHistoryChronologically(observations);
    expect(sortedAgain).toEqual(sorted);
  });

  it("sorts an invalid observedAt deterministically to the end rather than erroring", () => {
    const observations = [
      gmp("x", "not-a-timestamp", "99.00"),
      gmp("x", "2026-11-10T00:00:00+05:30", "10.00"),
    ];
    const sorted = sortGmpHistoryChronologically(observations);
    expect(sorted[0]?.observedAt).toBe("2026-11-10T00:00:00+05:30");
    expect(sorted[1]?.observedAt).toBe("not-a-timestamp");
  });
});

describe("selectLatestPriceBand (M2-04)", () => {
  function band(revisionId: string, revisedAt: string): PriceBandRevision {
    return {
      ipoId: "x",
      revisionId,
      priceLow: parseInrToPaise("100.00"),
      priceHigh: parseInrToPaise("110.00"),
      revisedAt,
      isSynthetic: true,
    };
  }

  it("selects the latest revision by timestamp, regardless of array order", () => {
    const shuffled = [
      band("rev-2", "2026-11-05T00:00:00+05:30"),
      band("rev-3", "2026-11-09T00:00:00+05:30"), // actually latest, placed first-in-time but mid-array
      band("rev-1", "2026-11-01T00:00:00+05:30"),
    ];
    expect(selectLatestPriceBand(shuffled)?.revisionId).toBe("rev-3");

    // Same revisions, different array order — same answer.
    const reversed = [...shuffled].reverse();
    expect(selectLatestPriceBand(reversed)?.revisionId).toBe("rev-3");
  });

  it("never depends on array insertion order even when the last element isn't the latest", () => {
    const bands = [
      band("rev-1", "2026-11-09T00:00:00+05:30"), // latest, but first in the array
      band("rev-2", "2026-11-01T00:00:00+05:30"),
    ];
    expect(selectLatestPriceBand(bands)?.revisionId).toBe("rev-1");
  });

  it("breaks an exact-timestamp tie deterministically by revisionId, not array position", () => {
    const sameInstant = "2026-11-09T00:00:00+05:30";
    const bands = [band("rev-a", sameInstant), band("rev-b", sameInstant)];
    expect(selectLatestPriceBand(bands)?.revisionId).toBe("rev-b");
    expect(selectLatestPriceBand([...bands].reverse())?.revisionId).toBe("rev-b");
  });

  it("excludes a revision with an invalid revisedAt from candidacy, never silently selecting it", () => {
    const bands = [
      band("rev-1", "2026-11-01T00:00:00+05:30"),
      band("rev-corrupt", "not-a-real-timestamp"),
    ];
    // rev-corrupt would otherwise "win" by naive array-last-element logic.
    expect(selectLatestPriceBand(bands)?.revisionId).toBe("rev-1");
  });

  it("returns undefined, not a corrupt entry, when every revision is invalid or the array is empty", () => {
    expect(selectLatestPriceBand([band("rev-corrupt", "garbage")])).toBeUndefined();
    expect(selectLatestPriceBand([])).toBeUndefined();
  });
});
