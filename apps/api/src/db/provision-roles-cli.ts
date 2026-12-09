/**
 * `pnpm --filter @ipo-stat/api db:provision-roles` (A08): creates or updates
 * the two LOGIN identities used at runtime and joins them to the privilege
 * groups created by migration 0002:
 *
 *   ipostat_api_rt     member of ipostat_api     (reads the ipostat_read views only)
 *   ipostat_loader_rt  member of ipostat_loader  (ingestion worker writes)
 *
 * Run after `db:migrate`, with DATABASE_URL naming the owner/admin identity.
 * Passwords come from API_DB_PASSWORD and LOADER_DB_PASSWORD; they are sent
 * as bound parameters and never printed. Output is fixed text only.
 */
import { ConfigError, parseDatabaseConfig } from "../config/env.ts";
import { safeError } from "../logging/logger.ts";
import { pgClientConfig } from "./connection.ts";
import pg from "pg";

const PASSWORD = /^[A-Za-z0-9._~+=-]{24,128}$/;

const ROLES = [
  { login: "ipostat_api_rt", group: "ipostat_api", envName: "API_DB_PASSWORD" },
  { login: "ipostat_loader_rt", group: "ipostat_loader", envName: "LOADER_DB_PASSWORD" },
] as const;

async function run(): Promise<number> {
  let config;
  try {
    config = parseDatabaseConfig(process.env);
  } catch (err) {
    if (err instanceof ConfigError) {
      process.stderr.write(`${err.message}\n`);
      return 78;
    }
    throw err;
  }
  const passwords = ROLES.map((r) => process.env[r.envName]);
  const missing = ROLES.filter((_, i) => !passwords[i] || !PASSWORD.test(passwords[i]!));
  if (missing.length > 0) {
    process.stderr.write(`${missing.map((r) => r.envName).join(", ")} must be 24 to 128 characters of letters, digits and . _ ~ + = -\n`);
    return 78;
  }
  const client = new pg.Client(
    pgClientConfig(config.database, { connectTimeoutMs: config.DB_CONNECT_TIMEOUT_MS, statementTimeoutMs: 10_000, lockTimeoutMs: 2_000, idleInTransactionTimeoutMs: 20_000, queryTimeoutMs: 11_000 }, "ipostat-provision-roles"),
  );
  try {
    await client.connect();
    await client.query("BEGIN", []);
    const groups = await client.query<{ rolname: string }>(
      "SELECT rolname FROM pg_catalog.pg_roles WHERE rolname IN ('ipostat_api', 'ipostat_loader')",
      [],
    );
    if (groups.rows.length !== 2) {
      process.stderr.write("privilege groups are missing: run db:migrate first\n");
      await client.query("ROLLBACK", []);
      return 1;
    }
    for (const [i, role] of ROLES.entries()) {
      await client.query("SELECT set_config('ipostat.provision_password', $1, true)", [passwords[i]!]);
      // Role names are constants of this file; the password is read from the
      // transaction-local setting, never concatenated by the client.
      if (role.login === "ipostat_api_rt") {
        await client.query(
          "DO $$ BEGIN IF NOT EXISTS (SELECT 1 FROM pg_catalog.pg_roles WHERE rolname = 'ipostat_api_rt') THEN CREATE ROLE ipostat_api_rt LOGIN NOSUPERUSER NOCREATEDB NOCREATEROLE NOREPLICATION NOBYPASSRLS CONNECTION LIMIT 20; END IF; EXECUTE format('ALTER ROLE ipostat_api_rt PASSWORD %L', current_setting('ipostat.provision_password')); END $$",
          [],
        );
        await client.query("GRANT ipostat_api TO ipostat_api_rt", []);
      } else {
        await client.query(
          "DO $$ BEGIN IF NOT EXISTS (SELECT 1 FROM pg_catalog.pg_roles WHERE rolname = 'ipostat_loader_rt') THEN CREATE ROLE ipostat_loader_rt LOGIN NOSUPERUSER NOCREATEDB NOCREATEROLE NOREPLICATION NOBYPASSRLS CONNECTION LIMIT 10; END IF; EXECUTE format('ALTER ROLE ipostat_loader_rt PASSWORD %L', current_setting('ipostat.provision_password')); END $$",
          [],
        );
        await client.query("GRANT ipostat_loader TO ipostat_loader_rt", []);
      }
    }
    await client.query("COMMIT", []);
    process.stdout.write("provisioned ipostat_api_rt and ipostat_loader_rt\n");
    return 0;
  } catch (err) {
    await client.query("ROLLBACK", []).catch(() => undefined);
    process.stderr.write(`provisioning failed: ${JSON.stringify(safeError(err))}\n`);
    return 1;
  } finally {
    await client.end().catch(() => undefined);
  }
}

process.exitCode = await run();
