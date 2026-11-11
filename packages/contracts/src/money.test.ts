import { describe, expect, it } from "vitest";
import {
  availableAt,
  formatPaiseAsInr,
  isValidInrDecimalString,
  isValidMultiple,
  isValidPaise,
  multiple,
  paise,
  parseInrToPaise,
  unavailable,
} from "./money";

describe("parseInrToPaise", () => {
  it.each([
    ["0", 0],
    ["0.01", 1],
    ["0.5", 50],
    ["0.99", 99],
    ["1500", 150000],
    ["1500.5", 150050],
    ["1500.50", 150050],
    ["1500.1", 150010],
  ])("parses %s to %i paise exactly", (input, expected) => {
    expect(parseInrToPaise(input)).toBe(expected);
  });

  it.each([
    ["-5", "negative amounts are rejected"],
    ["1500.555", "more than two decimal digits are rejected"],
    ["abc", "non-numeric strings are rejected"],
    ["", "empty strings are rejected"],
    ["1,500", "thousands separators are rejected (ambiguous locale formatting)"],
    ["1500.", "a trailing decimal point with no digits is rejected"],
  ])("rejects %s (%s)", (input) => {
    expect(() => parseInrToPaise(input)).toThrow(RangeError);
  });

  it("rejects amounts exceeding the safe integer range", () => {
    expect(() => parseInrToPaise("999999999999999.99")).toThrow(RangeError);
  });

  it("never produces a result via float division or multiplication", () => {
    // 0.1 + 0.2 !== 0.3 in IEEE-754; this value is a classic float trap.
    expect(parseInrToPaise("0.10")).toBe(10);
    expect(parseInrToPaise("0.20")).toBe(20);
    expect(parseInrToPaise("0.10") + parseInrToPaise("0.20")).toBe(30);
  });
});

describe("formatPaiseAsInr", () => {
  it.each([
    [0, "₹0.00"],
    [1, "₹0.01"],
    [99, "₹0.99"],
    [150050, "₹1,500.50"],
    [15000000, "₹1,50,000.00"],
  ])("formats %i paise as %s", (input, expected) => {
    expect(formatPaiseAsInr(paise(input))).toBe(expected);
  });

  it("rejects non-integer or negative paise values", () => {
    expect(() => paise(1.5)).toThrow(RangeError);
    expect(() => paise(-1)).toThrow(RangeError);
  });
});

describe("isValidInrDecimalString / isValidPaise / isValidMultiple", () => {
  it("accepts well-formed INR strings", () => {
    expect(isValidInrDecimalString("0")).toBe(true);
    expect(isValidInrDecimalString("1234.56")).toBe(true);
  });

  it("rejects malformed INR strings", () => {
    expect(isValidInrDecimalString("1234.567")).toBe(false);
    expect(isValidInrDecimalString("-1")).toBe(false);
  });

  it("validates paise and multiple ranges", () => {
    expect(isValidPaise(0)).toBe(true);
    expect(isValidPaise(-1)).toBe(false);
    expect(isValidPaise(1.1)).toBe(false);
    expect(isValidMultiple(0)).toBe(true);
    expect(isValidMultiple(2.3)).toBe(true);
    expect(isValidMultiple(-0.1)).toBe(false);
    expect(isValidMultiple(Number.POSITIVE_INFINITY)).toBe(false);
  });

  it("rejects an invalid multiple via the constructor", () => {
    expect(() => multiple(-1)).toThrow(RangeError);
  });
});

describe("Observation<T>", () => {
  it("represents an available value distinctly from a missing one", () => {
    const present = availableAt(paise(100), "2026-11-11T00:00:00+05:30");
    const missing = unavailable<ReturnType<typeof paise>>("not observed yet");

    expect(present.status).toBe("available");
    expect(missing.status).toBe("unavailable");
    // A missing observation must never be read as a zero value.
    expect(missing).not.toHaveProperty("value");
  });
});
