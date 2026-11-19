/**
 * Codex F01: the driver configuration is built from validated fields, and no
 * URL option or PG* environment variable can override host or timeouts.
 * These tests inspect the real node-postgres Client's resolved connection
 * parameters; no connection is opened.
 */
import pg from "pg";
import { afterEach, describe, expect, it } from "vitest";
import { pgClientConfig, type PgConnection, type PgTimeouts } from "../../src/db/connection.ts";

const CONN: PgConnection = { host: "127.0.0.1", port: 55432, user: "syn_user", password: "syn-pw", database: "ipostat" };
const T: PgTimeouts = {
  connectTimeoutMs: 2_000,
  statementTimeoutMs: 5_000,
  lockTimeoutMs: 2_000,
  idleInTransactionTimeoutMs: 10_000,
  queryTimeoutMs: 6_000,
};

const ENV_KEYS = ["PGHOST", "PGPORT", "PGOPTIONS", "PGSSLMODE", "PGCLIENTENCODING", "PGDATABASE", "PGUSER", "PGAPPNAME"];
const saved = new Map(ENV_KEYS.map((k) => [k, process.env[k]]));

afterEach(() => {
  for (const [k, v] of saved) {
    if (v === undefined) delete process.env[k];
    else process.env[k] = v;
  }
});

interface ResolvedParams {
  host: string;
  port: number;
  user: string;
  database: string;
  options?: string;
  ssl: unknown;
  client_encoding: string;
  statement_timeout: number;
  lock_timeout: number;
  query_timeout: number;
  application_name: string;
}

function resolved(config: pg.ClientConfig): ResolvedParams {
  return (new pg.Client(config) as unknown as { connectionParameters: ResolvedParams }).connectionParameters;
}

describe("pgClientConfig", () => {
  it("passes no connection string to the driver", () => {
    const config = pgClientConfig(CONN, T, "ipostat-test");
    expect(config.connectionString).toBeUndefined();
    expect(JSON.stringify(config)).not.toContain("postgres://");
  });

  it("resolves exactly the validated host, port, user, database and timeouts", () => {
    const p = resolved(pgClientConfig(CONN, T, "ipostat-test"));
    expect(p).toMatchObject({
      host: "127.0.0.1",
      port: 55432,
      user: "syn_user",
      database: "ipostat",
      ssl: false,
      client_encoding: "UTF8",
      statement_timeout: 5_000,
      lock_timeout: 2_000,
      query_timeout: 6_000,
      application_name: "ipostat-test",
    });
    expect(p.options).toBe(
      "-c statement_timeout=5000 -c lock_timeout=2000 -c idle_in_transaction_session_timeout=10000",
    );
  });

  it("is not overridden by PG* environment variables", () => {
    process.env.PGHOST = "db.example.com";
    process.env.PGPORT = "6543";
    process.env.PGOPTIONS = "-c statement_timeout=0";
    process.env.PGSSLMODE = "disable";
    process.env.PGCLIENTENCODING = "LATIN1";
    process.env.PGDATABASE = "other";
    process.env.PGUSER = "other_user";
    process.env.PGAPPNAME = "spoofed";
    const p = resolved(pgClientConfig(CONN, T, "ipostat-test"));
    expect(p.host).toBe("127.0.0.1");
    expect(p.port).toBe(55432);
    expect(p.options).not.toContain("statement_timeout=0");
    expect(p.ssl).toBe(false);
    expect(p.client_encoding).toBe("UTF8");
    expect(p.database).toBe("ipostat");
    expect(p.user).toBe("syn_user");
    expect(p.application_name).toBe("ipostat-test");
  });

  it("requires the client-side timeout to exceed the server-side one", () => {
    expect(() => pgClientConfig(CONN, { ...T, queryTimeoutMs: 5_000 }, "x")).toThrow(/must exceed/);
  });

  it("documents the driver behaviour F01 guards against: URL options override explicit config", () => {
    // Regression evidence for WHY connection strings are never passed: with a
    // connection string, its query parameters win over explicit fields.
    const p = resolved({
      connectionString: "postgres://u:p@127.0.0.1:5432/db?host=db.example.com&statement_timeout=0",
      host: "127.0.0.1",
      statement_timeout: 5_000,
    });
    expect(p.host).toBe("db.example.com");
    expect(String(p.statement_timeout)).toBe("0");
  });
});
