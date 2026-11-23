/**
 * Logging policy (Approval A06; Stage 2 ARCHITECTURE.md section 8).
 *
 * Allow-list, not block-list: request logs carry only the request id, method,
 * route TEMPLATE (never the raw URL or query string), status code and
 * duration. Headers, bodies, cookies, query strings and connection strings are
 * never logged. As defence in depth, pino redaction removes known secret
 * paths.
 *
 * Errors (Codex 2A.1 finding F04): an error's own text is never logged. Error
 * messages from the driver or framework can embed SQL parameters, URLs or
 * other input, and pattern-based scrubbing cannot be complete. Every error
 * log uses a fixed diagnostic message written at the call site plus
 * safeError(), which keeps only an allow-listed type and code.
 */
import type { FastifyServerOptions } from "fastify";

/** Minimal writable sink; pino is Fastify's logger and is not a direct dependency. */
export interface LogSink {
  write(line: string): void;
}

export const REDACTED = "[REDACTED]";

// Paths pino removes wherever they appear at these locations in a log object.
const REDACT_PATHS = [
  "authorization",
  "cookie",
  "token",
  "password",
  "databaseUrl",
  "connectionString",
  "DATABASE_URL",
  "SVC_WEB_TOKEN",
  "headers",
  "*.authorization",
  "*.cookie",
  "*.token",
  "*.password",
  "*.databaseUrl",
  "*.connectionString",
  "*.headers",
  "req.headers",
  "res.headers",
];

/**
 * FINITE diagnostic allow-lists (Codex F04, correction pass). A value is logged
 * only if it is literally in one of these sets; nothing is accepted because it
 * merely looks like a code. Unknown codes are dropped and unknown error names
 * become "Error". Extend these lists deliberately, in review.
 */
export const LOGGABLE_ERROR_CODES: ReadonlySet<string> = new Set([
  // PostgreSQL SQLSTATE codes the 2A.1 service and migration runner can meet.
  "08000", // connection_exception
  "08001", // sqlclient_unable_to_establish_sqlconnection
  "08003", // connection_does_not_exist
  "08006", // connection_failure
  "0A000", // feature_not_supported
  "22P02", // invalid_text_representation
  "23505", // unique_violation
  "25001", // active_sql_transaction
  "25P02", // in_failed_sql_transaction
  "25P03", // idle_in_transaction_session_timeout
  "25P04", // transaction_timeout (PostgreSQL 17)
  "28P01", // invalid_password
  "2D000", // invalid_transaction_termination
  "3D000", // invalid_catalog_name
  "40001", // serialization_failure
  "40P01", // deadlock_detected
  "42501", // insufficient_privilege
  "42601", // syntax_error
  "42704", // undefined_object
  "42P01", // undefined_table
  "53300", // too_many_connections
  "55P03", // lock_not_available
  "57014", // query_canceled (statement_timeout)
  "57P01", // admin_shutdown
  "57P02", // crash_shutdown
  "57P03", // cannot_connect_now
  // Fastify framework errors this service handles.
  "FST_ERR_BAD_URL",
  "FST_ERR_ASYNC_CONSTRAINT",
  "FST_ERR_CTP_BODY_TOO_LARGE",
  "FST_ERR_CTP_INVALID_MEDIA_TYPE",
  "FST_ERR_CTP_INVALID_CONTENT_LENGTH",
  "FST_ERR_CTP_EMPTY_JSON_BODY",
  "FST_ERR_CTP_INVALID_JSON_BODY",
  // Node.js system and HTTP parser errors.
  "ECONNREFUSED",
  "ECONNRESET",
  "ETIMEDOUT",
  "EPIPE",
  "ENOTFOUND",
  "EADDRINUSE",
  "EACCES",
  "ERR_HTTP_REQUEST_TIMEOUT",
  "HPE_HEADER_OVERFLOW",
  "HPE_INVALID_METHOD",
  "HPE_INVALID_URL",
  "HPE_INVALID_CONSTANT",
  "HPE_INVALID_HEADER_TOKEN",
  "HPE_INVALID_VERSION",
]);

export const LOGGABLE_ERROR_TYPES: ReadonlySet<string> = new Set([
  "Error",
  "TypeError",
  "RangeError",
  "SyntaxError",
  "AggregateError",
  "DatabaseError", // node-postgres server errors
  "FastifyError",
  "ConfigError",
  "MigrationError",
  "SqlLexError",
  "HttpProblem",
  "UnsafePgEnvironmentError",
  "ProviderError",
  "ResearchUnavailable",
]);

export interface SafeErrorLog {
  type: string;
  code?: string;
}

/**
 * The only shape in which an error is ever logged: a type and a code, each
 * taken only from the finite allow-lists above. No message, detail, stack,
 * SQL, parameters or any other error metadata.
 */
export function safeError(err: unknown): SafeErrorLog {
  if (!(err instanceof Error)) return { type: "NonError" };
  const log: SafeErrorLog = { type: LOGGABLE_ERROR_TYPES.has(err.name) ? err.name : "Error" };
  const code = (err as { code?: unknown }).code;
  if (typeof code === "string" && LOGGABLE_ERROR_CODES.has(code)) log.code = code;
  return log;
}

export interface LoggerSettings {
  level: string;
  /** Test hook: capture log lines. Production writes to stdout. */
  stream?: LogSink;
}

/** Fastify logger options implementing the allow-list policy. */
export function buildLoggerOptions(settings: LoggerSettings): NonNullable<FastifyServerOptions["logger"]> {
  return {
    level: settings.level,
    redact: { paths: REDACT_PATHS, censor: REDACTED },
    // Fastify's default req/res serializers include the raw URL (with query
    // string), host and remote address. Replace them so nothing beyond the
    // allow-list can be emitted even if a future call passes `req`.
    serializers: {
      req: () => ({}),
      res: (res) => ({ statusCode: res.statusCode }),
      // Fastify's type requires `message` and `stack` keys; their values are
      // fixed placeholders, never the error's own text (F04).
      err: (err) => ({ ...safeError(err), message: "[omitted]", stack: "[omitted]" }),
    },
    base: { service: "ipostat-api" },
    ...(settings.stream ? { stream: settings.stream } : {}),
  };
}
