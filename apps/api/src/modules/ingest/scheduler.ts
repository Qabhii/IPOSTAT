/**
 * Collection scheduler. Opt-in: the daemon starts only with SYNC_ENABLED=true
 * and at least one source in SYNC_SOURCES.
 *
 * Every `checkMs`, after `hourIst`, it offers each job in turn a chance to
 * run. Whether anything is due is the job's decision, made from PostgreSQL
 * (sync_run slots and checkpoints), so restarts and a second process cannot
 * cause an extra collection.
 *
 * On start it closes runs a dead process left open (recoverInterruptedRuns).
 */
import type pg from "pg";
import type { CollectionProvider } from "./types.ts";
import { istDate } from "./time.ts";
import { recoverInterruptedRuns, runIngest, type RunStatus } from "./worker.ts";

export interface JobOutcome {
  status: RunStatus;
  reason: string | null;
}

export interface ScheduledJob<T extends JobOutcome = JobOutcome> {
  sourceId: string;
  run(now: Date, signal: AbortSignal): Promise<T>;
}

/** Answers that only mean "nothing is due": not reported on every tick. */
const ROUTINE = new Set(["slot_already_used", "already_collected_today", "daily_attempts_used", "already_running"]);

/** A job that collects one provider through the ingestion worker, at most once per IST day. */
export function providerJob(pool: pg.Pool, provider: CollectionProvider, monthlyBudgetUsd = 0): ScheduledJob {
  return {
    sourceId: provider.sourceId,
    run: (now, signal) => runIngest(pool, provider, { trigger: "scheduled", monthlyBudgetUsd, now: () => now, signal }),
  };
}

export interface SchedulerOptions {
  pool: pg.Pool;
  jobs: ScheduledJob[];
  hourIst: number;
  checkMs: number;
  /** Runs older than this and still open at start-up are closed as interrupted. */
  recoverAfterMs?: number;
  now?: () => Date;
  onOutcome?: (sourceId: string, outcome: JobOutcome) => void;
  onError?: (sourceId: string) => void;
}

export function istHour(at: Date): number {
  return new Date(at.getTime() + 330 * 60_000).getUTCHours();
}

/** One pass over all jobs; returns the outcomes of the ones that were due. */
export async function schedulerTick(options: SchedulerOptions, signal: AbortSignal = new AbortController().signal): Promise<Array<{ sourceId: string; outcome: JobOutcome }>> {
  const now = (options.now ?? (() => new Date()))();
  if (istHour(now) < options.hourIst) return [];
  const results: Array<{ sourceId: string; outcome: JobOutcome }> = [];
  for (const job of options.jobs) {
    if (signal.aborted) break;
    try {
      const outcome = await job.run(now, signal);
      if (outcome.reason !== null && ROUTINE.has(outcome.reason)) continue;
      options.onOutcome?.(job.sourceId, outcome);
      results.push({ sourceId: job.sourceId, outcome });
    } catch {
      options.onError?.(job.sourceId);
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
  let pass: Promise<unknown> = Promise.resolve();
  let resolveDone: () => void = () => undefined;
  const done = new Promise<void>((r) => (resolveDone = r));
  const stop = () => {
    stopped = true;
    if (timer) clearTimeout(timer);
    // The current pass finishes first, so its run is closed before the pool ends.
    void pass.then(resolveDone);
  };
  signal.addEventListener("abort", stop, { once: true });
  const loop = async () => {
    if (stopped) return;
    pass = schedulerTick(options, signal);
    await pass;
    if (!stopped) timer = setTimeout(() => void loop(), options.checkMs);
  };
  void loop();
  return { stop, done };
}

export { istDate };
