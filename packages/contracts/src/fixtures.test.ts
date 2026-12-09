import { describe, expect, it } from "vitest";
import {
  SYNTHETIC_GMP,
  SYNTHETIC_IPOS,
  SYNTHETIC_PRICE_BANDS,
  SYNTHETIC_SUBSCRIPTIONS,
} from "./fixtures";
import { isValidMultiple, isValidPaise } from "./money";

describe("synthetic fixtures", () => {
  it("every IPO fixture is labeled synthetic", () => {
    for (const ipo of SYNTHETIC_IPOS) {
      expect(ipo.isSynthetic).toBe(true);
      expect(ipo.asOf).toBeTruthy();
    }
  });

  it("every price band revision uses valid, non-negative paise and low <= high", () => {
    for (const band of SYNTHETIC_PRICE_BANDS) {
      expect(isValidPaise(band.priceLow)).toBe(true);
      expect(isValidPaise(band.priceHigh)).toBe(true);
      expect(band.priceLow).toBeLessThanOrEqual(band.priceHigh);
      expect(band.isSynthetic).toBe(true);
    }
  });

  it("every subscription observation is either a valid multiple or explicitly unavailable", () => {
    for (const obs of SYNTHETIC_SUBSCRIPTIONS) {
      if (obs.subscription.status === "available") {
        expect(isValidMultiple(obs.subscription.value)).toBe(true);
      } else {
        expect(obs.subscription.reason.length).toBeGreaterThan(0);
      }
      expect(obs.isSynthetic).toBe(true);
    }
  });

  it("every GMP observation is either a valid paise amount or explicitly unavailable, never zero-as-missing", () => {
    for (const obs of SYNTHETIC_GMP) {
      if (obs.gmp.status === "available") {
        expect(isValidPaise(obs.gmp.value)).toBe(true);
      } else {
        expect(obs.gmp.reason.length).toBeGreaterThan(0);
        expect(obs.gmp).not.toHaveProperty("value");
      }
      expect(obs.isSynthetic).toBe(true);
    }
  });

  it("includes at least one unavailable observation to exercise the missing-data path", () => {
    const hasUnavailableGmp = SYNTHETIC_GMP.some((o) => o.gmp.status === "unavailable");
    const hasUnavailableSubscription = SYNTHETIC_SUBSCRIPTIONS.some(
      (o) => o.subscription.status === "unavailable",
    );
    expect(hasUnavailableGmp || hasUnavailableSubscription).toBe(true);
  });
});
