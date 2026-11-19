/**
 * Migration FILE validation, which happens before the runner connects to the
 * database. Database behaviour (locking, checksums against applied rows,
 * rollback, crash recovery) is tested only against real PostgreSQL in
 * test/integration/migrate.test.ts.
 */
import { mkdtemp, rm, writeFile } from "node:fs/promises";
import { tmpdir } from "node:os";
import path from "node:path";
import { afterEach, beforeEach, describe, expect, it } from "vitest";
import {
  checksumOf,
  defaultMigrationsDirectory,
  loadMigrations,
  MigrationError,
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
    expect(files.map((f) => f.fileName)).toEqual(["0001_foundation.sql"]);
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

  it("ignores hidden files such as .DS_Store", async () => {
    await put(".DS_Store", "binary");
    await put("0001_a.sql", "SELECT 1;");
    await expect(loadMigrations(dir)).resolves.toHaveLength(1);
  });
});
