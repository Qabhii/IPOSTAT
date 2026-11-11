import { describe, expect, it } from "vitest";
import type { GmpObservation, IpoSummary } from "./ipo";
import { availableAt, parseInrToPaise, unavailable } from "./money";
import {
  compareOptionalStrings,
  DEFAULT_PAGE_SIZE,
  explorerQueryToSearchParams,
  filterIpos,
  MAX_PAGE_SIZE,
  paginate,
  parseExplorerQuery,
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

describe("sortGmpHistoryChronologically", () => {
  function gmp(ipoId: string, value: string | null, observedAt?: string): GmpObservation {
    return {
      ipoId,
      gmp: value === null || !observedAt ? unavailable("test fixture") : availableAt(parseInrToPaise(value), observedAt),
      methodologyNote: "test",
      isSynthetic: true,
    };
  }

  it("sorts chronologically ascending regardless of input order", () => {
    const observations = [
      gmp("x", "20.00", "2026-11-12T00:00:00+05:30"),
      gmp("x", "10.00", "2026-11-10T00:00:00+05:30"),
      gmp("x", "15.00", "2026-11-11T00:00:00+05:30"),
    ];
    const sorted = sortGmpHistoryChronologically(observations);
    expect(sorted.map((o) => (o.gmp.status === "available" ? o.gmp.observedAt : null))).toEqual([
      "2026-11-10T00:00:00+05:30",
      "2026-11-11T00:00:00+05:30",
      "2026-11-12T00:00:00+05:30",
    ]);
  });

  it("puts unavailable (no timestamp) observations last, never treating them as zero", () => {
    const observations = [
      gmp("x", null),
      gmp("x", "10.00", "2026-11-10T00:00:00+05:30"),
    ];
    const sorted = sortGmpHistoryChronologically(observations);
    expect(sorted[0]?.gmp.status).toBe("available");
    expect(sorted[1]?.gmp.status).toBe("unavailable");
  });

  it("breaks duplicate-timestamp ties deterministically by original array position", () => {
    const observations = [
      gmp("x", "10.00", "2026-11-10T00:00:00+05:30"),
      gmp("x", "11.00", "2026-11-10T00:00:00+05:30"),
    ];
    const sorted = sortGmpHistoryChronologically(observations);
    expect(sorted.map((o) => (o.gmp.status === "available" ? o.gmp.value : null))).toEqual([10_00, 11_00]);

    // Same inputs, same order, every time — not engine- or call-dependent.
    const sortedAgain = sortGmpHistoryChronologically(observations);
    expect(sortedAgain).toEqual(sorted);
  });
});
