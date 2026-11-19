/**
 * Refuses to run the integration suite without a real local PostgreSQL. A
 * missing database makes the command FAIL with "BLOCKED", so it can never be
 * mistaken for a pass.
 *
 * DATABASE_URL_TEST must be a loopback PostgreSQL 17 URL for a role that may
 * CREATE DATABASE (the compose superuser is fine). Each test file creates and
 * drops its own uniquely named database.
 */
import pg from "pg";
import { LOOPBACK_HOSTS } from "../../src/config/env.ts";

export default async function setup(): Promise<void> {
  const raw = process.env.DATABASE_URL_TEST;
  if (!raw) {
    throw new Error(
      "BLOCKED: DATABASE_URL_TEST is not set. Start PostgreSQL 17 (see compose.yaml) and set DATABASE_URL_TEST in .env.local.",
    );
  }
  let url: URL;
  try {
    url = new URL(raw);
  } catch {
    throw new Error("BLOCKED: DATABASE_URL_TEST is not a valid URL");
  }
  if (!LOOPBACK_HOSTS.has(url.hostname.replace(/^\[|\]$/g, ""))) {
    throw new Error("BLOCKED: DATABASE_URL_TEST must point to a loopback host");
  }
  const client = new pg.Client({ connectionString: raw, connectionTimeoutMillis: 3_000 });
  try {
    await client.connect();
    const res = await client.query<{ server_version_num: string }>("SHOW server_version_num", []);
    const version = Number(res.rows[0]?.server_version_num);
    if (!(version >= 170_000 && version < 180_000)) {
      throw new Error(`BLOCKED: PostgreSQL 17 is required; server_version_num is ${version}`);
    }
  } catch (err) {
    if (err instanceof Error && err.message.startsWith("BLOCKED")) throw err;
    throw new Error("BLOCKED: cannot connect to the database named by DATABASE_URL_TEST");
  } finally {
    await client.end().catch(() => undefined);
  }
}
