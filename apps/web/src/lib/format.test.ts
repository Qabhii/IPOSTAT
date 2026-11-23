import { describe, expect, it } from "vitest";
import {
  SYNTHETIC_GMP,
  SYNTHETIC_IPOS,
  SYNTHETIC_PRICE_BANDS,
  SYNTHETIC_SUBSCRIPTIONS,
} from "@ipo-stat/contracts/testing";
import { INVALID_DATE_LABEL, formatCalendarDate, formatTimestamp } from "./format";
import { daysInMonth, isLeapYear, parseCalendarDate, parseTimestamp } from "./isoDate";

/** Strict date/time validation (Codex redesign review, finding 3). */

describe("leap years and February", () => {
  it.each([
    [2024, true],
    [2026, false],
    [2028, true],
    [1900, false], // divisible by 100, not 400
    [2000, true], // divisible by 400
    [2100, false],
  ])("isLeapYear(%i) is %s", (year, leap) => {
    expect(isLeapYear(year)).toBe(leap);
    expect(daysInMonth(year, 2)).toBe(leap ? 29 : 28);
  });

  it("accepts 29 February only in leap years", () => {
    expect(formatCalendarDate("2028-02-29")).toBe("29 Feb 2028");
    expect(formatCalendarDate("2000-02-29")).toBe("29 Feb 2000");
    expect(formatCalendarDate("2026-02-29")).toBe(INVALID_DATE_LABEL);
    expect(formatCalendarDate("1900-02-29")).toBe(INVALID_DATE_LABEL);
    expect(formatTimestamp("2028-02-29T10:00:00+05:30")).toBe("29 Feb 2028, 10:00 IST");
    expect(formatTimestamp("2026-02-29T10:00:00+05:30")).toBe(INVALID_DATE_LABEL);
  });

  it("rejects 30 February (Codex reproduction) instead of rolling it into March", () => {
    expect(formatCalendarDate("2026-02-30")).toBe(INVALID_DATE_LABEL);
    expect(formatCalendarDate("2028-02-30")).toBe(INVALID_DATE_LABEL);
    expect(formatTimestamp("2026-02-30T00:00:00+05:30")).toBe(INVALID_DATE_LABEL);
    expect(parseCalendarDate("2026-02-30")).toBeUndefined();
  });

  it("rejects other impossible days and months", () => {
    for (const value of ["2026-04-31", "2026-06-31", "2026-09-31", "2026-11-31", "2026-01-32", "2026-01-00", "2026-00-10", "2026-13-01"]) {
      expect(formatCalendarDate(value), value).toBe(INVALID_DATE_LABEL);
    }
    expect(formatCalendarDate("2026-01-31")).toBe("31 Jan 2026");
    expect(formatCalendarDate("2026-12-31")).toBe("31 Dec 2026");
  });
});

describe("time fields", () => {
  it("rejects out-of-range hours, minutes and seconds (including the Codex reproduction)", () => {
    for (const value of [
      "2026-11-05T99:99:00Z",
      "2026-11-05T24:00:00Z",
      "2026-11-05T25:00:00+05:30",
      "2026-11-05T12:60:00Z",
      "2026-11-05T12:00:60Z",
      "2026-11-05T12:00:99.5Z",
    ]) {
      expect(formatTimestamp(value), value).toBe(INVALID_DATE_LABEL);
      expect(formatCalendarDate(value), value).toBe(INVALID_DATE_LABEL);
    }
  });

  it("accepts the boundary values 00:00:00 and 23:59:59", () => {
    expect(formatTimestamp("2026-11-05T00:00:00Z")).toBe("5 Nov 2026, 00:00 UTC");
    expect(formatTimestamp("2026-11-05T23:59:59Z")).toBe("5 Nov 2026, 23:59 UTC");
  });

  it("accepts omitted seconds and fractional seconds", () => {
    expect(formatTimestamp("2026-11-05T09:15Z")).toBe("5 Nov 2026, 09:15 UTC");
    expect(formatTimestamp("2026-11-05T09:15:30.123+05:30")).toBe("5 Nov 2026, 09:15 IST");
    expect(parseTimestamp("2026-11-05T09:15Z")?.second).toBeUndefined();
  });
});

describe("timezone offsets", () => {
  it("formats valid UTC timestamps", () => {
    expect(formatTimestamp("2026-11-05T03:30:00Z")).toBe("5 Nov 2026, 03:30 UTC");
  });

  it("keeps the written time for valid offsets, with no conversion", () => {
    expect(formatTimestamp("2026-11-05T12:00:00+05:30")).toBe("5 Nov 2026, 12:00 IST");
    expect(formatTimestamp("2026-11-05T12:00:00+05:45")).toBe("5 Nov 2026, 12:00 UTC+05:45");
    expect(formatTimestamp("2026-11-05T12:00:00-04:00")).toBe("5 Nov 2026, 12:00 UTC-04:00");
    expect(formatTimestamp("2026-11-05T12:00:00+14:00")).toBe("5 Nov 2026, 12:00 UTC+14:00");
    expect(formatTimestamp("2026-11-05T12:00:00-12:00")).toBe("5 Nov 2026, 12:00 UTC-12:00");
    // 00:30 in +05:30 is the previous day in UTC; the written date must win.
    expect(formatCalendarDate("2026-11-10T00:30:00+05:30")).toBe("10 Nov 2026");
  });

  it("rejects out-of-range offsets", () => {
    for (const value of ["2026-11-05T12:00:00+05:60", "2026-11-05T12:00:00+14:30", "2026-11-05T12:00:00-13:00", "2026-11-05T12:00:00+99:00"]) {
      expect(formatTimestamp(value), value).toBe(INVALID_DATE_LABEL);
    }
  });
});

describe("malformed strings", () => {
  it.each([
    "",
    "garbage",
    "2026-11-05", // a date, not a timestamp
    "2026-11-05T12:00:00", // no zone: ambiguous instant
    "2026-11-05 12:00:00Z", // space instead of T
    "2026-1-5",
    "26-11-05",
    "2026/11/05",
    "2026-11-05T1:00:00Z",
    "2026-11-05T12:00:00+0530", // offset without colon
    " 2026-11-05T12:00:00Z",
    "2026-11-05T12:00:00Zjunk",
  ])("formatTimestamp(%j) returns the invalid label", (value) => {
    expect(formatTimestamp(value)).toBe(INVALID_DATE_LABEL);
  });

  it.each(["", "garbage", "2026-11-05junk", "2026-11-05T", "2026/11/05", " 2026-11-05"])(
    "formatCalendarDate(%j) returns the invalid label",
    (value) => {
      expect(formatCalendarDate(value)).toBe(INVALID_DATE_LABEL);
    },
  );
});

describe("synthetic fixtures", () => {
  it("every fixture date and timestamp passes strict validation, so no page shows the fallback", () => {
    const dates = SYNTHETIC_IPOS.flatMap((ipo) => [ipo.openDate, ipo.closeDate]);
    const timestamps = [
      ...SYNTHETIC_GMP.map((o) => o.observedAt),
      ...SYNTHETIC_SUBSCRIPTIONS.flatMap((o) =>
        o.subscription.status === "available" ? [o.subscription.observedAt] : [],
      ),
      ...SYNTHETIC_PRICE_BANDS.map((b) => b.revisedAt),
    ];
    expect(dates.filter((d) => parseCalendarDate(d) === undefined)).toEqual([]);
    expect(timestamps.filter((t) => parseTimestamp(t) === undefined)).toEqual([]);
  });
});
