/** Synthetic-only data contracts for IPO research views (Stage 1, P01-P04 scope). */

import type { Multiple, Observation, Paise, ValueOutcome } from "./money";

export type OfferingType = "mainboard" | "sme";
export type IpoStatus = "draft" | "open" | "closed" | "listed";

export interface IpoSummary {
  id: string;
  name: string;
  offeringType: OfferingType;
  status: IpoStatus;
  openDate: string;
  closeDate: string;
  /** Shares per lot for this issue. */
  lotSize: number;
  isSynthetic: true;
  asOf: string;
}

export interface PriceBandRevision {
  ipoId: string;
  revisionId: string;
  priceLow: Paise;
  priceHigh: Paise;
  revisedAt: string;
  isSynthetic: true;
}

export type SubscriptionCategory = "retail" | "nii" | "qib";

export interface SubscriptionObservation {
  ipoId: string;
  category: SubscriptionCategory;
  /** A dimensionless multiple (e.g. 2.3x), never a currency amount. */
  subscription: Observation<Multiple>;
  isSynthetic: true;
}

export interface GmpObservation {
  ipoId: string;
  /**
   * When this observation attempt occurred — always known, even when no
   * value resulted. This is each point's real position in the GMP
   * timeline; sorting/charting must order and gap by this field, never by
   * discarding or relocating unavailable points. See the note on
   * `Observation<T>` in money.ts for why this isn't nested inside `gmp`.
   */
  observedAt: string;
  /** Indicative, unofficial INR amount — never a market quote or a percentage. */
  gmp: ValueOutcome<Paise>;
  methodologyNote: string;
  isSynthetic: true;
}
