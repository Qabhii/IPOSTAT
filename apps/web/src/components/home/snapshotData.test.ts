import {
  available,
  parseInrToPaise,
  SYNTHETIC_GMP,
  SYNTHETIC_IPOS,
  SYNTHETIC_SUBSCRIPTIONS,
  unavailableValue,
  type GmpObservation,
} from "@ipo-stat/contracts";
import { describe, expect, it } from "vitest";
import { formatCalendarDate, formatInrCompact, formatMultiple, formatPriceBand, formatTimestamp } from "@/lib/format";
import {
  highestLatestGmpRows,
  latestAvailableGmp,
  subscriptionRows,
  upcomingRows,
} from "./snapshotData";

function obs(observedAt: string, value: string | null): GmpObservation {
  return {
    ipoId: "x",
    observedAt,
    gmp: value === null ? unavailableValue("test") : available(parseInrToPaise(value)),
    methodologyNote: "test",
    isSynthetic: true,
  };
}

describe("latestAvailableGmp", () => {
  it("returns the most recent observation that has a value, skipping a later unavailable one", () => {
    const result = latestAvailableGmp([
      obs("2026-11-12T12:00:00+05:30", null),
      obs("2026-11-10T12:00:00+05:30", "10.00"),
      obs("2026-11-11T12:00:00+05:30", "12.00"),
    ]);
    expect(result).toEqual({ value: 12_00, observedAt: "2026-11-11T12:00:00+05:30" });
  });

  it("returns undefined, not zero, when no observation has a value", () => {
    expect(latestAvailableGmp([obs("2026-11-10T12:00:00+05:30", null)])).toBeUndefined();
    expect(latestAvailableGmp([])).toBeUndefined();
  });
});

describe("highestLatestGmpRows", () => {
  it("ranks by latest available GMP, descending, and only includes IPOs that have one", () => {
    const rows = highestLatestGmpRows(50);
    for (let i = 1; i < rows.length; i += 1) {
      expect(rows[i - 1]!.latestGmp.value).toBeGreaterThanOrEqual(rows[i]!.latestGmp.value);
    }
    const withoutAnyGmp = SYNTHETIC_IPOS.filter(
      (ipo) => !SYNTHETIC_GMP.some((o) => o.ipoId === ipo.id && o.gmp.status === "available"),
    );
    expect(withoutAnyGmp.length).toBeGreaterThan(0);
    for (const ipo of withoutAnyGmp) {
      expect(rows.some((row) => row.ipo.id === ipo.id)).toBe(false);
    }
  });

  it("respects the limit", () => {
    expect(highestLatestGmpRows(3)).toHaveLength(3);
  });
});

describe("upcomingRows", () => {
  it("returns only upcoming (draft) IPOs, soonest first", () => {
    const rows = upcomingRows(10);
    expect(rows.length).toBeGreaterThan(0);
    expect(rows.every((row) => row.ipo.status === "draft")).toBe(true);
    for (let i = 1; i < rows.length; i += 1) {
      expect(rows[i - 1]!.ipo.openDate <= rows[i]!.ipo.openDate).toBe(true);
    }
  });
});

describe("subscriptionRows", () => {
  it("keeps unavailable categories as null instead of filling them in", () => {
    const rows = subscriptionRows(20);
    const unavailableInFixtures = SYNTHETIC_SUBSCRIPTIONS.filter(
      (o) => o.subscription.status === "unavailable",
    );
    for (const missing of unavailableInFixtures) {
      const row = rows.find((r) => r.ipo.id === missing.ipoId);
      if (row) expect(row.multiples[missing.category]).toBeNull();
    }
  });

  it("excludes IPOs with no available subscription figure at all", () => {
    for (const row of subscriptionRows(20)) {
      expect(Object.values(row.multiples).some((v) => v !== null)).toBe(true);
    }
  });
});

describe("formatCalendarDate", () => {
  it("formats the written calendar date without timezone conversion", () => {
    expect(formatCalendarDate("2026-11-10")).toBe("10 Nov 2026");
    // 00:30 in +05:30 is the previous day in UTC; the written date must win.
    expect(formatCalendarDate("2026-11-10T00:30:00+05:30")).toBe("10 Nov 2026");
    expect(formatCalendarDate("2026-01-05", { withYear: false })).toBe("5 Jan");
  });

  // Fallback changed by Codex redesign review finding 3: an explicit label
  // instead of echoing the raw string (strict cases live in lib/format.test.ts).
  it("shows the invalid-date label for malformed input rather than inventing a date", () => {
    expect(formatCalendarDate("not a date")).toBe("Invalid date");
    expect(formatCalendarDate("2026-13-01")).toBe("Invalid date");
  });
});

describe("formatTimestamp", () => {
  it("formats the written date and time without converting time zones", () => {
    expect(formatTimestamp("2026-11-05T12:00:00+05:30")).toBe("5 Nov 2026, 12:00 IST");
    expect(formatTimestamp("2026-11-05T00:30:00+05:30")).toBe("5 Nov 2026, 00:30 IST");
    expect(formatTimestamp("2026-11-05T03:30:00Z")).toBe("5 Nov 2026, 03:30 UTC");
    expect(formatTimestamp("2026-11-05T03:30:00-04:00")).toBe("5 Nov 2026, 03:30 UTC-04:00");
  });

  it("shows the invalid-date label for malformed input", () => {
    expect(formatTimestamp("2026-11-05")).toBe("Invalid date");
    expect(formatTimestamp("garbage")).toBe("Invalid date");
    expect(formatTimestamp("2026-13-05T12:00:00Z")).toBe("Invalid date");
  });
});

describe("formatInrCompact", () => {
  it("drops .00 only for whole rupees and never rounds non-zero paise", () => {
    expect(formatInrCompact(parseInrToPaise("1180.00"))).toBe("₹1,180");
    expect(formatInrCompact(parseInrToPaise("18.50"))).toBe("₹18.50");
    expect(formatInrCompact(parseInrToPaise("18.05"))).toBe("₹18.05");
    expect(formatInrCompact(parseInrToPaise("0.01"))).toBe("₹0.01");
  });
});

describe("formatMultiple", () => {
  it("shows whole numbers with one decimal and leaves other values unrounded", () => {
    expect(formatMultiple(1)).toBe("1.0×");
    expect(formatMultiple(2.3)).toBe("2.3×");
    expect(formatMultiple(12.25)).toBe("12.25×");
  });
});

describe("formatPriceBand", () => {
  it("shows a fallback instead of a number when no band exists", () => {
    expect(formatPriceBand(undefined)).toBe("Not yet announced");
  });
});
