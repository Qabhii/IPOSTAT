import type {
  GmpObservation,
  IpoSummary,
  PriceBandRevision,
  SubscriptionObservation,
} from "./ipo";
import { availableAt, multiple, parseInrToPaise, unavailable } from "./money";

/**
 * All data below is invented for Stage 1 UI prototyping only. No real IPO,
 * company, price, or subscription figure is represented. See
 * docs/PRODUCT_SPEC.md and docs/SECURITY.md for the synthetic-data rule.
 */

export const SYNTHETIC_IPOS: IpoSummary[] = [
  {
    id: "demo-mainboard-01",
    name: "Demo Mainboard Holdings Ltd (synthetic)",
    offeringType: "mainboard",
    status: "open",
    openDate: "2026-11-10",
    closeDate: "2026-11-13",
    isSynthetic: true,
    asOf: "2026-11-11T09:00:00+05:30",
  },
  {
    id: "demo-sme-01",
    name: "Demo SME Fabrics Ltd (synthetic)",
    offeringType: "sme",
    status: "closed",
    openDate: "2026-11-03",
    closeDate: "2026-11-05",
    isSynthetic: true,
    asOf: "2026-11-11T09:00:00+05:30",
  },
  {
    id: "demo-mainboard-02",
    name: "Demo Renewable Energy Ltd (synthetic)",
    offeringType: "mainboard",
    status: "listed",
    openDate: "2026-10-20",
    closeDate: "2026-10-22",
    isSynthetic: true,
    asOf: "2026-11-11T09:00:00+05:30",
  },
];

export const SYNTHETIC_PRICE_BANDS: PriceBandRevision[] = [
  {
    ipoId: "demo-mainboard-01",
    revisionId: "rev-1",
    priceLow: parseInrToPaise("210.00"),
    priceHigh: parseInrToPaise("222.00"),
    revisedAt: "2026-11-09T12:00:00+05:30",
    isSynthetic: true,
  },
];

export const SYNTHETIC_SUBSCRIPTIONS: SubscriptionObservation[] = [
  {
    ipoId: "demo-mainboard-01",
    category: "retail",
    subscription: availableAt(multiple(2.3), "2026-11-11T18:00:00+05:30"),
    isSynthetic: true,
  },
  {
    ipoId: "demo-mainboard-01",
    category: "nii",
    subscription: availableAt(multiple(1.1), "2026-11-11T18:00:00+05:30"),
    isSynthetic: true,
  },
  {
    ipoId: "demo-mainboard-01",
    category: "qib",
    subscription: unavailable("QIB book not yet opened for this synthetic demo IPO"),
    isSynthetic: true,
  },
];

export const SYNTHETIC_GMP: GmpObservation[] = [
  {
    ipoId: "demo-mainboard-01",
    gmp: availableAt(parseInrToPaise("18.00"), "2026-11-11T18:00:00+05:30"),
    methodologyNote: "Indicative, unofficial, synthetic demo value — not a market quote.",
    isSynthetic: true,
  },
  {
    ipoId: "demo-sme-01",
    gmp: unavailable("No synthetic GMP source configured for this demo IPO"),
    methodologyNote: "Indicative, unofficial, synthetic demo value — not a market quote.",
    isSynthetic: true,
  },
];
