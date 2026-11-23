/**
 * Lifecycle-driven synchronization (directive §8), in-memory stage.
 *
 * Users read IPO STAT's backend copy; this scheduler, not user visits,
 * keeps it current, within the provider's published quotas:
 *   - catalogue (one bulk call: dates, terms and current GMP for every
 *     issue) refreshed every `catalogueSeconds` while any IPO is upcoming or
 *     open, during the IST data day; otherwise left to lazy reads;
 *   - OPEN IPOs: subscription and GMP history every `openSectionsSeconds`
 *     during the bidding/reporting window (IST weekdays), static detail
 *     every `staticDetailSeconds`;
 *   - OPEN -> CLOSED transition: one final reconciliation of detail and
 *     subscription, then no more subscription polling;
 *   - CLOSED (unlisted): listing-confirmation detail check every
 *     `listingCheckSeconds`;
 *   - LISTED: no polling.
 * Safeguards: one tick at a time (no overlapping runs), a per-tick task cap
 * (no bursts when many IPOs open together), a daily-quota reserve kept for
 * discovery and reconciliation, exponential back-off after consecutive
 * failures (circuit breaker), and missed runs simply run on the next tick.
 *
 * Persistence of observations and restart recovery belong to the historical
 * database milestone (blocked on O-3 and storage rights); this stage keeps
 * the shared cache warm and records lifecycle transitions in the log.
 */
import { ProviderError } from "../providers/ipoguru/client.ts";
import type { IpoRecord, IpoStatus } from "./domain.ts";
import type { ResearchService } from "./service.ts";

export interface SyncSettings {
  catalogueSeconds: number;
  openSectionsSeconds: number;
  staticDetailSeconds: number;
  listingCheckSeconds: number;
  /** Max provider tasks per tick, so simultaneous openings never burst. */
  maxTasksPerTick: number;
  /** Below this many requests left today, only catalogue refreshes run. */
  dailyReserve: number;
}

export const DEFAULT_SYNC: SyncSettings = {
  catalogueSeconds: 900,
  openSectionsSeconds: 900,
  staticDetailSeconds: 6 * 3600,
  listingCheckSeconds: 6 * 3600,
  maxTasksPerTick: 6,
  dailyReserve: 100,
};

export interface SyncEvents {
  transition?(event: { providerRef: string; from: IpoStatus; to: IpoStatus }): void;
  failure?(error: unknown, task: string): void;
}

type Task = { key: string; run: () => Promise<void> };

const IST_OFFSET_MS = 330 * 60_000;

/** Minutes since IST midnight and IST weekday (0 = Sunday). */
function ist(nowMs: number): { minutes: number; weekday: number } {
  const d = new Date(nowMs + IST_OFFSET_MS);
  return { minutes: d.getUTCHours() * 60 + d.getUTCMinutes(), weekday: d.getUTCDay() };
}

/** Exchange bidding and subscription reporting: weekdays 09:00-19:30 IST. */
export function inBiddingWindow(nowMs: number): boolean {
  const { minutes, weekday } = ist(nowMs);
  return weekday >= 1 && weekday <= 5 && minutes >= 9 * 60 && minutes <= 19 * 60 + 30;
}

/** GMP is reported through the day: 08:00-23:00 IST, every day. */
export function inDataDay(nowMs: number): boolean {
  const { minutes } = ist(nowMs);
  return minutes >= 8 * 60 && minutes <= 23 * 60;
}

export class ResearchSync {
  readonly #service: ResearchService;
  readonly #settings: SyncSettings;
  readonly #now: () => number;
  readonly #events: SyncEvents;
  readonly #lastRun = new Map<string, number>();
  #previous = new Map<string, IpoStatus>();
  readonly #pendingReconcile = new Set<string>();
  #running = false;
  #failures = 0;
  #pausedUntil = 0;
  #timer: ReturnType<typeof setInterval> | undefined;

  constructor(service: ResearchService, settings: SyncSettings = DEFAULT_SYNC, options: { now?: () => number; events?: SyncEvents } = {}) {
    this.#service = service;
    this.#settings = settings;
    this.#now = options.now ?? Date.now;
    this.#events = options.events ?? {};
  }

  start(intervalMs = 60_000): void {
    if (this.#timer || !this.#service.configured) return;
    void this.tick();
    this.#timer = setInterval(() => void this.tick(), intervalMs);
    this.#timer.unref?.();
  }

  stop(): void {
    if (this.#timer) clearInterval(this.#timer);
    this.#timer = undefined;
  }

  #due(key: string, everySeconds: number, now: number): boolean {
    const last = this.#lastRun.get(key);
    return last === undefined || now - last >= everySeconds * 1000;
  }

  /** One scheduling pass. Returns the task keys it ran (for tests and logs). */
  async tick(): Promise<string[]> {
    if (this.#running || !this.#service.configured) return [];
    const now = this.#now();
    if (now < this.#pausedUntil) return [];
    this.#running = true;
    const ran: string[] = [];
    try {
      let records = this.#service.cachedRecords();
      const active = records === null || records.some((r) => r.status === "open" || r.status === "upcoming");
      if (this.#due("catalogue", this.#settings.catalogueSeconds, now) && active && (records === null || inDataDay(now))) {
        await this.#run({ key: "catalogue", run: () => this.#service.refreshCatalogue() }, now, ran);
        records = this.#service.cachedRecords();
      }
      if (records === null) return ran;
      this.#detectTransitions(records);

      const remaining = this.#service.remainingToday();
      if (remaining !== null && remaining < this.#settings.dailyReserve) return ran;

      for (const task of this.#plan(records, now)) {
        if (ran.length >= this.#settings.maxTasksPerTick) break;
        await this.#run(task, now, ran);
      }
      return ran;
    } finally {
      this.#running = false;
    }
  }

  #plan(records: IpoRecord[], now: number): Task[] {
    const tasks: Task[] = [];
    const s = this.#settings;
    for (const ref of this.#pendingReconcile) {
      tasks.push({
        key: `reconcile:${ref}`,
        run: async () => {
          await this.#service.refreshIpo(ref, ["detail", "subscription"]);
          this.#pendingReconcile.delete(ref);
        },
      });
    }
    for (const r of records) {
      const ref = r.provenance.providerRef;
      if (r.status === "open") {
        if (inBiddingWindow(now) && this.#due(`sections:${ref}`, s.openSectionsSeconds, now)) {
          tasks.push({ key: `sections:${ref}`, run: () => this.#service.refreshIpo(ref, ["subscription", "gmp-history"]) });
        }
        if (this.#due(`detail:${ref}`, s.staticDetailSeconds, now)) {
          tasks.push({ key: `detail:${ref}`, run: () => this.#service.refreshIpo(ref, ["detail"]) });
        }
      } else if (r.status === "closed" && !this.#pendingReconcile.has(ref)) {
        if (this.#due(`listing-check:${ref}`, s.listingCheckSeconds, now)) {
          tasks.push({ key: `listing-check:${ref}`, run: () => this.#service.refreshIpo(ref, ["detail"]) });
        }
      }
      // upcoming: covered by the catalogue's bulk GMP; listed: no polling.
    }
    return tasks;
  }

  #detectTransitions(records: IpoRecord[]): void {
    const next = new Map<string, IpoStatus>();
    for (const r of records) {
      const ref = r.provenance.providerRef;
      next.set(ref, r.status);
      const before = this.#previous.get(ref);
      if (before !== undefined && before !== r.status) {
        this.#events.transition?.({ providerRef: ref, from: before, to: r.status });
        if (before === "open" && r.status === "closed") this.#pendingReconcile.add(ref);
      }
    }
    this.#previous = next;
  }

  async #run(task: Task, now: number, ran: string[]): Promise<void> {
    ran.push(task.key);
    this.#lastRun.set(task.key, now);
    try {
      await task.run();
      this.#failures = 0;
    } catch (err) {
      this.#events.failure?.(err, task.key);
      this.#failures += 1;
      // Quota exhaustion: the client already blocks until IST midnight.
      const backoff = err instanceof ProviderError && err.kind === "quota" ? 3_600_000 : Math.min(3_600_000, 60_000 * 2 ** (this.#failures - 1));
      if (this.#failures >= 3 || (err instanceof ProviderError && (err.kind === "quota" || err.kind === "auth"))) {
        this.#pausedUntil = now + backoff;
      }
    }
  }
}
