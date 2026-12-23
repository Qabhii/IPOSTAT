/**
 * Synthetic demonstration provider (A08). Reads an independently authored,
 * clearly labelled data set (data/synthetic/ipo-demo.json: fictional
 * companies, invented figures) and feeds it through the same collection
 * interface a real provider uses. Dates are offsets from today (IST) so the
 * four lifecycle states stay populated; replaying within one day is an exact
 * duplicate and stores nothing new.
 *
 * It contains no third-party data and makes no network call.
 */
import { readFile } from "node:fs/promises";
import { z } from "zod";
import { toPaise } from "../../src/modules/ingest/decimal.ts";
import { istDate } from "../../src/modules/ingest/time.ts";
import type { CollectedBatch, CollectedIpo, CollectedObservation, CollectionProvider } from "../../src/modules/ingest/types.ts";

export const SYNTHETIC_SOURCE_ID = "src_synthetic_demo";

const decimalText = z.string().regex(/^-?\d{1,9}(\.\d{1,4})?$/);

const recordSchema = z
  .object({
    ref: z.string().regex(/^[a-z0-9-]{3,80}$/),
    name: z.string().min(1).max(200),
    board: z.enum(["mainboard", "sme"]),
    status: z.enum(["upcoming", "open", "closed", "listed"]),
    open: z.number().int(),
    close: z.number().int(),
    allotment: z.number().int(),
    listing: z.number().int(),
    bandLow: z.number().int().positive(),
    bandHigh: z.number().int().positive(),
    lot: z.number().int().positive(),
    sizeCrore: decimalText,
    gmp: z.union([z.object({ rupees: decimalText, percent: decimalText }).strict(), z.object({ unavailable: z.literal(true) }).strict()]).optional(),
    subscriptionTotal: decimalText.optional(),
    subscription: z.record(z.string().regex(/^[A-Z]{2,10}$/), decimalText).optional(),
    listingPrice: decimalText.optional(),
    listingGain: decimalText.optional(),
    exchanges: z.string().max(100),
  })
  .strict();

const datasetSchema = z.object({ datasetId: z.string(), notice: z.string(), records: z.array(recordSchema).min(1).max(500) }).strict();

function addDays(isoDate: string, days: number): string {
  const d = new Date(`${isoDate}T00:00:00Z`);
  d.setUTCDate(d.getUTCDate() + days);
  return d.toISOString().slice(0, 10);
}

const available = (o: Omit<CollectedObservation, "state">): CollectedObservation => ({ state: "available", ...o });

function paiseOf(text: string): number {
  const r = toPaise(text);
  if (!r.ok || r.value === null) throw new Error("synthetic dataset: invalid amount");
  return r.value;
}

export function toRecords(dataset: z.infer<typeof datasetSchema>, collectedAt: Date): CollectedIpo[] {
  const today = istDate(collectedAt);
  const observedAt = collectedAt.toISOString();
  return dataset.records.map((r) => {
    const obs: CollectedObservation[] = [
      available({ fieldId: "lifecycle.status", text: r.status }),
      available({ fieldId: "schedule.open_date", date: addDays(today, r.open) }),
      available({ fieldId: "schedule.close_date", date: addDays(today, r.close) }),
      available({ fieldId: "schedule.allotment_date", date: addDays(today, r.allotment) }),
      available({ fieldId: "schedule.listing_date", date: addDays(today, r.listing) }),
      available({ fieldId: "price_band.low", int: r.bandLow * 100 }),
      available({ fieldId: "price_band.high", int: r.bandHigh * 100 }),
      available({ fieldId: "issue.price", int: r.bandHigh * 100 }),
      available({ fieldId: "issue.min_investment", int: r.bandHigh * 100 * r.lot }),
      available({ fieldId: "lot.shares", int: r.lot }),
      available({ fieldId: "issue.size_crore", num: r.sizeCrore }),
      available({ fieldId: "ref.exchanges", text: r.exchanges }),
    ];
    if (r.gmp) {
      if ("unavailable" in r.gmp) {
        obs.push({ fieldId: "gmp.value", seriesKey: today, state: "unavailable", observedAt });
        obs.push({ fieldId: "gmp.percent", seriesKey: today, state: "unavailable", observedAt });
      } else {
        obs.push(available({ fieldId: "gmp.value", seriesKey: today, int: paiseOf(r.gmp.rupees), observedAt }));
        obs.push(available({ fieldId: "gmp.percent", seriesKey: today, num: r.gmp.percent, observedAt }));
      }
    }
    if (r.subscriptionTotal) obs.push(available({ fieldId: "subscription.total_times", num: r.subscriptionTotal, observedAt }));
    for (const [category, times] of Object.entries(r.subscription ?? {})) {
      obs.push(available({ fieldId: "subscription.times", dimensionKey: category, num: times, observedAt }));
    }
    if (r.listingPrice) obs.push(available({ fieldId: "listing.price", int: paiseOf(r.listingPrice) }));
    if (r.listingGain) obs.push(available({ fieldId: "listing.gain_percent", num: r.listingGain }));
    return { providerRef: r.ref, name: r.name, board: r.board, observations: obs };
  });
}

export function createSyntheticProvider(options: { datasetPath: string; now?: () => Date }): CollectionProvider {
  return {
    sourceId: SYNTHETIC_SOURCE_ID,
    billable: false,
    dailySlot: false,
    maxChargeUsd: 0,
    async collect(): Promise<CollectedBatch> {
      const dataset = datasetSchema.parse(JSON.parse(await readFile(options.datasetPath, "utf8")));
      const collectedAt = (options.now ?? (() => new Date()))();
      return { sourceId: SYNTHETIC_SOURCE_ID, collectedAt, records: toRecords(dataset, collectedAt), quarantined: [] };
    },
  };
}
