import { describe, expect, it, vi } from "vitest";
import { normalizeRow, normalizeRows, parseUpdatedOn } from "../../../src/modules/legacy-gmp/apify/normalize.ts";
import { createApifyProvider } from "../../../src/modules/legacy-gmp/apify/provider.ts";
import { CollectionFailed, CollectionUncertain } from "../../../src/modules/ingest/types.ts";

const NOW = new Date("2026-12-09T06:00:00Z");
const TOKEN = "apify_api_SYNTHETIC_TEST_TOKEN_0000";

const row = (over: Record<string, unknown> = {}) => ({
  reportType: "gmp",
  ipoName: "Example Test Ltd",
  slug: "example-test-ipo",
  category: "mainboard",
  status: "O",
  gmp: 12,
  gmpText: "₹12",
  gmpPercent: 5.5,
  issuePrice: 218,
  lotSize: 68,
  issueSizeCr: 300.5,
  openDate: "2026-12-08",
  closeDate: "2026-12-11",
  updatedOn: "2026-12-09T05:30:00Z",
  ...over,
});

const find = (r: ReturnType<typeof normalizeRow>, id: string) => r.observations.filter((o) => o.fieldId === id);

describe("apify normalize", () => {
  it("stores a real GMP in exact paise with the IST reading day", () => {
    const r = normalizeRow(row(), NOW);
    expect(find(r, "gmp.value")).toEqual([{ state: "available", fieldId: "gmp.value", seriesKey: "2026-12-09", int: 1200, observedAt: "2026-12-09T05:30:00.000Z" }]);
    expect(find(r, "issue.min_investment")[0]?.int).toBe(21800 * 68);
    expect(r.board).toBe("mainboard");
  });

  it("treats the '₹--' placeholder as unavailable, never as a zero premium", () => {
    const r = normalizeRow(row({ gmp: 0, gmpText: "₹--", gmpPercent: 0 }), NOW);
    expect(find(r, "gmp.value")[0]).toMatchObject({ state: "unavailable" });
    expect(find(r, "gmp.value")[0]).not.toHaveProperty("int");
  });

  it("keeps a published zero as zero", () => {
    const r = normalizeRow(row({ gmp: 0, gmpText: "₹0", gmpPercent: 0 }), NOW);
    expect(find(r, "gmp.value")[0]).toMatchObject({ state: "available", int: 0 });
  });

  it("quarantines bad rows with issue codes only", () => {
    const { records, quarantined } = normalizeRows(
      [row(), row({ slug: "BAD SLUG" }), row({ slug: "frac-ipo", issuePrice: 10.555 }), row({ slug: "cat-ipo", category: "weird" }), row()],
      NOW,
    );
    expect(records).toHaveLength(1);
    expect(quarantined.map((q) => q.issues[0])).toEqual(["slug:invalid", "issuePrice:not_exact_rupees", "category:unknown", "slug:duplicate_in_batch"]);
  });
});

function scripted(responses: Array<() => Response | Promise<Response>>) {
  const fn = vi.fn(async () => {
    const next = responses.shift();
    if (!next) throw new Error("unexpected request");
    return next();
  });
  return fn as typeof fn & typeof fetch;
}
const json = (body: unknown, status = 200) => new Response(JSON.stringify(body), { status, headers: { "content-type": "application/json" } });
const base = { token: TOKEN, maxItems: 10, maxChargeUsd: 0.1, sleep: async () => undefined, pollIntervalMs: 1, now: () => NOW };
const ctx = { signal: new AbortController().signal };

describe("apify provider", () => {
  it("starts one capped run, polls, reads the dataset and normalizes", async () => {
    const fetch = scripted([
      () => json({ data: { id: "run1", defaultDatasetId: "ds1" } }, 201),
      () => json({ data: { status: "RUNNING" } }),
      () => json({ data: { status: "SUCCEEDED", usageTotalUsd: 0.03 } }),
      () => json([row()]),
    ]);
    const batch = await createApifyProvider({ ...base, fetch }).collect(ctx);
    expect(batch).toMatchObject({ providerRunId: "run1", providerDatasetId: "ds1", chargedUsd: 0.03 });
    expect(batch.records).toHaveLength(1);
    const [url, init] = fetch.mock.calls[0] as unknown as [string, RequestInit];
    expect(url).toContain("/acts/data_daemon~india-ipo-tracker/runs?maxItems=10&maxTotalChargeUsd=0.1");
    expect((init.headers as Record<string, string>).authorization).toBe(`Bearer ${TOKEN}`);
    expect(JSON.parse(init.body as string)).toMatchObject({ reports: ["gmp"], maxItems: 10 });
  });

  it("never retries the start request: no response is an uncertain outcome", async () => {
    const fetch = scripted([() => Promise.reject(new TypeError("fetch failed"))]);
    await expect(createApifyProvider({ ...base, fetch }).collect(ctx)).rejects.toBeInstanceOf(CollectionUncertain);
    expect(fetch).toHaveBeenCalledTimes(1);
  });

  it("treats a 5xx on start as uncertain and a 4xx as a plain failure; neither retries", async () => {
    const five = scripted([() => json({}, 500)]);
    await expect(createApifyProvider({ ...base, fetch: five }).collect(ctx)).rejects.toBeInstanceOf(CollectionUncertain);
    expect(five).toHaveBeenCalledTimes(1);
    const four = scripted([() => json({}, 401)]);
    await expect(createApifyProvider({ ...base, fetch: four }).collect(ctx)).rejects.toBeInstanceOf(CollectionFailed);
    expect(four).toHaveBeenCalledTimes(1);
  });

  it("aborts a run that does not finish in time and records the doubt", async () => {
    let polls = 0;
    const fetch = vi.fn(async (url: string, init?: RequestInit) => {
      if (init?.method === "POST" && url.includes("/runs?")) return json({ data: { id: "run2", defaultDatasetId: "ds2" } }, 201);
      if (url.endsWith("/abort")) return json({});
      polls += 1;
      return json({ data: { status: "RUNNING" } });
    }) as unknown as typeof globalThis.fetch;
    await expect(createApifyProvider({ ...base, fetch, pollDeadlineMs: 20, pollIntervalMs: 1, sleep: () => new Promise((r) => setTimeout(r, 5)) }).collect(ctx)).rejects.toMatchObject({
      errorClass: "poll_timeout",
      providerRunId: "run2",
    });
    expect(polls).toBeGreaterThan(0);
  });

  it("never puts the token in an error", async () => {
    const fetch = scripted([() => Promise.reject(new Error(`boom ${TOKEN}`))]);
    const err = await createApifyProvider({ ...base, fetch }).collect(ctx).catch((e: unknown) => e);
    expect(String((err as Error).message)).not.toContain(TOKEN);
  });
});

describe("apify response structure observed on 2026-12-08", () => {
  // Shapes taken from the first controlled run: capitalised category, status
  // letters, "8-Dec 16:10" timestamps, placeholder GMP on upcoming issues.
  const upcoming = { reportType: "gmp", ipoName: "Structure Check One Ltd", slug: "structure-check-one-ipo", category: "Mainboard", status: "U", statusLabel: "Upcoming", gmp: 0, gmpText: "₹--", gmpPercent: null, issuePrice: null, lotSize: null, openDate: null, closeDate: null, updatedOn: "8-Dec 16:10" };
  const live = { ...upcoming, ipoName: "Structure Check Two Ltd", slug: "structure-check-two-ipo", category: "SME", status: "O", gmp: 25.5, gmpText: "₹25.5", gmpPercent: 20.08, issuePrice: 127, lotSize: 1000, openDate: "2026-12-08", closeDate: "2026-12-11" };

  it("normalizes an upcoming row with no terms: placeholder GMP is unavailable and no figure is invented", () => {
    const r = normalizeRow(upcoming, NOW);
    expect(r.board).toBe("mainboard");
    expect(find(r, "lifecycle.status")[0]?.text).toBe("upcoming");
    expect(find(r, "gmp.value")[0]).toMatchObject({ state: "unavailable" });
    expect(find(r, "gmp.percent")[0]).toMatchObject({ state: "unavailable" });
    for (const id of ["issue.price", "lot.shares", "issue.min_investment", "schedule.open_date", "schedule.close_date"]) expect(find(r, id)).toEqual([]);
  });

  it("normalizes a live row with a real GMP in exact paise", () => {
    const r = normalizeRow(live, NOW);
    expect(r.board).toBe("sme");
    expect(find(r, "gmp.value")[0]).toMatchObject({ state: "available", int: 2550 });
    expect(find(r, "gmp.percent")[0]).toMatchObject({ num: "20.08" });
  });

  it("reads 'D-Mon HH:MM' as IST, takes the year from the collection day, and never guesses", () => {
    expect(parseUpdatedOn("8-Dec 16:10", NOW)).toBe("2026-12-08T10:40:00.000Z");
    expect(parseUpdatedOn("30-Dec 09:00", NOW)).toBe("2025-12-30T03:30:00.000Z");
    expect(parseUpdatedOn("31-Feb 09:00", NOW)).toBeNull();
    expect(parseUpdatedOn("yesterday", NOW)).toBeNull();
    expect(parseUpdatedOn(null, NOW)).toBeNull();
  });
});
