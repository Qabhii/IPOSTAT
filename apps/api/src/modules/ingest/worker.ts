/**
 * Ingestion worker core (A08): one collection run for one source.
 *
 * State machine, every transition committed before the next external step:
 *   requested -> started -> succeeded | failed | uncertain
 *   requested -> skipped (slot already used, storage not permitted, budget)
 *
 * Safeguards:
 *   - daily guard: sync_run is UNIQUE (source, slot); an external provider's
 *     slot is the IST date, so two runs the same day are impossible, even
 *     from two processes at once;
 *   - rights: a source without storage permission is skipped BEFORE any
 *     external call, without using up the day's slot;
 *   - budget: a run whose maximum charge does not fit the monthly budget is
 *     skipped (slot not used); otherwise the maximum is reserved before the call;
 *   - cost is recorded before persistence, so a storage failure never hides spend;
 *   - uncertain outcomes (lost response after a billable run began) are
 *     recorded and never retried automatically; the slot stays used;
 *   - failures are recorded as fixed error classes, never provider text.
 */
import type pg from "pg";
import { istDate } from "./time.ts";
import { persistBatch, StorageNotPermitted, type PersistResult } from "./persist.ts";
import { CollectionFailed, CollectionUncertain, type CollectionProvider } from "./types.ts";

export type RunStatus = "succeeded" | "failed" | "uncertain" | "skipped";

export interface IngestOutcome {
  status: RunStatus;
  syncRunId: number | null;
  /** Fixed reason code for non-success outcomes. */
  reason: string | null;
  persisted: PersistResult | null;
  chargedUsd: number | null;
}

export interface IngestOptions {
  trigger: "manual" | "scheduled";
  /** Monthly spending ceiling for billable providers (USD). */
  monthlyBudgetUsd: number;
  now?: () => Date;
  signal?: AbortSignal;
}

export { istDate };

export function slotKeyFor(provider: CollectionProvider, now: Date): string {
  // An external provider gets one slot per IST day; the synthetic source a slot per run.
  return provider.dailySlot ? `daily-${istDate(now)}` : `run-${now.toISOString()}`;
}

async function finish(
  pool: pg.Pool,
  runId: number,
  status: RunStatus,
  fields: { errorClass?: string | null; records?: number | null; quarantined?: number | null; written?: number | null; unchanged?: number | null; charged?: number | null; providerRunId?: string | null; datasetId?: string | null },
): Promise<void> {
  await pool.query(
    "UPDATE ipostat.sync_run SET status = $2, finished_at = now(), error_class = $3, records_received = $4, records_quarantined = $5, observations_written = $6, observations_unchanged = $7, charged_usd = $8, provider_run_id = COALESCE($9, provider_run_id), provider_dataset_id = COALESCE($10, provider_dataset_id) WHERE sync_run_id = $1",
    [runId, status, fields.errorClass ?? null, fields.records ?? null, fields.quarantined ?? null, fields.written ?? null, fields.unchanged ?? null, fields.charged ?? null, fields.providerRunId ?? null, fields.datasetId ?? null],
  );
}

export async function runIngest(pool: pg.Pool, provider: CollectionProvider, options: IngestOptions): Promise<IngestOutcome> {
  const now = (options.now ?? (() => new Date()))();
  const slot = slotKeyFor(provider, now);
  const month = istDate(now).slice(0, 7);

  // 1. Refusals that need no run record: they must not consume the day's slot,
  //    so granting permission or raising the budget later the same day works.
  const rights = await pool.query<{ storage_status: string }>("SELECT storage_status FROM ipostat.source WHERE source_id = $1", [provider.sourceId]);
  if (rights.rows[0]?.storage_status !== "permitted") {
    return { status: "skipped", syncRunId: null, reason: "storage_not_permitted", persisted: null, chargedUsd: null };
  }
  if (provider.billable) {
    // Spent this month: actual where known, else the reservation.
    const spent = await pool.query<{ total: string }>(
      "SELECT COALESCE(SUM(amount_usd), 0)::text AS total FROM (SELECT DISTINCT ON (sync_run_id) amount_usd FROM ipostat.provider_usage WHERE source_id = $1 AND period_month = $2 ORDER BY sync_run_id, kind ASC) u",
      [provider.sourceId, month],
    );
    if (Number(spent.rows[0]?.total ?? "0") + provider.maxChargeUsd > options.monthlyBudgetUsd) {
      return { status: "skipped", syncRunId: null, reason: "budget_exceeded", persisted: null, chargedUsd: null };
    }
  }

  // 2. Claim the slot atomically. A conflict means today's slot was already
  //    used by a run of any outcome (including an uncertain one): never repeat.
  const claim = await pool.query<{ sync_run_id: string }>(
    "INSERT INTO ipostat.sync_run (source_id, slot_key, trigger, status, max_charge_usd) VALUES ($1, $2, $3, 'requested', $4) ON CONFLICT (source_id, slot_key) DO NOTHING RETURNING sync_run_id",
    [provider.sourceId, slot, options.trigger, provider.maxChargeUsd],
  );
  if (!claim.rows[0]) return { status: "skipped", syncRunId: null, reason: "slot_already_used", persisted: null, chargedUsd: null };
  const runId = Number(claim.rows[0].sync_run_id);

  // 3. Reserve the run's maximum cost before the external call.
  if (provider.billable) {
    await pool.query(
      "INSERT INTO ipostat.provider_usage (source_id, sync_run_id, period_month, kind, amount_usd) VALUES ($1, $2, $3, 'reservation', $4)",
      [provider.sourceId, runId, month, provider.maxChargeUsd],
    );
  }

  // 4. Collect.
  await pool.query("UPDATE ipostat.sync_run SET status = 'started', started_at = now() WHERE sync_run_id = $1", [runId]);
  const ctrl = options.signal ?? new AbortController().signal;
  let providerRunId: string | null = null;
  let batch;
  try {
    batch = await provider.collect({
      signal: ctrl,
      onProviderRun: (id) => {
        providerRunId = id;
        void pool.query("UPDATE ipostat.sync_run SET provider_run_id = $2 WHERE sync_run_id = $1", [runId, id.slice(0, 200)]).catch(() => undefined);
      },
    });
  } catch (err) {
    if (err instanceof CollectionUncertain) {
      await finish(pool, runId, "uncertain", { errorClass: err.errorClass, providerRunId: err.providerRunId ?? providerRunId });
      return { status: "uncertain", syncRunId: runId, reason: err.errorClass, persisted: null, chargedUsd: null };
    }
    const errorClass = err instanceof CollectionFailed ? err.errorClass : "collection_error";
    await finish(pool, runId, "failed", { errorClass, providerRunId });
    return { status: "failed", syncRunId: runId, reason: errorClass, persisted: null, chargedUsd: null };
  }

  // 5. Persist, then record actual usage.
  // The provider already billed for this collection, so its cost is recorded
  // FIRST and independently of whether the data can be stored.
  let usageRecorded = false;
  const recordUsage = async (): Promise<void> => {
    if (usageRecorded || !provider.billable || batch.chargedUsd == null) return;
    await pool.query(
      "INSERT INTO ipostat.provider_usage (source_id, sync_run_id, period_month, kind, amount_usd, rows_charged) VALUES ($1, $2, $3, 'actual', $4, $5)",
      [provider.sourceId, runId, month, batch.chargedUsd, batch.records.length + batch.quarantined.length],
    );
    usageRecorded = true;
  };
  try {
    await recordUsage();
  } catch {
    // The reservation (the run's maximum charge) stays counted against the budget.
  }
  try {
    const persisted = await persistBatch(pool, runId, batch);
    await finish(pool, runId, "succeeded", {
      records: batch.records.length + batch.quarantined.length,
      quarantined: persisted.duplicate ? batch.quarantined.length : persisted.recordsQuarantined,
      written: persisted.observationsWritten,
      unchanged: persisted.observationsUnchanged,
      charged: batch.chargedUsd ?? null,
      providerRunId: batch.providerRunId ?? providerRunId,
      datasetId: batch.providerDatasetId ?? null,
    });
    return { status: "succeeded", syncRunId: runId, reason: persisted.duplicate ? "duplicate_batch" : null, persisted, chargedUsd: batch.chargedUsd ?? null };
  } catch (err) {
    const errorClass = err instanceof StorageNotPermitted ? "storage_not_permitted" : "persist_error";
    await finish(pool, runId, "failed", { errorClass, charged: batch.chargedUsd ?? null });
    return { status: "failed", syncRunId: runId, reason: errorClass, persisted: null, chargedUsd: batch.chargedUsd ?? null };
  }
}

/**
 * Restart recovery. A run left in "requested" or "started" by a process that
 * died is closed as failed (never started) or uncertain (the provider may
 * have run and billed). Neither is retried: the day's slot stays used and the
 * reservation stays counted, so a restart can never cause a second paid run.
 * Returns the number of runs closed.
 */
export async function recoverInterruptedRuns(pool: pg.Pool, olderThan: Date): Promise<number> {
  const res = await pool.query(
    "UPDATE ipostat.sync_run SET status = CASE WHEN status = 'requested' THEN 'failed' ELSE 'uncertain' END, finished_at = now(), error_class = CASE WHEN status = 'requested' THEN 'interrupted_before_start' ELSE 'interrupted' END WHERE status IN ('requested', 'started') AND requested_at < $1",
    [olderThan],
  );
  return res.rowCount ?? 0;
}
