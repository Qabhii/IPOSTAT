/**
 * Pool, readiness and shutdown behaviour against real PostgreSQL 17.
 */
import http from "node:http";
import type { AddressInfo } from "node:net";
import type pg from "pg";
import { afterEach, beforeEach, describe, expect, it } from "vitest";
import { createShutdown } from "../../src/lifecycle.ts";
import { pingDatabase } from "../../src/db/pool.ts";
import { bearer, createTestApp } from "../support/app.ts";
import { createTempDatabase, type TempDatabase } from "./support.ts";

let db: TempDatabase;
let pools: pg.Pool[] = [];

beforeEach(async () => {
  db = await createTempDatabase();
});

afterEach(async () => {
  for (const p of pools) if (!p.ended) await p.end().catch(() => undefined);
  pools = [];
  await db.drop();
});

function pool(overrides: Parameters<TempDatabase["pool"]>[0] = {}): pg.Pool {
  const p = db.pool(overrides);
  pools.push(p);
  return p;
}

describe("connection pool (real PostgreSQL 17)", () => {
  it("connects and pings", async () => {
    await expect(pingDatabase(pool())).resolves.toBeUndefined();
  });

  it("applies the server-side statement timeout", async () => {
    const p = pool({ DB_STATEMENT_TIMEOUT_MS: 200 });
    const err = await p.query("SELECT pg_sleep(2)", []).catch((e: unknown) => e);
    expect((err as { code?: string }).code).toBe("57014");
  });

  it("sets session timeouts and application name", async () => {
    const p = pool({ DB_STATEMENT_TIMEOUT_MS: 1_500 });
    const res = await p.query<{ st: string; app: string }>(
      "SELECT current_setting('statement_timeout') AS st, current_setting('application_name') AS app",
      [],
    );
    expect(res.rows[0]).toEqual({ st: "1500ms", app: "ipostat-it" });
  });

  it("is bounded: a checkout beyond max waits and then times out", async () => {
    const p = pool({ DB_POOL_MAX: 1, DB_CONNECT_TIMEOUT_MS: 300 });
    const held = await p.connect();
    try {
      await expect(p.query("SELECT 1", [])).rejects.toThrow(/timeout/i);
      expect(p.totalCount).toBe(1);
    } finally {
      held.release();
    }
  });

  it("treats query values as data, never as SQL", async () => {
    const p = pool();
    const hostile = "1); DROP SCHEMA public CASCADE; --";
    const res = await p.query<{ v: string }>("SELECT $1::text AS v", [hostile]);
    expect(res.rows[0]?.v).toBe(hostile);
    const schema = await p.query<{ n: number }>("SELECT count(*)::int AS n FROM pg_namespace WHERE nspname = $1", [
      "public",
    ]);
    expect(schema.rows[0]?.n).toBe(1);
  });
});

describe("GET /v1/health/ready (real PostgreSQL 17)", () => {
  it("returns 200 degraded while the database is reachable", async () => {
    const t = createTestApp({ pool: pool() });
    const res = await t.app.inject({ method: "GET", url: "/v1/health/ready", headers: bearer(t.token) });
    expect(res.statusCode).toBe(200);
    expect(res.json()).toEqual({ status: "degraded", rightsState: "degraded", rightsEpoch: 0 });
    await t.app.close();
  });

  it("returns 503 while the database is gone and recovers when it is back", async () => {
    const t = createTestApp({ pool: pool({ DB_CONNECT_TIMEOUT_MS: 500 }) });
    const ready = () => t.app.inject({ method: "GET", url: "/v1/health/ready", headers: bearer(t.token) });
    expect((await ready()).statusCode).toBe(200);

    await db.drop(); // WITH (FORCE) terminates the pool's sessions
    const down = await ready();
    expect(down.statusCode).toBe(503);
    expect(down.json()).toMatchObject({ type: "https://ipostat.invalid/problems/unavailable" });

    await db.recreate();
    let status = 0;
    for (let i = 0; i < 10 && status !== 200; i += 1) {
      status = (await ready()).statusCode;
      if (status !== 200) await new Promise((r) => setTimeout(r, 200));
    }
    expect(status).toBe(200);
    await t.app.close();
  });
});

describe("graceful shutdown with an in-flight query (real PostgreSQL 17)", () => {
  it("finishes the in-flight query before ending the pool", async () => {
    const p = pool();
    const t = createTestApp({ pool: p });
    t.app.get("/v1/__test/slow-query", async () => {
      const res = await p.query<{ ok: number }>("SELECT 1 AS ok FROM pg_sleep(0.5)", []);
      return { ok: res.rows[0]?.ok };
    });
    await t.app.listen({ host: "127.0.0.1", port: 0 });
    const port = (t.app.server.address() as AddressInfo).port;

    const inFlight = new Promise<{ status: number; body: string }>((resolve, reject) => {
      http
        .get({ host: "127.0.0.1", port, path: "/v1/__test/slow-query", headers: bearer(t.token), agent: false }, (res) => {
          let body = "";
          res.on("data", (c: Buffer) => (body += c.toString()));
          res.on("end", () => resolve({ status: res.statusCode ?? 0, body }));
        })
        .on("error", reject);
    });
    await new Promise((r) => setTimeout(r, 100));
    const exits: number[] = [];
    await createShutdown({ handle: t, pool: p, timeoutMs: 5_000, exit: (c) => exits.push(c) })("test");

    const res = await inFlight;
    expect(res.status).toBe(200);
    expect(JSON.parse(res.body)).toEqual({ ok: 1 });
    expect(exits).toEqual([0]);
    expect(p.ended).toBe(true);
  });
});
