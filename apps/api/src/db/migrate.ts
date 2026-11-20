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
 *   item under A06 in docs/DECISIONS.md. Since the stabilization pass, a
 *   migration that leaves the execution limits changed, or that loses the
 *   advisory lock, is detected BEFORE it is recorded and rolled back (F-C);
 *   this does not stop it from running unbounded while it executes.
 * - Canonical text (F-B): the SQL that is hashed is the SQL that is executed.
 *   Files are normalised CRLF -> LF once, at load time (a lone CR is rejected
 *   by the restrictive format); the checksum is SHA-256 of that text, which is
 *   the same contract as before, so applied migrations still verify. A file
 *   saved with LF or CRLF therefore has one checksum AND one meaning (a CRLF
 *   inside a multi-line string literal used to be stored as CR+LF while the
 *   checksum ignored it).
 * - Session isolation (F-C; acceptance-review Finding 2): all migrations
 *   share one session, so before each migration the runner restores it to a
 *   clean state: CLOSE ALL, SET SESSION AUTHORIZATION DEFAULT, RESET ALL,
 *   DEALLOCATE ALL, UNLISTEN *, DISCARD PLANS, DISCARD TEMP, DISCARD
 *   SEQUENCES (DISCARD ALL without pg_advisory_unlock_all), then releases
 *   every advisory lock except the migration lock one level at a time (both
 *   modes, both key forms). It then verifies there are no cursors, prepared
 *   statements, LISTEN channels, temporary relations or other advisory locks,
 *   that the session user is unchanged, and that a settings snapshot equals
 *   the baseline taken right after connecting; otherwise it refuses to run.
 *   Before a migration is recorded it re-verifies statement_timeout,
 *   transaction_timeout, lock_timeout, idle_in_transaction_session_timeout,
 *   client_connection_check_interval and standard_conforming_strings, and that
 *   this session still holds the migration advisory lock (pg_locks). A
 *   migration may therefore not change those limits, even for itself. Not
 *   covered: effects that are not session state (rows, objects, sequence
 *   values, NOTIFY already delivered) and anything a superuser can do outside
 *   the session (R2).
 * - Failure outcomes (F-A; acceptance-review Finding 1): a failure is reported
 *   as rolled_back, committed, termination_pending or unknown, and a confirmed
 *   outcome needs database evidence. rolled_back: the server confirmed
 *   ROLLBACK and the migration is not in history (read on the same session);
 *   or, from a separate control connection, the recorded backend is gone, the
 *   migration is not in history, and no migration-lock row is held by that
 *   backend. The backend is identified by pid AND start time, the start time
 *   compared as exact numeric epoch seconds, so TimeZone or DateStyle defaults
 *   cannot hide a live backend. A missing or ambiguous identity is unknown.
 *   termination_pending: the backend is still alive at the recovery deadline,
 *   so the lock may still be held. After a client-side timeout the runner does
 *   not queue a ROLLBACK behind the stuck statement; it closes the socket,
 *   terminates the identified backend, and the session also starts with
 *   client_connection_check_interval so an orphaned backend stops by itself.
 * - Directory (F-E): every entry must be a regular file named NNNN_name.sql;
 *   symlinks, subdirectories and dotfiles (including .DS_Store) are errors.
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
  /** Server-side client_connection_check_interval (0 disables); lets an orphaned backend stop. */
  connectionCheckIntervalMs: number;
  /** How long to wait, after a failure, for the backend to be confirmed gone. */
  recoveryWaitMs: number;
}

export const DEFAULT_MIGRATION_BUDGET: Readonly<MigrationBudget> = {
  connectTimeoutMs: 5_000,
  advisoryLockWaitMs: 30_000,
  statementTimeoutMs: 60_000,
  migrationTimeoutMs: 120_000,
  lockTimeoutMs: 10_000,
  clientMarginMs: 5_000,
  connectionCheckIntervalMs: 1_000,
  recoveryWaitMs: 5_000,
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
    clientConnectionCheckIntervalMs: b.connectionCheckIntervalMs,
    queryTimeoutMs,
  };
}

export interface MigrateOptions {
  budget?: Partial<MigrationBudget>;
  applicationName?: string;
  /** Test hook: called after a migration's SQL ran, before it commits. */
  beforeCommit?: (migration: MigrationFile) => Promise<void>;
}

/**
 * What is known about the database after a failed migration (F-A).
 *   rolled_back          established: ROLLBACK confirmed, or backend gone and migration not in history
 *   committed            the failure was client-side but the migration is in history
 *   termination_pending  the backend has not ended yet; the rollback and lock release are still pending
 *   unknown              could not be established
 * Absent on errors raised before any migration transaction was open.
 */
export type MigrationOutcome = "rolled_back" | "committed" | "termination_pending" | "unknown";

export class MigrationError extends Error {
  readonly outcome: MigrationOutcome | undefined;

  constructor(message: string, options?: { cause?: unknown; outcome?: MigrationOutcome }) {
    super(message, options?.cause === undefined ? undefined : { cause: options.cause });
    this.name = "MigrationError";
    this.outcome = options?.outcome;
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
    connectionCheckIntervalMs: [0, 60_000],
    recoveryWaitMs: [100, 60_000],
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

/**
 * The canonical text of a migration: CRLF normalised to LF. This is the text
 * that is hashed AND executed (F-B). A lone CR is rejected earlier by
 * assertRestrictedFormat, so after this step the text contains no CR.
 */
export function canonicalSql(raw: string): string {
  return raw.replace(/\r\n/g, "\n");
}

/** SHA-256 of the canonical text. Idempotent on canonical input, so the contract is unchanged since 0001. */
export function checksumOf(sql: string): string {
  return createHash("sha256").update(canonicalSql(sql), "utf8").digest("hex");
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
  const entries = await readdir(directory, { withFileTypes: true });
  const files: MigrationFile[] = [];
  for (const entry of entries) {
    // F-E: nothing is skipped silently. Symlinks and directories are not
    // regular files; dotfiles (e.g. .DS_Store) do not match the name pattern.
    if (!entry.isFile()) {
      throw new MigrationError(
        `Unexpected non-file entry in migrations directory: ${entry.name} (symlinks and directories are not allowed)`,
      );
    }
    const match = FILE_PATTERN.exec(entry.name);
    if (!match || match[1] === undefined || match[2] === undefined) {
      throw new MigrationError(`Unexpected file in migrations directory: ${entry.name}`);
    }
    const raw = await readFile(path.join(directory, entry.name), "utf8");
    if (raw.trim() === "") throw new MigrationError(`Migration ${entry.name} is empty`);
    // Validate the raw bytes (a lone CR must be seen), then keep only the
    // canonical text: it is what gets hashed and what gets executed (F-B).
    validateMigrationSql(entry.name, raw);
    const sql = canonicalSql(raw);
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
   * standard_conforming_strings scan, canonical-text check) so adversarial
   * integration tests can prove the server-side guards hold even if static
   * validation were bypassed. migrate() and the CLI never set it.
   */
  staticValidation?: boolean;
  /**
   * TEST SEAM ONLY. Skips pg_terminate_backend during failure recovery so a
   * test can observe the termination_pending outcome. migrate() and the CLI
   * never set it.
   */
  skipTerminationForTest?: boolean;
  /**
   * TEST SEAM ONLY. Points the failure-recovery control connection at another
   * server (an unreachable one, in tests) to exercise the `unknown` outcome.
   */
  controlConnectionForTest?: PgConnection;
}

interface SessionState {
  version: number;
  scs: string;
  pid: number;
  /**
   * The backend's start time as exact epoch seconds (numeric text, e.g.
   * "1763620000.123456"), or null if it was not visible. Together with the pid
   * this identifies the backend. It is compared on the server as numeric, so
   * neither TimeZone nor DateStyle of either session can change it
   * (acceptance-review Finding 1: backend_start::text did).
   */
  backendStartEpoch: string | null;
}

async function sessionState(client: pg.Client): Promise<SessionState> {
  const res = await client.query<{ version: number; scs: string; pid: number; backend_start_epoch: string | null }>(
    "SELECT current_setting('server_version_num')::int AS version, current_setting('standard_conforming_strings') AS scs, pg_backend_pid() AS pid, (SELECT extract(epoch FROM backend_start)::text FROM pg_stat_activity WHERE pid = pg_backend_pid()) AS backend_start_epoch",
    [],
  );
  const row = res.rows[0];
  if (!row) throw new MigrationError("Could not read the migration session state");
  return { version: row.version, scs: row.scs, pid: row.pid, backendStartEpoch: row.backend_start_epoch };
}

/** Execution limits a migration may not change (F-C). pg_settings reports timeouts in ms. */
const LIMIT_SETTINGS = [
  "statement_timeout",
  "transaction_timeout",
  "lock_timeout",
  "idle_in_transaction_session_timeout",
  "client_connection_check_interval",
] as const;

/** Settings compared against the post-connect baseline after RESET ALL (F-C). */
const SNAPSHOT_SETTINGS = [
  ...LIMIT_SETTINGS,
  "standard_conforming_strings",
  "search_path",
  "default_transaction_read_only",
  "default_transaction_isolation",
  "session_replication_role",
  "check_function_bodies",
  "row_security",
] as const;

function expectedLimits(b: MigrationBudget): Record<(typeof LIMIT_SETTINGS)[number], string> {
  const t = sessionTimeoutsFor(b);
  return {
    statement_timeout: String(t.statementTimeoutMs),
    transaction_timeout: String(t.transactionTimeoutMs),
    lock_timeout: String(t.lockTimeoutMs),
    idle_in_transaction_session_timeout: String(t.idleInTransactionTimeoutMs),
    client_connection_check_interval: String(t.clientConnectionCheckIntervalMs),
  };
}

async function settingsOf(client: pg.Client, names: readonly string[]): Promise<Record<string, string>> {
  const res = await client.query<{ name: string; setting: string }>(
    "SELECT name, setting FROM pg_settings WHERE name = ANY($1::text[])",
    [[...names]],
  );
  return Object.fromEntries(res.rows.map((r) => [r.name, r.setting]));
}

/** Throws unless every guarded limit has its budgeted value; `subject` starts the message. */
async function assertExecutionLimits(client: pg.Client, budget: MigrationBudget, subject: string): Promise<void> {
  const actual = await settingsOf(client, LIMIT_SETTINGS);
  const expected = expectedLimits(budget);
  const changed = LIMIT_SETTINGS.filter((name) => actual[name] !== expected[name]);
  if (changed.length > 0) {
    throw new MigrationError(`${subject} execution limits differ from the migration budget (${changed.join(", ")})`);
  }
}

/** Throws unless this session holds the migration advisory lock (granted, in pg_locks). */
async function assertLockHeld(client: pg.Client, subject: string): Promise<void> {
  const res = await client.query<{ n: number }>(
    `SELECT count(*)::int AS n FROM pg_locks
      WHERE locktype = 'advisory' AND granted AND pid = pg_backend_pid() AND objsubid = 1
        AND database = (SELECT oid FROM pg_database WHERE datname = current_database())
        AND classid::bigint = ($1::bigint >> 32) AND objid::bigint = ($1::bigint & 4294967295)`,
    [MIGRATION_LOCK_KEY],
  );
  if ((res.rows[0]?.n ?? 0) < 1) {
    throw new MigrationError(`${subject} the migration advisory lock is no longer held by this session`);
  }
}

// ---- session isolation between migrations (F-C, Finding 2) ---------------

/**
 * The isolation contract: every migration starts in a session with no state
 * left by an earlier migration. This is DISCARD ALL minus
 * pg_advisory_unlock_all(), which would release the runner's migration lock;
 * other advisory locks are released one by one instead. Each statement runs
 * outside any transaction (DISCARD TEMP is not allowed inside one).
 */
const SESSION_RESET_STATEMENTS = [
  "CLOSE ALL",
  "SET SESSION AUTHORIZATION DEFAULT",
  "RESET ALL",
  "DEALLOCATE ALL",
  "UNLISTEN *",
  "DISCARD PLANS",
  "DISCARD TEMP",
  "DISCARD SEQUENCES",
] as const;

/**
 * Releases ONE level of every advisory lock this session holds in this
 * database, except the runner's migration lock (both modes, both key forms).
 * Returns how many lock rows were found. pg_locks shows one row per lock
 * regardless of how many times it was taken, so the caller repeats it.
 * Keys are rebuilt as PostgreSQL stores them: a bigint key is
 * (classid << 32) | objid with objsubid 1; an int pair is (classid, objid)
 * with objsubid 2.
 */
const RELEASE_EXTRA_ADVISORY_LOCKS_SQL =
  "SELECT count(*)::int AS n FROM (SELECT CASE " +
  "WHEN objsubid = 1 AND mode = 'ExclusiveLock' THEN pg_advisory_unlock((classid::bigint << 32) | objid::bigint) " +
  "WHEN objsubid = 1 AND mode = 'ShareLock' THEN pg_advisory_unlock_shared((classid::bigint << 32) | objid::bigint) " +
  "WHEN objsubid = 2 AND mode = 'ExclusiveLock' THEN pg_advisory_unlock(classid::int4, objid::int4) " +
  "WHEN objsubid = 2 AND mode = 'ShareLock' THEN pg_advisory_unlock_shared(classid::int4, objid::int4) " +
  "END AS released FROM pg_locks " +
  "WHERE locktype = 'advisory' AND granted AND pid = pg_backend_pid() " +
  "AND database = (SELECT oid FROM pg_database WHERE datname = current_database()) " +
  "AND NOT (objsubid = 1 AND ((classid::bigint << 32) | objid::bigint) = $1::bigint)) AS released_locks";

/** Bound on re-entrant lock levels released between two migrations. */
const MAX_ADVISORY_RELEASE_PASSES = 1_000;

/** Leftover non-setting state; all must be zero (and users unchanged) before a migration runs. */
const SESSION_LEFTOVERS_SQL =
  "SELECT (SELECT count(*) FROM pg_cursors WHERE name <> '')::int AS cursors, " +
  "(SELECT count(*) FROM pg_prepared_statements)::int AS prepared, " +
  "(SELECT count(*) FROM pg_listening_channels())::int AS listening, " +
  "(SELECT count(*) FROM pg_class WHERE relnamespace = pg_my_temp_schema())::int AS temp_relations, " +
  "(SELECT count(*) FROM pg_locks WHERE locktype = 'advisory' AND pid = pg_backend_pid() " +
  "AND NOT (objsubid = 1 AND ((classid::bigint << 32) | objid::bigint) = $1::bigint))::int AS other_advisory, " +
  "session_user::text AS session_user, current_user::text AS current_user";

interface SessionLeftovers {
  cursors: number;
  prepared: number;
  listening: number;
  temp_relations: number;
  other_advisory: number;
  session_user: string;
  current_user: string;
}

async function sessionLeftovers(client: pg.Client): Promise<SessionLeftovers> {
  const res = await client.query<SessionLeftovers>(SESSION_LEFTOVERS_SQL, [MIGRATION_LOCK_KEY]);
  const row = res.rows[0];
  if (!row) throw new MigrationError("Could not read the migration session's leftover state");
  return row;
}

/**
 * Resets the session to the isolation contract and verifies it. `baselineUser`
 * is session_user right after connecting. Throws (before the migration runs)
 * if anything is left.
 */
async function resetSessionForNextMigration(client: pg.Client, baselineUser: string, subject: string): Promise<void> {
  for (const statement of SESSION_RESET_STATEMENTS) await client.query(statement);
  for (let pass = 0; ; pass += 1) {
    const res = await client.query<{ n: number }>(RELEASE_EXTRA_ADVISORY_LOCKS_SQL, [MIGRATION_LOCK_KEY]);
    if ((res.rows[0]?.n ?? 0) === 0) break;
    if (pass >= MAX_ADVISORY_RELEASE_PASSES) {
      throw new MigrationError(`${subject} advisory locks taken by an earlier migration could not be released; refusing to run`);
    }
  }
  const left = await sessionLeftovers(client);
  const problems: string[] = [];
  if (left.cursors > 0) problems.push(`cursors=${left.cursors}`);
  if (left.prepared > 0) problems.push(`prepared statements=${left.prepared}`);
  if (left.listening > 0) problems.push(`LISTEN channels=${left.listening}`);
  if (left.temp_relations > 0) problems.push(`temporary relations=${left.temp_relations}`);
  if (left.other_advisory > 0) problems.push(`other advisory locks=${left.other_advisory}`);
  if (left.session_user !== baselineUser || left.current_user !== baselineUser) problems.push("session user changed");
  if (problems.length > 0) {
    throw new MigrationError(`${subject} session state left by an earlier migration could not be cleared (${problems.join(", ")}); refusing to run`);
  }
}

// ---- failure settlement (F-A) ---------------------------------------------

interface Settlement {
  outcome: MigrationOutcome;
  /** How "rolled_back" was established. */
  via?: "rollback-command" | "backend-gone";
  detail: string;
}

/** Errors that mean the client side gave up or the connection is gone, so a queued ROLLBACK cannot run promptly. */
const CLIENT_SIDE_FAILURE = /timeout|terminat|connection|ECONN|EPIPE|closed|not queryable/i;

const sleep = (ms: number) => new Promise<void>((resolve) => setTimeout(resolve, ms));

/** Whether `version` is in history, read on `client` within `waitMs`; undefined if it could not be read. */
async function recordedOnSession(client: pg.Client, version: number, waitMs: number): Promise<boolean | undefined> {
  const attempt = client
    .query<{ n: number }>("SELECT count(*)::int AS n FROM ipostat_meta.schema_migrations WHERE version = $1", [version])
    .then(
      (res) => (res.rows[0]?.n ?? 0) > 0,
      () => undefined,
    );
  const bound = new Promise<undefined>((resolve) => setTimeout(() => resolve(undefined), waitMs).unref());
  return Promise.race([attempt, bound]);
}

/** True only if the server answered ROLLBACK within `waitMs`. */
async function rollbackConfirmed(client: pg.Client, waitMs: number): Promise<boolean> {
  const attempt = client.query("ROLLBACK").then(
    () => true,
    () => false,
  );
  const bound = new Promise<boolean>((resolve) => setTimeout(() => resolve(false), waitMs).unref());
  return Promise.race([attempt, bound]);
}

/** What the control connection can say about the failed session's backend. */
export type BackendPresence = "alive" | "gone" | "ambiguous";

/**
 * Classifies the failed session's backend from pg_stat_activity rows for its
 * pid (Finding 1). `sameStart` counts rows whose start time equals the
 * recorded one (compared as numeric epoch on the server); `nullStart` counts
 * rows whose start time is not visible. Anything that cannot be decided is
 * "ambiguous", which the caller reports as an UNKNOWN outcome.
 */
export function classifyBackend(
  identityKnown: boolean,
  counts: { byPid: number; sameStart: number; nullStart: number },
): BackendPresence {
  if (!identityKnown) return "ambiguous";
  if (counts.sameStart > 0) return "alive";
  if (counts.nullStart > 0) return "ambiguous";
  // No row for the pid, or the pid now belongs to a backend that started at a different time.
  return "gone";
}

/** pg_stat_activity rows for `pid`, split by whether they are the recorded backend. */
const BACKEND_PRESENCE_SQL =
  "SELECT count(*)::int AS by_pid, " +
  "count(*) FILTER (WHERE extract(epoch FROM backend_start) = $2::numeric)::int AS same_start, " +
  "count(*) FILTER (WHERE backend_start IS NULL)::int AS null_start " +
  "FROM pg_stat_activity WHERE pid = $1";

/** Terminates only the recorded backend (pid AND start time). */
const TERMINATE_BACKEND_SQL =
  "SELECT pg_terminate_backend(pid) FROM pg_stat_activity " +
  "WHERE pid = $1 AND extract(epoch FROM backend_start) = $2::numeric";

/**
 * Evidence required before a confirmed outcome (Finding 1, requirement 7):
 * whether the migration is in history, and how many migration-lock rows are
 * still held by the recorded backend (pid AND start time).
 */
const OUTCOME_EVIDENCE_SQL =
  "SELECT (SELECT count(*) FROM ipostat_meta.schema_migrations WHERE version = $1)::int AS recorded, " +
  "(SELECT count(*) FROM pg_locks l JOIN pg_stat_activity a ON a.pid = l.pid " +
  "WHERE l.locktype = 'advisory' AND l.granted AND l.pid = $2 " +
  "AND extract(epoch FROM a.backend_start) = $3::numeric " +
  "AND l.objsubid = 1 AND ((l.classid::bigint << 32) | l.objid::bigint) = $4::bigint)::int AS lock_rows";

/**
 * After the failed session is closed: from a SEPARATE control connection,
 * find the recorded backend by pid AND start time, terminate it (unless the
 * test seam says otherwise), wait up to recoveryWaitMs for it to disappear,
 * then require evidence (not in history, no migration lock held by it) before
 * reporting a confirmed outcome. Missing or ambiguous identity is UNKNOWN.
 */
async function verifyBackend(
  connection: PgConnection,
  session: SessionState,
  version: number,
  budget: MigrationBudget,
  skipTermination: boolean,
): Promise<Settlement> {
  if (session.backendStartEpoch === null) {
    // Without a start time the pid alone could name a different, newer backend.
    return { outcome: "unknown", detail: "the failed session's backend identity was not recorded" };
  }
  const identity = session.backendStartEpoch;
  const control = new pg.Client(
    pgClientConfig(
      connection,
      {
        connectTimeoutMs: budget.connectTimeoutMs,
        statementTimeoutMs: 5_000,
        lockTimeoutMs: 1_000,
        idleInTransactionTimeoutMs: 15_000,
        queryTimeoutMs: 10_000,
      },
      "ipostat-migrate-control",
    ),
  );
  control.on("error", () => undefined);
  try {
    await control.connect();
  } catch (err) {
    await closeSession(control, budget.connectTimeoutMs);
    const code = sqlstateOf(err);
    return {
      outcome: "unknown",
      detail: `the control connection could not be opened${code ? ` (SQLSTATE ${code})` : ""}`,
    };
  }
  try {
    const presence = async (): Promise<BackendPresence> => {
      const res = await control.query<{ by_pid: number; same_start: number; null_start: number }>(BACKEND_PRESENCE_SQL, [
        session.pid,
        identity,
      ]);
      const row = res.rows[0];
      if (!row) return "ambiguous";
      return classifyBackend(true, { byPid: row.by_pid, sameStart: row.same_start, nullStart: row.null_start });
    };
    let state = await presence();
    if (state === "alive" && !skipTermination) {
      await control.query(TERMINATE_BACKEND_SQL, [session.pid, identity]);
    }
    const deadline = Date.now() + budget.recoveryWaitMs;
    for (;;) {
      if (state === "ambiguous") {
        return { outcome: "unknown", detail: `backend pid ${session.pid} could not be identified unambiguously` };
      }
      if (state === "gone") break;
      if (Date.now() >= deadline) {
        return { outcome: "termination_pending", detail: `backend pid ${session.pid} is still running` };
      }
      await sleep(100);
      state = await presence();
    }
    const evidence = await control.query<{ recorded: number; lock_rows: number }>(OUTCOME_EVIDENCE_SQL, [
      version,
      session.pid,
      identity,
      MIGRATION_LOCK_KEY,
    ]);
    const row = evidence.rows[0];
    if (!row) return { outcome: "unknown", detail: "outcome evidence could not be read" };
    if (row.lock_rows > 0) {
      // Contradiction: "gone" but its lock is still listed. Do not guess.
      return { outcome: "unknown", detail: `the migration lock is still listed for backend pid ${session.pid}` };
    }
    if (row.recorded > 0) {
      return { outcome: "committed", detail: "the migration is present in migration history" };
    }
    return {
      outcome: "rolled_back",
      via: "backend-gone",
      detail: "backend gone, migration not in history, no migration lock held by it",
    };
  } catch (err) {
    const code = sqlstateOf(err);
    return { outcome: "unknown", detail: `verification failed${code ? ` (SQLSTATE ${code})` : ""}` };
  } finally {
    await closeSession(control, budget.connectTimeoutMs);
  }
}

async function settleFailedMigration(
  client: pg.Client,
  connection: PgConnection,
  session: SessionState,
  migration: MigrationFile,
  err: unknown,
  budget: MigrationBudget,
  skipTermination: boolean,
): Promise<Settlement> {
  // Only DRIVER errors can mean "the connection is stuck or gone". The runner's
  // own MigrationErrors (limit drift, lost lock...) are raised on a healthy
  // connection, and their text may mention "timeout".
  const text = err instanceof Error ? err.message : "";
  const clientSide =
    !(err instanceof MigrationError) && sqlstateOf(err) === undefined && CLIENT_SIDE_FAILURE.test(text);
  if (!clientSide && (await rollbackConfirmed(client, Math.min(budget.recoveryWaitMs, 2_000)))) {
    // Evidence on the same, still-healthy session: the migration is not in
    // history. The runner's migration lock is still held by this session and
    // is released when the session closes; that is not claimed here.
    const recorded = await recordedOnSession(client, migration.version, Math.min(budget.recoveryWaitMs, 2_000));
    if (recorded === false) {
      return { outcome: "rolled_back", via: "rollback-command", detail: "ROLLBACK confirmed by the server" };
    }
    if (recorded === true) {
      return { outcome: "committed", detail: "the migration is present in migration history" };
    }
    // Could not read history on this session: establish the state from outside.
  }
  // The connection is stuck or gone: do not queue anything behind it. Close it
  // (destroying the socket if a statement is active), then establish the state.
  await closeSession(client, budget.connectTimeoutMs);
  return verifyBackend(connection, session, migration.version, budget, skipTermination);
}

function settlementSuffix(s: Settlement): string {
  switch (s.outcome) {
    case "rolled_back":
      return s.via === "rollback-command"
        ? "rolled back (ROLLBACK confirmed)"
        : "rolled back (verified from a control connection: backend gone, migration not in history, no migration lock held by it)";
    case "committed":
      return "COMMITTED despite the failure (found in migration history); re-run to confirm";
    case "termination_pending":
      return `rollback PENDING: ${s.detail}; the migration lock may still be held, so re-run after the backend ends`;
    case "unknown":
      return `database outcome UNKNOWN (${s.detail}); check pg_stat_activity and ipostat_meta.schema_migrations before re-running`;
  }
}

/**
 * Applies `files` (already loaded; normally from loadMigrations) in one
 * dedicated session. Server-side guards, independent of static validation:
 *   - PostgreSQL 17, standard_conforming_strings=on and the budgeted limits,
 *     checked after connect (this snapshot is the session baseline);
 *   - per migration: RESET ALL, then the session must equal the baseline and
 *     hold the advisory lock; after the file's SQL, the transaction id,
 *     standard_conforming_strings, the execution limits and the lock are
 *     re-checked; any change stops the run and the migration is not recorded.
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
    if (options.staticValidation !== false) {
      // F-B: executed text must be the canonical text that was hashed.
      if (file.sql.includes("\r")) {
        throw new MigrationError(
          `Migration ${file.fileName} is not canonical LF text; load it with loadMigrations() so the hashed text is the executed text`,
        );
      }
      validateMigrationSql(file.fileName, file.sql);
    }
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
    await assertExecutionLimits(client, budget, "The migration session started with different");
    const baseline = await settingsOf(client, SNAPSHOT_SETTINGS);
    const baselineUser = (await sessionLeftovers(client)).session_user;

    await acquireLock(client, budget.advisoryLockWaitMs);
    await assertLockHeld(client, "After acquiring it,");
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
      // F-C / Finding 2: one migration must not carry session state into the
      // next: settings, cursors, prepared statements, LISTEN, temp objects,
      // sequence state and advisory locks other than the migration lock.
      await resetSessionForNextMigration(client, baselineUser, `Before ${migration.fileName}:`);
      const now = await settingsOf(client, SNAPSHOT_SETTINGS);
      const drift = SNAPSHOT_SETTINGS.filter((name) => now[name] !== baseline[name]);
      if (drift.length > 0) {
        throw new MigrationError(
          `Before ${migration.fileName}: session settings differ from the baseline after RESET ALL (${drift.join(", ")}); refusing to run`,
        );
      }
      await assertLockHeld(client, `Before ${migration.fileName},`);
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
              { outcome: "unknown" },
            );
          }
        }
        if ((await sessionState(client)).scs !== "on") {
          throw new MigrationError(`Migration ${migration.fileName} changed standard_conforming_strings; it will not be recorded`);
        }
        await assertExecutionLimits(client, budget, `Migration ${migration.fileName} changed the session:`);
        await assertLockHeld(client, `After ${migration.fileName} ran,`);
        if (options.beforeCommit) await options.beforeCommit(migration);
        await client.query(
          "INSERT INTO ipostat_meta.schema_migrations (version, name, checksum, duration_ms) VALUES ($1, $2, $3, $4)",
          [migration.version, migration.name, migration.checksum, Date.now() - started],
        );
        await client.query("COMMIT");
      } catch (err) {
        if (err instanceof MigrationError && err.outcome !== undefined) {
          // The runner's own transaction was already ended by the file: nothing to settle.
          await client.query("ROLLBACK").catch(() => undefined);
          throw err;
        }
        const settlement = await settleFailedMigration(
          client,
          options.controlConnectionForTest ?? connection,
          state,
          migration,
          err,
          budget,
          options.skipTerminationForTest === true,
        );
        const code = sqlstateOf(err);
        const codeText = code ? ` (SQLSTATE ${code})` : "";
        if (err instanceof MigrationError) {
          throw new MigrationError(`${err.message}; ${settlementSuffix(settlement)}`, {
            cause: err.cause,
            outcome: settlement.outcome,
          });
        }
        const message =
          settlement.outcome === "rolled_back" && settlement.via === "rollback-command"
            ? `Migration ${migration.fileName} failed and was rolled back${codeText}`
            : `Migration ${migration.fileName} failed; ${settlementSuffix(settlement)}${codeText}`;
        throw new MigrationError(message, { cause: err, outcome: settlement.outcome });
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
