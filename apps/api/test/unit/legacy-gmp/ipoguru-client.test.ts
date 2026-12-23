/**
 * IPO Guru client behaviour against a scripted fetch (no network).
 * Responses use the documented error bodies (test/fixtures/ipoguru).
 */
import { readFileSync } from "node:fs";
import { describe, expect, it } from "vitest";
import { IpoGuruClient, ProviderError, nextIstMidnight } from "../../../src/modules/legacy-gmp/ipoguru/client.ts";

const KEY = "test-key-not-real-0123456789abcdef";

function fixture(name: string): string {
  return readFileSync(new URL(`../../fixtures/ipoguru/${name}.json`, import.meta.url), "utf8");
}

interface Call {
  url: string;
  init: RequestInit;
}

function scripted(responses: Array<Response | Error>) {
  const calls: Call[] = [];
  const fetchImpl = (async (url: URL | string, init?: RequestInit) => {
    calls.push({ url: String(url), init: init ?? {} });
    const next = responses.shift();
    if (!next) throw new Error("no scripted response left");
    if (next instanceof Error) throw next;
    return next;
  }) as typeof fetch;
  return { calls, fetchImpl };
}

function json(status: number, body: string, headers: Record<string, string> = {}) {
  return new Response(body, { status, headers: { "content-type": "application/json", ...headers } });
}

function client(responses: Array<Response | Error>, extra: { now?: () => number } = {}) {
  const { calls, fetchImpl } = scripted(responses);
  const sleeps: number[] = [];
  let clock = Date.UTC(2026, 10, 23, 6, 0, 0);
  const c = new IpoGuruClient({
    apiKey: KEY,
    timeoutMs: 1_000,
    maxPerMinute: 20,
    fetch: fetchImpl,
    now: extra.now ?? (() => clock),
    sleep: async (ms) => {
      sleeps.push(ms);
      clock += ms;
    },
  });
  return { c, calls, sleeps };
}

async function caught(p: Promise<unknown>): Promise<ProviderError> {
  try {
    await p;
  } catch (err) {
    expect(err).toBeInstanceOf(ProviderError);
    return err as ProviderError;
  }
  throw new Error("expected a ProviderError");
}

describe("IpoGuruClient requests", () => {
  it("calls the documented host and path with the key only in the X-API-KEY header", async () => {
    const { c, calls } = client([json(200, fixture("catalogue"), { "x-plan": "standard" })]);
    const res = await c.catalogue(6);
    expect(res.plan).toBe("standard");
    expect(calls).toHaveLength(1);
    expect(calls[0]!.url).toBe("https://www.ipoguru.in/api/v2/ipos?months=6");
    expect(calls[0]!.url).not.toContain(KEY);
    expect(calls[0]!.url).not.toContain("api_key");
    expect((calls[0]!.init.headers as Record<string, string>)["X-API-KEY"]).toBe(KEY);
    expect(calls[0]!.init.redirect).toBe("error");
    expect(calls[0]!.init.method).toBe("GET");
    expect(calls[0]!.init.signal).toBeInstanceOf(AbortSignal);
  });

  it("refuses slugs outside the documented identifier shape", async () => {
    const { c, calls } = client([]);
    expect((await caught(c.detail("../admin"))).kind).toBe("bad-request");
    expect((await caught(c.detail("a/b"))).kind).toBe("bad-request");
    expect(calls).toHaveLength(0);
  });
});

describe("IpoGuruClient error classification", () => {
  const cases: Array<[number, string, string]> = [
    [401, '{"success":false,"error":"missing_key"}', "auth"],
    [403, '{"success":false,"error":"invalid_key"}', "auth"],
    [402, fixture("error-402"), "plan"],
    [404, '{"success":false,"message":"Not found"}', "not-found"],
    [422, '{"success":false,"message":"status invalid"}', "bad-request"],
    [429, fixture("error-429-daily"), "quota"],
  ];
  for (const [status, body, kind] of cases) {
    it(`HTTP ${status} -> ${kind}, not retried`, async () => {
      const { c, calls } = client([json(status, body)]);
      const err = await caught(c.detail("skyways-air-services-ipo"));
      expect(err.kind).toBe(kind);
      expect(calls).toHaveLength(1);
      expect(err.message).not.toContain(KEY);
    });
  }

  it("treats a 200 without success:true as an invalid response", async () => {
    const { c } = client([json(200, '{"data":[]}')]);
    expect((await caught(c.catalogue(6))).kind).toBe("invalid-response");
  });

  it("treats non-JSON as an invalid response", async () => {
    const { c } = client([new Response("<html>", { status: 200 })]);
    expect((await caught(c.catalogue(6))).kind).toBe("invalid-response");
  });
});

describe("IpoGuruClient retries and limits", () => {
  it("retries a burst 429 after Retry-After, then succeeds", async () => {
    const { c, calls, sleeps } = client([
      json(429, '{"success":false,"error":"rate_limited"}', { "retry-after": "7" }),
      json(200, fixture("catalogue")),
    ]);
    await c.catalogue(6);
    expect(calls).toHaveLength(2);
    expect(sleeps).toContain(7_000);
  });

  it("does not hold a request for a Retry-After over a minute", async () => {
    const { c, calls } = client([json(429, '{"success":false,"error":"rate_limited"}', { "retry-after": "600" })]);
    expect((await caught(c.catalogue(6))).kind).toBe("rate-limited");
    expect(calls).toHaveLength(1);
  });

  it("retries 5xx and network failures a bounded number of times", async () => {
    const { c, calls } = client([json(503, ""), new TypeError("fetch failed"), json(502, "")]);
    const err = await caught(c.catalogue(6));
    expect(err.kind).toBe("upstream");
    expect(calls).toHaveLength(3); // first try + 2 retries
  });

  it("classifies a timeout", async () => {
    const timeout = Object.assign(new Error("timed out"), { name: "TimeoutError" });
    const { c } = client([timeout, timeout, timeout]);
    expect((await caught(c.catalogue(6))).kind).toBe("timeout");
  });

  it("stops calling after a daily-quota error until the next IST midnight", async () => {
    let now = Date.UTC(2026, 10, 23, 6, 0, 0);
    const { c, calls } = client([json(429, fixture("error-429-daily")), json(200, fixture("catalogue"))], {
      now: () => now,
    });
    expect((await caught(c.catalogue(6))).kind).toBe("quota");
    expect((await caught(c.catalogue(6))).kind).toBe("quota");
    expect(calls).toHaveLength(1);
    now = nextIstMidnight(Date.UTC(2026, 10, 23, 6, 0, 0)) + 1;
    await c.catalogue(6);
    expect(calls).toHaveLength(2);
  });

  it("also blocks when X-RateLimit-Remaining reaches 0", async () => {
    const { c, calls } = client([json(200, fixture("catalogue"), { "x-ratelimit-remaining": "0" })]);
    await c.catalogue(6);
    expect((await caught(c.catalogue(6))).kind).toBe("quota");
    expect(calls).toHaveLength(1);
  });

  it("starts at the strictest documented limit and adopts the plan's limit from X-Plan", async () => {
    const { c } = client([json(200, fixture("catalogue"), { "x-plan": "standard" })]);
    expect(c.perMinuteLimit).toBe(1);
    await c.catalogue(6);
    expect(c.perMinuteLimit).toBe(20);
  });

  it("spaces requests to stay within the per-minute limit", async () => {
    const { c, sleeps } = client([json(200, fixture("catalogue")), json(200, fixture("catalogue"))]);
    await c.catalogue(6);
    await c.catalogue(6); // free-plan assumption: 1/min until X-Plan says otherwise
    expect(sleeps.some((ms) => ms >= 59_000)).toBe(true);
  });

  it("computes the documented IST midnight reset", () => {
    // 23 Nov 2026 06:00 UTC = 11:30 IST -> next reset 24 Nov 00:00 IST = 23 Nov 18:30 UTC.
    expect(new Date(nextIstMidnight(Date.UTC(2026, 10, 23, 6, 0, 0))).toISOString()).toBe("2026-11-23T18:30:00.000Z");
    // 23 Nov 19:00 UTC = 24 Nov 00:30 IST -> next reset 25 Nov 00:00 IST.
    expect(new Date(nextIstMidnight(Date.UTC(2026, 10, 23, 19, 0, 0))).toISOString()).toBe("2026-11-24T18:30:00.000Z");
  });
});
