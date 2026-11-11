import {
  SYNTHETIC_GMP,
  SYNTHETIC_IPOS,
  SYNTHETIC_PRICE_BANDS,
  SYNTHETIC_SUBSCRIPTIONS,
  selectLatestPriceBand,
  sortGmpHistoryChronologically,
  sortIpos,
  type GmpObservation,
  type IpoSummary,
  type Multiple,
  type Paise,
  type PriceBandRevision,
  type SubscriptionCategory,
} from "@ipo-stat/contracts";

/**
 * Derives the homepage's market-snapshot rows from the existing synthetic
 * fixtures. Nothing here invents a value: a missing price band, GMP or
 * subscription figure stays missing (`undefined`/`null`) for the UI to
 * label, and IPOs without the relevant data are left out rather than
 * filled in.
 */

export interface LatestGmp {
  value: Paise;
  observedAt: string;
}

/** The most recent observation that has a value, by actual timestamp. */
export function latestAvailableGmp(observations: readonly GmpObservation[]): LatestGmp | undefined {
  const chronological = sortGmpHistoryChronologically(observations);
  for (let i = chronological.length - 1; i >= 0; i -= 1) {
    const obs = chronological[i];
    if (obs && obs.gmp.status === "available") {
      return { value: obs.gmp.value, observedAt: obs.observedAt };
    }
  }
  return undefined;
}

export interface GmpRow {
  ipo: IpoSummary;
  priceBand: PriceBandRevision | undefined;
  latestGmp: LatestGmp;
}

/** IPOs ranked by their latest available GMP, highest first; ties break by id. */
export function highestLatestGmpRows(limit: number): GmpRow[] {
  const rows: GmpRow[] = [];
  for (const ipo of SYNTHETIC_IPOS) {
    const latestGmp = latestAvailableGmp(SYNTHETIC_GMP.filter((o) => o.ipoId === ipo.id));
    if (!latestGmp) continue;
    rows.push({
      ipo,
      priceBand: selectLatestPriceBand(SYNTHETIC_PRICE_BANDS.filter((b) => b.ipoId === ipo.id)),
      latestGmp,
    });
  }
  rows.sort((a, b) => b.latestGmp.value - a.latestGmp.value || a.ipo.id.localeCompare(b.ipo.id));
  return rows.slice(0, limit);
}

export interface UpcomingRow {
  ipo: IpoSummary;
  priceBand: PriceBandRevision | undefined;
}

/** Upcoming (draft) IPOs, soonest opening first. */
export function upcomingRows(limit: number): UpcomingRow[] {
  const upcoming = sortIpos(
    SYNTHETIC_IPOS.filter((ipo) => ipo.status === "draft"),
    "openDate",
    "asc",
  );
  return upcoming.slice(0, limit).map((ipo) => ({
    ipo,
    priceBand: selectLatestPriceBand(SYNTHETIC_PRICE_BANDS.filter((b) => b.ipoId === ipo.id)),
  }));
}

export interface SubscriptionRow {
  ipo: IpoSummary;
  /** `null` = not yet available for that category (never shown as zero). */
  multiples: Record<SubscriptionCategory, Multiple | null>;
}

/**
 * Most recently opened IPOs that have at least one available subscription
 * figure. Categories without an observation stay `null`.
 */
export function subscriptionRows(limit: number): SubscriptionRow[] {
  const rows: SubscriptionRow[] = [];
  for (const ipo of sortIpos(SYNTHETIC_IPOS, "openDate", "desc")) {
    const multiples: Record<SubscriptionCategory, Multiple | null> = { retail: null, nii: null, qib: null };
    for (const obs of SYNTHETIC_SUBSCRIPTIONS) {
      if (obs.ipoId === ipo.id && obs.subscription.status === "available") {
        multiples[obs.category] = obs.subscription.value;
      }
    }
    if (Object.values(multiples).some((value) => value !== null)) {
      rows.push({ ipo, multiples });
    }
    if (rows.length === limit) break;
  }
  return rows;
}
