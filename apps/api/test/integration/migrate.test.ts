/**
 * Migration runner against real PostgreSQL 17 (owner conditions under A06:
 * concurrency, checksum, rollback and failure-recovery tests; Codex F02/F05:
 * transaction integrity and timeout budgets; R1: CR comment boundaries). Fails
 * with "BLOCKED" (never skips) if PostgreSQL 17 is not available; see
 * global-setup.ts.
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
    // Static policy is deliberately bypassed here, so the injected statement
    // DOES run: adv_a can become durable. That is why static rejection plus
    // server-enforced single-statement messages are the primary controls; this
    // test proves only the last-resort detection, which stops immediately.
    const err = await applyUnchecked(await withExtra(sql)).catch((e: unknown) => e);
    expect(err).toBeInstanceOf(MigrationError);
    expect((err as Error).message).toContain("ended the runner's transaction");
    expect(await appliedVersions()).toEqual([1]);
    expect(await lockIsFree()).toBe(true);
    // Nothing after the injected statement was executed.
    expect(await tableExists("ipostat_meta.adv_b")).toBe(false);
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

// ---------------------------------------------------------------------------
// A06 targeted remediation of F02 (MAJOR): continued E-string bypass.
// Reproduced at a744775 on PostgreSQL 17.11 through production migrate(): the
// file passed static validation, the server executed a hidden COMMIT, and the
// table below was durably committed although the migration was not recorded.
// ---------------------------------------------------------------------------

const CONTINUED_E_STRING_BYPASS =
  "CREATE TABLE ipostat_meta.f02_bypass_proof (id int);\n" +
  "SELECT E'a'\n" +
  "'\\' ; SELECT 1 ; ' ; COMMIT; SELECT 'x\n" +
  "' ; -- '\n";

/** Applies the repository migrations, then returns a migrations dir with `sql` added as 0002. */
async function baselinePlus(sql: string): Promise<string> {
  const dir = await migrationsDir();
  await migrate(db.connection, dir);
  await writeFile(path.join(dir, "0002_candidate.sql"), sql);
  return dir;
}

describe("F02 production migrate(): rejected SQL leaves no durable change (real PostgreSQL 17)", () => {
  it.each([
    ["the reproduced continued E-string bypass", CONTINUED_E_STRING_BYPASS, /backslash/],
    ["COMMIT after a statement on the same line", "CREATE TABLE ipostat_meta.f02_bypass_proof (id int); COMMIT;", /\(COMMIT\)/],
    ["ROLLBACK on a later line", "CREATE TABLE ipostat_meta.f02_bypass_proof (id int);\n\nROLLBACK;\n", /\(ROLLBACK\)/],
    ["COMMIT then BEGIN", "CREATE TABLE ipostat_meta.f02_bypass_proof (id int);\nCOMMIT; BEGIN;\n", /\(COMMIT\)/],
    ["COMMIT after a block comment", "CREATE TABLE ipostat_meta.f02_bypass_proof (id int); /* x */ COMMIT;", /\(COMMIT\)/],
    ["backslash-quote before COMMIT", "CREATE TABLE ipostat_meta.f02_bypass_proof (id int);\nSELECT 'a\\'; COMMIT; --'\n", /backslash/],
    ["escape-string without backslash", "CREATE TABLE ipostat_meta.f02_bypass_proof (id int);\nSELECT E'a';\n", /escape-string literal/],
    ["Unicode-escape string", "CREATE TABLE ipostat_meta.f02_bypass_proof (id int);\nSELECT U&'a';\n", /Unicode-escape/],
    ["non-ASCII character", "CREATE TABLE ipostat_meta.f02_bypass_proof (id int);\n-- café\n", /outside printable ASCII/],
    ["standard_conforming_strings change", "CREATE TABLE ipostat_meta.f02_bypass_proof (id int);\nSET standard_conforming_strings = off;\n", /standard_conforming_strings/],
  ])("%s", async (_label, sql, message) => {
    const dir = await baselinePlus(sql);
    expect(await appliedVersions()).toEqual([1]);
    const err = await migrate(db.connection, dir).catch((e: unknown) => e);
    expect(err).toBeInstanceOf(MigrationError);
    expect((err as Error).message).toMatch(message);
    // No durable table, no migration-history change, lock released.
    expect(await tableExists("ipostat_meta.f02_bypass_proof")).toBe(false);
    expect(await appliedVersions()).toEqual([1]);
    expect(await lockIsFree()).toBe(true);
  });

  it("applies an allowed multiline file with tricky quoting and comments atomically and literally", async () => {
    const sql =
      "-- comment with ; and 'quotes' and COMMIT;\n" +
      "CREATE TABLE ipostat_meta.f02_allowed (\n" +
      "  id int, /* nested /* ; ROLLBACK; */ comment */\n" +
      "  note text\n" +
      ");\n" +
      "INSERT INTO ipostat_meta.f02_allowed VALUES (1, 'COMMIT; ROLLBACK; it''s');\n" +
      "INSERT INTO ipostat_meta.f02_allowed VALUES (2, 'line one'\n'line two');\n" +
      "DO $body$ BEGIN PERFORM 1; RAISE NOTICE 'BEGIN; COMMIT;'; END $body$;\n";
    const dir = await baselinePlus(sql);
    expect((await migrate(db.connection, dir)).applied).toEqual([{ version: 2, name: "candidate" }]);
    expect(await appliedVersions()).toEqual([1, 2]);
    const rows = await onDatabase(db, (c) =>
      c.query<{ id: number; note: string }>("SELECT id, note FROM ipostat_meta.f02_allowed ORDER BY id", []),
    );
    expect(rows.rows).toEqual([
      { id: 1, note: "COMMIT; ROLLBACK; it's" },
      { id: 2, note: "line oneline two" },
    ]);
  });

  it("server-enforced boundaries: with static policy bypassed (test seam), the same payload is still atomic", async () => {
    const err = await applyUnchecked(await withExtra(CONTINUED_E_STRING_BYPASS)).catch((e: unknown) => e);
    expect(err).toBeInstanceOf(MigrationError);
    // The lexer's chunk holds more than one server statement / an unterminated
    // literal, so PostgreSQL refuses it inside the open transaction.
    expect((err as Error).message).toContain("(SQLSTATE 42601)");
    expect(await tableExists("ipostat_meta.f02_bypass_proof")).toBe(false);
    expect(await appliedVersions()).toEqual([1]);
    expect(await lockIsFree()).toBe(true);
  });
});

// ---------------------------------------------------------------------------
// A06 targeted remediation of R1 (MAJOR): comment-termination disagreement.
// PostgreSQL ends a `--` comment at CR or LF (scan.l: non_newline = [^\n\r]);
// the lexer at 386c202 ended it at LF only. `--\rCOMMIT\nWORK;` was therefore
// "a comment, then WORK" to the lexer but the single statement COMMIT WORK to
// the server, which commits the migration's earlier DDL before the
// transaction-id check can stop the run. Fix: the lexer ends comments at CR
// or LF, and the restrictive format rejects any CR not followed by LF.
// ---------------------------------------------------------------------------

const R1_CANARY = "CREATE TABLE ipostat_meta.r1_proof (id int);\n";

const R1_PAYLOADS: Array<[string, string]> = [
  ["hidden COMMIT WORK", `${R1_CANARY}--\rCOMMIT\nWORK;\nCREATE TABLE ipostat_meta.r1_after (id int);\n`],
  ["hidden COMMIT AND NO CHAIN", `${R1_CANARY}-- note\rCOMMIT\nAND NO CHAIN;\nCREATE TABLE ipostat_meta.r1_after (id int);\n`],
  ["hidden END WORK", `${R1_CANARY}--\rEND\nWORK;\nCREATE TABLE ipostat_meta.r1_after (id int);\n`],
  ["hidden INSERT", `${R1_CANARY}--\rINSERT INTO ipostat_meta.r1_proof\nVALUES (1);\n`],
];

/** Sessions on the temp database still inside a transaction (an un-rolled-back runner would show here). */
async function openTransactions(): Promise<number> {
  return onDatabase(db, async (c) => {
    const res = await c.query<{ n: number }>(
      "SELECT count(*)::int AS n FROM pg_stat_activity WHERE datname = $1 AND pid <> pg_backend_pid() AND xact_start IS NOT NULL",
      [db.name],
    );
    return res.rows[0]?.n ?? -1;
  });
}

describe("R1 production migrate(): CR comment boundaries (real PostgreSQL 17)", () => {
  it.each(R1_PAYLOADS)("%s is rejected with no durable change, then a corrected file recovers", async (_label, sql) => {
    const dir = await baselinePlus(sql);
    expect(await appliedVersions()).toEqual([1]);
    const err = await migrate(db.connection, dir).catch((e: unknown) => e);
    expect(err).toBeInstanceOf(MigrationError);
    expect((err as Error).message).toMatch(/carriage return not followed by a line feed \(line 2\)/);
    // No durable schema change, no migration-history change, nothing left in a
    // transaction, lock released.
    expect(await tableExists("ipostat_meta.r1_proof")).toBe(false);
    expect(await tableExists("ipostat_meta.r1_after")).toBe(false);
    expect(await appliedVersions()).toEqual([1]);
    expect(await openTransactions()).toBe(0);
    expect(await lockIsFree()).toBe(true);
    // Recovery: the corrected file (lone CR replaced by CRLF) applies, and the
    // payload text after the comment is now visibly code to every reader.
    await writeFile(path.join(dir, "0002_candidate.sql"), `${R1_CANARY}-- corrected\r\n`);
    expect((await migrate(db.connection, dir)).applied).toEqual([{ version: 2, name: "candidate" }]);
    expect(await appliedVersions()).toEqual([1, 2]);
    expect(await tableExists("ipostat_meta.r1_proof")).toBe(true);
    expect(await lockIsFree()).toBe(true);
  });

  it("normal CRLF control: a CRLF file with comments applies atomically and literally", async () => {
    const sql =
      "-- header; COMMIT;\r\n" +
      "CREATE TABLE ipostat_meta.r1_crlf (\r\n" +
      "  id int, -- trailing comment; END WORK;\r\n" +
      "  note text\r\n" +
      ");\r\n" +
      "INSERT INTO ipostat_meta.r1_crlf\r\n" +
      "VALUES (1, 'a; COMMIT');\r\n";
    const dir = await baselinePlus(sql);
    expect((await migrate(db.connection, dir)).applied).toEqual([{ version: 2, name: "candidate" }]);
    expect(await appliedVersions()).toEqual([1, 2]);
    const rows = await onDatabase(db, (c) =>
      c.query<{ id: number; note: string }>("SELECT id, note FROM ipostat_meta.r1_crlf ORDER BY id", []),
    );
    expect(rows.rows).toEqual([{ id: 1, note: "a; COMMIT" }]);
    // The checksum is the CRLF-normalised one, so an LF re-save is not a change.
    const stored = await onDatabase(db, (c) =>
      c.query<{ checksum: string }>("SELECT checksum FROM ipostat_meta.schema_migrations WHERE version = 2", []),
    );
    expect(stored.rows[0]?.checksum).toBe(checksumOf(sql.replace(/\r\n/g, "\n")));
    expect(await lockIsFree()).toBe(true);
  });

  it("test seam (static policy bypassed): the corrected lexer sends the hidden COMMIT as its own statement, so the transaction-id guard still stops the run", async () => {
    // With static validation off, the COMMIT really executes and the canary is
    // durable: this proves only that last-resort detection still works on the
    // corrected split. Static rejection above is the control that prevents it.
    const err = await applyUnchecked(await withExtra(R1_PAYLOADS[0]![1])).catch((e: unknown) => e);
    expect(err).toBeInstanceOf(MigrationError);
    expect((err as Error).message).toContain("ended the runner's transaction at line 2");
    expect(await appliedVersions()).toEqual([1]);
    expect(await tableExists("ipostat_meta.r1_after")).toBe(false);
    expect(await openTransactions()).toBe(0);
    expect(await lockIsFree()).toBe(true);
  });
});
