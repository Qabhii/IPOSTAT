/**
 * IPO Catalogue domain (Phase 01): the types the catalogue service, its routes
 * and the web app speak. Rules every field follows:
 *   - money is integer paise;
 *   - dimensionless figures (percent, times, crore) are exact decimal text;
 *   - null always means "not known / not published", never zero;
 *   - dates are YYYY-MM-DD (IST calendar dates), instants are UTC ISO-8601.
 */
export type Board = "mainboard" | "sme";
export type IpoStatus = "upcoming" | "open" | "closed" | "listed";

export interface PriceBand {
  minPaise: number;
  maxPaise: number;
}

/**
 * "confirmed": a document published after the event states that it happened.
 * "scheduled": the date is the published plan and may have changed.
 * null: no date is known.
 */
export type DateBasis = "confirmed" | "scheduled" | null;

export interface LastClose {
  pricePaise: number;
  /** The trading day the price belongs to. */
  tradingDate: string;
}

export interface ListingResult {
  listingPricePaise: number | null;
  listingGainPercent: string | null;
}

export interface RecordProvenance {
  provider: string;
  /** The source's own identifier for the issue. */
  providerRef: string;
  /** The official document most of the record was read from. */
  sourceUrl: string | null;
}

export interface IpoRecord {
  id: string;
  name: string;
  board: Board;
  status: IpoStatus;
  datesAnnounced: boolean;
  /** True only when a listing date or price has been published after the event. */
  listingConfirmed: boolean;
  openDate: string | null;
  closeDate: string | null;
  allotmentDate: string | null;
  listingDate: string | null;
  dateBasis: { open: DateBasis; close: DateBasis; allotment: DateBasis; listing: DateBasis };
  priceBand: PriceBand | null;
  issuePricePaise: number | null;
  lotSize: number | null;
  minInvestmentPaise: number | null;
  issueSizeCrore: string | null;
  subscriptionTotalTimes: string | null;
  listing: ListingResult | null;
  lastClose: LastClose | null;
  provenance: RecordProvenance;
}

export interface SubscriptionCategoryReading {
  key: string;
  label: string;
  times: string | null;
}

export type SectionStatus<T> = { status: "available"; value: T } | { status: "unavailable" };

export interface SubscriptionSnapshot {
  observedAt: string | null;
  categories: SubscriptionCategoryReading[];
}

export type DocumentType =
  | "drhp"
  | "udrhp"
  | "drhp_addendum"
  | "draft_abridged_prospectus"
  | "rhp"
  | "rhp_addendum"
  | "abridged_prospectus"
  | "prospectus"
  | "prospectus_addendum"
  | "other";

export interface OfficialDocument {
  type: DocumentType;
  title: string;
  url: string;
  filedOn: string | null;
  /** Position in the issuer's sequence of this document type; 1 is the first filed. */
  version: number;
  /** "linked": the official link only. "stored": a verified copy is held as well. */
  acquisition: "linked" | "stored";
  sourceName: string;
  firstSeenAt: string;
  lastSeenAt: string;
}

/** Where one displayed fact was read. */
export interface Citation {
  field: string;
  url: string;
  locator: string | null;
}

export interface IpoDetailRecord extends IpoRecord {
  refundDate: string | null;
  creditToDematDate: string | null;
  faceValuePaise: number | null;
  saleType: string | null;
  exchanges: string | null;
  nseSymbol: string | null;
  bseScripCode: string | null;
  isin: string | null;
  subscription: SectionStatus<SubscriptionSnapshot>;
  documents: OfficialDocument[];
  citations: Citation[];
}

/** One filing in the public-issue lists. A filing is not evidence that an offer is scheduled. */
export interface FilingRecord extends OfficialDocument {
  company: string;
  /** The issuer's IPO in the catalogue, when there is one. */
  ipoId: string | null;
}

export interface SourceMeta {
  provider: string;
  providerName: string;
  attributionUrl: string;
  /** When the source was last checked successfully (UTC). */
  fetchedAt: string;
  /** True when that check is older than the freshness window. The data is still the last verified data. */
  stale: boolean;
  /** Records rejected by validation in the latest check (never shown, never guessed). */
  quarantined: number;
}

export interface CatalogueSummary {
  total: number;
  byStatus: Record<IpoStatus, number>;
  byBoard: Record<Board, number>;
  /** What the counts cover; never presented as market-wide totals. */
  coverage: string;
}
