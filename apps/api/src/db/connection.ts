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
 * - PG* variables the driver reads for options that cannot be pinned to a
 *   non-empty value (PGBINARY, PGREPLICATION, PGSSLNEGOTIATION) are refused.
 *   The refusal lives in pgClientConfig(), the single function every API pool,
 *   migration session and test client goes through, so it applies
 *   consistently (Codex F01, correction pass). env.ts repeats the check only
 *   to report it at startup together with other configuration problems.
 *
 * Every remaining driver read of process.env in pg 8.23.1 is neutralised:
 *   user/database/port/host/password/options/client_encoding/application_name
 *     -> always set to non-empty values here;
 *   PGSSLMODE -> ignored because `ssl` is explicitly false;
 *   PGCONNECT_TIMEOUT -> ignored because connectionTimeoutMillis is set.
 *
 * Every session also starts with standard_conforming_strings=on (Codex F02):
 * the migration lexer's string rules are only valid with that setting.
 */
import type pg from "pg";

export const LOOPBACK_HOSTS: ReadonlySet<string> = new Set(["127.0.0.1", "::1", "localhost"]);

/** PG* environment variables that would still alter the driver's behaviour. */
export const FORBIDDEN_PG_ENV = ["PGBINARY", "PGREPLICATION", "PGSSLNEGOTIATION"] as const;

export class UnsafePgEnvironmentError extends Error {
  readonly variables: readonly string[];

  constructor(variables: readonly string[]) {
    super(`Refusing to connect: ${variables.join(", ")} must not be set; they would override validated database settings`);
    this.name = "UnsafePgEnvironmentError";
    this.variables = variables;
  }
}

/** Names of forbidden PG* variables present in `env` (values are never read out). */
export function forbiddenPgEnv(env: Readonly<Record<string, string | undefined>>): string[] {
  return FORBIDDEN_PG_ENV.filter((name) => env[name] !== undefined);
}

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
  /**
   * Optional server-side limit on a whole transaction (PostgreSQL 17
   * `transaction_timeout`; exceeding it terminates the session). Used by the
   * migration runner for the whole-file budget (Codex F05).
   */
  transactionTimeoutMs?: number;
  /**
   * Optional PostgreSQL 14+ `client_connection_check_interval` in ms: while a
   * statement runs, the backend polls the client socket at this interval and
   * aborts the statement when the client has gone away. Without it, a backend
   * whose client vanished keeps running its statement to the end (verified on
   * PostgreSQL 17.11). Used by the migration runner (F-A, stabilization pass).
   */
  clientConnectionCheckIntervalMs?: number;
  /**
   * Client-side backstop for one query message; must exceed every server-side
   * limit that can apply to that message, so the server always acts first.
   */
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

/**
 * Startup parameters for every session. Startup-packet settings take
 * precedence over ALTER DATABASE / ALTER ROLE defaults, so a database-level
 * `standard_conforming_strings = off` cannot apply to our sessions.
 */
export function sessionOptions(t: PgTimeouts): string {
  const options = [
    "-c standard_conforming_strings=on",
    `-c statement_timeout=${t.statementTimeoutMs}`,
    `-c lock_timeout=${t.lockTimeoutMs}`,
    `-c idle_in_transaction_session_timeout=${t.idleInTransactionTimeoutMs}`,
  ];
  if (t.transactionTimeoutMs !== undefined) options.push(`-c transaction_timeout=${t.transactionTimeoutMs}`);
  if (t.clientConnectionCheckIntervalMs !== undefined) {
    options.push(`-c client_connection_check_interval=${t.clientConnectionCheckIntervalMs}`);
  }
  return options.join(" ");
}

/**
 * Driver configuration from validated fields only. No connectionString.
 * `options`, `client_encoding` and `ssl` are set explicitly (non-empty) so
 * PGOPTIONS, PGCLIENTENCODING and PGSSLMODE cannot change them. TLS is off:
 * connections are loopback-only. Throws UnsafePgEnvironmentError when a PG*
 * variable that cannot be neutralised is set in `env` (default process.env).
 */
export function pgClientConfig(
  conn: PgConnection,
  t: PgTimeouts,
  applicationName: string,
  env: Readonly<Record<string, string | undefined>> = process.env,
): pg.ClientConfig {
  const unsafe = forbiddenPgEnv(env);
  if (unsafe.length > 0) throw new UnsafePgEnvironmentError(unsafe);
  const serverLimit = Math.max(t.statementTimeoutMs, t.transactionTimeoutMs ?? 0);
  if (!(t.queryTimeoutMs > serverLimit)) {
    throw new Error("queryTimeoutMs must exceed every server-side timeout so the server always acts first");
  }
  if (t.transactionTimeoutMs !== undefined && t.transactionTimeoutMs < t.statementTimeoutMs) {
    throw new Error("transactionTimeoutMs must not be less than statementTimeoutMs");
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
