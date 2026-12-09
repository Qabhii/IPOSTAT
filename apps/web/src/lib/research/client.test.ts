import { describe, expect, it } from "vitest";
import { createResearchClient, readClientConfig } from "./client";
import { fixtureCatalogue, fixtureDetail } from "@/test-support/researchFixtures";

const TOKEN = "t".repeat(40);
const ENV = { IPOSTAT_API_URL: "http://127.0.0.1:4100", IPOSTAT_API_TOKEN: TOKEN };

function fakeFetch(status: number, body: unknown, calls: Array<{ url: string; init: RequestInit }> = []) {
  return (async (url: string, init: RequestInit) => {
    calls.push({ url, init });
    return new Response(typeof body === "string" ? body : JSON.stringify(body), { status });
  }) as unknown as typeof fetch;
}

const problem = (slug: string, status: number) => ({ type: `https://ipostat.invalid/problems/${slug}`, status });

describe("readClientConfig", () => {
  it("accepts only a loopback http origin and a well-formed token", () => {
    expect(readClientConfig(ENV)).toEqual({ baseUrl: "http://127.0.0.1:4100", token: TOKEN });
    expect(readClientConfig({})).toBeNull();
    for (const url of ["https://127.0.0.1:4100", "http://example.com", "http://127.0.0.1:4100/v1", "http://u:p@127.0.0.1:4100", "not a url"]) {
      expect(readClientConfig({ ...ENV, IPOSTAT_API_URL: url }), url).toBeNull();
    }
    expect(readClientConfig({ ...ENV, IPOSTAT_API_TOKEN: "short" })).toBeNull();
  });
});

describe("createResearchClient", () => {
  it("is not-connected, without any request, when unconfigured", async () => {
    const calls: Array<{ url: string; init: RequestInit }> = [];
    const client = createResearchClient({}, fakeFetch(200, {}, calls));
    expect(await client.catalogue({})).toEqual({ ok: false, failure: "not-connected" });
    expect(calls).toHaveLength(0);
  });

  it("sends the service token as a bearer header, never in the URL, with no-store and no redirects", async () => {
    const calls: Array<{ url: string; init: RequestInit }> = [];
    const client = createResearchClient(ENV, fakeFetch(200, fixtureCatalogue(), calls));
    const result = await client.catalogue({ board: "sme", status: "upcoming", search: "x", sort: "name", dir: "asc", page: 2, pageSize: 20 });
    expect(result.ok).toBe(true);
    expect(calls[0]!.url).toBe("http://127.0.0.1:4100/v1/research/ipos?board=sme&status=upcoming&search=x&sort=name&dir=asc&page=2&pageSize=20");
    expect(calls[0]!.url).not.toContain(TOKEN);
    expect((calls[0]!.init.headers as Record<string, string>).authorization).toBe(`Bearer ${TOKEN}`);
    expect(calls[0]!.init.cache).toBe("no-store");
    expect(calls[0]!.init.redirect).toBe("error");
  });

  it("maps API problems to honest states", async () => {
    const cases: Array<[number, unknown, string]> = [
      [503, problem("provider-not-configured", 503), "provider-not-configured"],
      [503, problem("upstream-unavailable", 503), "unavailable"],
      [404, problem("not-found", 404), "not-found"],
      [401, problem("service-auth-required", 401), "invalid-response"],
      [200, { data: "nope" }, "invalid-response"],
      [200, "<html>", "invalid-response"],
    ];
    for (const [status, body, failure] of cases) {
      const client = createResearchClient(ENV, fakeFetch(status, body));
      expect(await client.catalogue({}), `${status} ${failure}`).toEqual({ ok: false, failure });
    }
  });

  it("is unavailable when the API cannot be reached", async () => {
    const client = createResearchClient(ENV, (async () => {
      throw new TypeError("fetch failed");
    }) as unknown as typeof fetch);
    expect(await client.catalogue({})).toEqual({ ok: false, failure: "unavailable" });
  });

  it("validates detail responses and never requests ids that cannot exist", async () => {
    const calls: Array<{ url: string; init: RequestInit }> = [];
    const client = createResearchClient(ENV, fakeFetch(200, fixtureDetail(), calls));
    expect((await client.detail("ipo_aaaaaaaaaaaaaaaaaaaa")).ok).toBe(true);
    expect(await client.detail("demo-mb-01")).toEqual({ ok: false, failure: "not-found" });
    expect(await client.detail("../v1/health/ready")).toEqual({ ok: false, failure: "not-found" });
    expect(calls).toHaveLength(1);
  });
});
