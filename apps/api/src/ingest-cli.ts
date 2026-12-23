/**
 * Data ingestion entry point, independent of the API process and of user requests.
 *
 *   ingest --source sebi [--resume-after-refusal]       filing lists; needs SYNC_ENABLED=true
 *   ingest --source official --file <import.json>       facts read from official documents
 *   ingest --listing-file <page.html> --stream <draft|rhp|prospectus>
 *                                                       backfill from a SEBI list page saved in a browser
 *   ingest --document-file <file.pdf> --document <id>   store a copy; refused unless storage is permitted
 *   ingest --daemon                                     scheduled; SYNC_ENABLED=true and SYNC_SOURCES
 *
 * No source is billable. Every command is safe to repeat. Output is fixed
 * text and counts only: never credentials, page text or SQL errors.
 */
import { readFile } from "node:fs/promises";
import { resolve } from "node:path";
import type pg from "pg";
import { ConfigError, parseIngestConfig } from "./config/env.ts";
import { createPool, closePool } from "./db/pool.ts";
import { safeError } from "./logging/logger.ts";
import { SEBI_SOURCE_ID, STREAMS } from "./modules/documents/sebi.ts";
import { storeDocumentFile } from "./modules/documents/store.ts";
import { importSavedList, syncFilings } from "./modules/documents/sync.ts";
import { createOfficialImport } from "./modules/ingest/manual-official.ts";
import { startScheduler } from "./modules/ingest/scheduler.ts";
import { runIngest } from "./modules/ingest/worker.ts";

const REPO_ROOT = resolve(import.meta.dirname, "../../..");
/** pnpm runs scripts in the package folder; paths are given from where the user typed the command. */
const userPath = (p: string) => resolve(process.env.INIT_CWD ?? process.cwd(), p);

const has = (name: string) => process.argv.includes(`--${name}`);
function value(name: string): string | undefined {
  const i = process.argv.indexOf(`--${name}`);
  const next = i < 0 ? undefined : process.argv[i + 1];
  return next?.startsWith("--") ? undefined : next;
}

const print = (o: object) => process.stdout.write(`${JSON.stringify(o)}\n`);
function refuse(message: string): number {
  process.stderr.write(`${message}\n`);
  return 78;
}
const exitCode = (status: string) => (status === "succeeded" || status === "skipped" ? 0 : 1);

type Config = ReturnType<typeof parseIngestConfig>;

async function withPool(config: Config, name: string, fn: (pool: pg.Pool) => Promise<number>): Promise<number> {
  const pool = createPool(config, { warn: () => undefined }, name);
  try {
    return await fn(pool);
  } catch (err) {
    process.stderr.write(`ingestion failed: ${JSON.stringify(safeError(err))}\n`);
    return 1;
  } finally {
    await closePool(pool);
  }
}

async function run(): Promise<number> {
  let config: Config;
  try {
    config = parseIngestConfig(process.env);
  } catch (err) {
    if (err instanceof ConfigError) return refuse(err.message);
    throw err;
  }
  const abort = new AbortController();
  process.once("SIGTERM", () => abort.abort());
  process.once("SIGINT", () => abort.abort());

  if (has("daemon")) return daemon(config, abort.signal);

  const listing = value("listing-file");
  if (listing !== undefined) {
    const stream = STREAMS.find((s) => s === value("stream"));
    if (!stream) return refuse(`--stream must be one of ${STREAMS.join(", ")}`);
    const html = await readFile(userPath(listing), "utf8").catch(() => null);
    if (html === null) return refuse("the listing file cannot be read");
    return withPool(config, "ipostat-ingest", async (pool) => {
      const outcome = await importSavedList(pool, html, stream);
      print({ source: SEBI_SOURCE_ID, ...outcome });
      return exitCode(outcome.status);
    });
  }

  const document = value("document-file");
  if (document !== undefined) {
    const id = value("document") ?? "";
    if (!/^[1-9]\d{0,14}$/.test(id)) return refuse("--document must be a document id");
    const bytes = await readFile(userPath(document)).catch(() => null);
    if (bytes === null) return refuse("the document file cannot be read");
    return withPool(config, "ipostat-ingest", async (pool) => {
      const outcome = await storeDocumentFile(pool, config.DOCUMENT_STORE_DIR ?? resolve(REPO_ROOT, "storage/documents"), Number(id), bytes, "manual_import");
      print(outcome);
      return outcome.status === "refused" ? 1 : 0;
    });
  }

  const source = value("source");
  if (source === "sebi") {
    if (!config.SYNC_ENABLED) return refuse("live collection is disabled: set SYNC_ENABLED=true");
    return withPool(config, "ipostat-ingest", async (pool) => {
      const outcome = await syncFilings(pool, { trigger: "manual", signal: abort.signal, resumeAfterRefusal: has("resume-after-refusal") });
      print({ source: SEBI_SOURCE_ID, ...outcome });
      return exitCode(outcome.status);
    });
  }
  if (source === "official") {
    const file = value("file");
    if (file === undefined) return refuse("--file is required: the import file");
    return withPool(config, "ipostat-ingest", async (pool) => {
      const provider = createOfficialImport({ path: userPath(file) });
      const outcome = await runIngest(pool, provider, { trigger: "manual", monthlyBudgetUsd: 0, signal: abort.signal });
      const p = outcome.persisted;
      print({
        source: provider.sourceId,
        status: outcome.status,
        reason: outcome.reason,
        syncRunId: outcome.syncRunId,
        records: p?.ipos ?? null,
        observationsWritten: p?.observationsWritten ?? null,
        observationsUnchanged: p?.observationsUnchanged ?? null,
        quarantined: p?.recordsQuarantined ?? null,
      });
      // A rejected issue is a problem the operator must see, even though the valid ones were stored.
      return (p?.recordsQuarantined ?? 0) > 0 ? 1 : exitCode(outcome.status);
    });
  }
  return refuse("use --source sebi, --source official, --listing-file, --document-file or --daemon");
}

async function daemon(config: Config, signal: AbortSignal): Promise<number> {
  if (!config.SYNC_ENABLED) return refuse("scheduled collection is disabled: set SYNC_ENABLED=true");
  if (config.SYNC_SOURCES.length === 0) return refuse("SYNC_SOURCES is empty: list sebi");
  return withPool(config, "ipostat-ingest-daemon", async (pool) => {
    print({ daemon: "started", sources: config.SYNC_SOURCES, hourIst: config.SYNC_HOUR_IST });
    const running = await startScheduler(
      {
        pool,
        jobs: [{ sourceId: SEBI_SOURCE_ID, run: (now, s) => syncFilings(pool, { trigger: "scheduled", now: () => now, signal: s }) }],
        hourIst: config.SYNC_HOUR_IST,
        checkMs: config.SYNC_CHECK_MINUTES * 60_000,
        onOutcome: (source, outcome) => print({ source, ...outcome }),
        onError: (source) => process.stderr.write(`${JSON.stringify({ source, error: "scheduler_tick_failed" })}\n`),
      },
      signal,
    );
    await running.done;
    return 0;
  });
}

process.exitCode = await run();
