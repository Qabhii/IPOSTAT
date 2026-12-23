/**
 * Provider-neutral collection types (A08). A collection provider turns one
 * external (or synthetic) data set into these records; the ingestion worker
 * persists them without knowing which provider produced them.
 *
 * Absence rules: an observation with state "unavailable" means the source was
 * asked and supplied no value (for example GMP "₹--"). It is never stored as
 * zero. A field a provider did not report at all is simply not listed.
 */

export type Board = "mainboard" | "sme";

export type FieldKind = "paise" | "count" | "number" | "date" | "text";

export interface CollectedObservation {
  fieldId: string;
  /** Investor category for subscription fields; "" otherwise. */
  dimensionKey?: string;
  /** IST date of the reading for series fields (GMP); "" otherwise. */
  seriesKey?: string;
  state: "available" | "unavailable";
  /** Integer paise or count. */
  int?: number;
  /** Exact decimal text. */
  num?: string;
  /** YYYY-MM-DD. */
  date?: string;
  text?: string;
  /** When the source says the value was observed (UTC ISO-8601). */
  observedAt?: string | null;
  /** The document or page this value was read from, and where in it. */
  sourceUrl?: string;
  sourceLocator?: string;
}

export interface CollectedIpo {
  /** The provider's own stable identifier for the issue. */
  providerRef: string;
  name: string;
  board: Board;
  observations: CollectedObservation[];
}

export interface QuarantinedRecord {
  providerRef: string | null;
  /** Issue codes only; never provider text. */
  issues: string[];
}

export interface CollectedBatch {
  sourceId: string;
  /** When the data was fetched from the provider. */
  collectedAt: Date;
  records: CollectedIpo[];
  quarantined: QuarantinedRecord[];
  /** Other spellings of an issuer found in the source material. */
  aliases?: Array<{ name: string; company: string }>;
  /** Billing reported by the provider for this collection, if any. */
  chargedUsd?: number | null;
  providerRunId?: string | null;
  providerDatasetId?: string | null;
}

/** The collection failed in a way that is safe to retry later by a person. */
export class CollectionFailed extends Error {
  readonly errorClass: string;
  constructor(errorClass: string) {
    super(`collection failed: ${errorClass}`);
    this.name = "CollectionFailed";
    this.errorClass = errorClass;
  }
}

/**
 * The outcome of a billable request is unknown (timeout after the run was
 * started, lost response). It is recorded and NEVER retried automatically,
 * because a retry could be billed twice.
 */
export class CollectionUncertain extends Error {
  readonly errorClass: string;
  readonly providerRunId: string | null;
  constructor(errorClass: string, providerRunId: string | null = null) {
    super(`collection outcome uncertain: ${errorClass}`);
    this.name = "CollectionUncertain";
    this.errorClass = errorClass;
    this.providerRunId = providerRunId;
  }
}

export interface CollectionContext {
  /** Aborts the collection when the worker is shutting down. */
  signal: AbortSignal;
  /** Called as soon as a provider-side run id is known, before waiting for results. */
  onProviderRun?(runId: string): void;
}

export interface CollectionProvider {
  readonly sourceId: string;
  /** True when each collection costs money: the monthly budget applies. */
  readonly billable: boolean;
  /** True for external providers: one collection per IST day. False allows a slot per run (synthetic). */
  readonly dailySlot: boolean;
  /** The most one collection may cost, reserved before it starts. */
  readonly maxChargeUsd: number;
  collect(ctx: CollectionContext): Promise<CollectedBatch>;
}
