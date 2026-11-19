/**
 * In-process HTTP contract tests (fastify.inject). The database is a real
 * pg.Pool pointed at a closed loopback port, so readiness exercises a genuine
 * connection failure; healthy-database behaviour is in the integration suite.
 */
import { afterEach, describe, expect, it } from "vitest";
import { bearer, createTestApp, type TestApp } from "../support/app.ts";
import { PROBLEM_BASE } from "../../src/http/problem.ts";

let current: TestApp | undefined;

function app(): TestApp {
  current = createTestApp();
  return current;
}

afterEach(async () => {
  if (current) {
    await current.app.close();
    await current.pool.end().catch(() => undefined);
    current = undefined;
  }
});

function expectProblem(
  res: { statusCode: number; headers: Record<string, unknown>; body: string },
  status: number,
  slug: string,
) {
  expect(res.statusCode).toBe(status);
  expect(res.headers["content-type"]).toBe("application/problem+json; charset=utf-8");
  const body = JSON.parse(res.body) as Record<string, unknown>;
  expect(body.type).toBe(`${PROBLEM_BASE}${slug}`);
  expect(body.status).toBe(status);
  expect(typeof body.title).toBe("string");
  expect(typeof body.detail).toBe("string");
  expect(body.instance).toMatch(/^urn:uuid:[0-9a-f-]{36}$/);
  // Only the RFC 9457 members the contract allows.
  for (const key of Object.keys(body)) {
    expect(["type", "title", "status", "detail", "instance", "errors"]).toContain(key);
  }
  return body;
}

describe("GET /v1/health/live", () => {
  it("is public and returns no detail", async () => {
    const res = await app().app.inject({ method: "GET", url: "/v1/health/live" });
    expect(res.statusCode).toBe(200);
    expect(res.json()).toEqual({ status: "ok" });
    expect(res.headers["cache-control"]).toBe("no-store");
    expect(res.headers["x-content-type-options"]).toBe("nosniff");
  });

  it("rejects unknown query parameters without echoing values", async () => {
    const res = await app().app.inject({ method: "GET", url: "/v1/health/live?token=SECRET-VALUE-123" });
    const body = expectProblem(res, 400, "invalid-query");
    expect(body.errors).toEqual([{ param: "token", code: "unknown" }]);
    expect(res.body).not.toContain("SECRET-VALUE-123");
  });

  it("rejects duplicated query parameters", async () => {
    const res = await app().app.inject({ method: "GET", url: "/v1/health/live?a=1&a=2" });
    const body = expectProblem(res, 400, "invalid-query");
    expect(body.errors).toEqual([{ param: "a", code: "duplicate" }]);
  });

  it("sanitizes hostile parameter names it echoes", async () => {
    const res = await app().app.inject({ method: "GET", url: "/v1/health/live?%3Cscript%3E=1" });
    const body = expectProblem(res, 400, "invalid-query");
    expect(JSON.stringify(body.errors)).not.toContain("<script>");
  });
});

describe("service authentication on /v1/health/ready (no Origin header involved)", () => {
  it("requires a credential", async () => {
    const res = await app().app.inject({ method: "GET", url: "/v1/health/ready" });
    expectProblem(res, 401, "service-auth-required");
  });

  it("gives identical responses for missing, malformed and wrong credentials", async () => {
    const t = app();
    const variants = [
      {},
      { authorization: "Bearer" },
      { authorization: `Basic ${t.token}` },
      { authorization: `Bearer ${t.token}x` },
      { authorization: `Bearer ${"z".repeat(t.token.length)}` },
    ];
    const bodies = [];
    for (const headers of variants) {
      const res = await t.app.inject({ method: "GET", url: "/v1/health/ready", headers });
      const body = expectProblem(res, 401, "service-auth-required");
      delete body.instance;
      bodies.push(body);
    }
    for (const body of bodies) expect(body).toEqual(bodies[0]);
  });

  it("lets a valid credential through to the handler (database down -> 503)", async () => {
    const t = app();
    const res = await t.app.inject({ method: "GET", url: "/v1/health/ready", headers: bearer(t.token) });
    expectProblem(res, 503, "unavailable");
    expect(res.headers["retry-after"]).toBe("5");
  });

  it("is enforced on unknown routes too, so route existence is not revealed", async () => {
    const t = app();
    const anon = await t.app.inject({ method: "GET", url: "/v1/does-not-exist" });
    expectProblem(anon, 401, "service-auth-required");
    const authed = await t.app.inject({ method: "GET", url: "/v1/does-not-exist", headers: bearer(t.token) });
    expectProblem(authed, 404, "not-found");
  });

  it("does not make other methods on the public route public", async () => {
    const t = app();
    const res = await t.app.inject({ method: "DELETE", url: "/v1/health/live" });
    expectProblem(res, 401, "service-auth-required");
  });
});

describe("Origin rejection is a separate layer", () => {
  it("rejects a browser Origin even with a valid credential", async () => {
    const t = app();
    const res = await t.app.inject({
      method: "GET",
      url: "/v1/health/ready",
      headers: { ...bearer(t.token), origin: "https://example.test" },
    });
    expectProblem(res, 403, "origin-not-allowed");
  });

  it("rejects a browser Origin on the public route", async () => {
    const res = await app().app.inject({
      method: "GET",
      url: "/v1/health/live",
      headers: { origin: "https://example.test" },
    });
    expectProblem(res, 403, "origin-not-allowed");
  });

  it("never sends CORS headers, including on preflight", async () => {
    const res = await app().app.inject({
      method: "OPTIONS",
      url: "/v1/health/live",
      headers: { "access-control-request-method": "GET" },
    });
    for (const name of Object.keys(res.headers)) expect(name.startsWith("access-control-")).toBe(false);
    expect(res.statusCode).toBe(401);
  });
});

describe("request bounds", () => {
  it("returns 414 for URLs over 2,048 bytes", async () => {
    const res = await app().app.inject({ method: "GET", url: `/v1/health/live?x=${"a".repeat(2_100)}` });
    expectProblem(res, 414, "uri-too-long");
  });

  it("accepts a URL of exactly 2,048 bytes as far as the length check", async () => {
    const base = "/v1/health/live?x=";
    const res = await app().app.inject({ method: "GET", url: base + "a".repeat(2_048 - base.length) });
    // Passes the length guard, then fails query validation.
    expectProblem(res, 400, "invalid-query");
  });

  it("refuses request bodies before authentication and parsing", async () => {
    const res = await app().app.inject({
      method: "POST",
      url: "/v1/health/live",
      headers: { "content-type": "application/json" },
      payload: JSON.stringify({ a: "b".repeat(5_000) }),
    });
    expectProblem(res, 413, "payload-too-large");
  });

  it("refuses chunked bodies", async () => {
    const res = await app().app.inject({
      method: "POST",
      url: "/v1/health/live",
      headers: { "transfer-encoding": "chunked" },
      payload: "x",
    });
    expect([413]).toContain(res.statusCode);
  });
});

describe("errors and request ids", () => {
  it("returns a generic 500 and logs only a scrubbed error", async () => {
    const t = app();
    t.app.get("/v1/__test/boom", async () => {
      throw new Error("connect failed for postgres://admin:hunter2@127.0.0.1/ipostat with password=hunter2");
    });
    const res = await t.app.inject({ method: "GET", url: "/v1/__test/boom", headers: bearer(t.token) });
    const body = expectProblem(res, 500, "internal");
    expect(body.detail).toBe("An unexpected error occurred.");
    expect(res.body).not.toContain("hunter2");
    expect(res.body).not.toContain("postgres://");
    expect(res.body).not.toMatch(/at .*\.ts:\d+/);
    expect(t.logs.text).not.toContain("hunter2");
    expect(t.logs.text).toContain("unhandled error");
  });

  it("ignores caller-supplied request ids", async () => {
    const res = await app().app.inject({
      method: "GET",
      url: "/v1/health/ready",
      headers: { "x-request-id": "attacker-chosen-id" },
    });
    expect(res.body).not.toContain("attacker-chosen-id");
  });

  it("returns 503 to new requests once shutdown has begun", async () => {
    const t = app();
    t.beginShutdown();
    const res = await t.app.inject({ method: "GET", url: "/v1/health/live" });
    expectProblem(res, 503, "unavailable");
  });
});

describe("request logging", () => {
  it("logs only allow-listed fields and no credentials, cookies or query strings", async () => {
    const t = app();
    const secrets = ["Cookie-Secret-abc", "Query-Secret-def", "ApiKey-Secret-ghi"];
    await t.app.inject({
      method: "GET",
      url: `/v1/health/ready?token=${secrets[1]}`,
      headers: { ...bearer(t.token), cookie: `session=${secrets[0]}`, "x-api-key": secrets[2]! },
    });
    await t.app.inject({ method: "GET", url: "/v1/health/live", headers: { authorization: `Bearer ${t.token}` } });
    expect(t.logs.lines.length).toBeGreaterThan(0);
    for (const secret of [t.token, ...secrets]) expect(t.logs.text).not.toContain(secret);
    expect(t.logs.text).not.toContain("?token=");

    const completed = t.logs.records().filter((r) => r.msg === "request completed");
    expect(completed).toHaveLength(2);
    for (const record of completed) {
      expect(Object.keys(record).sort()).toEqual(
        ["durationMs", "level", "method", "msg", "reqId", "route", "service", "statusCode", "time"].sort(),
      );
    }
    expect(completed[0]?.route).toBe("/v1/health/ready");
  });
});
