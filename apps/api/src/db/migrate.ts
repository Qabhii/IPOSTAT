/**
 * Forward-only SQL migration runner (Approval A06; library evaluation recorded
 * under A06 in docs/DECISIONS.md; remediation of Codex 2A.1 F02 and F05).
 *
 * Guarantees, by design (real-PostgreSQL evidence: test/integration, run
 * against the owner-authorized local PostgreSQL 17.11):
 * - Files: database/migrations/NNNN_lower_snake_name.sql, versions contiguous
 *   from 0001, no duplicates. Anything else in the directory is an error.
 * - Checksum: SHA-256 of the file with CRLF normalised to LF. An applied
 *   migration whose file changed, was renamed or was deleted stops the run
 *   before anything is applied.
 * - Restrictive migration format (F02, A06 targeted remediation): a file may
 *   contain only printable ASCII, tab, LF and CR, with CR only as part of
 *   CRLF (R1: a lone CR ends a -- comment in PostgreSQL); NO backslash; and
 *   no escape-string (E'...') or Unicode-escape (U&'...', U&"...") forms.
 *   Backslashes are the only place where PostgreSQL's string semantics
 *   differ between standard strings, E-strings and E-string continuations,
 *   so with them excluded the lexer and the server read quotes identically.
 *   Anything outside the format is rejected before the database is touched.
 * - Transaction control (F02): every file is tokenized by a SQL-aware lexer
 *   (sql-lexer.ts); any TOP-LEVEL BEGIN, COMMIT, ROLLBACK, ABORT, END,
 *   START TRANSACTION, SAVEPOINT, RELEASE, PREPARE TRANSACTION or CALL is
 *   rejected wherever it appears.
 * - Server-enforced statement boundaries (F02): each statement is sent as its
 *   OWN extended-protocol message. PostgreSQL refuses an extended-protocol
 *   message containing more than one statement (SQLSTATE 42601), so if the
 *   lexer ever split a file differently from the server, the result is an
 *   error inside the open transaction and a rollback, never a hidden
 *   transaction-control statement. The lexer decides only what is sent; the
 *   server decides what each message means.
 * - Last-resort detection: the runner reads the transaction id after EVERY
 *   statement; a change stops the run immediately without recording the
 *   migration.
 * - Concurrency: a session-level pg_advisory_lock serialises runners. A runner
 *   that cannot get the lock before its deadline fails without applying
 *   anything. The lock is released on completion and, if the session dies, by
 *   PostgreSQL.
 * - Atomicity: each migration and its bookkeeping row commit in ONE
 *   transaction. A failure rolls back that migration and stops the run;
 *   earlier migrations stay applied; a corrected file can be re-run.
 * - String semantics (F02, correction pass): the lexer is only correct with
 *   standard_conforming_strings=on. Every session sets it as a startup
 *   parameter (which outranks ALTER DATABASE / ALTER ROLE defaults); the runner
 *   verifies it is on after connecting and again after every migration's SQL;
 *   and any file that mentions standard_conforming_strings is rejected before
 *   the database is touched, so a file cannot switch it off mid-way.
 * - Timeouts (F05): one budget, validated for consistency, applied to a
 *   dedicated session (not the API pool), with two distinct server-side
 *   limits. statement_timeout bounds EACH statement (PostgreSQL 13+ applies it
 *   per statement even inside one multi-statement message); transaction_timeout
 *   (PostgreSQL 17) bounds the WHOLE migration transaction, and exceeding it
 *   terminates the session. The client-side query timeout sits above both, so
 *   the server always acts first; if the client-side timeout fires anyway
 *   (server unresponsive), the session is closed, which makes PostgreSQL roll
 *   back and release the lock. PostgreSQL 17 is required (SD-05 under A06).
 * - Trust boundary (R2): these guarantees cover mistakes, not a hostile file.
 *   Migration SQL runs with the session's privileges, so it can reset the
 *   timeouts (SET LOCAL statement_timeout/transaction_timeout = 0, leaving
 *   only the per-statement client timeout) or drop the lock
 *   (pg_advisory_unlock_all()), and as superuser do anything the server
 *   allows. Migration files are trusted, reviewed source; see the pending R2
 *   item under A06 in docs/DECISIONS.md.
 * - No down migrations: a correction is a new forward migration.
 */
import { createHash } from "node:crypto";
import { readdir, readFile } from "node:fs/promises";
import path from "node:path";
import pg from "pg";
import { pgClientConfig, type PgConnection } from "./connection.ts";
import { SqlLexError, topLevelStatements, transactionControlKeyword, type TopLevelStatement } from "./sql-lexer.ts";

/** Arbitrary fixed key for pg_advisory_lock; namespaced to this project. */
export const MIGRATION_LOCK_KEY = 4_247_190_001;

const FILE_PATTERN = /^(\d{4})_([a-z0-9]+(?:_[a-z0-9]+)*)\.sql$/;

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

/**
 * Time budget for one migration run (F05). Relationships enforced by
 * validateBudget():
 *   lockTimeoutMs < statementTimeoutMs <= migrationTimeoutMs
 *     a DDL lock wait fails as a lock timeout; no single statement may be
 *     allowed longer than the whole file;
 *   client query timeout = migrationTimeoutMs + clientMarginMs, margin >= 1 s
 *     applies to each message, and since F02 each statement is its own
 *     message; it sits above every server-side bound so the server acts
 *     first (it does not by itself bound the whole file; R2);
 *   idle-in-transaction timeout = client query timeout
 *     an abandoned transaction is ended by the server.
 */
export interface MigrationBudget {
  connectTimeoutMs: number;
  /** How long to keep retrying pg_try_advisory_lock. */
  advisoryLockWaitMs: number;
  /** Server-side statement_timeout: applies to EACH statement separately. */
  statementTimeoutMs: number;
  /** Server-side transaction_timeout: applies to each WHOLE migration transaction. */
  migrationTimeoutMs: number;
  /** Server-side lock_timeout for row/table locks taken by migration SQL. */
  lockTimeoutMs: number;
  /** Client-side margin above migrationTimeoutMs before the driver gives up. */
  clientMarginMs: number;
}

export const DEFAULT_MIGRATION_BUDGET: Readonly<MigrationBudget> = {
  connectTimeoutMs: 5_000,
  advisoryLockWaitMs: 30_000,
  statementTimeoutMs: 60_000,
  migrationTimeoutMs: 120_000,
  lockTimeoutMs: 10_000,
  clientMarginMs: 5_000,
};

/** Session timeouts derived from a validated budget. */
export function sessionTimeoutsFor(b: MigrationBudget) {
  const queryTimeoutMs = b.migrationTimeoutMs + b.clientMarginMs;
  return {
    connectTimeoutMs: b.connectTimeoutMs,
    statementTimeoutMs: b.statementTimeoutMs,
    transactionTimeoutMs: b.migrationTimeoutMs,
    lockTimeoutMs: b.lockTimeoutMs,
    idleInTransactionTimeoutMs: queryTimeoutMs,
    queryTimeoutMs,
  };
}

export interface MigrateOptions {
  budget?: Partial<MigrationBudget>;
  applicationName?: string;
  /** Test hook: called after a migration's SQL ran, before it commits. */
  beforeCommit?: (migration: MigrationFile) => Promise<void>;
}

export class MigrationError extends Error {
  constructor(message: string, options?: { cause?: unknown }) {
    super(message, options);
    this.name = "MigrationError";
  }
}

/** Throws MigrationError when the budget is incoherent. Returns the resolved budget. */
export function validateBudget(partial: Partial<MigrationBudget> = {}): MigrationBudget {
  const b: MigrationBudget = { ...DEFAULT_MIGRATION_BUDGET, ...partial };
  const problems: string[] = [];
  const bounds: Record<keyof MigrationBudget, [number, number]> = {
    connectTimeoutMs: [100, 60_000],
    advisoryLockWaitMs: [0, 600_000],
    statementTimeoutMs: [100, 3_600_000],
    migrationTimeoutMs: [100, 3_600_000],
    lockTimeoutMs: [50, 600_000],
    clientMarginMs: [1_000, 60_000],
  };
  for (const [key, [min, max]] of Object.entries(bounds) as Array<[keyof MigrationBudget, [number, number]]>) {
    const value = b[key];
    if (!Number.isInteger(value) || value < min || value > max) {
      problems.push(`${key} must be an integer between ${min} and ${max}`);
    }
  }
  if (b.lockTimeoutMs >= b.statementTimeoutMs) problems.push("lockTimeoutMs must be less than statementTimeoutMs");
  if (b.statementTimeoutMs > b.migrationTimeoutMs) {
    problems.push("statementTimeoutMs must not exceed migrationTimeoutMs");
  }
  if (problems.length > 0) throw new MigrationError(`Invalid migration budget: ${problems.join("; ")}`);
  return b;
}

export function checksumOf(sql: string): string {
  return createHash("sha256").update(sql.replace(/\r\n/g, "\n"), "utf8").digest("hex");
}

/**
 * Rejects any file that mentions standard_conforming_strings, in any form or
 * position (SET, SET LOCAL, RESET, set_config(...), ALTER ... SET, even a
 * comment). The lexer's view of string literals depends on that setting being
 * on, so no migration may touch it (F02, correction pass). Deliberately
 * coarse: a false positive fails closed.
 */
export function assertNoStringSemanticsChange(fileName: string, sql: string): void {
  if (/standard_conforming_strings/i.test(sql)) {
    throw new MigrationError(
      `Migration ${fileName} mentions standard_conforming_strings; migrations may not change string semantics`,
    );
  }
}

/** All static checks applied to a migration file before any database work. */
export function validateMigrationSql(fileName: string, sql: string): void {
  assertNoStringSemanticsChange(fileName, sql);
  assertRestrictedFormat(fileName, sql);
  assertNoTransactionControl(fileName, sql);
}

/** Allowed characters: printable ASCII (0x20-0x7E), tab, LF and CR. */
const ALLOWED_CHARACTERS = /^[\t\n\r\x20-\x7E]*$/;

/**
 * The restrictive, auditable migration format (F02, R1). Rejected before any
 * database work:
 *   - any character outside printable ASCII, tab, LF and CR (reported by
 *     line, never echoed);
 *   - any CR not immediately followed by LF (R1: a lone CR ends a -- comment
 *     in PostgreSQL but is invisible as a line break to most tools);
 *   - any backslash, anywhere (literal, identifier, comment or code);
 *   - escape-string literals (E'...') and Unicode-escape forms (U&'...',
 *     U&"...").
 */
export function assertRestrictedFormat(fileName: string, sql: string): void {
  if (!ALLOWED_CHARACTERS.test(sql)) {
    const line = sql.split("\n").findIndex((l) => !ALLOWED_CHARACTERS.test(l)) + 1;
    throw new MigrationError(
      `Migration ${fileName} contains a character outside printable ASCII, tab and newline (line ${line})`,
    );
  }
  // R1: PostgreSQL treats a lone CR as a line end (it ends a -- comment);
  // editors, diff tools and reviewers often do not. CR is allowed only as part
  // of CRLF, so every reader sees the same lines.
  const loneCr = /\r(?!\n)/.exec(sql);
  if (loneCr) {
    const line = sql.slice(0, loneCr.index).split("\n").length;
    throw new MigrationError(
      `Migration ${fileName} contains a carriage return not followed by a line feed (line ${line}); use LF or CRLF line endings`,
    );
  }
  const backslashAt = sql.indexOf("\\");
  if (backslashAt !== -1) {
    const line = sql.slice(0, backslashAt).split("\n").length;
    throw new MigrationError(`Migration ${fileName} contains a backslash (line ${line}); backslashes are not allowed`);
  }
  let statements: TopLevelStatement[];
  try {
    statements = topLevelStatements(sql);
  } catch (err) {
    if (err instanceof SqlLexError) {
      throw new MigrationError(`Migration ${fileName} could not be tokenized: ${err.message}`);
    }
    throw err;
  }
  for (const statement of statements) {
    if (statement.forms.includes("escape-string")) {
      throw new MigrationError(
        `Migration ${fileName} uses an escape-string literal (E'...') on line ${statement.line}; not allowed`,
      );
    }
    if (statement.forms.includes("unicode-escape")) {
      throw new MigrationError(
        `Migration ${fileName} uses a Unicode-escape form (U&) on line ${statement.line}; not allowed`,
      );
    }
  }
}

/** Rejects files whose top-level statements would end or split the runner's transaction. */
export function assertNoTransactionControl(fileName: string, sql: string): void {
  let statements;
  try {
    statements = topLevelStatements(sql);
  } catch (err) {
    if (err instanceof SqlLexError) {
      throw new MigrationError(`Migration ${fileName} could not be tokenized: ${err.message}`);
    }
    throw err;
  }
  if (statements.length === 0) throw new MigrationError(`Migration ${fileName} contains no statements`);
  for (const statement of statements) {
    const keyword = transactionControlKeyword(statement.keywords);
    if (keyword !== undefined) {
      throw new MigrationError(
        `Migration ${fileName} contains a transaction-control statement (${keyword}) on line ${statement.line}; the runner owns the transaction`,
      );
    }
  }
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
    validateMigrationSql(entry.name, sql);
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

async function acquireLock(client: pg.Client, waitMs: number): Promise<void> {
  const deadline = Date.now() + waitMs;
  for (;;) {
    const res = await client.query<{ locked: boolean }>("SELECT pg_try_advisory_lock($1) AS locked", [
      MIGRATION_LOCK_KEY,
    ]);
    if (res.rows[0]?.locked === true) return;
    if (Date.now() >= deadline) {
      throw new MigrationError(`Could not acquire the migration lock within ${waitMs} ms`);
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

const SQLSTATE = /^[0-9A-Z]{5}$/;

function sqlstateOf(err: unknown): string | undefined {
  const code = (err as { code?: unknown }).code;
  return typeof code === "string" && SQLSTATE.test(code) ? code : undefined;
}

async function currentXid(client: pg.Client): Promise<string> {
  const res = await client.query<{ xid: string }>("SELECT pg_current_xact_id()::text AS xid", []);
  const xid = res.rows[0]?.xid;
  if (xid === undefined) throw new MigrationError("Could not read the current transaction id");
  return xid;
}

/** Closes the session within a bound; closing makes the server roll back and drop the lock. */
async function closeSession(client: pg.Client, timeoutMs: number): Promise<void> {
  await Promise.race([
    client.end().catch(() => undefined),
    new Promise((resolve) => setTimeout(resolve, timeoutMs).unref()),
  ]);
}

/** Applies pending migrations from `directory`. The production entry point. */
export async function migrate(
  connection: PgConnection,
  directory: string,
  options: MigrateOptions = {},
): Promise<MigrationResult> {
  const budget = validateBudget(options.budget);
  // Validate every file statically before touching the database.
  const files = await loadMigrations(directory);
  return applyMigrationFiles(connection, files, { ...options, budget });
}

export interface ApplyOptions extends MigrateOptions {
  /**
   * TEST SEAM ONLY. `false` skips the static checks (lexer and
   * standard_conforming_strings scan) so adversarial integration tests can
   * prove the server-side guards hold even if static validation were
   * bypassed. migrate() and the CLI never set it.
   */
  staticValidation?: boolean;
}

interface SessionState {
  version: number;
  scs: string;
}

async function sessionState(client: pg.Client): Promise<SessionState> {
  const res = await client.query<{ version: number; scs: string }>(
    "SELECT current_setting('server_version_num')::int AS version, current_setting('standard_conforming_strings') AS scs",
    [],
  );
  const row = res.rows[0];
  if (!row) throw new MigrationError("Could not read the migration session state");
  return row;
}

/**
 * Applies `files` (already loaded; normally from loadMigrations) in one
 * dedicated session. Server-side guards, independent of static validation:
 *   - PostgreSQL 17 and standard_conforming_strings=on, checked after connect;
 *   - per migration: the transaction id and standard_conforming_strings are
 *     re-checked after the file's SQL; a change stops the run and the
 *     migration is not recorded.
 */
export async function applyMigrationFiles(
  connection: PgConnection,
  files: readonly MigrationFile[],
  options: ApplyOptions = {},
): Promise<MigrationResult> {
  const budget = validateBudget(options.budget);
  files.forEach((file, index) => {
    if (file.version !== index + 1) throw new MigrationError("Migration versions must be contiguous from 0001");
    if (file.checksum !== checksumOf(file.sql)) {
      throw new MigrationError(`Checksum of ${file.fileName} does not match its SQL`);
    }
    if (options.staticValidation !== false) validateMigrationSql(file.fileName, file.sql);
  });

  const client = new pg.Client(
    pgClientConfig(connection, sessionTimeoutsFor(budget), options.applicationName ?? "ipostat-migrate"),
  );
  // A dead connection emits 'error'; it is surfaced through the failing query.
  client.on("error", () => undefined);
  try {
    await client.connect();
  } catch (err) {
    await closeSession(client, budget.connectTimeoutMs);
    const code = sqlstateOf(err);
    throw new MigrationError(`Could not open the migration session${code ? ` (SQLSTATE ${code})` : ""}`, {
      cause: err,
    });
  }

  // Session is closed (never reused) in all cases. If anything went wrong
  // mid-transaction, closing it is what guarantees rollback and lock release.
  try {
    const state = await sessionState(client);
    if (state.version < 170_000) {
      throw new MigrationError(`PostgreSQL 17 is required; server_version_num is ${state.version}`);
    }
    if (state.scs !== "on") {
      throw new MigrationError("standard_conforming_strings is not on in the migration session; refusing to run");
    }

    await acquireLock(client, budget.advisoryLockWaitMs);
    await client.query(BOOTSTRAP_SQL);

    const appliedRows = await client.query<AppliedRow>(
      "SELECT version, name, checksum FROM ipostat_meta.schema_migrations ORDER BY version",
      [],
    );
    verifyApplied(appliedRows.rows, [...files]);

    const pending = files.slice(appliedRows.rows.length);
    const result: MigrationResult = { applied: [], alreadyApplied: appliedRows.rows.length };

    for (const migration of pending) {
      const started = Date.now();
      await client.query("BEGIN");
      try {
        const xidBefore = await currentXid(client);
        for (const statement of statementsForExecution(migration)) {
          // One statement per extended-protocol message: the server refuses a
          // message holding more than one statement (42601).
          await client.query(extendedQuery(statement.text));
          if ((await currentXid(client)) !== xidBefore) {
            throw new MigrationError(
              `Migration ${migration.fileName} ended the runner's transaction at line ${statement.line}; it was NOT recorded and the database needs manual review`,
            );
          }
        }
        if ((await sessionState(client)).scs !== "on") {
          throw new MigrationError(
            `Migration ${migration.fileName} changed standard_conforming_strings; it was rolled back and NOT recorded`,
          );
        }
        if (options.beforeCommit) await options.beforeCommit(migration);
        await client.query(
          "INSERT INTO ipostat_meta.schema_migrations (version, name, checksum, duration_ms) VALUES ($1, $2, $3, $4)",
          [migration.version, migration.name, migration.checksum, Date.now() - started],
        );
        await client.query("COMMIT");
      } catch (err) {
        await client.query("ROLLBACK").catch(() => undefined);
        if (err instanceof MigrationError) throw err;
        const code = sqlstateOf(err);
        throw new MigrationError(
          `Migration ${migration.fileName} failed and was rolled back${code ? ` (SQLSTATE ${code})` : ""}`,
          { cause: err },
        );
      }
      result.applied.push({ version: migration.version, name: migration.name });
    }
    await client.query("SELECT pg_advisory_unlock($1)", [MIGRATION_LOCK_KEY]);
    return result;
  } finally {
    await closeSession(client, budget.connectTimeoutMs);
  }
}

/**
 * The statements of a migration in execution order. Tokenizing is repeated
 * here (not trusted from loadMigrations) so the test seam's files are split
 * the same way. A file that cannot be tokenized is never executed.
 */
function statementsForExecution(migration: MigrationFile): TopLevelStatement[] {
  try {
    return topLevelStatements(migration.sql);
  } catch (err) {
    if (err instanceof SqlLexError) {
      throw new MigrationError(`Migration ${migration.fileName} could not be tokenized: ${err.message}`);
    }
    throw err;
  }
}

/**
 * An extended-protocol query with no parameters. `queryMode` is supported by
 * pg 8.23.1 (lib/query.js) but absent from @types/pg 8.23.1, hence the local
 * type.
 */
function extendedQuery(text: string): pg.QueryConfig {
  const config: pg.QueryConfig & { queryMode: "extended" } = { text, queryMode: "extended" };
  return config;
}

/** Path of the repository's migration directory, resolved from this file. */
export function defaultMigrationsDirectory(): string {
  return path.resolve(import.meta.dirname, "../../../../database/migrations");
}
