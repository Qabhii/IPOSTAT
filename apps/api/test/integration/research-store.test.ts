/**
 * A08 end to end against real PostgreSQL 17: migration 0002, least-privilege
 * roles, the rights gate, ingestion (idempotency, change detection, daily
 * guard, budget, uncertain outcomes) and the database-backed research reader.
 * Real login roles are created per test and dropped afterwards.
 */
import { randomBytes } from "node:crypto";
import { resolve } from "node:path";
import type pg from "pg";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { defaultMigrationsDirectory, migrate } from "../../src/db/migrate.ts";
import { createSyntheticProvider } from "../support/synthetic.ts";
import { CollectionUncertain, type CollectedBatch, type CollectionProvider } from "../../src/modules/ingest/types.ts";
import { runIngest } from "../../src/modules/ingest/worker.ts";
import { PgResearchService } from "../../src/modules/catalogue/pg-service.ts";
import { ResearchUnavailable } from "../../src/modules/catalogue/query.ts";
import { createTempDatabase, onDatabase, testConnection, type TempDatabase } from "./support.ts";

const DATASET = resolve(import.meta.dirname, "../../../../data/synthetic/ipo-demo.json");
const NOW = new Date("2026-12-09T06:00:00Z");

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

async function admin<T>(sql: string, values: unknown[] = []): Promise<pg.QueryResult & { rows: T[] }> {
  return onDatabase(db, (c) => c.query(sql, values)) as Promise<pg.QueryResult & { rows: T[] }>;
}

async function count(table: string): Promise<number> {
  // eslint-disable-next-line no-restricted-syntax -- table names are literals in this file
  const r = await admin<{ n: number }>(`SELECT count(*)::int AS n FROM ${table}`);
  return r.rows[0]!.n;
}

const synthetic = (now = NOW) => createSyntheticProvider({ datasetPath: DATASET, now: () => now });
const options = { trigger: "manual" as const, monthlyBudgetUsd: 0, now: () => NOW };

function fakeBillable(collect: () => Promise<CollectedBatch>, maxChargeUsd = 0.5): CollectionProvider & { calls: number } {
  const p = {
    sourceId: "src_apify_india_ipo_tracker",
    billable: true,
    dailySlot: true,
    maxChargeUsd,
    calls: 0,
    async collect() {
      p.calls += 1;
      return collect();
    },
  };
  return p;
}

const oneRecordBatch = (gmpRupees: number): CollectedBatch => ({
  sourceId: "src_apify_india_ipo_tracker",
  collectedAt: NOW,
  records: [
    {
      providerRef: "ext-one",
      name: "External One Ltd",
      board: "mainboard",
      observations: [
        { fieldId: "lifecycle.status", state: "available", text: "open" },
        { fieldId: "gmp.value", seriesKey: "2026-12-09", state: "available", int: gmpRupees * 100, observedAt: NOW.toISOString() },
      ],
    },
  ],
  quarantined: [],
  chargedUsd: 0.005,
  providerRunId: "run1",
});

beforeEach(async () => {
  db = await createTempDatabase();
  await migrate(db.connection, defaultMigrationsDirectory());
  // Migration 0004 withdraws the synthetic source; only a test may allow it again.
  await admin("UPDATE ipostat.source SET storage_status = 'permitted', display_status = 'permitted' WHERE source_id = 'src_synthetic_demo'");
  loader = await makeLogin("ipostat_loader");
  reader = await makeLogin("ipostat_api");
});

afterEach(async () => {
  vi.restoreAllMocks();
  await loader?.end().catch(() => undefined);
  await reader?.end().catch(() => undefined);
  await db.drop();
  const c = (await import("./support.ts")).clientFor(testConnection());
  await c.connect();
  for (const r of roles.splice(0)) {
    // eslint-disable-next-line no-restricted-syntax -- test-only role names we created
    await c.query(`DROP ROLE IF EXISTS ${c.escapeIdentifier(r)}`);
  }
  await c.end();
});

describe("domain migrations", () => {
  it("creates the domain tables, seeded sources and a restrictive default for providers", async () => {
    const tables = await admin<{ tablename: string }>("SELECT tablename FROM pg_tables WHERE schemaname = 'ipostat' ORDER BY 1");
    expect(tables.rows.map((r) => r.tablename)).toEqual(
      ["company", "company_alias", "document_file", "field_definition", "ingest_batch", "ingest_checkpoint", "ipo", "ipo_provider_ref", "observation", "observation_confirmation", "official_document", "provider_usage", "quarantine_record", "source", "sync_run"],
    );
    const sources = await admin<{ source_id: string; storage_status: string; display_status: string }>(
      "SELECT source_id, storage_status, display_status FROM ipostat.source ORDER BY 1",
    );
    expect(sources.rows).toEqual([
      { source_id: "src_apify_india_ipo_tracker", storage_status: "not_established", display_status: "not_established" },
      { source_id: "src_bse", storage_status: "not_established", display_status: "not_established" },
      { source_id: "src_ipoguru", storage_status: "not_established", display_status: "not_established" },
      { source_id: "src_nse", storage_status: "not_established", display_status: "not_established" },
      { source_id: "src_official_documents", storage_status: "permitted", display_status: "permitted" },
      { source_id: "src_sebi_filings", storage_status: "permitted", display_status: "permitted" },
      { source_id: "src_synthetic_demo", storage_status: "permitted", display_status: "permitted" },
    ]);
  });

  it("refuses to mark a source permitted without a recorded permission reference", async () => {
    await expect(
      admin("UPDATE ipostat.source SET storage_status = 'permitted', display_status = 'permitted' WHERE source_id = 'src_ipoguru'"),
    ).rejects.toMatchObject({ code: "23514" });
  });

  it("is idempotent for the privilege groups (re-running the migrator changes nothing)", async () => {
    const again = await migrate(db.connection, defaultMigrationsDirectory());
    expect(again.applied).toEqual([]);
  });
});

describe("least privilege", () => {
  beforeEach(async () => {
    await runIngest(loader, synthetic(), options);
  });

  it("the API role reads only the ipostat_read views", async () => {
    expect((await reader.query("SELECT count(*)::int AS n FROM ipostat_read.ipo", [])).rows[0]).toEqual({ n: 11 });
    await expect(reader.query("SELECT * FROM ipostat.observation", [])).rejects.toMatchObject({ code: "42501" });
    await expect(reader.query("SELECT * FROM ipostat.source", [])).rejects.toMatchObject({ code: "42501" });
    await expect(reader.query("INSERT INTO ipostat_read.source (source_id) VALUES ('x')", [])).rejects.toMatchObject({ code: "42501" });
    await expect(reader.query("SELECT * FROM ipostat_meta.schema_migrations", [])).rejects.toMatchObject({ code: "42501" });
  });

  it("the loader cannot change source rights or rewrite history", async () => {
    await expect(loader.query("UPDATE ipostat.source SET storage_status = 'permitted'", [])).rejects.toMatchObject({ code: "42501" });
    await expect(loader.query("UPDATE ipostat.observation SET state = 'unavailable'", [])).rejects.toMatchObject({ code: "42501" });
    await expect(loader.query("DELETE FROM ipostat.observation", [])).rejects.toMatchObject({ code: "42501" });
    await expect(loader.query("CREATE TABLE ipostat.x (a int)", [])).rejects.toMatchObject({ code: "42501" });
  });

  it("history is append-only even for the owner or an administrator", async () => {
    await expect(admin("UPDATE ipostat.observation SET state = 'unavailable' WHERE observation_id = 1")).rejects.toMatchObject({ code: "42501" });
    await expect(admin("DELETE FROM ipostat.observation")).rejects.toMatchObject({ code: "42501" });
    await expect(admin("TRUNCATE ipostat.observation CASCADE")).rejects.toThrow();
  });

  it("the database rejects a negative unsigned value and a kind mismatch", async () => {
    const batch = (await synthetic().collect({ signal: new AbortController().signal })).records[0]!;
    expect(batch).toBeDefined();
    await expect(
      admin(
        "INSERT INTO ipostat.observation (ipo_id, field_id, source_id, revision_no, state, value_int, batch_id, value_hash) SELECT ipo_id, 'issue.price', 'src_synthetic_demo', 99, 'available', -5, 1, decode(repeat('00', 32), 'hex') FROM ipostat.ipo LIMIT 1",
      ),
    ).rejects.toMatchObject({ code: "23514" });
    await expect(
      admin(
        "INSERT INTO ipostat.observation (ipo_id, field_id, source_id, revision_no, state, value_text, batch_id, value_hash) SELECT ipo_id, 'issue.price', 'src_synthetic_demo', 98, 'available', 'abc', 1, decode(repeat('00', 32), 'hex') FROM ipostat.ipo LIMIT 1",
      ),
    ).rejects.toMatchObject({ code: "23514" });
  });
});

describe("ingestion", () => {
  it("stores the synthetic data set through the real pipeline", async () => {
    const out = await runIngest(loader, synthetic(), options);
    expect(out).toMatchObject({ status: "succeeded", reason: null });
    expect(out.persisted).toMatchObject({ duplicate: false, ipos: 11, recordsQuarantined: 0 });
    expect(await count("ipostat.ipo")).toBe(11);
    expect(await count("ipostat.ipo_provider_ref")).toBe(11);
    expect(await count("ipostat.observation")).toBe(out.persisted!.observationsWritten);
    expect(await count("ipostat.ingest_batch")).toBe(1);
    const run = await admin<{ status: string; records_received: number }>("SELECT status, records_received FROM ipostat.sync_run");
    expect(run.rows).toEqual([{ status: "succeeded", records_received: 11 }]);
  });

  it("replaying the same data set adds nothing", async () => {
    await runIngest(loader, synthetic(), options);
    const before = { obs: await count("ipostat.observation"), ipo: await count("ipostat.ipo"), conf: await count("ipostat.observation_confirmation") };
    const second = await runIngest(loader, synthetic(), { ...options, now: () => new Date(NOW.getTime() + 1_000) });
    expect(second).toMatchObject({ status: "succeeded", reason: "duplicate_batch" });
    expect({ obs: await count("ipostat.observation"), ipo: await count("ipostat.ipo"), conf: await count("ipostat.observation_confirmation") }).toEqual(before);
    expect(await count("ipostat.ingest_batch")).toBe(1);
  });

  it("detects a change as a new revision and an unchanged value as a confirmation", async () => {
    const a = fakeBillable(async () => oneRecordBatch(50));
    await admin(
      "UPDATE ipostat.source SET storage_status = 'permitted', display_status = 'permitted', permission_ref = 'test fixture' WHERE source_id = 'src_apify_india_ipo_tracker'",
    );
    const budget = { ...options, monthlyBudgetUsd: 10 };
    await runIngest(loader, a, budget);
    // New day, same value: confirmation only. Different value: revision 2.
    const day2 = new Date("2026-12-10T06:00:00Z");
    const same = fakeBillable(async () => ({ ...oneRecordBatch(50), collectedAt: day2 }));
    const r2 = await runIngest(loader, same, { ...budget, now: () => day2 });
    expect(r2.persisted).toMatchObject({ duplicate: false, observationsWritten: 0, observationsUnchanged: 2 });
    const day3 = new Date("2026-12-11T06:00:00Z");
    const changed = fakeBillable(async () => ({ ...oneRecordBatch(75), collectedAt: day3 }));
    const r3 = await runIngest(loader, changed, { ...budget, now: () => day3 });
    expect(r3.persisted).toMatchObject({ observationsWritten: 1, observationsUnchanged: 1 });
    const revs = await admin<{ revision_no: number; value_int: string }>(
      "SELECT revision_no, value_int::text FROM ipostat.observation WHERE field_id = 'gmp.value' ORDER BY revision_no",
    );
    expect(revs.rows).toEqual([
      { revision_no: 1, value_int: "5000" },
      { revision_no: 2, value_int: "7500" },
    ]);
  });

  it("refuses a source without storage permission before any external call", async () => {
    const p = fakeBillable(async () => oneRecordBatch(10));
    const out = await runIngest(loader, p, { ...options, monthlyBudgetUsd: 10 });
    expect(out).toMatchObject({ status: "skipped", reason: "storage_not_permitted" });
    expect(p.calls).toBe(0);
    expect(await count("ipostat.observation")).toBe(0);
  });

  it("enforces the monthly budget, the daily slot, and never retries an uncertain run", async () => {
    await admin(
      "UPDATE ipostat.source SET storage_status = 'permitted', display_status = 'permitted', permission_ref = 'test fixture' WHERE source_id = 'src_apify_india_ipo_tracker'",
    );
    const tooSmall = fakeBillable(async () => oneRecordBatch(1), 0.5);
    expect(await runIngest(loader, tooSmall, { ...options, monthlyBudgetUsd: 0.4 })).toMatchObject({ status: "skipped", reason: "budget_exceeded" });
    expect(tooSmall.calls).toBe(0);

    // A refusal does not use up the day's slot: raising the budget lets the run happen.
    const ok = fakeBillable(async () => oneRecordBatch(1));
    expect(await runIngest(loader, ok, { ...options, monthlyBudgetUsd: 10 })).toMatchObject({ status: "succeeded" });
    const again = fakeBillable(async () => oneRecordBatch(1));
    expect(await runIngest(loader, again, { ...options, monthlyBudgetUsd: 10 })).toMatchObject({ status: "skipped", reason: "slot_already_used" });
    expect(again.calls).toBe(0);

    const day2 = new Date("2026-12-10T06:00:00Z");
    const lost = fakeBillable(async () => {
      throw new CollectionUncertain("start_no_response");
    });
    const o2 = await runIngest(loader, lost, { ...options, monthlyBudgetUsd: 10, now: () => day2 });
    expect(o2).toMatchObject({ status: "uncertain", reason: "start_no_response" });
    const retry = fakeBillable(async () => oneRecordBatch(1));
    expect(await runIngest(loader, retry, { ...options, monthlyBudgetUsd: 10, now: () => new Date("2026-12-10T18:00:00Z") })).toMatchObject({
      status: "skipped",
      reason: "slot_already_used",
    });
    expect(retry.calls).toBe(0);
    expect(lost.calls).toBe(1);
  });
});

describe("database-backed research reader", () => {
  it("answers 503-equivalent when nothing has been ingested", async () => {
    const svc = new PgResearchService(reader, { staleAfterHours: 36, now: () => NOW });
    await expect(svc.listIpos({ sort: "openDate", dir: "desc", page: 1, pageSize: 10 })).rejects.toBeInstanceOf(ResearchUnavailable);
  });

  it("serves stored records, filters and sorts, with zero provider calls", async () => {
    await runIngest(loader, synthetic(), options);
    const fetchSpy = vi.spyOn(globalThis, "fetch").mockRejectedValue(new Error("network must not be used"));
    const svc = new PgResearchService(reader, { staleAfterHours: 36, now: () => NOW });
    const base = { sort: "openDate" as const, dir: "desc" as const, page: 1, pageSize: 50 };

    const all = await svc.listIpos(base);
    expect(all.page.totalItems).toBe(11);
    expect(all.source.providerName).toContain("synthetic");
    expect(Math.abs(Date.parse(all.source.fetchedAt) - Date.now())).toBeLessThan(60_000);
    expect(all.source.stale).toBe(false);

    const counts = (await svc.summary()).summary;
    expect(counts.byStatus).toEqual({ upcoming: 3, open: 3, closed: 2, listed: 3 });
    expect(counts.byBoard).toEqual({ mainboard: 7, sme: 4 });

    expect((await svc.listIpos({ ...base, status: "open", board: "sme" })).page.items.map((r) => r.name)).toEqual(["Cedar Micro Foods Demo Ltd"]);
    expect((await svc.listIpos({ ...base, search: "harbor" })).page.totalItems).toBe(1);
    expect((await svc.listIpos({ ...base, pageSize: 4, page: 3 })).page.items).toHaveLength(3);

    const byName = Object.fromEntries(all.page.items.map((r) => [r.name, r]));
    expect(byName["Jade Circuits Demo Ltd"]!.listing).toEqual({ listingPricePaise: 14950, listingGainPercent: "-5.38" });
    // Grey market values may exist in old rows; the catalogue never exposes them.
    expect(JSON.stringify(all)).not.toMatch(/gmp|premium/i);

    const detail = await svc.getIpo(byName["Aurora Loom Textiles Demo Ltd"]!.id);
    expect(JSON.stringify(detail)).not.toMatch(/gmp|premium/i);
    expect(detail.record.subscription).toMatchObject({ status: "available" });
    await expect(svc.getIpo("ipo_aaaaaaaaaaaaaaaaaaaa")).rejects.toThrow("IPO not found");
    expect(fetchSpy).not.toHaveBeenCalled();
  });

  it("serves nothing from a source whose display permission is not established", async () => {
    await admin(
      "UPDATE ipostat.source SET storage_status = 'permitted', display_status = 'not_established', permission_ref = 'test: storage only' WHERE source_id = 'src_apify_india_ipo_tracker'",
    );
    await runIngest(loader, fakeBillable(async () => oneRecordBatch(10)), { ...options, monthlyBudgetUsd: 10 });
    expect(await count("ipostat.observation")).toBe(2);
    expect((await reader.query("SELECT count(*)::int AS n FROM ipostat_read.ipo", [])).rows[0]).toEqual({ n: 0 });
    const svc = new PgResearchService(reader, { staleAfterHours: 36, now: () => NOW });
    await expect(svc.summary()).rejects.toBeInstanceOf(ResearchUnavailable);
  });

  it("keeps serving stored records and says so when the source has not been checked lately", async () => {
    await runIngest(loader, synthetic(), options);
    const svc = new PgResearchService(reader, { staleAfterHours: 36, now: () => new Date(Date.now() + 40 * 3_600_000) });
    const { summary, source } = await svc.summary();
    expect(summary.total).toBe(11);
    expect(source.stale).toBe(true);
  });
});
