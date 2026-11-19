/**
 * Bounded PostgreSQL connection pool (Approval A06).
 *
 * - Built from validated connection fields only, never a connection string
 *   (db/connection.ts; Codex F01).
 * - Bounded size, connect/checkout timeout, idle timeout.
 * - Server-side statement, lock and idle-in-transaction timeouts on every
 *   session, plus a client-side query timeout slightly above the statement
 *   timeout as a backstop if the server stops responding.
 * - Parameterized queries only: callers pass SQL text and a separate values
 *   array. The lint rule in .eslintrc.cjs rejects template literals and string
 *   concatenation as the SQL argument of `.query()` in apps/api/src.
 * - Pool errors (e.g. an idle client losing its connection) are logged with a
 *   fixed message and allow-listed code only, never the driver's text (F04).
 */
import pg from "pg";
import type { DatabaseConfig } from "../config/env.ts";
import { safeError } from "../logging/logger.ts";
import { pgClientConfig } from "./connection.ts";

export interface PoolLogger {
  warn(obj: object, msg: string): void;
}

export function createPool(config: DatabaseConfig, logger: PoolLogger, applicationName = "ipostat-api"): pg.Pool {
  const statementTimeoutMs = config.DB_STATEMENT_TIMEOUT_MS;
  const pool = new pg.Pool({
    ...pgClientConfig(
      config.database,
      {
        connectTimeoutMs: config.DB_CONNECT_TIMEOUT_MS,
        statementTimeoutMs,
        lockTimeoutMs: Math.min(statementTimeoutMs, 2_000),
        idleInTransactionTimeoutMs: statementTimeoutMs * 2,
        queryTimeoutMs: statementTimeoutMs + 1_000,
      },
      applicationName,
    ),
    max: config.DB_POOL_MAX,
    idleTimeoutMillis: config.DB_IDLE_TIMEOUT_MS,
  });
  pool.on("error", (err) => {
    logger.warn({ error: safeError(err) }, "idle database client error");
  });
  return pool;
}

/** Round-trips a constant query. Throws if the database is unreachable or slow. */
export async function pingDatabase(pool: pg.Pool): Promise<void> {
  const result = await pool.query<{ ok: number }>("SELECT 1 AS ok", []);
  if (result.rows[0]?.ok !== 1) throw new Error("database ping returned an unexpected result");
}

/** Ends the pool once; safe to call repeatedly during shutdown. */
export async function closePool(pool: pg.Pool): Promise<void> {
  if (pool.ended || pool.ending) return;
  await pool.end();
}
