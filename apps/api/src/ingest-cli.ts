/**
 * Ingestion worker entry point (A08), independent of the API process.
 *
 *   pnpm --filter @ipo-stat/api ingest -- --source synthetic
 *   pnpm --filter @ipo-stat/api ingest -- --source ipoguru
 *   pnpm --filter @ipo-stat/api ingest -- --source apify --confirm-billable
 *   pnpm --filter @ipo-stat/api ingest -- --daemon      (scheduled; SYNC_ENABLED=true and SYNC_SOURCES)
 *
 * The synthetic source needs no network. The apify source is billable and
 * runs only when ALL of these hold: SYNC_ENABLED=true, APIFY_API_TOKEN is set,
 * PROVIDER_MONTHLY_BUDGET_USD covers the run's maximum charge, the
 * --confirm-billable flag is present, the source's storage permission is
 * recorded in the database, and today's slot has not been used. Output is
 * fixed text and counts only: never tokens, URLs, provider text or SQL errors.
 */
import { resolve } from "node:path";
import { ConfigError, parseIngestConfig } from "./config/env.ts";
import { createPool, closePool } from "./db/pool.ts";
import { safeError } from "./logging/logger.ts";
import { startScheduler } from "./modules/ingest/scheduler.ts";
import { runIngest, type IngestOutcome } from "./modules/ingest/worker.ts";
import { IpoGuruClient } from "./modules/providers/ipoguru/client.ts";
import { createIpoGuruCollector } from "./modules/providers/ipoguru/collector.ts";
import { createSyntheticProvider } from "./modules/ingest/synthetic.ts";
import { createApifyProvider } from "./modules/providers/apify/provider.ts";
import type { CollectionProvider } from "./modules/ingest/types.ts";

function flag(name: string): string | true | undefined {
  const i = process.argv.indexOf(`--${name}`);
  if (i < 0) return undefined;
  const next = process.argv[i + 1];
  return next === undefined || next.startsWith("--") ? true : next;
}

type Config = ReturnType<typeof parseIngestConfig>;

/** Builds a provider or explains why it cannot run. Never reads or prints a secret. */
function buildProvider(name: string, config: Config, opts: { confirmedBillable: boolean }): CollectionProvider | string {
  if (name === "synthetic") {
    return createSyntheticProvider({ datasetPath: resolve(import.meta.dirname, "../../../data/synthetic/ipo-demo.json") });
  }
  if (!config.SYNC_ENABLED) return "live collection is disabled: set SYNC_ENABLED=true";
  if (name === "apify") {
    if (!config.APIFY_API_TOKEN) return "APIFY_API_TOKEN is not set";
    if (!opts.confirmedBillable) return "a billable collection needs --confirm-billable";
    if (config.PROVIDER_MONTHLY_BUDGET_USD < config.APIFY_MAX_CHARGE_USD) return "PROVIDER_MONTHLY_BUDGET_USD is below the per-run cap";
    return createApifyProvider({ token: config.APIFY_API_TOKEN, maxItems: config.APIFY_MAX_ITEMS, maxChargeUsd: config.APIFY_MAX_CHARGE_USD });
  }
  if (name === "ipoguru") {
    if (!config.IPOGURU_API_KEY) return "IPOGURU_API_KEY is not set";
    return createIpoGuruCollector({
      client: new IpoGuruClient({ apiKey: config.IPOGURU_API_KEY, timeoutMs: config.IPOGURU_TIMEOUT_MS, maxPerMinute: config.IPOGURU_MAX_PER_MINUTE }),
      catalogueMonths: config.IPOGURU_CATALOGUE_MONTHS,
    });
  }
  return "--source must be synthetic, apify or ipoguru";
}

async function run(): Promise<number> {
  let config;
  try {
    config = parseIngestConfig(process.env);
  } catch (err) {
    if (err instanceof ConfigError) {
      process.stderr.write(`${err.message}\n`);
      return 78;
    }
    throw err;
  }
  const abort = new AbortController();
  process.once("SIGTERM", () => abort.abort());
  process.once("SIGINT", () => abort.abort());

  if (process.argv.includes("--daemon")) return daemon(config, abort);

  const sourceName = flag("source");
  const provider = buildProvider(typeof sourceName === "string" ? sourceName : "", config, { confirmedBillable: flag("confirm-billable") === true });
  if (typeof provider === "string") return refuse(provider);

  const pool = createPool(config, { warn: () => undefined }, "ipostat-ingest");
  try {
    const outcome = await runIngest(pool, provider, {
      trigger: "manual",
      monthlyBudgetUsd: config.PROVIDER_MONTHLY_BUDGET_USD,
      signal: abort.signal,
    });
    process.stdout.write(`${JSON.stringify(summary(provider.sourceId, outcome))}\n`);
    return outcome.status === "succeeded" || outcome.status === "skipped" ? 0 : 1;
  } catch (err) {
    process.stderr.write(`ingestion failed: ${JSON.stringify(safeError(err))}\n`);
    return 1;
  } finally {
    await closePool(pool);
  }
}

function summary(source: string, outcome: IngestOutcome) {
  const p = outcome.persisted;
  return {
    source,
    status: outcome.status,
    reason: outcome.reason,
    syncRunId: outcome.syncRunId,
    duplicateBatch: p?.duplicate ?? null,
    records: p?.ipos ?? null,
    observationsWritten: p?.observationsWritten ?? null,
    observationsUnchanged: p?.observationsUnchanged ?? null,
    quarantined: p?.recordsQuarantined ?? null,
    chargedUsd: outcome.chargedUsd,
  };
}

/** Scheduled collection: opt-in (SYNC_ENABLED=true and SYNC_SOURCES), at most one run per source per IST day. */
async function daemon(config: Config, abort: AbortController): Promise<number> {
  if (!config.SYNC_ENABLED) return refuse("scheduled collection is disabled: set SYNC_ENABLED=true");
  if (config.SYNC_SOURCES.length === 0) return refuse("SYNC_SOURCES is empty: list ipoguru and/or apify");
  const providers: CollectionProvider[] = [];
  for (const name of config.SYNC_SOURCES) {
    // Listing a source in SYNC_SOURCES is the owner's explicit configuration of its scheduled runs.
    const p = buildProvider(name, config, { confirmedBillable: true });
    if (typeof p === "string") return refuse(`${name}: ${p}`);
    providers.push(p);
  }
  const pool = createPool(config, { warn: () => undefined }, "ipostat-ingest-daemon");
  process.stdout.write(`${JSON.stringify({ daemon: "started", sources: config.SYNC_SOURCES, hourIst: config.SYNC_HOUR_IST })}\n`);
  try {
    const running = await startScheduler(
      {
        pool,
        providers,
        hourIst: config.SYNC_HOUR_IST,
        checkMs: config.SYNC_CHECK_MINUTES * 60_000,
        monthlyBudgetUsd: config.PROVIDER_MONTHLY_BUDGET_USD,
        onOutcome: (source, outcome) => process.stdout.write(`${JSON.stringify(summary(source, outcome))}\n`),
        onError: (source) => process.stderr.write(`${JSON.stringify({ source, error: "scheduler_tick_failed" })}\n`),
      },
      abort.signal,
    );
    await running.done;
    return 0;
  } finally {
    await closePool(pool);
  }
}

function refuse(message: string): number {
  process.stderr.write(`${message}\n`);
  return 78;
}

process.exitCode = await run();
