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

// Codes that are safe to log: they are fixed identifiers, never input.
const ALLOWED_CODE_PATTERNS: readonly RegExp[] = [
  /^[0-9A-Z]{5}$/, // PostgreSQL SQLSTATE, e.g. 57014
  /^FST_ERR_[A-Z0-9_]{1,60}$/, // Fastify framework errors
  /^ERR_[A-Z0-9_]{1,60}$/, // Node.js errors
  /^E[A-Z]{2,20}$/, // Node.js system errors, e.g. ECONNREFUSED
];
const ALLOWED_TYPE = /^[A-Z][A-Za-z0-9]{0,39}$/;

export interface SafeErrorLog {
  type: string;
  code?: string;
}

/**
 * The only shape in which an error is ever logged: an allow-listed class name
 * and an allow-listed code. No message, detail, stack, SQL or parameters.
 */
export function safeError(err: unknown): SafeErrorLog {
  if (!(err instanceof Error)) return { type: "NonError" };
  const log: SafeErrorLog = { type: ALLOWED_TYPE.test(err.name) ? err.name : "Error" };
  const code = (err as { code?: unknown }).code;
  if (typeof code === "string" && ALLOWED_CODE_PATTERNS.some((p) => p.test(code))) log.code = code;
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
