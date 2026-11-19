/**
 * Forward-only SQL migration runner (Approval A06; library evaluation recorded
 * under A06 in docs/DECISIONS.md).
 *
 * Guarantees:
 * - Files: database/migrations/NNNN_lower_snake_name.sql, versions contiguous
 *   from 0001, no duplicates. Anything else in the directory is an error.
 * - Checksum: SHA-256 of the file with CRLF normalised to LF. An applied
 *   migration whose file changed, was renamed or was deleted stops the run
 *   before anything is applied.
 * - Concurrency: a session-level pg_advisory_lock serialises runners. A runner
 *   that cannot get the lock before its deadline fails without applying
 *   anything. The lock is released on completion and, if the process dies, by
 *   PostgreSQL when the session ends.
 * - Atomicity: each migration and its bookkeeping row commit in ONE
 *   transaction. A failure rolls back that migration entirely and stops the
 *   run; earlier migrations stay applied; a corrected file can be re-run.
 * - Files may not contain transaction-control statements, which would break
 *   that atomicity.
 * - No down migrations: a correction is a new forward migration.
 */
import { createHash } from "node:crypto";
import { readdir, readFile } from "node:fs/promises";
import path from "node:path";
import type pg from "pg";

/** Arbitrary fixed key for pg_advisory_lock; namespaced to this project. */
export const MIGRATION_LOCK_KEY = 4_247_190_001;

const FILE_PATTERN = /^(\d{4})_([a-z0-9]+(?:_[a-z0-9]+)*)\.sql$/;
const TRANSACTION_CONTROL =
  /^\s*(BEGIN|COMMIT|ROLLBACK|START\s+TRANSACTION|END|SAVEPOINT|RELEASE|PREPARE\s+TRANSACTION)\b/im;

export interface MigrationFile {
  version: number;
  name: string;
  fileName: string;
  checksum: string;
  sql: string;
}

export interface MigrationResult {
  applied: Array<{ version: number; name: string }>;
  alreadyApplied: number;
}

export interface MigrateOptions {
  /** Maximum time to wait for the advisory lock. */
  lockTimeoutMs?: number;
  /** statement_timeout for each migration's statements. */
  statementTimeoutMs?: number;
  /** Test hook: called after a migration's SQL ran, before it commits. */
  beforeCommit?: (migration: MigrationFile) => Promise<void>;
}

export class MigrationError extends Error {
  constructor(message: string, options?: { cause?: unknown }) {
    super(message, options);
    this.name = "MigrationError";
  }
}

export function checksumOf(sql: string): string {
  return createHash("sha256").update(sql.replace(/\r\n/g, "\n"), "utf8").digest("hex");
}

/** Strips -- line comments and block comments so the transaction-control check ignores them. */
function withoutComments(sql: string): string {
  return sql.replace(/\/\*[\s\S]*?\*\//g, " ").replace(/--[^\n]*/g, " ");
}

export async function loadMigrations(directory: string): Promise<MigrationFile[]> {
  const entries = (await readdir(directory, { withFileTypes: true })).filter((e) => e.isFile());
  const files: MigrationFile[] = [];
  for (const entry of entries) {
    if (entry.name.startsWith(".")) continue;
    const match = FILE_PATTERN.exec(entry.name);
    if (!match || match[1] === undefined || match[2] === undefined) {
      throw new MigrationError(`Unexpected file in migrations directory: ${entry.name}`);
    }
    const sql = await readFile(path.join(directory, entry.name), "utf8");
    if (sql.trim() === "") throw new MigrationError(`Migration ${entry.name} is empty`);
    if (TRANSACTION_CONTROL.test(withoutComments(sql))) {
      throw new MigrationError(
        `Migration ${entry.name} contains a transaction-control statement; the runner owns the transaction`,
      );
    }
    files.push({
      version: Number(match[1]),
      name: match[2],
      fileName: entry.name,
      checksum: checksumOf(sql),
      sql,
    });
  }
  files.sort((a, b) => a.version - b.version);
  files.forEach((file, index) => {
    if (file.version !== index + 1) {
      throw new MigrationError(
        `Migration versions must be contiguous from 0001; found ${file.fileName} at position ${index + 1}`,
      );
    }
  });
  return files;
}

interface AppliedRow {
  version: number;
  name: string;
  checksum: string;
}

const BOOTSTRAP_SQL = `
CREATE SCHEMA IF NOT EXISTS ipostat_meta;
CREATE TABLE IF NOT EXISTS ipostat_meta.schema_migrations (
  version     integer     PRIMARY KEY CHECK (version > 0),
  name        text        NOT NULL CHECK (name ~ '^[a-z0-9]+(_[a-z0-9]+)*$'),
  checksum    char(64)    NOT NULL CHECK (checksum ~ '^[0-9a-f]{64}$'),
  applied_at  timestamptz NOT NULL DEFAULT clock_timestamp(),
  duration_ms integer     NOT NULL CHECK (duration_ms >= 0)
);`;

async function acquireLock(client: pg.ClientBase, timeoutMs: number): Promise<void> {
  const deadline = Date.now() + timeoutMs;
  for (;;) {
    const res = await client.query<{ locked: boolean }>("SELECT pg_try_advisory_lock($1) AS locked", [
      MIGRATION_LOCK_KEY,
    ]);
    if (res.rows[0]?.locked === true) return;
    if (Date.now() >= deadline) {
      throw new MigrationError(`Could not acquire the migration lock within ${timeoutMs} ms`);
    }
    await new Promise((resolve) => setTimeout(resolve, 100));
  }
}

function verifyApplied(applied: AppliedRow[], files: MigrationFile[]): void {
  const byVersion = new Map(files.map((f) => [f.version, f]));
  applied.forEach((row, index) => {
    if (row.version !== index + 1) {
      throw new MigrationError(`Applied migrations are not contiguous at version ${row.version}`);
    }
    const file = byVersion.get(row.version);
    if (!file) {
      throw new MigrationError(`Applied migration ${row.version} (${row.name}) has no file on disk`);
    }
    if (file.name !== row.name) {
      throw new MigrationError(`Applied migration ${row.version} was renamed from ${row.name} to ${file.name}`);
    }
    if (file.checksum !== row.checksum) {
      throw new MigrationError(`Checksum mismatch for applied migration ${file.fileName}; applied files must not change`);
    }
  });
}

export async function migrate(
  pool: pg.Pool,
  directory: string,
  options: MigrateOptions = {},
): Promise<MigrationResult> {
  const lockTimeoutMs = options.lockTimeoutMs ?? 30_000;
  const statementTimeoutMs = options.statementTimeoutMs ?? 60_000;
  // Validate files before touching the database.
  const files = await loadMigrations(directory);

  const client = await pool.connect();
  let locked = false;
  let clientBroken = false;
  try {
    await acquireLock(client, lockTimeoutMs);
    locked = true;
    await client.query(BOOTSTRAP_SQL);

    const appliedRows = await client.query<AppliedRow>(
      "SELECT version, name, checksum FROM ipostat_meta.schema_migrations ORDER BY version",
      [],
    );
    verifyApplied(appliedRows.rows, files);

    const pending = files.slice(appliedRows.rows.length);
    const result: MigrationResult = { applied: [], alreadyApplied: appliedRows.rows.length };

    for (const migration of pending) {
      const started = Date.now();
      await client.query("BEGIN");
      try {
        // set_config(..., true) is transaction-local, like SET LOCAL, but
        // accepts a bound parameter.
        await client.query("SELECT set_config('statement_timeout', $1, true)", [String(statementTimeoutMs)]);
        await client.query("SELECT set_config('lock_timeout', $1, true)", ["10000"]);
        // Simple-query protocol (no parameters) so a file may hold several statements.
        await client.query(migration.sql);
        if (options.beforeCommit) await options.beforeCommit(migration);
        await client.query(
          "INSERT INTO ipostat_meta.schema_migrations (version, name, checksum, duration_ms) VALUES ($1, $2, $3, $4)",
          [migration.version, migration.name, migration.checksum, Date.now() - started],
        );
        await client.query("COMMIT");
      } catch (err) {
        try {
          await client.query("ROLLBACK");
        } catch {
          clientBroken = true;
        }
        const code = (err as { code?: unknown }).code;
        throw new MigrationError(
          `Migration ${migration.fileName} failed and was rolled back${typeof code === "string" ? ` (SQLSTATE ${code})` : ""}`,
          { cause: err },
        );
      }
      result.applied.push({ version: migration.version, name: migration.name });
    }
    return result;
  } catch (err) {
    if ((err as { code?: unknown }).code !== undefined && !(err instanceof MigrationError)) clientBroken = true;
    throw err;
  } finally {
    if (locked && !clientBroken) {
      try {
        await client.query("SELECT pg_advisory_unlock($1)", [MIGRATION_LOCK_KEY]);
      } catch {
        clientBroken = true;
      }
    }
    // A broken session is destroyed rather than returned to the pool; ending
    // it also releases any session-level advisory lock it still holds.
    client.release(clientBroken ? true : undefined);
  }
}

/** Path of the repository's migration directory, resolved from this file. */
export function defaultMigrationsDirectory(): string {
  return path.resolve(import.meta.dirname, "../../../../database/migrations");
}
