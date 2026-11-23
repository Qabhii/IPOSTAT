/**
 * Provider-independent IPO research domain (A07/master directive).
 *
 * These are the types the research service and its routes speak. Provider
 * adapters normalize into them; nothing here knows about a provider's wire
 * format. Rules every field follows:
 *   - money is integer paise (signed where a premium can be negative);
 *   - dimensionless figures (percent, times, crore) are exact decimal text;
 *   - null always means "not known / not published", never zero;
 *   - dates are YYYY-MM-DD (exchange calendar dates, IST), instants are UTC ISO-8601.
 */

export type Board = "mainboard" | "sme";
export type IpoStatus = "upcoming" | "open" | "closed" | "listed";

export interface PriceBand {
  minPaise: number;
  maxPaise: number;
}

export interface GmpReading {
  /** Premium over the cap price, signed. 0 is a real "nil premium" reading. */
  premiumPaise: number;
  /** Premium as a percentage of the cap price, as published. */
  percentage: string | null;
  /** When the provider recorded the reading (UTC). */
  observedAt: string | null;
}

export interface ListingResult {
  listingPricePaise: number | null;
  listingGainPercent: string | null;
}

/** Provider identity for one record; kept with every record we return. */
export interface RecordProvenance {
  provider: "ipoguru";
  /** The provider's own identifier (IPO Guru: slug). */
  providerRef: string;
  /** The provider's canonical page for this record, used for attribution. */
  sourceUrl: string | null;
}

export interface IpoRecord {
  /** Stable internal id; see `internalIpoId`. */
  id: string;
  name: string;
  board: Board;
  status: IpoStatus;
  datesAnnounced: boolean;
  /**
   * True only when the provider published a listing result. Until then
   * `listingDate` is the expected (scheduled) date, not a confirmed event.
   */
  listingConfirmed: boolean;
  openDate: string | null;
  closeDate: string | null;
  allotmentDate: string | null;
  listingDate: string | null;
  priceBand: PriceBand | null;
  issuePricePaise: number | null;
  lotSize: number | null;
  minInvestmentPaise: number | null;
  issueSizeCrore: string | null;
  gmp: GmpReading | null;
  subscriptionTotalTimes: string | null;
  listing: ListingResult | null;
  provenance: RecordProvenance;
}

export interface SubscriptionCategoryReading {
  /** The provider's category key, unchanged (e.g. QIB, NII, RETAIL, TOTAL). */
  key: string;
  label: string;
  /** Subscription multiple as published; null where the exchange published a blank. */
  times: string | null;
}

/**
 * A section the provider did not supply. `not-in-plan` means the current
 * entitlement does not include it (never shown as empty data);
 * `unavailable` means the call failed or returned nothing usable.
 */
export type SectionStatus<T> =
  | { status: "available"; value: T }
  | { status: "not-in-plan" }
  | { status: "unavailable" };

export interface SubscriptionSnapshot {
  observedAt: string | null;
  /** Only categories the provider published; none are invented. */
  categories: SubscriptionCategoryReading[];
}

export interface GmpHistoryPoint {
  /** IST calendar date of the day's last reading. */
  date: string;
  /** null when the provider has a day with no numeric premium. */
  premiumPaise: number | null;
  percentage: string | null;
}

export interface IpoDetailRecord extends IpoRecord {
  refundDate: string | null;
  creditToDematDate: string | null;
  faceValuePaise: number | null;
  saleType: string | null;
  exchanges: string | null;
  nseSymbol: string | null;
  bseScripCode: string | null;
  subscription: SectionStatus<SubscriptionSnapshot>;
  gmpHistory: SectionStatus<GmpHistoryPoint[]>;
}

/** Metadata about where and when a response's data came from. */
export interface SourceMeta {
  provider: "ipoguru";
  providerName: string;
  attributionUrl: string;
  /** When IPO STAT fetched the data from the provider (UTC). */
  fetchedAt: string;
  /** True when the provider is failing and a cached copy past its freshness window is served. */
  stale: boolean;
  /** The provider plan the data was served under, if the provider reported it. */
  plan: string | null;
  /** Provider rows rejected by validation in this snapshot (never shown, never guessed). */
  quarantined: number;
}

/** What a provider adapter supplies and under which published terms (directive §6.3). */
export interface ProviderCapabilities {
  provider: "ipoguru";
  providerName: string;
  homepage: string;
  authentication: string;
  fields: string[];
  coverage: string;
  rateLimits: string;
  licence: string;
  /** Longest the provider's published guidance lets us cache a response. */
  cacheMaxSeconds: number;
  /** Long-term storage of the provider's data in IPO STAT's database. */
  historicalStorage: "granted" | "not-granted";
  updateSemantics: string;
  errorBehaviour: string;
}

export interface CatalogueSummary {
  total: number;
  byStatus: Record<IpoStatus, number>;
  byBoard: Record<Board, number>;
  withGmp: number;
  /** The provider window the counts cover; never presented as market-wide totals. */
  coverage: string;
}
