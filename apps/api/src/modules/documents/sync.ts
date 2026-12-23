/**
 * Collection of official filings into PostgreSQL.
 *
 * One cycle per IST day covers three streams (drafts, RHPs, prospectuses).
 * Each stream commits in its own transaction together with its checkpoint, so
 * an interrupted cycle keeps what it stored and the next attempt continues at
 * the first unfinished stream. Filings are unique by link: seeing one again
 * only moves its last_seen_at.
 *
 * Attempts per day are bounded. After the source refuses a request, collection
 * stays paused, across days, until a person resumes it.
 */
import { createHash } from "node:crypto";
import type pg from "pg";
import { resolveCompany } from "../ingest/identity.ts";
import { StorageNotPermitted } from "../ingest/persist.ts";
import { istDate } from "../ingest/time.ts";
import { AccessRefused, fetchList, ListLayoutChanged, parseList, SEBI_SOURCE_ID, SourceUnavailable, STREAMS, type FetchListOptions, type ParsedList, type Stream } from "./sebi.ts";

const MAX_ATTEMPTS_PER_DAY = 3;
const PAUSE_BETWEEN_PAGES_MS = 4_000;
/** Session advisory lock: one filings collection at a time. */
const LOCK_KEY = 724_120_261;

export interface FilingsOutcome {
  status: "succeeded" | "failed" | "skipped";
  reason: string | null;
  syncRunId: number | null;
  streams: Array<{ stream: Stream; seen: number; added: number; rejected: number }>;
}

export interface FilingsOptions {
  trigger: "manual" | "scheduled";
  signal?: AbortSignal;
  now?: () => Date;
  sleep?: (ms: number) => Promise<void>;
  fetchImpl?: typeof fetch;
  /** Set by a person after a refusal has been understood. */
  resumeAfterRefusal?: boolean;
}

const skipped = (reason: string): FilingsOutcome => ({ status: "skipped", reason, syncRunId: null, streams: [] });

async function storagePermitted(db: pg.Pool | pg.PoolClient): Promise<boolean> {
  const r = await db.query<{ storage_status: string }>("SELECT storage_status FROM ipostat.source WHERE source_id = $1", [SEBI_SOURCE_ID]);
  return r.rows[0]?.storage_status === "permitted";
}

/** Stores one stream and its checkpoint in a single transaction. */
async function persistList(pool: pg.Pool, runId: number, stream: Stream, list: ParsedList, seenAt: Date, cycleKey: string | null): Promise<number> {
  const client = await pool.connect();
  try {
    await client.query("BEGIN", []);
    if (!(await storagePermitted(client))) throw new StorageNotPermitted();
    let added = 0;
    for (const f of list.filings) {
      const { companyId } = await resolveCompany(client, f.company);
      const r = await client.query<{ inserted: boolean }>(
        "INSERT INTO ipostat.official_document (source_id, company_id, doc_type, title, source_url, filed_on, first_run_id, first_seen_at, last_seen_at) VALUES ($1, $2, $3, $4, $5, $6, $7, $8, $8) ON CONFLICT (source_id, source_url) DO UPDATE SET last_seen_at = GREATEST(ipostat.official_document.last_seen_at, EXCLUDED.last_seen_at) RETURNING (xmax = 0) AS inserted",
        [SEBI_SOURCE_ID, companyId, f.docType, f.title, f.url, f.filedOn, runId, seenAt],
      );
      if (r.rows[0]?.inserted) added += 1;
    }
    for (const code of list.rejected) {
      await client.query("INSERT INTO ipostat.quarantine_record (sync_run_id, provider_ref, issue_codes) VALUES ($1, $2, $3)", [runId, stream, code]);
    }
    if (cycleKey !== null) {
      await client.query(
        "INSERT INTO ipostat.ingest_checkpoint (source_id, stream, cycle_key, sync_run_id, completed_at) VALUES ($1, $2, $3, $4, $5) ON CONFLICT (source_id, stream) DO UPDATE SET cycle_key = EXCLUDED.cycle_key, sync_run_id = EXCLUDED.sync_run_id, completed_at = EXCLUDED.completed_at",
        [SEBI_SOURCE_ID, stream, cycleKey, runId, seenAt],
      );
    }
    await client.query("COMMIT", []);
    return added;
  } catch (err) {
    await client.query("ROLLBACK", []).catch(() => undefined);
    throw err;
  } finally {
    client.release();
  }
}

async function openRun(pool: pg.Pool, slot: string, trigger: "manual" | "scheduled"): Promise<number | null> {
  const r = await pool.query<{ sync_run_id: string }>(
    "INSERT INTO ipostat.sync_run (source_id, slot_key, trigger, status, started_at) VALUES ($1, $2, $3, 'started', now()) ON CONFLICT (source_id, slot_key) DO NOTHING RETURNING sync_run_id",
    [SEBI_SOURCE_ID, slot, trigger],
  );
  return r.rows[0] ? Number(r.rows[0].sync_run_id) : null;
}

async function closeRun(pool: pg.Pool, runId: number, status: "succeeded" | "failed", reason: string | null, streams: FilingsOutcome["streams"]): Promise<void> {
  const sum = (k: "seen" | "added" | "rejected") => streams.reduce((n, s) => n + s[k], 0);
  await pool.query(
    "UPDATE ipostat.sync_run SET status = $2, error_class = $3, finished_at = now(), records_received = $4, observations_written = $5, observations_unchanged = $6, records_quarantined = $7 WHERE sync_run_id = $1",
    [runId, status, reason, sum("seen"), sum("added"), sum("seen") - sum("added"), sum("rejected")],
  );
}

function reasonOf(err: unknown, signal: AbortSignal): string {
  if (signal.aborted) return "interrupted";
  if (err instanceof AccessRefused) return "access_refused";
  if (err instanceof ListLayoutChanged) return "layout_changed";
  if (err instanceof SourceUnavailable) return "source_unavailable";
  if (err instanceof StorageNotPermitted) return "storage_not_permitted";
  return "persist_error";
}

export async function syncFilings(pool: pg.Pool, options: FilingsOptions): Promise<FilingsOutcome> {
  if (!(await storagePermitted(pool))) return skipped("storage_not_permitted");
  const lock = await pool.connect();
  let locked = false;
  try {
    locked = (await lock.query<{ ok: boolean }>("SELECT pg_try_advisory_lock($1) AS ok", [LOCK_KEY])).rows[0]?.ok === true;
    if (!locked) return skipped("already_running");
    return await runCycle(pool, options);
  } finally {
    if (locked) await lock.query("SELECT pg_advisory_unlock($1)", [LOCK_KEY]).catch(() => undefined);
    lock.release();
  }
}

async function runCycle(pool: pg.Pool, options: FilingsOptions): Promise<FilingsOutcome> {
  const now = options.now ?? (() => new Date());
  const sleep = options.sleep ?? ((ms: number) => new Promise<void>((r) => setTimeout(r, ms)));
  const signal = options.signal ?? new AbortController().signal;
  const cycle = istDate(now());

  // The lock is held, so any run still open belongs to a process that died.
  await pool.query(
    "UPDATE ipostat.sync_run SET status = 'failed', error_class = 'interrupted', finished_at = now() WHERE source_id = $1 AND status IN ('requested', 'started')",
    [SEBI_SOURCE_ID],
  );
  const last = await pool.query<{ error_class: string | null }>(
    "SELECT error_class FROM ipostat.sync_run WHERE source_id = $1 AND slot_key LIKE 'daily-%' ORDER BY sync_run_id DESC LIMIT 1",
    [SEBI_SOURCE_ID],
  );
  if (last.rows[0]?.error_class === "access_refused" && options.resumeAfterRefusal !== true) return skipped("paused_after_refusal");

  const done = await pool.query<{ stream: string }>("SELECT stream FROM ipostat.ingest_checkpoint WHERE source_id = $1 AND cycle_key = $2", [SEBI_SOURCE_ID, cycle]);
  const finished = new Set(done.rows.map((r) => r.stream));
  const pending = STREAMS.filter((s) => !finished.has(s));
  if (pending.length === 0) return skipped("already_collected_today");

  const attempts = await pool.query<{ n: number }>("SELECT count(*)::int AS n FROM ipostat.sync_run WHERE source_id = $1 AND slot_key LIKE $2", [SEBI_SOURCE_ID, `daily-${cycle}-%`]);
  const attempt = attempts.rows[0]!.n + 1;
  if (attempt > MAX_ATTEMPTS_PER_DAY) return skipped("daily_attempts_used");
  const runId = await openRun(pool, `daily-${cycle}-${attempt}`, options.trigger);
  if (runId === null) return skipped("already_running");

  const streams: FilingsOutcome["streams"] = [];
  const http: FetchListOptions = { signal, sleep, ...(options.fetchImpl ? { fetchImpl: options.fetchImpl } : {}) };
  try {
    for (const [i, stream] of pending.entries()) {
      if (i > 0) await sleep(PAUSE_BETWEEN_PAGES_MS);
      const list = parseList(await fetchList(stream, http), stream);
      const added = await persistList(pool, runId, stream, list, now(), cycle);
      streams.push({ stream, seen: list.filings.length, added, rejected: list.rejected.length });
    }
    await closeRun(pool, runId, "succeeded", null, streams);
    return { status: "succeeded", reason: null, syncRunId: runId, streams };
  } catch (err) {
    const reason = reasonOf(err, signal);
    await closeRun(pool, runId, "failed", reason, streams);
    return { status: "failed", reason, syncRunId: runId, streams };
  }
}

/** Backfill from a list page the owner saved in a browser. Importing the same file twice is a no-op. */
export async function importSavedList(pool: pg.Pool, html: string, stream: Stream, now: Date = new Date()): Promise<FilingsOutcome> {
  if (!(await storagePermitted(pool))) return skipped("storage_not_permitted");
  let list: ParsedList;
  try {
    list = parseList(html, stream);
  } catch {
    return { status: "failed", reason: "layout_changed", syncRunId: null, streams: [] };
  }
  const digest = createHash("sha256").update(`${stream}\0${html}`).digest("hex").slice(0, 32);
  const runId = await openRun(pool, `file-${digest}`, "manual");
  if (runId === null) return skipped("file_already_imported");
  try {
    const added = await persistList(pool, runId, stream, list, now, null);
    const streams = [{ stream, seen: list.filings.length, added, rejected: list.rejected.length }];
    await closeRun(pool, runId, "succeeded", null, streams);
    return { status: "succeeded", reason: null, syncRunId: runId, streams };
  } catch (err) {
    const reason = reasonOf(err, new AbortController().signal);
    // Free the slot so a corrected attempt can import the same file.
    await pool.query("UPDATE ipostat.sync_run SET slot_key = slot_key || '-failed-' || sync_run_id::text WHERE sync_run_id = $1", [runId]);
    await closeRun(pool, runId, "failed", reason, []);
    return { status: "failed", reason, syncRunId: runId, streams: [] };
  }
}
