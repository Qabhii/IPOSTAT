/**
 * IPO Guru as a collection provider for the PostgreSQL ingestion pipeline (A09).
 *
 * One bulk catalogue call per collection (the provider's documented endpoint;
 * no per-IPO polling). Reuses the existing client and validating normalizer,
 * then maps each validated record to provider-neutral observations. It is
 * free to call but quota-limited and rights-gated, so it gets the same daily
 * slot as a paid source and runs only when the `src_ipoguru` row records
 * storage permission.
 *
 * Absence: a GMP the provider did not publish for an upcoming, open or closed
 * issue is stored as "unavailable" for the reading day, so a previous day's
 * value is never shown as current. Nothing is ever stored as zero by default.
 */
import { istDate } from "../../ingest/time.ts";
import {
  CollectionFailed,
  type CollectedBatch,
  type CollectedIpo,
  type CollectedObservation,
  type CollectionProvider,
} from "../../ingest/types.ts";
import type { IpoRecord } from "../../research/domain.ts";
import { ProviderError, type IpoGuruClient } from "./client.ts";
import { InvalidProviderResponse, parseCatalogue } from "./normalize.ts";

export const IPOGURU_SOURCE_ID = "src_ipoguru";

export interface IpoGuruCollectorOptions {
  client: Pick<IpoGuruClient, "catalogue">;
  catalogueMonths: number;
  now?: () => Date;
}

export function toObservations(r: IpoRecord, collectedAt: Date): CollectedObservation[] {
  const today = istDate(collectedAt);
  const obs: CollectedObservation[] = [];
  const add = (o: Omit<CollectedObservation, "state">) => obs.push({ state: "available", ...o });
  add({ fieldId: "lifecycle.status", text: r.status });
  if (r.openDate) add({ fieldId: "schedule.open_date", date: r.openDate });
  if (r.closeDate) add({ fieldId: "schedule.close_date", date: r.closeDate });
  if (r.allotmentDate) add({ fieldId: "schedule.allotment_date", date: r.allotmentDate });
  if (r.listingDate) add({ fieldId: "schedule.listing_date", date: r.listingDate });
  if (r.priceBand) {
    add({ fieldId: "price_band.low", int: r.priceBand.minPaise });
    add({ fieldId: "price_band.high", int: r.priceBand.maxPaise });
  }
  if (r.issuePricePaise !== null) add({ fieldId: "issue.price", int: r.issuePricePaise });
  if (r.lotSize !== null) add({ fieldId: "lot.shares", int: r.lotSize });
  if (r.minInvestmentPaise !== null) add({ fieldId: "issue.min_investment", int: r.minInvestmentPaise });
  if (r.issueSizeCrore !== null) add({ fieldId: "issue.size_crore", num: r.issueSizeCrore });
  if (r.subscriptionTotalTimes !== null) add({ fieldId: "subscription.total_times", num: r.subscriptionTotalTimes });
  if (r.listing?.listingPricePaise != null) add({ fieldId: "listing.price", int: r.listing.listingPricePaise });
  if (r.listing?.listingGainPercent != null) add({ fieldId: "listing.gain_percent", num: r.listing.listingGainPercent });
  if (r.provenance.sourceUrl) add({ fieldId: "ref.source_url", text: r.provenance.sourceUrl });
  if (r.gmp) {
    const observedAt = r.gmp.observedAt;
    add({ fieldId: "gmp.value", seriesKey: today, int: r.gmp.premiumPaise, observedAt });
    if (r.gmp.percentage !== null) add({ fieldId: "gmp.percent", seriesKey: today, num: r.gmp.percentage, observedAt });
  } else if (r.status !== "listed") {
    obs.push({ fieldId: "gmp.value", seriesKey: today, state: "unavailable" });
    obs.push({ fieldId: "gmp.percent", seriesKey: today, state: "unavailable" });
  }
  return obs;
}

export function createIpoGuruCollector(options: IpoGuruCollectorOptions): CollectionProvider {
  return {
    sourceId: IPOGURU_SOURCE_ID,
    billable: false,
    dailySlot: true,
    maxChargeUsd: 0,
    async collect(): Promise<CollectedBatch> {
      let parsed;
      try {
        const response = await options.client.catalogue(options.catalogueMonths);
        parsed = parseCatalogue(response.body);
      } catch (err) {
        if (err instanceof ProviderError) throw new CollectionFailed(`ipoguru_${err.kind.replace(/[^a-z0-9]/g, "_")}`);
        if (err instanceof InvalidProviderResponse) throw new CollectionFailed("ipoguru_invalid_response");
        throw new CollectionFailed("ipoguru_error");
      }
      const collectedAt = (options.now ?? (() => new Date()))();
      const records: CollectedIpo[] = parsed.records.map((r) => ({
        providerRef: r.provenance.providerRef,
        name: r.name,
        board: r.board,
        observations: toObservations(r, collectedAt),
      }));
      return {
        sourceId: IPOGURU_SOURCE_ID,
        collectedAt,
        records,
        quarantined: parsed.quarantined.map((q) => ({ providerRef: q.slug, issues: q.issues })),
        chargedUsd: null,
      };
    },
  };
}
