/**
 * Migration runner against real PostgreSQL 17 (owner condition under A06:
 * concurrency, checksum, rollback and failure-recovery tests).
 */
import { readFile, rm, writeFile, unlink } from "node:fs/promises";
import path from "node:path";
import type pg from "pg";
import { afterEach, beforeEach, describe, expect, it } from "vitest";
import { MIGRATION_LOCK_KEY, MigrationError, defaultMigrationsDirectory, migrate } from "../../src/db/migrate.ts";
import { copyOfMigrations, createTempDatabase, onDatabase, type TempDatabase } from "./support.ts";

let db: TempDatabase;
let pools: pg.Pool[] = [];
let dirs: string[] = [];

function pool(applicationName?: string): pg.Pool {
  const p = db.pool({}, applicationName);
  pools.push(p);
  return p;
}

async function migrationsDir(): Promise<string> {
  const dir = await copyOfMigrations();
  dirs.push(dir);
  return dir;
}

async function appliedVersions(): Promise<number[]> {
  return onDatabase(db, async (c) => {
    const res = await c.query<{ version: number }>(
      "SELECT version FROM ipostat_meta.schema_migrations ORDER BY version",
      [],
    );
    return res.rows.map((r) => r.version);
  });
}

async function tableExists(qualified: string): Promise<boolean> {
  return onDatabase(db, async (c) => {
    const res = await c.query<{ exists: boolean }>("SELECT to_regclass($1) IS NOT NULL AS exists", [qualified]);
    return res.rows[0]?.exists === true;
  });
}

beforeEach(async () => {
  db = await createTempDatabase();
});

afterEach(async () => {
  for (const p of pools) await p.end().catch(() => undefined);
  pools = [];
  for (const d of dirs) await rm(d, { recursive: true, force: true });
  dirs = [];
  await db.drop();
});

describe("migrate (real PostgreSQL 17)", () => {
  it("applies the repository migrations to an empty database and records checksums", async () => {
    const result = await migrate(pool(), defaultMigrationsDirectory());
    expect(result).toEqual({ applied: [{ version: 1, name: "foundation" }], alreadyApplied: 0 });
    expect(await appliedVersions()).toEqual([1]);
    const schema = await onDatabase(db, (c) =>
      c.query<{ n: number }>("SELECT count(*)::int AS n FROM pg_namespace WHERE nspname = $1", ["ipostat"]),
    );
    expect(schema.rows[0]?.n).toBe(1);
    // No domain tables exist in the application schema (A06 exclusion).
    const tables = await onDatabase(db, (c) =>
      c.query<{ n: number }>("SELECT count(*)::int AS n FROM pg_tables WHERE schemaname = $1", ["ipostat"]),
    );
    expect(tables.rows[0]?.n).toBe(0);
  });

  it("is a no-op when re-run", async () => {
    const p = pool();
    await migrate(p, defaultMigrationsDirectory());
    const again = await migrate(p, defaultMigrationsDirectory());
    expect(again).toEqual({ applied: [], alreadyApplied: 1 });
    expect(await appliedVersions()).toEqual([1]);
  });

  it("refuses to run when an applied migration file has changed", async () => {
    const dir = await migrationsDir();
    const p = pool();
    await migrate(p, dir);
    const file = path.join(dir, "0001_foundation.sql");
    await writeFile(file, (await readFile(file, "utf8")) + "\n-- edited after apply\n");
    await writeFile(path.join(dir, "0002_next.sql"), "CREATE TABLE ipostat_meta.should_not_exist (id int);");
    await expect(migrate(p, dir)).rejects.toThrow(/Checksum mismatch/);
    expect(await appliedVersions()).toEqual([1]);
    expect(await tableExists("ipostat_meta.should_not_exist")).toBe(false);
  });

  it("refuses to run when an applied migration file was deleted", async () => {
    const dir = await migrationsDir();
    const p = pool();
    await writeFile(path.join(dir, "0002_extra.sql"), "SELECT 1;");
    await migrate(p, dir);
    await unlink(path.join(dir, "0002_extra.sql"));
    // 0001 still present, 0002 recorded but missing on disk.
    await expect(migrate(p, dir)).rejects.toThrow(/has no file on disk/);
  });

  it("rolls back a failing migration completely and keeps earlier ones", async () => {
    const dir = await migrationsDir();
    const p = pool();
    await writeFile(
      path.join(dir, "0002_broken.sql"),
      "CREATE TABLE ipostat_meta.partial_table (id int);\nSELECT * FROM table_that_does_not_exist;\n",
    );
    const err = await migrate(p, dir).catch((e: unknown) => e);
    expect(err).toBeInstanceOf(MigrationError);
    expect((err as Error).message).toContain("0002_broken.sql failed and was rolled back (SQLSTATE 42P01)");
    expect(await appliedVersions()).toEqual([1]);
    expect(await tableExists("ipostat_meta.partial_table")).toBe(false);
  });

  it("recovers: a corrected migration applies on the next run", async () => {
    const dir = await migrationsDir();
    const p = pool();
    const file = path.join(dir, "0002_fixable.sql");
    await writeFile(file, "CREATE TABLE ipostat_meta.fixable (id int);\nSELECT 1/0;\n");
    await expect(migrate(p, dir)).rejects.toThrow(MigrationError);
    await writeFile(file, "CREATE TABLE ipostat_meta.fixable (id int);\n");
    const result = await migrate(p, dir);
    expect(result.applied).toEqual([{ version: 2, name: "fixable" }]);
    expect(await tableExists("ipostat_meta.fixable")).toBe(true);
  });

  it("rolls back when a failure happens after the SQL ran but before commit", async () => {
    const dir = await migrationsDir();
    await writeFile(path.join(dir, "0002_late.sql"), "CREATE TABLE ipostat_meta.late (id int);");
    const err = await migrate(pool(), dir, {
      beforeCommit: async (m) => {
        if (m.version === 2) throw new Error("simulated failure before commit");
      },
    }).catch((e: unknown) => e);
    expect(err).toBeInstanceOf(MigrationError);
    expect(await appliedVersions()).toEqual([1]);
    expect(await tableExists("ipostat_meta.late")).toBe(false);
  });

  it("serializes concurrent runners so each migration applies exactly once", async () => {
    const dir = await migrationsDir();
    await writeFile(
      path.join(dir, "0002_slow.sql"),
      "SELECT pg_sleep(0.5);\nCREATE TABLE ipostat_meta.once (id int);\nINSERT INTO ipostat_meta.once VALUES (1);\n",
    );
    const results = await Promise.all([pool(), pool(), pool()].map((p) => migrate(p, dir)));
    const appliedCounts = results.map((r) => r.applied.length).sort();
    expect(appliedCounts).toEqual([0, 0, 2]);
    expect(await appliedVersions()).toEqual([1, 2]);
    const rows = await onDatabase(db, (c) => c.query<{ n: number }>("SELECT count(*)::int AS n FROM ipostat_meta.once", []));
    expect(rows.rows[0]?.n).toBe(1);
  });

  it("gives up after the lock deadline without applying anything", async () => {
    const holder = await onDatabase(db, async (c) => {
      await c.query("SELECT pg_advisory_lock($1)", [MIGRATION_LOCK_KEY]);
      const err = await migrate(pool(), defaultMigrationsDirectory(), { lockTimeoutMs: 300 }).catch((e: unknown) => e);
      return err;
    });
    expect(holder).toBeInstanceOf(MigrationError);
    expect((holder as Error).message).toContain("Could not acquire the migration lock");
    // The holder's session ended, releasing the lock; nothing was applied meanwhile.
    expect(await tableExists("ipostat_meta.schema_migrations")).toBe(false);
    await expect(migrate(pool(), defaultMigrationsDirectory())).resolves.toMatchObject({ alreadyApplied: 0 });
  });

  it("recovers after the runner's session is killed mid-migration", async () => {
    const dir = await migrationsDir();
    await writeFile(
      path.join(dir, "0002_killed.sql"),
      "CREATE TABLE ipostat_meta.killed (id int);\nSELECT pg_sleep(5);\n",
    );
    const victim = pool("ipostat-it-victim");
    const running = migrate(victim, dir).catch((e: unknown) => e);
    // Wait until 0002 is sleeping, then terminate that backend.
    await onDatabase(db, async (c) => {
      for (let i = 0; i < 50; i += 1) {
        const res = await c.query<{ pid: number }>(
          "SELECT pid FROM pg_stat_activity WHERE application_name = $1 AND query LIKE $2",
          ["ipostat-it-victim", "%pg_sleep(5)%"],
        );
        const pid = res.rows[0]?.pid;
        if (pid !== undefined) {
          await c.query("SELECT pg_terminate_backend($1)", [pid]);
          return;
        }
        await new Promise((r) => setTimeout(r, 100));
      }
      throw new Error("victim migration never started");
    });
    expect(await running).toBeInstanceOf(Error);
    // Nothing from the killed migration persisted, and the lock was released.
    expect(await appliedVersions()).toEqual([1]);
    expect(await tableExists("ipostat_meta.killed")).toBe(false);
    await writeFile(path.join(dir, "0002_killed.sql"), "CREATE TABLE ipostat_meta.killed (id int);\n");
    const result = await migrate(pool(), dir, { lockTimeoutMs: 2_000 });
    expect(result.applied).toEqual([{ version: 2, name: "killed" }]);
  });
});
