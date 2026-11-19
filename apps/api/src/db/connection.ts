/**
 * PostgreSQL connection settings (Approval A06; Codex 2A.1 finding F01).
 *
 * Why this module exists: node-postgres merges a `connectionString`'s query
 * parameters OVER explicit config (pg 8.23.1, lib/connection-parameters.js:
 * `Object.assign({}, config, parse(config.connectionString))`). A URL such as
 * `postgres://u:p@127.0.0.1/db?host=db.example.com&statement_timeout=0` would
 * therefore override the validated host and timeouts. In addition, any option
 * left empty falls back to a PG* environment variable (e.g. PGOPTIONS).
 *
 * The rules here:
 * - A URL is parsed once, strictly: postgres scheme, loopback host, explicit
 *   user, password and database, and NO query string or fragment.
 * - The driver never receives a connection string. Its config is built field
 *   by field from the parsed result, with every behaviour-changing option set
 *   to a non-empty value so no PG* environment variable can override it.
 * - The PG* variables the driver would still read (PGBINARY, PGREPLICATION)
 *   are refused at startup (env.ts).
 */
import type pg from "pg";

export const LOOPBACK_HOSTS: ReadonlySet<string> = new Set(["127.0.0.1", "::1", "localhost"]);

/** PG* environment variables that would still alter the driver's behaviour. */
export const FORBIDDEN_PG_ENV = ["PGBINARY", "PGREPLICATION"] as const;

export interface PgConnection {
  host: string;
  port: number;
  user: string;
  password: string;
  database: string;
}

export interface PgTimeouts {
  connectTimeoutMs: number;
  statementTimeoutMs: number;
  lockTimeoutMs: number;
  idleInTransactionTimeoutMs: number;
  /** Client-side backstop; must exceed the server-side statement timeout. */
  queryTimeoutMs: number;
}

const IDENTIFIER = /^[A-Za-z0-9_.-]{1,63}$/;
const DATABASE = /^[A-Za-z0-9_-]{1,63}$/;

/**
 * Parses a PostgreSQL URL. Returns value-free problem messages naming
 * `variable`; never includes any part of the URL in a message.
 */
export function parsePostgresUrl(
  variable: string,
  raw: string,
): { ok: true; value: PgConnection } | { ok: false; problems: string[] } {
  let url: URL;
  try {
    url = new URL(raw);
  } catch {
    return { ok: false, problems: [`${variable} must be a valid URL`] };
  }
  const problems: string[] = [];
  if (url.protocol !== "postgres:" && url.protocol !== "postgresql:") {
    problems.push(`${variable} must use the postgres:// scheme`);
  }
  if (url.search !== "" || raw.includes("?")) {
    problems.push(`${variable} must not contain query parameters; connection options are fixed by the service`);
  }
  if (url.hash !== "" || raw.includes("#")) {
    problems.push(`${variable} must not contain a fragment`);
  }
  const host = url.hostname.replace(/^\[|\]$/g, "");
  if (!LOOPBACK_HOSTS.has(host)) {
    problems.push(`${variable} must point to a loopback host (local development only under A06)`);
  }
  const port = url.port === "" ? 5432 : Number(url.port);
  if (!Number.isInteger(port) || port < 1 || port > 65_535) {
    problems.push(`${variable} must use a valid port`);
  }
  let user = "";
  let password = "";
  let database = "";
  try {
    user = decodeURIComponent(url.username);
    password = decodeURIComponent(url.password);
    database = decodeURIComponent(url.pathname.replace(/^\//, ""));
  } catch {
    problems.push(`${variable} contains invalid percent-encoding`);
  }
  if (!IDENTIFIER.test(user)) problems.push(`${variable} must name a user (letters, digits, _ . -)`);
  if (password === "") problems.push(`${variable} must include a password`);
  if (password.length > 256) problems.push(`${variable} password is too long`);
  if (!DATABASE.test(database)) problems.push(`${variable} must name one database (letters, digits, _ -)`);
  if (problems.length > 0) return { ok: false, problems };
  return { ok: true, value: { host, port, user, password, database } };
}

/** Builds the session `options` string carrying our timeouts as startup parameters. */
function sessionOptions(t: PgTimeouts): string {
  return [
    `-c statement_timeout=${t.statementTimeoutMs}`,
    `-c lock_timeout=${t.lockTimeoutMs}`,
    `-c idle_in_transaction_session_timeout=${t.idleInTransactionTimeoutMs}`,
  ].join(" ");
}

/**
 * Driver configuration from validated fields only. No connectionString.
 * `options`, `client_encoding` and `ssl` are set explicitly (non-empty) so
 * PGOPTIONS, PGCLIENTENCODING and PGSSLMODE cannot change them. TLS is off:
 * connections are loopback-only.
 */
export function pgClientConfig(conn: PgConnection, t: PgTimeouts, applicationName: string): pg.ClientConfig {
  if (!(t.queryTimeoutMs > t.statementTimeoutMs)) {
    throw new Error("queryTimeoutMs must exceed statementTimeoutMs so the server-side timeout fires first");
  }
  return {
    host: conn.host,
    port: conn.port,
    user: conn.user,
    password: conn.password,
    database: conn.database,
    ssl: false,
    client_encoding: "UTF8",
    options: sessionOptions(t),
    application_name: applicationName,
    connectionTimeoutMillis: t.connectTimeoutMs,
    statement_timeout: t.statementTimeoutMs,
    lock_timeout: t.lockTimeoutMs,
    idle_in_transaction_session_timeout: t.idleInTransactionTimeoutMs,
    query_timeout: t.queryTimeoutMs,
  };
}
