/**
 * Shared helpers for unit and integration tests. No database is mocked:
 * "database down" cases use a real pg.Pool pointed at a closed loopback port,
 * so the driver experiences a genuine connection refusal.
 */
import { randomBytes } from "node:crypto";
import pg from "pg";
import { buildApp, type AppHandle } from "../../src/app.ts";
import { ServiceAuthenticator } from "../../src/http/service-auth.ts";

/** A fresh synthetic token per call; never a real credential. */
export function syntheticToken(): string {
  return randomBytes(32).toString("base64url");
}

/** Real pool against a loopback port nothing listens on (port 1). */
export function unreachablePool(): pg.Pool {
  return new pg.Pool({
    connectionString: "postgres://synthetic_user:synthetic-password-not-real@127.0.0.1:1/ipostat",
    connectionTimeoutMillis: 500,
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

export interface TestApp extends AppHandle {
  token: string;
  logs: LogCapture;
  pool: pg.Pool;
}

export function createTestApp(options: { pool?: pg.Pool; logLevel?: string } = {}): TestApp {
  const token = syntheticToken();
  const logs = new LogCapture();
  const pool = options.pool ?? unreachablePool();
  const handle = buildApp({
    pool,
    authenticator: new ServiceAuthenticator(token),
    logLevel: options.logLevel ?? "info",
    requestTimeoutMs: 5_000,
    logStream: logs,
  });
  return { ...handle, token, logs, pool };
}

export function bearer(token: string): Record<string, string> {
  return { authorization: `Bearer ${token}` };
}
