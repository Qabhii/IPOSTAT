/**
 * Migration runner against real PostgreSQL 17 (owner conditions under A06:
 * concurrency, checksum, rollback and failure-recovery tests; Codex F02/F05:
 * transaction integrity and timeout budgets). BLOCKED until PostgreSQL 17 is
 * available; see global-setup.ts.
 */
import { readFile, rm, writeFile, unlink } from "node:fs/promises";
import path from "node:path";
import { afterEach, beforeEach, describe, expect, it } from "vitest";
import {
  MIGRATION_LOCK_KEY,
  MigrationError,
  applyMigrationFiles,
  checksumOf,
  defaultMigrationsDirectory,
  loadMigrations,
  migrate,
  type MigrateOptions,
  type MigrationFile,
} from "../../src/db/migrate.ts";
import { copyOfMigrations, createTempDatabase, onDatabase, type TempDatabase } from "./support.ts";

let db: TempDatabase;
let dirs: string[] = [];

function run(dir: string, options: MigrateOptions = {}) {
  return migrate(db.connection, dir, options);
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

async function lockIsFree(): Promise<boolean> {
  return onDatabase(db, async (c) => {
    const res = await c.query<{ locked: boolean }>("SELECT pg_try_advisory_lock($1) AS locked", [MIGRATION_LOCK_KEY]);
    return res.rows[0]?.locked === true;
  });
}

beforeEach(async () => {
  db = await createTempDatabase();
});

afterEach(async () => {
  for (const d of dirs) await rm(d, { recursive: true, force: true });
  dirs = [];
  await db.drop();
});

describe("migrate (real PostgreSQL 17)", () => {
  it("applies the repository migrations to an empty database and records checksums", async () => {
    const result = await run(defaultMigrationsDirectory());
    expect(result).toEqual({ applied: [{ version: 1, name: "foundation" }], alreadyApplied: 0 });
    expect(await appliedVersions()).toEqual([1]);
    const tables = await onDatabase(db, (c) =>
      c.query<{ n: number }>("SELECT count(*)::int AS n FROM pg_tables WHERE schemaname = $1", ["ipostat"]),
    );
    // No domain tables exist in the application schema (A06 exclusion).
    expect(tables.rows[0]?.n).toBe(0);
    expect(await lockIsFree()).toBe(true);
  });

  it("is a no-op when re-run", async () => {
    await run(defaultMigrationsDirectory());
    expect(await run(defaultMigrationsDirectory())).toEqual({ applied: [], alreadyApplied: 1 });
    expect(await appliedVersions()).toEqual([1]);
  });

  it("refuses to run when an applied migration file has changed", async () => {
    const dir = await migrationsDir();
    await run(dir);
    const file = path.join(dir, "0001_foundation.sql");
    await writeFile(file, (await readFile(file, "utf8")) + "\n-- edited after apply\n");
    await writeFile(path.join(dir, "0002_next.sql"), "CREATE TABLE ipostat_meta.should_not_exist (id int);");
    await expect(run(dir)).rejects.toThrow(/Checksum mismatch/);
    expect(await appliedVersions()).toEqual([1]);
    expect(await tableExists("ipostat_meta.should_not_exist")).toBe(false);
  });

  it("refuses to run when an applied migration file was deleted", async () => {
    const dir = await migrationsDir();
    await writeFile(path.join(dir, "0002_extra.sql"), "SELECT 1;");
    await run(dir);
    await unlink(path.join(dir, "0002_extra.sql"));
    await expect(run(dir)).rejects.toThrow(/has no file on disk/);
  });

  it("rolls back a failing migration completely and keeps earlier ones", async () => {
    const dir = await migrationsDir();
    await writeFile(
      path.join(dir, "0002_broken.sql"),
      "CREATE TABLE ipostat_meta.partial_table (id int);\nSELECT * FROM table_that_does_not_exist;\n",
    );
    const err = await run(dir).catch((e: unknown) => e);
    expect(err).toBeInstanceOf(MigrationError);
    expect((err as Error).message).toContain("0002_broken.sql failed and was rolled back (SQLSTATE 42P01)");
    expect(await appliedVersions()).toEqual([1]);
    expect(await tableExists("ipostat_meta.partial_table")).toBe(false);
    expect(await lockIsFree()).toBe(true);
  });

  it("recovers: a corrected migration applies on the next run", async () => {
    const dir = await migrationsDir();
    const file = path.join(dir, "0002_fixable.sql");
    await writeFile(file, "CREATE TABLE ipostat_meta.fixable (id int);\nSELECT 1/0;\n");
    await expect(run(dir)).rejects.toThrow(MigrationError);
    await writeFile(file, "CREATE TABLE ipostat_meta.fixable (id int);\n");
    expect((await run(dir)).applied).toEqual([{ version: 2, name: "fixable" }]);
    expect(await tableExists("ipostat_meta.fixable")).toBe(true);
  });

  it("rolls back when a failure happens after the SQL ran but before commit", async () => {
    const dir = await migrationsDir();
    await writeFile(path.join(dir, "0002_late.sql"), "CREATE TABLE ipostat_meta.late (id int);");
    const err = await run(dir, {
      beforeCommit: async (m) => {
        if (m.version === 2) throw new Error("simulated failure before commit");
      },
    }).catch((e: unknown) => e);
    expect(err).toBeInstanceOf(MigrationError);
    expect(await appliedVersions()).toEqual([1]);
    expect(await tableExists("ipostat_meta.late")).toBe(false);
  });

  it("F02: a COMMIT hidden in a DO block cannot end the runner's transaction", async () => {
    // The lexer cannot see inside the dollar-quoted body; PostgreSQL forbids
    // transaction control in a DO block run inside a transaction block.
    const dir = await migrationsDir();
    await writeFile(
      path.join(dir, "0002_do_commit.sql"),
      "CREATE TABLE ipostat_meta.do_commit (id int);\nDO $$ BEGIN COMMIT; END $$;\n",
    );
    await expect(run(dir)).rejects.toThrow(MigrationError);
    expect(await appliedVersions()).toEqual([1]);
    expect(await tableExists("ipostat_meta.do_commit")).toBe(false);
  });

  it("F05: a statement over the server-side budget is cancelled, rolled back and the lock released", async () => {
    const dir = await migrationsDir();
    await writeFile(
      path.join(dir, "0002_slow.sql"),
      "CREATE TABLE ipostat_meta.slow (id int);\nSELECT pg_sleep(3);\n",
    );
    const err = await run(dir, { budget: { statementTimeoutMs: 500, lockTimeoutMs: 200, migrationTimeoutMs: 5_000, clientMarginMs: 1_000 } }).catch(
      (e: unknown) => e,
    );
    expect(err).toBeInstanceOf(MigrationError);
    expect((err as Error).message).toContain("(SQLSTATE 57014)");
    expect(await appliedVersions()).toEqual([1]);
    expect(await tableExists("ipostat_meta.slow")).toBe(false);
    expect(await lockIsFree()).toBe(true);
    // Recovery with a normal budget once the file is corrected.
    await writeFile(path.join(dir, "0002_slow.sql"), "CREATE TABLE ipostat_meta.slow (id int);\n");
    expect((await run(dir)).applied).toEqual([{ version: 2, name: "slow" }]);
  });

  it("F05: a DDL lock wait over lockTimeoutMs fails as a lock timeout and rolls back", async () => {
    const dir = await migrationsDir();
    await run(dir);
    await writeFile(path.join(dir, "0002_locked.sql"), "ALTER TABLE ipostat_meta.schema_migrations ADD COLUMN x int;");
    const err = await onDatabase(db, async (holder) => {
      await holder.query("BEGIN", []);
      await holder.query("LOCK TABLE ipostat_meta.schema_migrations IN ACCESS SHARE MODE", []);
      const e = await run(dir, { budget: { lockTimeoutMs: 300 } }).catch((x: unknown) => x);
      await holder.query("ROLLBACK", []);
      return e;
    });
    expect(err).toBeInstanceOf(MigrationError);
    expect((err as Error).message).toContain("(SQLSTATE 55P03)");
    expect(await appliedVersions()).toEqual([1]);
  });

  it("serializes concurrent runners so each migration applies exactly once", async () => {
    const dir = await migrationsDir();
    await writeFile(
      path.join(dir, "0002_slow.sql"),
      "SELECT pg_sleep(0.5);\nCREATE TABLE ipostat_meta.once (id int);\nINSERT INTO ipostat_meta.once VALUES (1);\n",
    );
    const results = await Promise.all([run(dir), run(dir), run(dir)]);
    expect(results.map((r) => r.applied.length).sort()).toEqual([0, 0, 2]);
    expect(await appliedVersions()).toEqual([1, 2]);
    const rows = await onDatabase(db, (c) => c.query<{ n: number }>("SELECT count(*)::int AS n FROM ipostat_meta.once", []));
    expect(rows.rows[0]?.n).toBe(1);
  });

  it("gives up after the advisory-lock deadline without applying anything", async () => {
    const err = await onDatabase(db, async (c) => {
      await c.query("SELECT pg_advisory_lock($1)", [MIGRATION_LOCK_KEY]);
      return run(defaultMigrationsDirectory(), { budget: { advisoryLockWaitMs: 300 } }).catch((e: unknown) => e);
    });
    expect(err).toBeInstanceOf(MigrationError);
    expect((err as Error).message).toContain("Could not acquire the migration lock");
    expect(await tableExists("ipostat_meta.schema_migrations")).toBe(false);
    await expect(run(defaultMigrationsDirectory())).resolves.toMatchObject({ alreadyApplied: 0 });
  });

  it("recovers after the runner's session is killed mid-migration", async () => {
    const dir = await migrationsDir();
    await writeFile(
      path.join(dir, "0002_killed.sql"),
      "CREATE TABLE ipostat_meta.killed (id int);\nSELECT pg_sleep(5);\n",
    );
    const running = run(dir, { applicationName: "ipostat-it-victim" }).catch((e: unknown) => e);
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
    expect(await appliedVersions()).toEqual([1]);
    expect(await tableExists("ipostat_meta.killed")).toBe(false);
    expect(await lockIsFree()).toBe(true);
    await writeFile(path.join(dir, "0002_killed.sql"), "CREATE TABLE ipostat_meta.killed (id int);\n");
    expect((await run(dir)).applied).toEqual([{ version: 2, name: "killed" }]);
  });
});

// ---------------------------------------------------------------------------
// Correction pass: adversarial transaction tests (F02) and timeout semantics
// (F05). Files below bypass static validation through the documented test
// seam, to prove the SERVER-SIDE guards hold on their own.
// ---------------------------------------------------------------------------

async function withExtra(sql: string): Promise<MigrationFile[]> {
  const repo = await loadMigrations(defaultMigrationsDirectory());
  const version = repo.length + 1;
  return [
    ...repo,
    {
      version,
      name: "adversarial",
      fileName: `${String(version).padStart(4, "0")}_adversarial.sql`,
      checksum: checksumOf(sql),
      sql,
    },
  ];
}

function applyUnchecked(files: MigrationFile[], options: MigrateOptions = {}) {
  return applyMigrationFiles(db.connection, files, { ...options, staticValidation: false });
}

describe("F02 adversarial: server-side guards without static validation (real PostgreSQL 17)", () => {
  it.each([
    ["COMMIT mid-file", "CREATE TABLE ipostat_meta.adv_a (id int); COMMIT; CREATE TABLE ipostat_meta.adv_b (id int);"],
    ["ROLLBACK mid-file", "CREATE TABLE ipostat_meta.adv_a (id int); ROLLBACK; CREATE TABLE ipostat_meta.adv_b (id int);"],
    ["COMMIT then BEGIN", "CREATE TABLE ipostat_meta.adv_a (id int); COMMIT; BEGIN; CREATE TABLE ipostat_meta.adv_b (id int);"],
  ])("%s is detected and the migration is not recorded", async (_label, sql) => {
    const err = await applyUnchecked(await withExtra(sql)).catch((e: unknown) => e);
    expect(err).toBeInstanceOf(MigrationError);
    expect((err as Error).message).toContain("ended the runner's transaction");
    expect(await appliedVersions()).toEqual([1]);
    expect(await lockIsFree()).toBe(true);
  });

  it("a dynamically built set_config turning standard_conforming_strings off is detected and rolled back", async () => {
    const sql =
      "CREATE TABLE ipostat_meta.adv_scs (id int);\n" +
      "SELECT set_config(concat('standard_conforming', '_strings'), 'off', false);\n";
    const err = await applyUnchecked(await withExtra(sql)).catch((e: unknown) => e);
    expect(err).toBeInstanceOf(MigrationError);
    expect((err as Error).message).toContain("changed standard_conforming_strings");
    expect(await appliedVersions()).toEqual([1]);
    expect(await tableExists("ipostat_meta.adv_scs")).toBe(false);
  });

  it("a database-level default of off does not reach the migration session", async () => {
    await onDatabase(db, (c) =>
      // eslint-disable-next-line no-restricted-syntax -- identifier from fixed prefix + hex, escaped
      c.query(`ALTER DATABASE ${c.escapeIdentifier(db.name)} SET standard_conforming_strings = off`),
    );
    const sql = "CREATE TABLE ipostat_meta.scs_seen AS SELECT current_setting('standard_conforming_strings') AS v;";
    await applyUnchecked(await withExtra(sql));
    const seen = await onDatabase(db, (c) => c.query<{ v: string }>("SELECT v FROM ipostat_meta.scs_seen", []));
    expect(seen.rows[0]?.v).toBe("on");
  });

  it("the production path rejects the same files statically", async () => {
    await expect(
      applyMigrationFiles(db.connection, await withExtra("SELECT 1; COMMIT;")),
    ).rejects.toThrow(/\(COMMIT\)/);
    expect(await tableExists("ipostat_meta.schema_migrations")).toBe(false);
  });
});

describe("F05: per-statement versus whole-file timeouts (real PostgreSQL 17)", () => {
  it("statement_timeout applies per statement: two statements each under it succeed together", async () => {
    const sql = "SELECT pg_sleep(0.3);\nSELECT pg_sleep(0.3);\nCREATE TABLE ipostat_meta.per_stmt (id int);\n";
    const result = await applyUnchecked(await withExtra(sql), {
      budget: { statementTimeoutMs: 500, lockTimeoutMs: 200, migrationTimeoutMs: 5_000, clientMarginMs: 1_000 },
    });
    expect(result.applied.map((m) => m.name)).toEqual(["foundation", "adversarial"]);
  });

  it("transaction_timeout bounds the whole file: statements each under the per-statement limit still fail together", async () => {
    const sql =
      "CREATE TABLE ipostat_meta.whole_file (id int);\nSELECT pg_sleep(0.4);\nSELECT pg_sleep(0.4);\nSELECT pg_sleep(0.4);\n";
    const err = await applyUnchecked(await withExtra(sql), {
      budget: { statementTimeoutMs: 600, lockTimeoutMs: 200, migrationTimeoutMs: 800, clientMarginMs: 1_000 },
    }).catch((e: unknown) => e);
    // Verified on PostgreSQL 17.11 before asserting: transaction_timeout ends
    // the session with FATAL SQLSTATE 25P04, which the runner reports.
    expect(err).toBeInstanceOf(MigrationError);
    expect((err as Error).message).toContain("(SQLSTATE 25P04)");
    expect(((err as Error).cause as { code?: string } | undefined)?.code).toBe("25P04");
    expect(await appliedVersions()).toEqual([1]);
    expect(await tableExists("ipostat_meta.whole_file")).toBe(false);
    expect(await lockIsFree()).toBe(true);
    // Recovery with a sufficient, coherent budget (statement <= whole file).
    const ok = await applyUnchecked(await withExtra(sql), {
      budget: { statementTimeoutMs: 5_000, lockTimeoutMs: 2_000, migrationTimeoutMs: 10_000 },
    });
    expect(ok.applied.map((m) => m.name)).toEqual(["adversarial"]);
  });
});
