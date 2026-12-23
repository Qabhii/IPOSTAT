/**
 * Shared helpers for unit and integration tests. No database is mocked:
 * "database down" cases use a real pg.Pool pointed at a closed loopback port,
 * so the driver experiences a genuine connection refusal.
 */
import { randomBytes } from "node:crypto";
import pg from "pg";
import { buildApp, type AppHandle } from "../../src/app.ts";
import { ServiceAuthenticator } from "../../src/http/service-auth.ts";
import { pgClientConfig } from "../../src/db/connection.ts";
import { ResearchUnavailable, type ResearchReader } from "../../src/modules/catalogue/query.ts";

/** A fresh synthetic token per call; never a real credential. */
export function syntheticToken(): string {
  return randomBytes(32).toString("base64url");
}

/** Real pool against a loopback port nothing listens on (port 1). */
export function unreachablePool(): pg.Pool {
  return new pg.Pool({
    ...pgClientConfig(
      { host: "127.0.0.1", port: 1, user: "synthetic_user", password: "synthetic-password-not-real", database: "ipostat" },
      {
        connectTimeoutMs: 500,
        statementTimeoutMs: 1_000,
        lockTimeoutMs: 500,
        idleInTransactionTimeoutMs: 2_000,
        queryTimeoutMs: 2_000,
      },
      "ipostat-unit",
    ),
    max: 1,
  });
}

/** Collects every log line written by the app. */
export class LogCapture {
  readonly lines: string[] = [];

  write(line: string): void {
    this.lines.push(line);
  }

  get text(): string {
    return this.lines.join("");
  }

  records(): Array<Record<string, unknown>> {
    return this.lines.map((l) => JSON.parse(l) as Record<string, unknown>);
  }
}

const empty = async (): Promise<never> => {
  throw new ResearchUnavailable("not-configured");
};
const emptyReader: ResearchReader = { listIpos: empty, summary: empty, getIpo: empty, listFilings: empty };

export interface TestApp extends AppHandle {
  token: string;
  logs: LogCapture;
  pool: pg.Pool;
}

export function createTestApp(
  options: { pool?: pg.Pool; logLevel?: string; research?: ResearchReader } = {},
): TestApp {
  const token = syntheticToken();
  const logs = new LogCapture();
  const pool = options.pool ?? unreachablePool();
  const handle = buildApp({
    pool,
    authenticator: new ServiceAuthenticator(token),
    logLevel: options.logLevel ?? "info",
    requestTimeoutMs: 5_000,
    // No data unless a test supplies a reader: research routes answer 503.
    research: options.research ?? emptyReader,
    logStream: logs,
  });
  return { ...handle, token, logs, pool };
}

export function bearer(token: string): Record<string, string> {
  return { authorization: `Bearer ${token}` };
}
