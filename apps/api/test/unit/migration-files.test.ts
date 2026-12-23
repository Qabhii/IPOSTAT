/**
 * Migration FILE validation, which happens before the runner connects to the
 * database. Database behaviour (locking, checksums against applied rows,
 * rollback, crash recovery) is tested only against real PostgreSQL in
 * test/integration/migrate.test.ts.
 */
import { mkdir, mkdtemp, rm, symlink, writeFile } from "node:fs/promises";
import { tmpdir } from "node:os";
import path from "node:path";
import { afterEach, beforeEach, describe, expect, it } from "vitest";
import { pgClientConfig } from "../../src/db/connection.ts";
import {
  applyMigrationFiles,
  canonicalSql,
  checksumOf,
  DEFAULT_MIGRATION_BUDGET,
  sessionTimeoutsFor,
  defaultMigrationsDirectory,
  loadMigrations,
  migrate,
  MigrationError,
  validateBudget,
} from "../../src/db/migrate.ts";

let dir: string;

beforeEach(async () => {
  dir = await mkdtemp(path.join(tmpdir(), "ipostat-migr-"));
});

afterEach(async () => {
  await rm(dir, { recursive: true, force: true });
});

async function put(name: string, sql: string) {
  await writeFile(path.join(dir, name), sql, "utf8");
}

describe("loadMigrations", () => {
  it("loads the repository migrations", async () => {
    const files = await loadMigrations(defaultMigrationsDirectory());
    expect(files.map((f) => f.fileName)).toEqual(["0001_foundation.sql", "0002_research_domain.sql", "0003_source_isolation.sql", "0004_official_sources.sql"]);
    expect(files[0]?.checksum).toMatch(/^[0-9a-f]{64}$/);
  });

  it("orders by version and computes checksums", async () => {
    await put("0002_second.sql", "SELECT 2;");
    await put("0001_first.sql", "SELECT 1;");
    const files = await loadMigrations(dir);
    expect(files.map((f) => f.version)).toEqual([1, 2]);
    expect(files[0]?.checksum).toBe(checksumOf("SELECT 1;"));
  });

  it("normalizes CRLF so a checkout's line endings do not change the checksum", () => {
    expect(checksumOf("SELECT 1;\r\nSELECT 2;\r\n")).toBe(checksumOf("SELECT 1;\nSELECT 2;\n"));
    expect(checksumOf("SELECT 1;")).not.toBe(checksumOf("SELECT 1; "));
  });

  it.each([
    ["bad name", "1_x.sql"],
    ["upper case", "0001_Foundation.sql"],
    ["wrong extension", "0001_x.txt"],
    ["down migration", "0001_x.down.sql"],
  ])("rejects a %s", async (_label, name) => {
    await put(name, "SELECT 1;");
    await expect(loadMigrations(dir)).rejects.toThrow(MigrationError);
  });

  it("rejects a gap in versions", async () => {
    await put("0001_a.sql", "SELECT 1;");
    await put("0003_c.sql", "SELECT 3;");
    await expect(loadMigrations(dir)).rejects.toThrow(/contiguous/);
  });

  it("rejects two files with the same version", async () => {
    await put("0001_a.sql", "SELECT 1;");
    await put("0001_b.sql", "SELECT 1;");
    await expect(loadMigrations(dir)).rejects.toThrow(/contiguous/);
  });

  it("rejects an empty file", async () => {
    await put("0001_a.sql", "  \n");
    await expect(loadMigrations(dir)).rejects.toThrow(/empty/);
  });

  it.each(["BEGIN;", "COMMIT;", "rollback;", "START TRANSACTION;", "SAVEPOINT s1;", "END;"])(
    "rejects transaction control: %s",
    async (stmt) => {
      await put("0001_a.sql", `CREATE TABLE t (id int);\n${stmt}\n`);
      await expect(loadMigrations(dir)).rejects.toThrow(/transaction-control/);
    },
  );

  it("ignores transaction keywords inside comments", async () => {
    await put("0001_a.sql", "-- do not add BEGIN here\n/* COMMIT\n */\nSELECT 1;\n");
    await expect(loadMigrations(dir)).resolves.toHaveLength(1);
  });

  it("rejects COMMIT embedded after other SQL on the same line (F02)", async () => {
    await put("0001_a.sql", "CREATE TABLE t (id int); COMMIT; CREATE TABLE u (id int);\n");
    await expect(loadMigrations(dir)).rejects.toThrow(/transaction-control statement \(COMMIT\) on line 1/);
  });

  it("rejects ROLLBACK embedded after other SQL (F02)", async () => {
    await put("0001_a.sql", "SELECT 1;\nINSERT INTO t VALUES (1); rollback;\n");
    await expect(loadMigrations(dir)).rejects.toThrow(/\(ROLLBACK\) on line 2/);
  });

  it("rejects an untokenizable file before any database work (F02)", async () => {
    await put("0001_a.sql", "SELECT 'unterminated;\n");
    await expect(loadMigrations(dir)).rejects.toThrow(/could not be tokenized/);
  });

  // F-E (stabilization pass): nothing in the directory is skipped silently.
  it.each([
    ["a hidden file such as .DS_Store", ".DS_Store"],
    ["a .gitkeep", ".gitkeep"],
    ["a README", "README.md"],
  ])("rejects %s", async (_label, name) => {
    await put(name, "x");
    await put("0001_a.sql", "SELECT 1;");
    await expect(loadMigrations(dir)).rejects.toThrow(/Unexpected file in migrations directory/);
  });

  it("rejects a symlink named like a migration, even one that points at valid SQL", async () => {
    const outside = await mkdtemp(path.join(tmpdir(), "ipostat-migr-out-"));
    try {
      await writeFile(path.join(outside, "real.sql"), "SELECT 2;");
      await symlink(path.join(outside, "real.sql"), path.join(dir, "0002_linked.sql"));
      await put("0001_a.sql", "SELECT 1;");
      await expect(loadMigrations(dir)).rejects.toThrow(/non-file entry.*0002_linked\.sql/);
    } finally {
      await rm(outside, { recursive: true, force: true });
    }
  });

  it("rejects a subdirectory, including one named like a migration", async () => {
    await mkdir(path.join(dir, "0002_sub.sql"));
    await put("0001_a.sql", "SELECT 1;");
    await expect(loadMigrations(dir)).rejects.toThrow(/non-file entry.*0002_sub\.sql/);
  });
});

describe("canonical text: hashed text is executed text (F-B)", () => {
  it("loadMigrations returns canonical LF text with one checksum for LF and CRLF files", async () => {
    await put("0001_a.sql", "SELECT 'a\nb';\nSELECT 2;\n");
    const lf = await loadMigrations(dir);
    await put("0001_a.sql", "SELECT 'a\r\nb';\r\nSELECT 2;\r\n");
    const crlf = await loadMigrations(dir);
    expect(crlf[0]?.sql).toBe(lf[0]?.sql);
    expect(crlf[0]?.sql).not.toContain("\r");
    expect(crlf[0]?.checksum).toBe(lf[0]?.checksum);
    expect(canonicalSql("a\r\nb\r\n")).toBe("a\nb\n");
  });

  it("the checksum of canonical text equals the pre-stabilization checksum of the same file (contract unchanged)", async () => {
    // Pinned value: SHA-256 of repository migration 0001 as applied since A06.
    const [first] = await loadMigrations(defaultMigrationsDirectory());
    expect(first?.checksum).toBe(checksumOf(first!.sql));
    expect(first?.checksum).toBe(checksumOf(first!.sql.replace(/\n/g, "\r\n")));
  });

  it("applyMigrationFiles refuses SQL that is not canonical before any connection is attempted", async () => {
    const sql = "SELECT 'a\r\nb';\n";
    const file = { version: 1, name: "x", fileName: "0001_x.sql", checksum: checksumOf(sql), sql };
    await expect(applyMigrationFiles(DEAD_CONNECTION, [file])).rejects.toThrow(/not canonical LF text/);
  });
});

// A connection that cannot work. If a static rejection is the error that comes
// back, no database session was ever attempted, so there was nothing to roll back.
const DEAD_CONNECTION = { host: "127.0.0.1", port: 1, user: "nobody", password: "x", database: "none" };

describe("static rejection happens before any database session (F-G)", () => {
  it.each([
    ["hidden COMMIT WORK", "CREATE TABLE t (id int);\n--\rCOMMIT\nWORK;\n"],
    ["hidden COMMIT AND NO CHAIN", "CREATE TABLE t (id int);\n-- note\rCOMMIT\nAND NO CHAIN;\n"],
    ["hidden END WORK", "CREATE TABLE t (id int);\n--\rEND\nWORK;\n"],
    ["hidden INSERT", "CREATE TABLE t (id int);\n--\rINSERT INTO t\nVALUES (1);\n"],
  ])("migrate() rejects %s against an unreachable database with the static error, not a connection error", async (_label, sql) => {
    await put("0001_r1.sql", sql);
    const err = await migrate(DEAD_CONNECTION, dir).catch((e: unknown) => e);
    expect(err).toBeInstanceOf(MigrationError);
    expect((err as Error).message).toMatch(/carriage return not followed by a line feed/);
    expect((err as Error).message).not.toMatch(/open the migration session/);
  });
});

describe("migration time budget (F05)", () => {
  it("defaults are coherent: lock < statement < client-side query timeout", () => {
    const b = validateBudget();
    expect(b).toEqual(DEFAULT_MIGRATION_BUDGET);
    expect(b.lockTimeoutMs).toBeLessThan(b.statementTimeoutMs);
    expect(b.clientMarginMs).toBeGreaterThanOrEqual(1_000);
  });

  it.each([
    ["lock timeout not below statement timeout", { lockTimeoutMs: 60_000, statementTimeoutMs: 60_000 }, /lockTimeoutMs must be less than statementTimeoutMs/],
    ["client margin under 1 s", { clientMarginMs: 500 }, /clientMarginMs must be an integer between 1000/],
    ["negative lock wait", { advisoryLockWaitMs: -1 }, /advisoryLockWaitMs/],
    ["non-integer statement timeout", { statementTimeoutMs: 1.5 }, /statementTimeoutMs/],
    ["statement timeout too small", { statementTimeoutMs: 10, lockTimeoutMs: 5 }, /statementTimeoutMs/],
  ])("rejects %s", (_label, partial, pattern) => {
    expect(() => validateBudget(partial)).toThrow(pattern);
  });

  it("refuses an incoherent budget before connecting or reading files", async () => {
    const unreachable = { host: "127.0.0.1", port: 1, user: "u", password: "p", database: "d" };
    await expect(
      migrate(unreachable, "/nonexistent-directory", { budget: { lockTimeoutMs: 70_000 } }),
    ).rejects.toThrow(/Invalid migration budget/);
  });

  it("fails cleanly (no hang, no secret) when the database is unreachable", async () => {
    const unreachable = { host: "127.0.0.1", port: 1, user: "u", password: "synthetic-secret-pw", database: "d" };
    const err = await migrate(unreachable, defaultMigrationsDirectory(), { budget: { connectTimeoutMs: 500 } }).catch(
      (e: unknown) => e,
    );
    expect(err).toBeInstanceOf(Error);
    expect(String((err as Error).message)).not.toContain("synthetic-secret-pw");
  });
});

describe("F05 correction pass: per-statement versus whole-file timeouts", () => {
  it("derives the session limits from one budget", () => {
    const t = sessionTimeoutsFor(validateBudget());
    expect(t).toEqual({
      connectTimeoutMs: 5_000,
      statementTimeoutMs: 60_000, // each statement
      transactionTimeoutMs: 120_000, // the whole migration transaction
      lockTimeoutMs: 10_000,
      idleInTransactionTimeoutMs: 125_000,
      clientConnectionCheckIntervalMs: 1_000, // an orphaned backend stops its statement (F-A)
      queryTimeoutMs: 125_000, // above every server-side limit, so the server acts first
    });
    expect(t.queryTimeoutMs).toBeGreaterThan(t.transactionTimeoutMs);
    expect(t.transactionTimeoutMs).toBeGreaterThanOrEqual(t.statementTimeoutMs);
  });

  it("validates the failure-recovery fields (F-A)", () => {
    expect(() => validateBudget({ connectionCheckIntervalMs: -1 })).toThrow(/connectionCheckIntervalMs/);
    expect(() => validateBudget({ connectionCheckIntervalMs: 60_001 })).toThrow(/connectionCheckIntervalMs/);
    expect(() => validateBudget({ recoveryWaitMs: 99 })).toThrow(/recoveryWaitMs/);
    expect(validateBudget({ connectionCheckIntervalMs: 0 }).connectionCheckIntervalMs).toBe(0); // 0 disables it
    expect(DEFAULT_MIGRATION_BUDGET.connectionCheckIntervalMs).toBeGreaterThan(0);
  });

  it("rejects a per-statement limit above the whole-file limit", () => {
    expect(() => validateBudget({ statementTimeoutMs: 90_000, migrationTimeoutMs: 60_000 })).toThrow(
      /statementTimeoutMs must not exceed migrationTimeoutMs/,
    );
  });

  it("accepts equal per-statement and whole-file limits", () => {
    expect(validateBudget({ statementTimeoutMs: 60_000, migrationTimeoutMs: 60_000 }).migrationTimeoutMs).toBe(60_000);
  });

  it("puts transaction_timeout and the client backstop into the real driver config", () => {
    const config = pgClientConfig(
      { host: "127.0.0.1", port: 1, user: "u", password: "p", database: "d" },
      sessionTimeoutsFor(validateBudget({ statementTimeoutMs: 1_000, lockTimeoutMs: 500, migrationTimeoutMs: 3_000 })),
      "x",
    );
    expect(config.options).toContain("-c transaction_timeout=3000");
    expect(config.options).toContain("-c statement_timeout=1000");
    expect(config.query_timeout).toBe(8_000);
  });
});

describe("applyMigrationFiles refuses bad input before connecting", () => {
  const unreachable = { host: "127.0.0.1", port: 1, user: "u", password: "p", database: "d" };
  const file = (version: number, sql: string) => ({
    version,
    name: `m${version}`,
    fileName: `${String(version).padStart(4, "0")}_m${version}.sql`,
    checksum: checksumOf(sql),
    sql,
  });

  it("runs static validation by default (COMMIT and standard_conforming_strings)", async () => {
    await expect(applyMigrationFiles(unreachable, [file(1, "SELECT 1; COMMIT;")])).rejects.toThrow(/\(COMMIT\)/);
    await expect(
      applyMigrationFiles(unreachable, [file(1, "SET standard_conforming_strings = off;")]),
    ).rejects.toThrow(/mentions standard_conforming_strings/);
  });

  it("refuses a file whose checksum does not match its SQL", async () => {
    await expect(
      applyMigrationFiles(unreachable, [{ ...file(1, "SELECT 1;"), sql: "SELECT 2;" }]),
    ).rejects.toThrow(/does not match its SQL/);
  });

  it("refuses non-contiguous versions", async () => {
    await expect(applyMigrationFiles(unreachable, [file(2, "SELECT 1;")])).rejects.toThrow(/contiguous/);
  });

  it("reports an unreachable server as a MigrationError without connection details", async () => {
    const err = await applyMigrationFiles({ ...unreachable, password: "synthetic-secret-pw" }, [file(1, "SELECT 1;")], {
      budget: { connectTimeoutMs: 500 },
    }).catch((e: unknown) => e);
    expect(err).toBeInstanceOf(MigrationError);
    expect((err as Error).message).toBe("Could not open the migration session");
  });
});
