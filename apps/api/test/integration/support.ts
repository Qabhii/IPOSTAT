/**
 * Per-test temporary databases on the real local PostgreSQL. Database names
 * are generated from a fixed prefix and random hex only, then quoted with
 * pg's escapeIdentifier: identifiers cannot be bound as query parameters.
 */
import { randomBytes } from "node:crypto";
import { cp, mkdtemp } from "node:fs/promises";
import { tmpdir } from "node:os";
import path from "node:path";
import pg from "pg";
import type { DatabaseConfig } from "../../src/config/env.ts";
import { createPool } from "../../src/db/pool.ts";
import { defaultMigrationsDirectory } from "../../src/db/migrate.ts";

const adminUrl = (): string => {
  const url = process.env.DATABASE_URL_TEST;
  if (!url) throw new Error("BLOCKED: DATABASE_URL_TEST is not set");
  return url;
};

async function admin<T>(fn: (client: pg.Client) => Promise<T>): Promise<T> {
  const client = new pg.Client({ connectionString: adminUrl() });
  await client.connect();
  try {
    return await fn(client);
  } finally {
    await client.end();
  }
}

export interface TempDatabase {
  name: string;
  url: string;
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
  const url = new URL(adminUrl());
  url.pathname = `/${name}`;
  const config = (overrides: Partial<DatabaseConfig> = {}): DatabaseConfig => ({
    NODE_ENV: "test",
    LOG_LEVEL: "silent",
    DATABASE_URL: url.toString(),
    DB_POOL_MAX: 4,
    DB_CONNECT_TIMEOUT_MS: 2_000,
    DB_IDLE_TIMEOUT_MS: 10_000,
    DB_STATEMENT_TIMEOUT_MS: 5_000,
    ...overrides,
  });
  return {
    name,
    url: url.toString(),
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
  await cp(defaultMigrationsDirectory(), dir, { recursive: true });
  return dir;
}

/** Runs a query on a separate admin session against the temp database. */
export async function onDatabase<T>(db: TempDatabase, fn: (client: pg.Client) => Promise<T>): Promise<T> {
  const client = new pg.Client({ connectionString: db.url });
  await client.connect();
  try {
    return await fn(client);
  } finally {
    await client.end().catch(() => undefined);
  }
}
