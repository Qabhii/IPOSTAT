/**
 * Graceful shutdown over a real listening socket. The pool is real but its
 * database is unreachable; the pool has no open connections, so ending it is
 * immediate. Draining with in-flight DATABASE queries is covered in the
 * integration suite.
 */
import http from "node:http";
import type { AddressInfo } from "node:net";
import { describe, expect, it } from "vitest";
import { createShutdown } from "../../src/lifecycle.ts";
import { createTestApp } from "../support/app.ts";

function get(port: number, urlPath: string, headers: Record<string, string> = {}) {
  return new Promise<{ status: number; body: string }>((resolve, reject) => {
    const req = http.get({ host: "127.0.0.1", port, path: urlPath, headers, agent: false }, (res) => {
      let body = "";
      res.on("data", (c: Buffer) => (body += c.toString()));
      res.on("end", () => resolve({ status: res.statusCode ?? 0, body }));
    });
    req.on("error", reject);
  });
}

describe("graceful shutdown", () => {
  it("lets in-flight requests finish, refuses new connections, ends the pool and exits 0", async () => {
    const t = createTestApp();
    t.app.get("/v1/__test/slow", async () => {
      await new Promise((r) => setTimeout(r, 400));
      return { done: true };
    });
    await t.app.listen({ host: "127.0.0.1", port: 0 });
    const port = (t.app.server.address() as AddressInfo).port;

    const exits: number[] = [];
    const shutdown = createShutdown({ handle: t, pool: t.pool, timeoutMs: 5_000, exit: (c) => exits.push(c) });

    const inFlight = get(port, "/v1/__test/slow", { authorization: `Bearer ${t.token}` });
    await new Promise((r) => setTimeout(r, 100));
    const done = shutdown("test");

    expect((await inFlight).status).toBe(200);
    await done;
    expect(exits).toEqual([0]);
    expect(t.pool.ended).toBe(true);
    await expect(get(port, "/v1/health/live")).rejects.toThrow();
    expect(t.logs.text).toContain("shutdown complete");
  });

  it("runs once even if signalled repeatedly", async () => {
    const t = createTestApp();
    const exits: number[] = [];
    const shutdown = createShutdown({ handle: t, pool: t.pool, timeoutMs: 5_000, exit: (c) => exits.push(c) });
    await Promise.all([shutdown("a"), shutdown("b"), shutdown("c")]);
    expect(exits).toEqual([0]);
  });

  it("forces exit 1 when draining exceeds the deadline", async () => {
    const t = createTestApp();
    t.app.get("/v1/__test/hang", async () => {
      await new Promise((r) => setTimeout(r, 1_500));
      return { done: true };
    });
    await t.app.listen({ host: "127.0.0.1", port: 0 });
    const port = (t.app.server.address() as AddressInfo).port;
    const exits: number[] = [];
    const shutdown = createShutdown({ handle: t, pool: t.pool, timeoutMs: 200, exit: (c) => exits.push(c) });

    const inFlight = get(port, "/v1/__test/hang", { authorization: `Bearer ${t.token}` }).catch(() => undefined);
    await new Promise((r) => setTimeout(r, 50));
    const done = shutdown("test");
    await new Promise((r) => setTimeout(r, 400));
    expect(exits[0]).toBe(1);
    expect(t.logs.text).toContain("shutdown deadline exceeded");
    await inFlight;
    await done;
  });

  it("exits 1 when shutdown was started by a fatal error", async () => {
    const t = createTestApp();
    const exits: number[] = [];
    await createShutdown({ handle: t, pool: t.pool, timeoutMs: 5_000, exit: (c) => exits.push(c) })("fatal", 1);
    expect(exits).toEqual([1]);
  });
});
