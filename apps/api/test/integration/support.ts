/**
 * Per-test temporary databases on the real local PostgreSQL. DATABASE_URL_TEST
 * goes through the same strict parser as DATABASE_URL (Codex F01): loopback
 * only, no query parameters, and connections are built from validated fields,
 * never from a connection string. Database names come from a fixed prefix and
 * random hex, then are quoted with pg's escapeIdentifier because identifiers
 * cannot be bound as query parameters.
 */
import { randomBytes } from "node:crypto";
import { copyFileSync, mkdtempSync } from "node:fs";
import { cp, mkdtemp } from "node:fs/promises";
import { tmpdir } from "node:os";
import path from "node:path";
import pg from "pg";
import type { DatabaseConfig } from "../../src/config/env.ts";
import { parsePostgresUrl, pgClientConfig, type PgConnection } from "../../src/db/connection.ts";
import { createPool } from "../../src/db/pool.ts";
import { defaultMigrationsDirectory } from "../../src/db/migrate.ts";

/** The validated DATABASE_URL_TEST connection. Problems are reported without the value. */
export function testConnection(): PgConnection {
  const raw = process.env.DATABASE_URL_TEST;
  if (!raw) throw new Error("BLOCKED: DATABASE_URL_TEST is not set");
  const parsed = parsePostgresUrl("DATABASE_URL_TEST", raw);
  if (!parsed.ok) throw new Error(`BLOCKED: ${parsed.problems.join("; ")}`);
  return parsed.value;
}

const TEST_TIMEOUTS = {
  connectTimeoutMs: 3_000,
  statementTimeoutMs: 15_000,
  lockTimeoutMs: 5_000,
  idleInTransactionTimeoutMs: 20_000,
  queryTimeoutMs: 20_000,
};

/** A single client on `conn` built from validated fields. */
export function clientFor(conn: PgConnection): pg.Client {
  const client = new pg.Client(pgClientConfig(conn, TEST_TIMEOUTS, "ipostat-it-admin"));
  client.on("error", () => undefined);
  return client;
}

async function admin<T>(fn: (client: pg.Client) => Promise<T>): Promise<T> {
  const client = clientFor(testConnection());
  await client.connect();
  try {
    return await fn(client);
  } finally {
    await client.end().catch(() => undefined);
  }
}

export interface TempDatabase {
  name: string;
  connection: PgConnection;
  config(overrides?: Partial<DatabaseConfig>): DatabaseConfig;
  pool(overrides?: Partial<DatabaseConfig>, applicationName?: string): pg.Pool;
  drop(): Promise<void>;
  recreate(): Promise<void>;
}

export async function createTempDatabase(): Promise<TempDatabase> {
  const name = `ipostat_it_${randomBytes(6).toString("hex")}`;
  const create = () =>
    admin(async (c) => {
      // eslint-disable-next-line no-restricted-syntax -- identifier from fixed prefix + hex, escaped
      await c.query(`CREATE DATABASE ${c.escapeIdentifier(name)}`);
    });
  const drop = () =>
    admin(async (c) => {
      // eslint-disable-next-line no-restricted-syntax -- identifier from fixed prefix + hex, escaped
      await c.query(`DROP DATABASE IF EXISTS ${c.escapeIdentifier(name)} WITH (FORCE)`);
    });
  await create();
  const connection: PgConnection = { ...testConnection(), database: name };
  const config = (overrides: Partial<DatabaseConfig> = {}): DatabaseConfig => ({
    NODE_ENV: "test",
    LOG_LEVEL: "silent",
    database: connection,
    DB_POOL_MAX: 4,
    DB_CONNECT_TIMEOUT_MS: 2_000,
    DB_IDLE_TIMEOUT_MS: 10_000,
    DB_STATEMENT_TIMEOUT_MS: 5_000,
    ...overrides,
  });
  return {
    name,
    connection,
    config,
    pool: (overrides = {}, applicationName = "ipostat-it") =>
      createPool(config(overrides), { warn: () => undefined }, applicationName),
    drop,
    recreate: create,
  };
}

/** A private copy of the repository migrations that a test may modify. */
export async function copyOfMigrations(): Promise<string> {
  const dir = await mkdtemp(path.join(tmpdir(), "ipostat-it-migr-"));
  await cp(baselineMigrationsDirectory(), dir, { recursive: true });
  return dir;
}

let baseline: string | undefined;

/**
 * A directory holding only migration 0001. The migration-runner tests exercise
 * the runner (checksums, locks, rollback), which is independent of domain
 * migrations; they build on this fixed baseline so adding a domain migration
 * does not change what they assert. Domain migrations are tested in
 * research-store.test.ts against the real repository directory.
 */
export function baselineMigrationsDirectory(): string {
  if (baseline === undefined) {
    baseline = mkdtempSync(path.join(tmpdir(), "ipostat-it-base-"));
    copyFileSync(path.join(defaultMigrationsDirectory(), "0001_foundation.sql"), path.join(baseline, "0001_foundation.sql"));
  }
  return baseline;
}

/** Runs `fn` on a separate session against the temp database. */
export async function onDatabase<T>(db: TempDatabase, fn: (client: pg.Client) => Promise<T>): Promise<T> {
  const client = clientFor(db.connection);
  await client.connect();
  try {
    return await fn(client);
  } finally {
    await client.end().catch(() => undefined);
  }
}

/** Throwaway logins in the application's privilege groups, for tests that must run without admin rights. */
export function testRoles(db: () => TempDatabase) {
  const created: string[] = [];
  return {
    async login(group: "ipostat_api" | "ipostat_loader"): Promise<pg.Pool> {
      const name = `ipostat_it_${group}_${randomBytes(4).toString("hex")}`;
      const password = randomBytes(18).toString("hex");
      created.push(name);
      await onDatabase(db(), async (c) => {
        // eslint-disable-next-line no-restricted-syntax -- test-only role: fixed prefix + hex, escaped
        await c.query(`CREATE ROLE ${c.escapeIdentifier(name)} LOGIN PASSWORD ${c.escapeLiteral(password)} IN ROLE ${c.escapeIdentifier(group)}`);
      });
      return db().pool({ database: { ...db().connection, user: name, password } }, "ipostat-it-role");
    },
    /** Call after the database is dropped. */
    async drop(): Promise<void> {
      await admin(async (c) => {
        for (const r of created.splice(0)) {
          // eslint-disable-next-line no-restricted-syntax -- test-only role names we created
          await c.query(`DROP ROLE IF EXISTS ${c.escapeIdentifier(r)}`);
        }
      });
    },
  };
}
