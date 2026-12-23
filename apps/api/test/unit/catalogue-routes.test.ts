/** Catalogue routes over an in-test reader; the reader itself is tested against PostgreSQL. */
import { afterEach, describe, expect, it } from "vitest";
import { PROBLEM_BASE } from "../../src/http/problem.ts";
import type { FilingRecord, IpoRecord, SourceMeta } from "../../src/modules/catalogue/domain.ts";
import { compareRecords, deriveStatus, INTERNAL_IPO_ID, paginate, ResearchNotFound, ResearchUnavailable, type CatalogueQuery, type FilingsQuery, type ResearchReader } from "../../src/modules/catalogue/query.ts";
import { canonicalIpoId } from "../../src/modules/ingest/identity.ts";
import { bearer, createTestApp, type TestApp } from "../support/app.ts";

const ID = canonicalIpoId("mainboard", "example");
const source: SourceMeta = { provider: "official_documents", providerName: "Official offer documents", attributionUrl: "https://www.sebi.gov.in/", fetchedAt: "2026-12-24T06:00:00.000Z", stale: false, quarantined: 0 };
const record = { id: ID, name: "Example Limited", board: "mainboard", status: "open", openDate: "2026-12-22", closeDate: "2026-12-24" } as IpoRecord;
const filing = { type: "rhp", company: "Example Limited", ipoId: ID } as FilingRecord;

let current: TestApp | undefined;
let asked: Array<CatalogueQuery | FilingsQuery> = [];
afterEach(async () => {
  asked = [];
  await current?.app.close();
  await current?.pool.end().catch(() => undefined);
  current = undefined;
});

function app(overrides: Partial<ResearchReader> = {}): TestApp {
  current = createTestApp({
    research: {
      listIpos: async (q) => (asked.push(q), { page: paginate([record], q.page, q.pageSize), source }),
      listFilings: async (q) => (asked.push(q), { page: paginate([filing], q.page, q.pageSize), source }),
      summary: async () => ({ summary: { total: 1, byStatus: { upcoming: 0, open: 1, closed: 0, listed: 0 }, byBoard: { mainboard: 1, sme: 0 }, coverage: "test" }, source }),
      getIpo: async (id) => {
        if (id !== ID) throw new ResearchNotFound();
        return { record: record as never, source };
      },
      ...overrides,
    },
  });
  return current;
}
const get = (t: TestApp, url: string, auth = true) => t.app.inject({ method: "GET", url, ...(auth ? { headers: bearer(t.token) } : {}) });
const slug = (body: string) => String((JSON.parse(body) as { type: string }).type).replace(PROBLEM_BASE, "");
const ROUTES = ["/v1/research/ipos", `/v1/research/ipos/${ID}`, "/v1/research/summary", "/v1/research/filings"];

describe("catalogue routes", () => {
  it("require service authentication", async () => {
    const t = app();
    for (const url of ROUTES) expect((await get(t, url, false)).statusCode, url).toBe(401);
  });

  it("answer 503 with no substitute data while nothing verified is stored", async () => {
    current = createTestApp();
    for (const url of ROUTES) {
      const res = await get(current, url);
      expect(res.statusCode, url).toBe(503);
      expect(slug(res.body)).toBe("provider-not-configured");
    }
    await current.app.close();
    const t = app({ summary: async () => Promise.reject(new ResearchUnavailable("upstream")) });
    const res = await get(t, "/v1/research/summary");
    expect(slug(res.body)).toBe("upstream-unavailable");
    expect(res.headers["retry-after"]).toBe("60");
  });

  it("validate the query strictly, and no longer accept grey market parameters", async () => {
    const t = app();
    for (const qs of ["board=debt", "status=draft", "pageSize=51", "page=0", "sort=price", "sort=gmpPercent", "hasGmp=true", "x=1", "page=1&page=2", `search=${"a".repeat(101)}`]) {
      const res = await get(t, `/v1/research/ipos?${qs}`);
      expect(res.statusCode, qs).toBe(400);
      expect(slug(res.body)).toBe("invalid-query");
    }
    expect((await get(t, "/v1/research/filings?stage=listed")).statusCode).toBe(400);
  });

  it("return records and filings with paging and source, never cacheable", async () => {
    const t = app();
    const res = await get(t, "/v1/research/ipos?board=sme&search=%20exa%20%20mple&pageSize=5");
    expect(res.statusCode).toBe(200);
    expect(res.headers["cache-control"]).toBe("no-store");
    expect(res.json()).toEqual({ data: [record], page: { page: 1, pageSize: 5, totalItems: 1, totalPages: 1 }, source });
    const filings = await get(t, "/v1/research/filings?stage=rhp");
    expect(filings.json()).toMatchObject({ data: [{ company: "Example Limited", ipoId: ID }], page: { pageSize: 20 } });
    expect(asked).toMatchObject([{ board: "sme", search: "exa mple", sort: "openDate", dir: "desc" }, { stage: "rhp", page: 1 }]);
  });

  it("answer 404 for unknown and malformed ids without echoing them", async () => {
    const t = app();
    expect((await get(t, `/v1/research/ipos/${ID}`)).statusCode).toBe(200);
    for (const id of [canonicalIpoId("sme", "other"), "example-ipo", "ipo_" + "A".repeat(20)]) {
      const res = await get(t, `/v1/research/ipos/${id}`);
      expect(res.statusCode, id).toBe(404);
      expect(res.body).not.toContain(id);
    }
  });
});

describe("catalogue rules", () => {
  it("derives status from dates and never assumes a listing", () => {
    const d = { open: "2026-12-10", close: "2026-12-14", listingConfirmed: false };
    expect(deriveStatus(d, "2026-12-09")).toBe("upcoming");
    expect(deriveStatus(d, "2026-12-10")).toBe("open");
    expect(deriveStatus(d, "2026-12-14")).toBe("open");
    expect(deriveStatus(d, "2027-02-01")).toBe("closed");
    expect(deriveStatus({ ...d, listingConfirmed: true }, "2026-12-20")).toBe("listed");
    expect(deriveStatus({ open: null, close: null, listingConfirmed: false }, "2026-12-20")).toBe("upcoming");
  });

  it("sorts unknown dates last in both directions", () => {
    const rows = [{ ...record, name: "b", openDate: null }, { ...record, name: "a", openDate: "2026-12-01" }, { ...record, name: "c", openDate: "2026-12-05" }];
    const order = (dir: "asc" | "desc") => [...rows].sort((a, b) => compareRecords(a, b, "openDate", dir)).map((r) => r.name).join("");
    expect(order("asc")).toBe("acb");
    expect(order("desc")).toBe("cab");
  });

  it("uses the id format the ingestion layer produces", () => expect(ID).toMatch(INTERNAL_IPO_ID));
});
