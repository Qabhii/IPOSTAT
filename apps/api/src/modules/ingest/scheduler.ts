/**
 * Daily scheduler (A09). Opt-in: the daemon starts only with SYNC_ENABLED=true
 * and at least one source in SYNC_SOURCES.
 *
 * Every `checkMs` it asks, for each configured source in turn, whether today's
 * collection is due: after `hourIst`, and only if the database says the day's
 * slot is unused. The decision lives in PostgreSQL (sync_run UNIQUE per source
 * and IST day), so restarts and a second process cannot cause a second
 * collection. A failed or uncertain collection is NOT retried the same day.
 *
 * On start it closes runs a dead process left open (recoverInterruptedRuns).
 */
import type pg from "pg";
import type { CollectionProvider } from "./types.ts";
import { istDate } from "./time.ts";
import { recoverInterruptedRuns, runIngest, type IngestOutcome } from "./worker.ts";

export interface SchedulerOptions {
  pool: pg.Pool;
  providers: CollectionProvider[];
  hourIst: number;
  checkMs: number;
  monthlyBudgetUsd: number;
  /** Runs older than this and still open at start-up are closed as interrupted. */
  recoverAfterMs?: number;
  now?: () => Date;
  onOutcome?: (sourceId: string, outcome: IngestOutcome) => void;
  onError?: (sourceId: string) => void;
}

export function istHour(at: Date): number {
  return new Date(at.getTime() + 330 * 60_000).getUTCHours();
}

/** One pass over all sources; returns the outcomes of the sources that were due. */
export async function schedulerTick(options: SchedulerOptions): Promise<Array<{ sourceId: string; outcome: IngestOutcome }>> {
  const now = (options.now ?? (() => new Date()))();
  if (istHour(now) < options.hourIst) return [];
  const results: Array<{ sourceId: string; outcome: IngestOutcome }> = [];
  for (const provider of options.providers) {
    try {
      const outcome = await runIngest(options.pool, provider, {
        trigger: "scheduled",
        monthlyBudgetUsd: options.monthlyBudgetUsd,
        now: () => now,
      });
      // "slot_already_used" is the normal answer for every tick after the first.
      if (outcome.reason !== "slot_already_used") {
        options.onOutcome?.(provider.sourceId, outcome);
        results.push({ sourceId: provider.sourceId, outcome });
      }
    } catch {
      options.onError?.(provider.sourceId);
    }
  }
  return results;
}

export interface RunningScheduler {
  stop(): void;
  done: Promise<void>;
}

export async function startScheduler(options: SchedulerOptions, signal: AbortSignal): Promise<RunningScheduler> {
  const now = (options.now ?? (() => new Date()))();
  await recoverInterruptedRuns(options.pool, new Date(now.getTime() - (options.recoverAfterMs ?? 15 * 60_000)));
  let timer: NodeJS.Timeout | undefined;
  let stopped = false;
  let resolveDone: () => void = () => undefined;
  const done = new Promise<void>((r) => (resolveDone = r));
  const stop = () => {
    stopped = true;
    if (timer) clearTimeout(timer);
    resolveDone();
  };
  signal.addEventListener("abort", stop, { once: true });
  const loop = async () => {
    if (stopped) return;
    await schedulerTick(options);
    if (!stopped) timer = setTimeout(() => void loop(), options.checkMs);
  };
  void loop();
  return { stop, done };
}

export { istDate };
