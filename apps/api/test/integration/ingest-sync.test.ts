/**
 * The generic worker against real PostgreSQL 17: a permitted provider through
 * the pipeline (the decommissioned IPO Guru adapter serves as the example), source isolation, cost recorded when storage fails, the daily scheduler, restart
 * recovery and budget enforcement across days.
 */
import { randomBytes } from "node:crypto";
import { readFileSync } from "node:fs";
import { resolve } from "node:path";
import type pg from "pg";
import { afterEach, beforeEach, describe, expect, it } from "vitest";
import { defaultMigrationsDirectory, migrate } from "../../src/db/migrate.ts";
import { createSyntheticProvider } from "../support/synthetic.ts";
import { providerJob, startScheduler, schedulerTick } from "../../src/modules/ingest/scheduler.ts";
import type { CollectedBatch, CollectionProvider } from "../../src/modules/ingest/types.ts";
import { runIngest } from "../../src/modules/ingest/worker.ts";
import { createIpoGuruCollector } from "../../src/modules/legacy-gmp/ipoguru/collector.ts";
import { PgResearchService } from "../../src/modules/catalogue/pg-service.ts";
import { clientFor, createTempDatabase, onDatabase, testConnection, type TempDatabase } from "./support.ts";

const DATASET = resolve(import.meta.dirname, "../../../../data/synthetic/ipo-demo.json");
const CATALOGUE = JSON.parse(readFileSync(resolve(import.meta.dirname, "../fixtures/ipoguru/catalogue.json"), "utf8")) as unknown;
const NOW = new Date("2026-12-09T06:00:00Z"); // 11:30 IST

let db: TempDatabase;
let loader: pg.Pool;
let reader: pg.Pool;
const roles: string[] = [];

async function makeLogin(group: string): Promise<pg.Pool> {
  const name = `ipostat_it_${group}_${randomBytes(4).toString("hex")}`;
  const password = randomBytes(18).toString("hex");
  roles.push(name);
  await onDatabase(db, async (c) => {
    // eslint-disable-next-line no-restricted-syntax -- test-only role: fixed prefix + hex, escaped
    await c.query(`CREATE ROLE ${c.escapeIdentifier(name)} LOGIN PASSWORD ${c.escapeLiteral(password)} IN ROLE ${c.escapeIdentifier(group)}`);
  });
  return db.pool({ database: { ...db.connection, user: name, password } }, "ipostat-it-role");
}

async function admin<T>(sql: string, values: unknown[] = []): Promise<{ rows: T[] }> {
  return (await onDatabase(db, (c) => c.query(sql, values))) as unknown as { rows: T[] };
}

const permit = (id: string, display = true) =>
  admin(
    "UPDATE ipostat.source SET storage_status = 'permitted', display_status = $2, permission_ref = 'test fixture' WHERE source_id = $1",
    [id, display ? "permitted" : "not_established"],
  );

const guru = (now = NOW) =>
  createIpoGuruCollector({ client: { catalogue: async () => ({ body: CATALOGUE, plan: "standard", remainingToday: 5 }) }, catalogueMonths: 6, now: () => now });

const opts = (now = NOW) => ({ trigger: "manual" as const, monthlyBudgetUsd: 10, now: () => now });

beforeEach(async () => {
  db = await createTempDatabase();
  await migrate(db.connection, defaultMigrationsDirectory());
  loader = await makeLogin("ipostat_loader");
  reader = await makeLogin("ipostat_api");
});

afterEach(async () => {
  await loader?.end().catch(() => undefined);
  await reader?.end().catch(() => undefined);
  await db.drop();
  const c = clientFor(testConnection());
  await c.connect();
  for (const r of roles.splice(0)) {
    // eslint-disable-next-line no-restricted-syntax -- test-only role names we created
    await c.query(`DROP ROLE IF EXISTS ${c.escapeIdentifier(r)}`);
  }
  await c.end();
});

describe("IPO Guru through the PostgreSQL pipeline", () => {
  it("is refused until storage permission is recorded, then stored with provenance and served with attribution", async () => {
    expect(await runIngest(loader, guru(), opts())).toMatchObject({ status: "skipped", reason: "storage_not_permitted" });
    expect((await admin<{ n: number }>("SELECT count(*)::int AS n FROM ipostat.observation")).rows[0]!.n).toBe(0);

    await permit("src_ipoguru");
    const out = await runIngest(loader, guru(), opts());
    expect(out).toMatchObject({ status: "succeeded" });
    expect(out.persisted!.ipos).toBeGreaterThan(0);

    const svc = new PgResearchService(reader, { staleAfterHours: 36, now: () => NOW });
    const list = await svc.listIpos({ sort: "openDate", dir: "desc", page: 1, pageSize: 50 });
    expect(list.source).toMatchObject({ provider: "ipoguru", providerName: "IPO Guru" });
    expect(list.page.items.every((r) => r.provenance.provider === "ipoguru")).toBe(true);
    // Same day again: slot used; no second collection.
    expect(await runIngest(loader, guru(), opts())).toMatchObject({ status: "skipped", reason: "slot_already_used" });
  });
});

describe("source isolation", () => {
  it("hides synthetic records once an authorized provider has stored data, and never mixes them", async () => {
    await permit("src_synthetic_demo");
    await runIngest(loader, createSyntheticProvider({ datasetPath: DATASET, now: () => NOW }), opts());
    const svc = new PgResearchService(reader, { staleAfterHours: 36, now: () => NOW });
    const before = await svc.listIpos({ sort: "name", dir: "asc", page: 1, pageSize: 50 });
    expect(before.page.items.every((r) => r.provenance.provider === "synthetic_demo")).toBe(true);

    // Storage permitted but display NOT permitted: nothing real is shown, synthetic stays.
    await permit("src_ipoguru", false);
    await runIngest(loader, guru(), opts());
    const hidden = await svc.listIpos({ sort: "name", dir: "asc", page: 1, pageSize: 50 });
    expect(hidden.page.totalItems).toBe(before.page.totalItems);

    // Display permitted: only the real source is visible.
    await permit("src_ipoguru", true);
    const after = await svc.listIpos({ sort: "name", dir: "asc", page: 1, pageSize: 50 });
    expect(after.page.items.length).toBeGreaterThan(0);
    expect(after.page.items.every((r) => r.provenance.provider === "ipoguru")).toBe(true);
    expect(after.page.items.some((r) => r.name.includes("Demo"))).toBe(false);
    // The synthetic rows still exist, only unserved.
    expect((await admin<{ n: number }>("SELECT count(*)::int AS n FROM ipostat.ipo_provider_ref WHERE source_id = 'src_synthetic_demo'")).rows[0]!.n).toBe(11);
  });
});

describe("cost recording", () => {
  it("records the provider's charge even when the data cannot be stored", async () => {
    await permit("src_apify_india_ipo_tracker");
    const bad: CollectionProvider = {
      sourceId: "src_apify_india_ipo_tracker",
      billable: true,
      dailySlot: true,
      maxChargeUsd: 0.125,
      async collect(): Promise<CollectedBatch> {
        return {
          sourceId: "src_apify_india_ipo_tracker",
          collectedAt: NOW,
          records: [{ providerRef: "x-1", name: "X One", board: "mainboard", observations: [{ fieldId: "not.a_field", state: "available", text: "v" }] }],
          quarantined: [],
          chargedUsd: 0.04,
          providerRunId: "run-x",
        };
      },
    };
    const out = await runIngest(loader, bad, opts());
    expect(out).toMatchObject({ status: "failed", reason: "persist_error", chargedUsd: 0.04 });
    const usage = await admin<{ kind: string; amount_usd: string }>("SELECT kind, amount_usd::text FROM ipostat.provider_usage ORDER BY kind");
    expect(usage.rows).toEqual([
      { kind: "actual", amount_usd: "0.040000" },
      { kind: "reservation", amount_usd: "0.125000" },
    ]);
    expect((await admin<{ n: number }>("SELECT count(*)::int AS n FROM ipostat.observation")).rows[0]!.n).toBe(0);
  });

  it("enforces the monthly budget across days using actual spend", async () => {
    await permit("src_apify_india_ipo_tracker");
    const mk = (): CollectionProvider => ({
      sourceId: "src_apify_india_ipo_tracker",
      billable: true,
      dailySlot: true,
      maxChargeUsd: 0.125,
      async collect() {
        return { sourceId: "src_apify_india_ipo_tracker", collectedAt: NOW, records: [], quarantined: [], chargedUsd: 0.1 };
      },
    });
    const budget = 0.3;
    const days = ["2026-12-09", "2026-12-10", "2026-12-11", "2026-12-12"].map((d) => new Date(`${d}T06:00:00Z`));
    const results = [];
    for (const d of days) results.push((await runIngest(loader, mk(), { trigger: "scheduled", monthlyBudgetUsd: budget, now: () => d })).status);
    // 0.1 + 0.1 spent; a third needs 0.125 more than the remaining 0.1.
    expect(results).toEqual(["succeeded", "succeeded", "skipped", "skipped"]);
  });
});

describe("daily scheduler and restart recovery", () => {
  it("runs once per day after the configured hour, and not again on later ticks or after a restart", async () => {
    await permit("src_ipoguru");
    const base = { pool: loader, jobs: [providerJob(loader, guru())], hourIst: 12, checkMs: 60_000 };
    // 11:30 IST: before the hour, nothing runs.
    expect(await schedulerTick({ ...base, now: () => NOW })).toEqual([]);
    const later = new Date("2026-12-09T08:00:00Z"); // 13:30 IST
    const first = await schedulerTick({ ...base, now: () => later });
    expect(first.map((r) => r.outcome.status)).toEqual(["succeeded"]);
    // Later tick, and a "restarted" scheduler the same day: no new run.
    expect(await schedulerTick({ ...base, now: () => new Date("2026-12-09T10:00:00Z") })).toEqual([]);
    expect(await schedulerTick({ ...base, jobs: [providerJob(loader, guru())], now: () => new Date("2026-12-09T11:00:00Z") })).toEqual([]);
    expect((await admin<{ n: number }>("SELECT count(*)::int AS n FROM ipostat.sync_run WHERE source_id = 'src_ipoguru'")).rows[0]!.n).toBe(1);
    // Next IST day: runs again.
    const nextDay = await schedulerTick({ ...base, now: () => new Date("2026-12-10T08:00:00Z") });
    expect(nextDay).toHaveLength(1);
  });

  it("closes runs a dead process left open and never retries them", async () => {
    await permit("src_apify_india_ipo_tracker");
    await admin(
      "INSERT INTO ipostat.sync_run (source_id, slot_key, trigger, status, requested_at, started_at) VALUES ('src_apify_india_ipo_tracker', 'daily-2026-12-09', 'scheduled', 'started', $1, $1), ('src_ipoguru', 'daily-2026-12-09', 'scheduled', 'requested', $1, NULL)",
      [new Date(NOW.getTime() - 3_600_000)],
    );
    let calls = 0;
    const apify: CollectionProvider = {
      sourceId: "src_apify_india_ipo_tracker",
      billable: true,
      dailySlot: true,
      maxChargeUsd: 0.125,
      async collect() {
        calls += 1;
        return { sourceId: "src_apify_india_ipo_tracker", collectedAt: NOW, records: [], quarantined: [], chargedUsd: 0 };
      },
    };
    const abort = new AbortController();
    const running = await startScheduler({ pool: loader, jobs: [providerJob(loader, apify, 10)], hourIst: 0, checkMs: 60_000, now: () => NOW }, abort.signal);
    await new Promise((r) => setTimeout(r, 300));
    abort.abort();
    await running.done;
    const runs = await admin<{ source_id: string; status: string; error_class: string }>("SELECT source_id, status, error_class FROM ipostat.sync_run ORDER BY source_id");
    expect(runs.rows).toEqual([
      { source_id: "src_apify_india_ipo_tracker", status: "uncertain", error_class: "interrupted" },
      { source_id: "src_ipoguru", status: "failed", error_class: "interrupted_before_start" },
    ]);
    expect(calls).toBe(0);
  });
});
