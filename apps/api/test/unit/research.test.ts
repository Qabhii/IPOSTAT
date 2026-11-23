/**
 * Research service and routes, with an in-test ResearchSource built from the
 * documented IPO Guru examples (test/fixtures/ipoguru, test-only). The app
 * never ships a fixture source: without a configured provider every research
 * route answers 503 provider-not-configured.
 */
import { readFileSync } from "node:fs";
import { afterEach, describe, expect, it } from "vitest";
import { PROBLEM_BASE } from "../../src/http/problem.ts";
import { ProviderError } from "../../src/modules/providers/ipoguru/client.ts";
import {
  internalIpoId,
  parseCatalogue,
  parseDetail,
  parseGmpHistory,
  parseSubscription,
} from "../../src/modules/providers/ipoguru/normalize.ts";
import { ResearchService, ResearchUnavailable, type ResearchSource } from "../../src/modules/research/service.ts";
import { IPOGURU_CAPABILITIES } from "../../src/modules/providers/ipoguru/capabilities.ts";
import { bearer, createTestApp, type TestApp } from "../support/app.ts";

function fixture(name: string): Record<string, unknown> {
  return JSON.parse(readFileSync(new URL(`../fixtures/ipoguru/${name}.json`, import.meta.url), "utf8")) as Record<
    string,
    unknown
  >;
}

function catalogueBody() {
  const base = (fixture("catalogue").data as Record<string, unknown>[])[0]!;
  const detail = fixture("detail").data as Record<string, unknown>;
  const timeline = detail.timeline as Record<string, unknown>;
  const issue = detail.issue as Record<string, unknown>;
  const listed = {
    ...base,
    slug: "skyways-air-services-ipo",
    name: "Skyways Air Services",
    display_name: null,
    status: "Closed",
    is_listed: true,
    ...timeline,
    price_min: issue.price_min,
    price_max: issue.price_max,
    issue_price: issue.issue_price,
    issue_size: issue.issue_size,
    lot_size: issue.lot_size,
    min_investment: issue.min_investment,
    gmp: null,
    listing_price: "124",
    listing_gain_percent: -10.14,
    web_url: detail.web_url,
  };
  const sme = { ...base, slug: "sme-example-ipo", name: "Sme Example", display_name: null, type: "SME", status: "Upcoming", open_date: "2026-10-01", close_date: "2026-10-03" };
  return { success: true, plan: "standard", count: 3, data: [base, listed, sme] };
}

interface FakeOptions {
  remainingToday?: number;
  failCatalogue?: boolean;
  historyError?: ProviderError;
  subscriptionError?: ProviderError;
}

function fakeSource(options: FakeOptions = {}) {
  const calls: string[] = [];
  const source: ResearchSource = {
    provider: "ipoguru",
    providerName: "IPO Guru",
    attributionUrl: "https://www.ipoguru.in",
    capabilities: IPOGURU_CAPABILITIES,
    coverage: "test coverage window",
    remainingToday: () => options.remainingToday ?? null,
    async catalogue() {
      calls.push("catalogue");
      if (options.failCatalogue) throw new ProviderError("upstream", 503);
      const parsed = parseCatalogue(catalogueBody());
      return { plan: parsed.plan, records: parsed.records, quarantined: parsed.quarantined.length };
    },
    async detail(slug) {
      calls.push(`detail:${slug}`);
      if (slug !== "skyways-air-services-ipo") throw new ProviderError("not-found", 404);
      return parseDetail(fixture("detail"));
    },
    async gmpHistory(slug) {
      calls.push(`gmp-history:${slug}`);
      if (options.historyError) throw options.historyError;
      return parseGmpHistory(fixture("gmp-history"));
    },
    async subscription(slug) {
      calls.push(`subscription:${slug}`);
      if (options.subscriptionError) throw options.subscriptionError;
      return parseSubscription(fixture("subscription"));
    },
  };
  return { source, calls };
}

const LISTED_ID = internalIpoId("skyways-air-services-ipo");
const query = { sort: "openDate" as const, dir: "desc" as const, page: 1, pageSize: 10 };

describe("ResearchService", () => {
  it("is unavailable, with no substitute data, when no provider is configured", async () => {
    const service = new ResearchService(null, { freshSeconds: 600, maxStaleSeconds: 3_600 });
    expect(service.configured).toBe(false);
    await expect(service.listIpos(query)).rejects.toMatchObject({ reason: "not-configured" });
    await expect(service.getIpo(LISTED_ID)).rejects.toBeInstanceOf(ResearchUnavailable);
  });

  it("filters, searches, sorts (unannounced dates last) and paginates the catalogue", async () => {
    const { source } = fakeSource();
    const service = new ResearchService(source, { freshSeconds: 600, maxStaleSeconds: 3_600 });
    const all = await service.listIpos(query);
    expect(all.page.items.map((r) => r.provenance.providerRef)).toEqual([
      "sme-example-ipo",
      "varmora-granito-ipo",
      "skyways-air-services-ipo",
    ]);
    expect((await service.listIpos({ ...query, board: "sme" })).page.totalItems).toBe(1);
    expect((await service.listIpos({ ...query, status: "listed" })).page.items[0]!.id).toBe(LISTED_ID);
    expect((await service.listIpos({ ...query, search: "GRANITO" })).page.totalItems).toBe(1);
    const paged = await service.listIpos({ ...query, pageSize: 2, page: 2 });
    expect(paged.page).toMatchObject({ page: 2, pageSize: 2, totalItems: 3, totalPages: 2 });
    expect(paged.source).toMatchObject({ provider: "ipoguru", plan: "standard", stale: false, quarantined: 0 });
  });

  it("serves from cache inside the freshness window and single-flights concurrent refreshes", async () => {
    let now = 1_000_000;
    const { source, calls } = fakeSource();
    const service = new ResearchService(source, { freshSeconds: 600, maxStaleSeconds: 3_600, now: () => now });
    await Promise.all([service.listIpos(query), service.listIpos(query), service.listIpos(query)]);
    expect(calls.filter((c) => c === "catalogue")).toHaveLength(1);
    now += 599_000;
    await service.listIpos(query);
    expect(calls.filter((c) => c === "catalogue")).toHaveLength(1);
    now += 2_000;
    await service.listIpos(query);
    expect(calls.filter((c) => c === "catalogue")).toHaveLength(2);
  });

  it("serves a bounded, flagged stale copy while the provider fails, then becomes unavailable", async () => {
    let now = 1_000_000;
    const options: FakeOptions = {};
    const { source } = fakeSource(options);
    const service = new ResearchService(source, { freshSeconds: 600, maxStaleSeconds: 3_600, now: () => now });
    const fresh = await service.listIpos(query);
    options.failCatalogue = true;
    now += 700_000;
    const stale = await service.listIpos(query);
    expect(stale.source.stale).toBe(true);
    expect(stale.source.fetchedAt).toBe(fresh.source.fetchedAt);
    now += 3_600_000;
    await expect(service.listIpos(query)).rejects.toMatchObject({ reason: "upstream" });
  });

  it("returns detail with history and subscription sections", async () => {
    const { source } = fakeSource();
    const service = new ResearchService(source, { freshSeconds: 600, maxStaleSeconds: 3_600 });
    const { record } = await service.getIpo(LISTED_ID);
    expect(record.id).toBe(LISTED_ID);
    expect(record.gmpHistory).toEqual({
      status: "available",
      value: [{ date: "2026-08-31", premiumPaise: 3_200, percentage: "23.19" }],
    });
    expect(record.subscription.status).toBe("available");
  });

  it("reports sections outside the plan as not-in-plan and failures as unavailable, never as empty data", async () => {
    const { source } = fakeSource({
      historyError: new ProviderError("plan", 402, "plan_upgrade_required"),
      subscriptionError: new ProviderError("timeout"),
    });
    const service = new ResearchService(source, { freshSeconds: 600, maxStaleSeconds: 3_600 });
    const { record } = await service.getIpo(LISTED_ID);
    expect(record.gmpHistory).toEqual({ status: "not-in-plan" });
    expect(record.subscription).toEqual({ status: "unavailable" });
  });

  it("reports unknown ids as not found without calling the detail endpoint", async () => {
    const { source, calls } = fakeSource();
    const service = new ResearchService(source, { freshSeconds: 600, maxStaleSeconds: 3_600 });
    await expect(service.getIpo(internalIpoId("unknown-ipo"))).rejects.toMatchObject({ name: "ResearchNotFound" });
    expect(calls.some((c) => c.startsWith("detail:"))).toBe(false);
  });
});

let current: TestApp | undefined;
afterEach(async () => {
  if (current) {
    await current.app.close();
    await current.pool.end().catch(() => undefined);
    current = undefined;
  }
});

function appWith(source: ResearchSource | null): TestApp {
  current = createTestApp({
    research: new ResearchService(source, { freshSeconds: 600, maxStaleSeconds: 3_600 }),
  });
  return current;
}

function problemSlug(body: string): string {
  return String((JSON.parse(body) as { type: string }).type).replace(PROBLEM_BASE, "");
}

describe("research routes", () => {
  it("require service authentication", async () => {
    const t = appWith(fakeSource().source);
    for (const url of ["/v1/research/ipos", `/v1/research/ipos/${LISTED_ID}`]) {
      const res = await t.app.inject({ method: "GET", url });
      expect(res.statusCode).toBe(401);
    }
  });

  it("answer 503 provider-not-configured when no provider is configured", async () => {
    const t = appWith(null);
    for (const url of ["/v1/research/ipos", `/v1/research/ipos/${LISTED_ID}`]) {
      const res = await t.app.inject({ method: "GET", url, headers: bearer(t.token) });
      expect(res.statusCode).toBe(503);
      expect(problemSlug(res.body)).toBe("provider-not-configured");
    }
  });

  it("answer 503 upstream-unavailable with Retry-After when the provider fails and nothing is cached", async () => {
    const t = appWith(fakeSource({ failCatalogue: true }).source);
    const res = await t.app.inject({ method: "GET", url: "/v1/research/ipos", headers: bearer(t.token) });
    expect(res.statusCode).toBe(503);
    expect(problemSlug(res.body)).toBe("upstream-unavailable");
    expect(res.headers["retry-after"]).toBe("60");
  });

  it("validate the query strictly", async () => {
    const t = appWith(fakeSource().source);
    for (const qs of ["board=debt", "status=draft", "pageSize=51", "page=0", "sort=price", "x=1", "page=1&page=2", `search=${"a".repeat(101)}`]) {
      const res = await t.app.inject({ method: "GET", url: `/v1/research/ipos?${qs}`, headers: bearer(t.token) });
      expect(res.statusCode, qs).toBe(400);
      expect(problemSlug(res.body)).toBe("invalid-query");
    }
  });

  it("return the catalogue with paging and source metadata, never cacheable", async () => {
    const t = appWith(fakeSource().source);
    const res = await t.app.inject({
      method: "GET",
      url: "/v1/research/ipos?board=mainboard&sort=name&dir=asc&pageSize=5",
      headers: bearer(t.token),
    });
    expect(res.statusCode).toBe(200);
    expect(res.headers["cache-control"]).toBe("no-store");
    const body = JSON.parse(res.body) as { data: Array<{ name: string }>; page: unknown; source: Record<string, unknown> };
    expect(body.data.map((r) => r.name)).toEqual(["Skyways Air Services", "Varmora Granito"]);
    expect(body.page).toEqual({ page: 1, pageSize: 5, totalItems: 2, totalPages: 1 });
    expect(body.source).toMatchObject({
      provider: "ipoguru",
      providerName: "IPO Guru",
      attributionUrl: "https://www.ipoguru.in",
      stale: false,
      plan: "standard",
      quarantined: 0,
    });
    expect(typeof body.source.fetchedAt).toBe("string");
  });

  it("serve lifecycle and board counts with their coverage window", async () => {
    const t = appWith(fakeSource().source);
    const res = await t.app.inject({ method: "GET", url: "/v1/research/summary", headers: bearer(t.token) });
    expect(res.statusCode).toBe(200);
    const body = JSON.parse(res.body) as { data: Record<string, unknown> };
    expect(body.data).toEqual({
      total: 3,
      byStatus: { upcoming: 1, open: 1, closed: 0, listed: 1 },
      byBoard: { mainboard: 2, sme: 1 },
      withGmp: 2,
      coverage: "test coverage window",
    });
  });

  it("filter to records with GMP and sort by GMP percentage, highest first", async () => {
    const t = appWith(fakeSource().source);
    const res = await t.app.inject({ method: "GET", url: "/v1/research/ipos?hasGmp=true&sort=gmpPercent", headers: bearer(t.token) });
    expect(res.statusCode).toBe(200);
    const body = JSON.parse(res.body) as { data: Array<{ gmp: unknown }> };
    expect(body.data).toHaveLength(2);
    expect(body.data.every((r) => r.gmp !== null)).toBe(true);
    const bad = await t.app.inject({ method: "GET", url: "/v1/research/ipos?hasGmp=yes", headers: bearer(t.token) });
    expect(bad.statusCode).toBe(400);
  });

  it("return one IPO by internal id, and 404 for unknown or malformed ids", async () => {
    const t = appWith(fakeSource().source);
    const ok = await t.app.inject({ method: "GET", url: `/v1/research/ipos/${LISTED_ID}`, headers: bearer(t.token) });
    expect(ok.statusCode).toBe(200);
    const body = JSON.parse(ok.body) as { data: Record<string, unknown> };
    expect(body.data).toMatchObject({ id: LISTED_ID, name: "Skyways Air Services", status: "listed" });
    for (const id of [internalIpoId("unknown-ipo"), "skyways-air-services-ipo", "ipo_" + "A".repeat(20)]) {
      const res = await t.app.inject({ method: "GET", url: `/v1/research/ipos/${id}`, headers: bearer(t.token) });
      expect(res.statusCode, id).toBe(404);
      expect(res.body).not.toContain(id);
    }
  });
});
