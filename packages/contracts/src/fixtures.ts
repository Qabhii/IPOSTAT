import type {
  GmpObservation,
  IpoStatus,
  IpoSummary,
  OfferingType,
  PriceBandRevision,
  SubscriptionCategory,
  SubscriptionObservation,
} from "./ipo";
import { available, availableAt, multiple, parseInrToPaise, unavailable, unavailableValue } from "./money";

/**
 * All data below is invented for Stage 1 UI prototyping only. No real IPO,
 * company, price, or subscription figure is represented. See
 * docs/PRODUCT_SPEC.md and docs/SECURITY.md for the synthetic-data rule.
 *
 * Each IPO is defined once as a compact seed below; the exported fixture
 * arrays are derived from the seeds deterministically (no randomness) so
 * the data stays easy to review while covering 20 IPOs across both
 * offering types and all four statuses, each with 5-8 GMP observations.
 */

const ASOF = "2026-11-12T09:00:00+05:30";

interface IpoSeed {
  id: string;
  name: string;
  offeringType: OfferingType;
  status: IpoStatus;
  openDate: string;
  closeDate: string;
  lotSize: number;
  priceLow: string;
  priceHigh: string;
  subscriptions: Partial<Record<SubscriptionCategory, number | null>>;
  /** GMP observations as (day offset from openDate, INR value or null for unavailable). */
  gmp: Array<{ dayOffset: number; valueInr: string | null }>;
}

const SEEDS: IpoSeed[] = [
  {
    id: "demo-mb-01",
    name: "Demo Mainboard Holdings Ltd (synthetic)",
    offeringType: "mainboard",
    status: "open",
    openDate: "2026-11-10",
    closeDate: "2026-11-13",
    lotSize: 65,
    priceLow: "210.00",
    priceHigh: "222.00",
    subscriptions: { retail: 2.3, nii: 1.1, qib: null },
    gmp: [
      { dayOffset: -5, valueInr: "12.00" },
      { dayOffset: -4, valueInr: "14.00" },
      { dayOffset: -3, valueInr: "15.50" },
      { dayOffset: -2, valueInr: "16.00" },
      { dayOffset: -1, valueInr: "17.00" },
      { dayOffset: 0, valueInr: "18.00" },
      { dayOffset: 1, valueInr: null },
    ],
  },
  {
    id: "demo-sme-01",
    name: "Demo SME Fabrics Ltd (synthetic)",
    offeringType: "sme",
    status: "closed",
    openDate: "2026-11-03",
    closeDate: "2026-11-05",
    lotSize: 1600,
    priceLow: "68.00",
    priceHigh: "72.00",
    subscriptions: { retail: 4.1, nii: 6.8, qib: 2.2 },
    gmp: [
      { dayOffset: -4, valueInr: "4.00" },
      { dayOffset: -3, valueInr: "5.00" },
      { dayOffset: -2, valueInr: "6.50" },
      { dayOffset: -1, valueInr: "7.00" },
      { dayOffset: 0, valueInr: "7.50" },
      { dayOffset: 2, valueInr: "9.00" },
    ],
  },
  {
    id: "demo-mb-02",
    name: "Demo Renewable Energy Ltd (synthetic)",
    offeringType: "mainboard",
    status: "listed",
    openDate: "2026-10-20",
    closeDate: "2026-10-22",
    lotSize: 40,
    priceLow: "480.00",
    priceHigh: "505.00",
    subscriptions: { retail: 8.4, nii: 12.1, qib: 5.9 },
    gmp: [
      { dayOffset: -6, valueInr: "25.00" },
      { dayOffset: -5, valueInr: "30.00" },
      { dayOffset: -4, valueInr: "32.00" },
      { dayOffset: -3, valueInr: "35.00" },
      { dayOffset: -2, valueInr: "40.00" },
      { dayOffset: -1, valueInr: "42.00" },
      { dayOffset: 0, valueInr: "45.00" },
      { dayOffset: 5, valueInr: "38.00" },
    ],
  },
  {
    id: "demo-sme-02",
    name: "Demo Precision Tools Ltd (synthetic)",
    offeringType: "sme",
    status: "draft",
    openDate: "2026-11-25",
    closeDate: "2026-11-27",
    lotSize: 2000,
    priceLow: "45.00",
    priceHigh: "48.00",
    subscriptions: { retail: null, nii: null, qib: null },
    gmp: [{ dayOffset: -2, valueInr: null }],
  },
  {
    id: "demo-mb-03",
    name: "Demo Specialty Chemicals Ltd (synthetic)",
    offeringType: "mainboard",
    status: "open",
    openDate: "2026-11-11",
    closeDate: "2026-11-14",
    lotSize: 30,
    priceLow: "640.00",
    priceHigh: "672.00",
    subscriptions: { retail: 1.4, nii: 0.9, qib: null },
    // Deliberately includes a mid-sequence gap (available -> unavailable ->
    // available) to exercise the "preserve temporal position" requirement:
    // the day -2 observation must stay between day -3 and day -1, not be
    // relocated to the end of the series.
    gmp: [
      { dayOffset: -3, valueInr: "20.00" },
      { dayOffset: -2, valueInr: null },
      { dayOffset: -1, valueInr: "21.00" },
      { dayOffset: 0, valueInr: "23.00" },
    ],
  },
  {
    id: "demo-sme-03",
    name: "Demo Organic Foods Ltd (synthetic)",
    offeringType: "sme",
    status: "listed",
    openDate: "2026-09-15",
    closeDate: "2026-09-17",
    lotSize: 1200,
    priceLow: "95.00",
    priceHigh: "100.00",
    subscriptions: { retail: 15.2, nii: 22.4, qib: 9.1 },
    gmp: [
      { dayOffset: -4, valueInr: "10.00" },
      { dayOffset: -3, valueInr: "12.00" },
      { dayOffset: -2, valueInr: "15.00" },
      { dayOffset: -1, valueInr: "18.00" },
      { dayOffset: 0, valueInr: "20.00" },
      { dayOffset: 10, valueInr: "16.00" },
    ],
  },
  {
    id: "demo-mb-04",
    name: "Demo Logistics Network Ltd (synthetic)",
    offeringType: "mainboard",
    status: "closed",
    openDate: "2026-11-01",
    closeDate: "2026-11-04",
    lotSize: 55,
    priceLow: "315.00",
    priceHigh: "330.00",
    subscriptions: { retail: 3.3, nii: 2.7, qib: 1.5 },
    gmp: [
      { dayOffset: -3, valueInr: "8.00" },
      { dayOffset: -2, valueInr: "9.50" },
      { dayOffset: -1, valueInr: "11.00" },
      { dayOffset: 0, valueInr: "10.00" },
      { dayOffset: 1, valueInr: "12.00" },
    ],
  },
  {
    id: "demo-sme-04",
    name: "Demo Auto Components Ltd (synthetic)",
    offeringType: "sme",
    status: "open",
    openDate: "2026-11-09",
    closeDate: "2026-11-12",
    lotSize: 1000,
    priceLow: "110.00",
    priceHigh: "115.00",
    subscriptions: { retail: 1.8, nii: null, qib: null },
    gmp: [
      { dayOffset: -2, valueInr: "3.00" },
      { dayOffset: -1, valueInr: "3.50" },
      { dayOffset: 0, valueInr: "4.00" },
    ],
  },
  {
    id: "demo-mb-05",
    name: "Demo Consumer Retail Ltd (synthetic)",
    offeringType: "mainboard",
    status: "draft",
    openDate: "2026-12-01",
    closeDate: "2026-12-04",
    lotSize: 20,
    priceLow: "890.00",
    priceHigh: "935.00",
    subscriptions: { retail: null, nii: null, qib: null },
    gmp: [{ dayOffset: -5, valueInr: null }],
  },
  {
    id: "demo-sme-05",
    name: "Demo Textile Mills Ltd (synthetic)",
    offeringType: "sme",
    status: "listed",
    openDate: "2026-08-10",
    closeDate: "2026-08-12",
    lotSize: 1400,
    priceLow: "58.00",
    priceHigh: "61.00",
    subscriptions: { retail: 6.6, nii: 9.9, qib: 3.4 },
    gmp: [
      { dayOffset: -3, valueInr: "5.00" },
      { dayOffset: -2, valueInr: "6.00" },
      { dayOffset: -1, valueInr: "7.00" },
      { dayOffset: 0, valueInr: "8.00" },
      { dayOffset: 15, valueInr: "6.50" },
    ],
  },
  {
    id: "demo-mb-06",
    name: "Demo Infrastructure Projects Ltd (synthetic)",
    offeringType: "mainboard",
    status: "listed",
    openDate: "2026-07-22",
    closeDate: "2026-07-25",
    lotSize: 25,
    priceLow: "720.00",
    priceHigh: "755.00",
    subscriptions: { retail: 2.9, nii: 3.8, qib: 4.6 },
    gmp: [
      { dayOffset: -4, valueInr: "15.00" },
      { dayOffset: -3, valueInr: "18.00" },
      { dayOffset: -2, valueInr: "20.00" },
      { dayOffset: -1, valueInr: "22.00" },
      { dayOffset: 0, valueInr: "25.00" },
      { dayOffset: 20, valueInr: "19.00" },
    ],
  },
  {
    id: "demo-sme-06",
    name: "Demo Packaging Solutions Ltd (synthetic)",
    offeringType: "sme",
    status: "closed",
    openDate: "2026-10-28",
    closeDate: "2026-10-30",
    lotSize: 1800,
    priceLow: "82.00",
    priceHigh: "86.00",
    subscriptions: { retail: 3.1, nii: 2.0, qib: null },
    gmp: [
      { dayOffset: -2, valueInr: "2.00" },
      { dayOffset: -1, valueInr: "2.50" },
      { dayOffset: 0, valueInr: "3.00" },
      { dayOffset: 2, valueInr: "3.50" },
    ],
  },
  {
    id: "demo-mb-07",
    name: "Demo Pharma Research Ltd (synthetic)",
    offeringType: "mainboard",
    status: "open",
    openDate: "2026-11-12",
    closeDate: "2026-11-15",
    lotSize: 15,
    priceLow: "1180.00",
    priceHigh: "1240.00",
    subscriptions: { retail: 0.8, nii: null, qib: null },
    gmp: [
      { dayOffset: -1, valueInr: "55.00" },
      { dayOffset: 0, valueInr: "60.00" },
    ],
  },
  {
    id: "demo-sme-07",
    name: "Demo Electronics Devices Ltd (synthetic)",
    offeringType: "sme",
    status: "listed",
    openDate: "2026-06-05",
    closeDate: "2026-06-07",
    lotSize: 1600,
    priceLow: "75.00",
    priceHigh: "79.00",
    subscriptions: { retail: 11.0, nii: 18.5, qib: 6.3 },
    gmp: [
      { dayOffset: -3, valueInr: "6.00" },
      { dayOffset: -2, valueInr: "7.50" },
      { dayOffset: -1, valueInr: "9.00" },
      { dayOffset: 0, valueInr: "10.00" },
      { dayOffset: 25, valueInr: "8.00" },
    ],
  },
  {
    id: "demo-mb-08",
    name: "Demo Financial Services Ltd (synthetic)",
    offeringType: "mainboard",
    status: "draft",
    openDate: "2026-12-10",
    closeDate: "2026-12-13",
    lotSize: 18,
    priceLow: "960.00",
    priceHigh: "1010.00",
    subscriptions: { retail: null, nii: null, qib: null },
    gmp: [{ dayOffset: -6, valueInr: null }],
  },
  {
    id: "demo-sme-08",
    name: "Demo Agro Processing Ltd (synthetic)",
    offeringType: "sme",
    status: "open",
    openDate: "2026-11-10",
    closeDate: "2026-11-13",
    lotSize: 1200,
    priceLow: "120.00",
    priceHigh: "126.00",
    subscriptions: { retail: 2.5, nii: 1.2, qib: null },
    gmp: [
      { dayOffset: -2, valueInr: "4.00" },
      { dayOffset: -1, valueInr: "5.00" },
      { dayOffset: 0, valueInr: "5.00" },
    ],
  },
  {
    id: "demo-mb-09",
    name: "Demo Data Center REIT Ltd (synthetic)",
    offeringType: "mainboard",
    status: "closed",
    openDate: "2026-10-15",
    closeDate: "2026-10-18",
    lotSize: 12,
    priceLow: "1420.00",
    priceHigh: "1495.00",
    subscriptions: { retail: 1.1, nii: 0.7, qib: 2.3 },
    gmp: [
      { dayOffset: -3, valueInr: "30.00" },
      { dayOffset: -2, valueInr: "28.00" },
      { dayOffset: -1, valueInr: "32.00" },
      { dayOffset: 0, valueInr: "35.00" },
      { dayOffset: 3, valueInr: "33.00" },
    ],
  },
  {
    id: "demo-sme-09",
    name: "Demo Furniture Makers Ltd (synthetic)",
    offeringType: "sme",
    status: "listed",
    openDate: "2026-05-18",
    closeDate: "2026-05-20",
    lotSize: 1600,
    priceLow: "64.00",
    priceHigh: "67.00",
    subscriptions: { retail: 5.5, nii: 7.2, qib: 2.8 },
    gmp: [
      { dayOffset: -3, valueInr: "3.00" },
      { dayOffset: -2, valueInr: "4.00" },
      { dayOffset: -1, valueInr: "4.50" },
      { dayOffset: 0, valueInr: "5.00" },
      { dayOffset: 30, valueInr: "4.00" },
    ],
  },
  {
    id: "demo-mb-10",
    name: "Demo Shipping Lines Ltd (synthetic)",
    offeringType: "mainboard",
    status: "open",
    openDate: "2026-11-11",
    closeDate: "2026-11-14",
    lotSize: 22,
    priceLow: "810.00",
    priceHigh: "850.00",
    subscriptions: { retail: 1.9, nii: null, qib: 1.0 },
    gmp: [
      { dayOffset: -2, valueInr: "14.00" },
      { dayOffset: -1, valueInr: "16.00" },
      { dayOffset: 0, valueInr: "16.00" },
    ],
  },
  {
    id: "demo-sme-10",
    name: "Demo Education Services Ltd (synthetic)",
    offeringType: "sme",
    status: "draft",
    openDate: "2026-11-28",
    closeDate: "2026-11-30",
    lotSize: 2000,
    priceLow: "38.00",
    priceHigh: "40.00",
    subscriptions: { retail: null, nii: null, qib: null },
    gmp: [{ dayOffset: -3, valueInr: null }],
  },
];

/**
 * `base` is a plain "YYYY-MM-DD" calendar date (no timezone attached).
 * Arithmetic is done on that calendar date alone, via `Date.UTC` used only
 * as a neutral day-counter (never converted through a real timezone), so
 * there is no off-by-one risk from IST/UTC conversion.
 */
function offsetDate(base: string, dayOffset: number): string {
  const parts = base.split("-").map(Number);
  const year = parts[0] ?? 1970;
  const month = parts[1] ?? 1;
  const day = parts[2] ?? 1;
  const date = new Date(Date.UTC(year, month - 1, day));
  date.setUTCDate(date.getUTCDate() + dayOffset);
  const y = date.getUTCFullYear();
  const m = String(date.getUTCMonth() + 1).padStart(2, "0");
  const d = String(date.getUTCDate()).padStart(2, "0");
  return `${y}-${m}-${d}T12:00:00+05:30`;
}

export const SYNTHETIC_IPOS: IpoSummary[] = SEEDS.map((seed) => ({
  id: seed.id,
  name: seed.name,
  offeringType: seed.offeringType,
  status: seed.status,
  openDate: seed.openDate,
  closeDate: seed.closeDate,
  lotSize: seed.lotSize,
  isSynthetic: true,
  asOf: ASOF,
}));

export const SYNTHETIC_PRICE_BANDS: PriceBandRevision[] = SEEDS.map((seed) => ({
  ipoId: seed.id,
  revisionId: `${seed.id}-rev-1`,
  priceLow: parseInrToPaise(seed.priceLow),
  priceHigh: parseInrToPaise(seed.priceHigh),
  revisedAt: offsetDate(seed.openDate, -2),
  isSynthetic: true,
}));

export const SYNTHETIC_SUBSCRIPTIONS: SubscriptionObservation[] = SEEDS.flatMap((seed) =>
  (Object.entries(seed.subscriptions) as [SubscriptionCategory, number | null][]).map(
    ([category, value]) => ({
      ipoId: seed.id,
      category,
      subscription:
        value === null
          ? unavailable<ReturnType<typeof multiple>>(
              `${category.toUpperCase()} book not yet available for this synthetic demo IPO`,
            )
          : availableAt(multiple(value), offsetDate(seed.closeDate, 0)),
      isSynthetic: true,
    }),
  ),
);

export const SYNTHETIC_GMP: GmpObservation[] = SEEDS.flatMap((seed) =>
  seed.gmp.map(({ dayOffset, valueInr }) => ({
    ipoId: seed.id,
    // Always present — this is the observation attempt's real temporal
    // position, independent of whether a value resulted. See the
    // GmpObservation doc comment in ipo.ts.
    observedAt: offsetDate(seed.openDate, dayOffset),
    gmp:
      valueInr === null
        ? unavailableValue<ReturnType<typeof parseInrToPaise>>(
            "No synthetic GMP source configured for this observation",
          )
        : available(parseInrToPaise(valueInr)),
    methodologyNote: "Indicative, unofficial, synthetic demo value — not a market quote.",
    isSynthetic: true,
  })),
);
