/**
 * Logging policy (Approval A06; Stage 2 ARCHITECTURE.md section 8).
 *
 * Allow-list, not block-list: request logs carry only the request id, method,
 * route TEMPLATE (never the raw URL or query string), status code and
 * duration. Headers, bodies, cookies, query strings and connection strings are
 * never logged. As defence in depth, pino redaction removes known secret
 * paths, and every free-text error message passes through scrubSecrets().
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

const SECRET_PATTERNS: ReadonlyArray<[RegExp, string]> = [
  // Connection strings with or without credentials.
  [/\b(postgres(?:ql)?):\/\/[^\s"'<>]+/gi, `$1://${REDACTED}`],
  // Bearer and basic credentials.
  [/\b(bearer|basic)\s+[A-Za-z0-9._~+/=-]+/gi, `$1 ${REDACTED}`],
  // key=value or key: value pairs with secret-looking keys.
  [
    /\b(password|passwd|pwd|token|secret|api[_-]?key|authorization|cookie)\b(\s*[=:]\s*)("[^"]*"|'[^']*'|[^\s,;&]+)/gi,
    `$1$2${REDACTED}`,
  ],
];

const MAX_MESSAGE_LENGTH = 500;

/** Removes credentials and connection strings from free text, and bounds its length. */
export function scrubSecrets(text: string): string {
  let out = text;
  for (const [pattern, replacement] of SECRET_PATTERNS) out = out.replace(pattern, replacement);
  return out.length > MAX_MESSAGE_LENGTH ? `${out.slice(0, MAX_MESSAGE_LENGTH)}…` : out;
}

export interface SafeErrorLog {
  type: string;
  code?: string;
  message: string;
}

/** The only shape in which an error is ever logged. No stack, no SQL, no parameters. */
export function safeError(err: unknown): SafeErrorLog {
  if (err instanceof Error) {
    const code = (err as { code?: unknown }).code;
    const log: SafeErrorLog = { type: err.name, message: scrubSecrets(err.message) };
    if (typeof code === "string" && /^[A-Za-z0-9_]{1,40}$/.test(code)) log.code = code;
    return log;
  }
  return { type: typeof err, message: "non-Error value thrown" };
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
      // Fastify's type requires a `stack` key; its value is never the stack.
      err: (err) => ({ ...safeError(err), stack: "[omitted]" }),
    },
    base: { service: "ipostat-api" },
    ...(settings.stream ? { stream: settings.stream } : {}),
  };
}
