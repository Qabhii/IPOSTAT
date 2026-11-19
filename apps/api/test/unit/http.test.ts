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

// ---------------------------------------------------------------------------
// Codex F03: framework-level errors use problem+json and never echo the URL.
// Codex F06: method-specific public exception; duplicate Authorization.
// ---------------------------------------------------------------------------

import net from "node:net";
import type { AddressInfo } from "node:net";

async function listening(t: TestApp): Promise<number> {
  await t.app.listen({ host: "127.0.0.1", port: 0 });
  return (t.app.server.address() as AddressInfo).port;
}

/** Sends raw bytes over a real socket and returns the full raw response. */
function rawRequest(port: number, request: string): Promise<string> {
  return new Promise((resolve, reject) => {
    const socket = net.connect(port, "127.0.0.1", () => socket.write(request));
    let data = "";
    socket.on("data", (chunk: Buffer) => (data += chunk.toString("utf8")));
    socket.on("end", () => resolve(data));
    socket.on("error", reject);
    setTimeout(() => {
      socket.destroy();
      resolve(data);
    }, 2_000).unref();
  });
}

function parseRaw(raw: string) {
  const [head = "", body = ""] = raw.split("\r\n\r\n");
  const [statusLine = "", ...headerLines] = head.split("\r\n");
  const headers: Record<string, string[]> = {};
  for (const line of headerLines) {
    const idx = line.indexOf(":");
    const name = line.slice(0, idx).trim().toLowerCase();
    (headers[name] ??= []).push(line.slice(idx + 1).trim());
  }
  return { status: Number(statusLine.split(" ")[1]), headers, body };
}

describe("F03: malformed URLs are answered by the application's error contract", () => {
  it.each([
    ["undecodable path segment with a query secret", "/v1/health/live/%zz?secret=abc123"],
    ["truncated UTF-8 escape with a query token", "/%E0%A4%A?token=xyz789"],
    ["malformed escape in an unknown route", "/v1/does-not-exist/%?password=p4ss"],
  ])("%s", async (_label, url) => {
    const res = await app().app.inject({ method: "GET", url });
    const body = expectProblem(res, 400, "bad-request");
    expect(body.detail).toBe("The request could not be processed.");
    for (const fragment of ["secret", "abc123", "token", "xyz789", "password", "p4ss", "%zz", "%E0", "FST_ERR"]) {
      expect(res.body).not.toContain(fragment);
    }
    expect(res.headers["x-content-type-options"]).toBe("nosniff");
    expect(res.headers["referrer-policy"]).toBe("no-referrer");
    expect(res.headers["cache-control"]).toBe("no-store");
    expect(res.body).not.toMatch(/at .*\.(ts|js):\d+/);
  });

  it("logs the framework error by code only, without the URL", async () => {
    const t = app();
    await t.app.inject({ method: "GET", url: "/v1/health/live/%zz?secret=abc123" });
    expect(t.logs.text).toContain("framework error before routing");
    expect(t.logs.text).toContain("FST_ERR_BAD_URL");
    expect(t.logs.text).not.toContain("abc123");
    expect(t.logs.text).not.toContain("%zz");
  });

  it("answers requests Node's HTTP parser rejects with a fixed problem+json response", async () => {
    const t = app();
    const port = await listening(t);
    const res = parseRaw(await rawRequest(port, "GARBAGE /v1/health/live?secret=abc123 NOT-HTTP\r\n\r\n"));
    expect(res.status).toBe(400);
    expect(res.headers["content-type"]).toEqual(["application/problem+json; charset=utf-8"]);
    expect(res.headers["x-content-type-options"]).toEqual(["nosniff"]);
    expect(res.headers["cache-control"]).toEqual(["no-store"]);
    const body = JSON.parse(res.body) as Record<string, unknown>;
    expect(body.type).toBe(`${PROBLEM_BASE}bad-request`);
    expect(res.body).not.toContain("abc123");
    expect(res.body).not.toContain("GARBAGE");
  });
});

describe("F06: the public exception is GET-only", () => {
  it.each(["HEAD", "OPTIONS", "DELETE", "PUT", "PATCH"] as const)(
    "%s /v1/health/live without credentials is 401",
    async (method) => {
      const res = await app().app.inject({ method, url: "/v1/health/live" });
      expect(res.statusCode).toBe(401);
    },
  );

  it("HEAD /v1/health/live with credentials does not reach a handler (no automatic HEAD route)", async () => {
    const t = app();
    const res = await t.app.inject({ method: "HEAD", url: "/v1/health/live", headers: bearer(t.token) });
    expect(res.statusCode).toBe(404);
  });

  it("GET /v1/health/live stays public", async () => {
    const res = await app().app.inject({ method: "GET", url: "/v1/health/live" });
    expect(res.statusCode).toBe(200);
  });
});

describe("F06: duplicate Authorization headers over a real socket", () => {
  const request = (port: number, first: string, second: string) =>
    rawRequest(
      port,
      `GET /v1/health/ready HTTP/1.1\r\nHost: 127.0.0.1\r\nAuthorization: ${first}\r\nAuthorization: ${second}\r\nConnection: close\r\n\r\n`,
    );

  it("rejects valid-then-invalid (Node would otherwise keep the valid first value)", async () => {
    const t = app();
    const port = await listening(t);
    const res = parseRaw(await request(port, `Bearer ${t.token}`, "Bearer wrong"));
    expect(res.status).toBe(401);
    expect(JSON.parse(res.body)).toMatchObject({ type: `${PROBLEM_BASE}service-auth-required` });
  });

  it("rejects invalid-then-valid", async () => {
    const t = app();
    const port = await listening(t);
    expect(parseRaw(await request(port, "Bearer wrong", `Bearer ${t.token}`)).status).toBe(401);
  });

  it("rejects the same valid token sent twice", async () => {
    const t = app();
    const port = await listening(t);
    expect(parseRaw(await request(port, `Bearer ${t.token}`, `Bearer ${t.token}`)).status).toBe(401);
  });

  it("still accepts a single valid header over a real socket (database down -> 503)", async () => {
    const t = app();
    const port = await listening(t);
    const res = parseRaw(
      await rawRequest(
        port,
        `GET /v1/health/ready HTTP/1.1\r\nHost: 127.0.0.1\r\nAuthorization: Bearer ${t.token}\r\nConnection: close\r\n\r\n`,
      ),
    );
    expect(res.status).toBe(503);
  });
});

describe("F06: the public opt-out itself is method-specific", () => {
  it("a route marked public on several methods is public for GET only", async () => {
    const t = app();
    t.app.route({
      method: ["GET", "DELETE"],
      url: "/v1/__test/public-multi",
      config: { public: true },
      handler: async () => ({ ok: true }),
    });
    expect((await t.app.inject({ method: "GET", url: "/v1/__test/public-multi" })).statusCode).toBe(200);
    const del = await t.app.inject({ method: "DELETE", url: "/v1/__test/public-multi" });
    expectProblem(del, 401, "service-auth-required");
    const delAuthed = await t.app.inject({ method: "DELETE", url: "/v1/__test/public-multi", headers: bearer(t.token) });
    expect(delAuthed.statusCode).toBe(200);
  });
});
