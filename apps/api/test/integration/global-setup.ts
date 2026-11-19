/**
 * Refuses to run the integration suite without a real local PostgreSQL 17. A
 * missing or invalid database makes the command FAIL with "BLOCKED", so it
 * can never be mistaken for a pass.
 *
 * DATABASE_URL_TEST is validated by the same strict parser as DATABASE_URL
 * (loopback only, no query parameters; Codex F01). It must name a role that
 * may CREATE DATABASE. Each test file creates and drops its own database.
 * Supply it through the untracked .env.local, which `pnpm test:integration`
 * loads explicitly with Node's --env-file-if-exists (Codex F07). Messages
 * here never include the URL or any part of it.
 */
import { clientFor, testConnection } from "./support.ts";

export default async function setup(): Promise<void> {
  if (!process.env.DATABASE_URL_TEST) {
    throw new Error(
      "BLOCKED: DATABASE_URL_TEST is not set. Start PostgreSQL 17 (compose.yaml) and set DATABASE_URL_TEST in .env.local.",
    );
  }
  const client = clientFor(testConnection());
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
