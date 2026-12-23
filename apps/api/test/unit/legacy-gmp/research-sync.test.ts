/**
 * Lifecycle-driven sync scheduler with an in-test ResearchSource built from
 * invented, test-only records (no network, fake clock).
 */
import { describe, expect, it } from "vitest";
import { ProviderError } from "../../../src/modules/legacy-gmp/ipoguru/client.ts";
import { IPOGURU_CAPABILITIES } from "../../../src/modules/legacy-gmp/ipoguru/capabilities.ts";
import { internalIpoId } from "../../../src/modules/legacy-gmp/ipoguru/normalize.ts";
import type { IpoRecord, IpoStatus } from "../../../src/modules/legacy-gmp/domain.ts";
import { ResearchService, type ResearchSource } from "../../../src/modules/legacy-gmp/service.ts";
import { DEFAULT_SYNC, ResearchSync, inBiddingWindow } from "../../../src/modules/legacy-gmp/sync.ts";

function record(slug: string, status: IpoStatus): IpoRecord {
  return {
    id: internalIpoId(slug),
    name: `Fixture ${slug} Test Ltd`,
    board: "mainboard",
    status,
    datesAnnounced: true,
    listingConfirmed: status === "listed",
    openDate: "2026-11-20",
    closeDate: "2026-11-25",
    allotmentDate: null,
    listingDate: null,
    priceBand: { minPaise: 10_000, maxPaise: 10_500 },
    issuePricePaise: null,
    lotSize: 100,
    minInvestmentPaise: null,
    issueSizeCrore: null,
    gmp: null,
    subscriptionTotalTimes: null,
    listing: null,
    provenance: { provider: "ipoguru", providerRef: slug, sourceUrl: null },
  };
}

function harness(initial: Record<string, IpoStatus>, remaining: number | null = null) {
  const statuses = { ...initial };
  const calls: string[] = [];
  let failNext: ProviderError | null = null;
  const source: ResearchSource = {
    provider: "ipoguru",
    providerName: "IPO Guru",
    attributionUrl: "https://www.ipoguru.in",
    capabilities: IPOGURU_CAPABILITIES,
    coverage: "test window",
    remainingToday: () => remaining,
    async catalogue() {
      calls.push("catalogue");
      if (failNext) {
        const e = failNext;
        failNext = null;
        throw e;
      }
      return { plan: "standard", records: Object.entries(statuses).map(([s, st]) => record(s, st)), quarantined: 0 };
    },
    async detail(slug) {
      calls.push(`detail:${slug}`);
      const { provenance: _p, ...rest } = record(slug, statuses[slug]!);
      void _p;
      return { plan: "standard", record: { ...rest, provenance: { provider: "ipoguru", providerRef: slug, sourceUrl: null }, refundDate: null, creditToDematDate: null, faceValuePaise: null, saleType: null, exchanges: null, nseSymbol: null, bseScripCode: null } };
    },
    async gmpHistory(slug) {
      calls.push(`gmp-history:${slug}`);
      return [];
    },
    async subscription(slug) {
      calls.push(`subscription:${slug}`);
      return { observedAt: null, categories: [] };
    },
  };
  // Tuesday 24 Nov 2026, 11:00 IST (05:30 UTC): inside the bidding window.
  let now = Date.UTC(2026, 10, 24, 5, 30);
  const service = new ResearchService(source, { freshSeconds: 600, maxStaleSeconds: 3_600, now: () => now });
  const transitions: unknown[] = [];
  const sync = new ResearchSync(service, DEFAULT_SYNC, { now: () => now, events: { transition: (e) => transitions.push(e) } });
  return {
    sync,
    calls,
    statuses,
    transitions,
    advance: (seconds: number) => (now += seconds * 1000),
    failWith: (e: ProviderError) => (failNext = e),
  };
}

describe("ResearchSync", () => {
  it("refreshes the catalogue, then open IPOs' subscription and GMP history; never polls listed IPOs", async () => {
    const h = harness({ "open-a": "open", "upcoming-b": "upcoming", "listed-c": "listed" });
    await h.sync.tick();
    expect(h.calls).toContain("catalogue");
    expect(h.calls).toEqual(expect.arrayContaining(["subscription:open-a", "gmp-history:open-a", "detail:open-a"]));
    expect(h.calls.some((c) => c.endsWith(":listed-c"))).toBe(false);
    expect(h.calls.some((c) => c.endsWith(":upcoming-b"))).toBe(false); // covered by the bulk catalogue
  });

  it("does not repeat work before it is due", async () => {
    const h = harness({ "open-a": "open" });
    await h.sync.tick();
    const first = h.calls.length;
    h.advance(300);
    await h.sync.tick();
    expect(h.calls.length).toBe(first);
    h.advance(700);
    await h.sync.tick();
    expect(h.calls.filter((c) => c === "subscription:open-a")).toHaveLength(2);
    expect(h.calls.filter((c) => c === "detail:open-a")).toHaveLength(1); // static detail: 6-hourly
  });

  it("reconciles once when an IPO closes, then only checks for listing confirmation", async () => {
    const h = harness({ "ipo-a": "open" });
    await h.sync.tick();
    h.statuses["ipo-a"] = "closed";
    h.advance(1_000);
    h.calls.length = 0;
    await h.sync.tick();
    expect(h.transitions).toEqual([{ providerRef: "ipo-a", from: "open", to: "closed" }]);
    expect(h.calls).toEqual(expect.arrayContaining(["catalogue", "detail:ipo-a", "subscription:ipo-a"]));
    h.advance(1_000);
    h.calls.length = 0;
    await h.sync.tick();
    expect(h.calls.filter((c) => c.startsWith("subscription:"))).toEqual([]);
  });

  it("caps tasks per tick so many simultaneous openings never burst", async () => {
    const many = Object.fromEntries(Array.from({ length: 10 }, (_, i) => [`open-${i}`, "open" as const]));
    const h = harness(many);
    const ran = await h.sync.tick();
    expect(ran.length).toBeLessThanOrEqual(DEFAULT_SYNC.maxTasksPerTick + 1); // + the catalogue task
  });

  it("keeps the daily-quota reserve for discovery: only the catalogue runs when quota is low", async () => {
    const h = harness({ "open-a": "open" }, 10);
    const ran = await h.sync.tick();
    expect(ran).toEqual(["catalogue"]);
  });

  it("pauses after quota or key errors instead of hammering the provider", async () => {
    const h = harness({ "open-a": "open" });
    h.failWith(new ProviderError("quota", 429, "daily_quota_reached"));
    await h.sync.tick();
    h.advance(120);
    expect(await h.sync.tick()).toEqual([]);
    h.advance(3_600);
    expect(await h.sync.tick()).toContain("catalogue");
  });

  it("does not poll open-IPO subscription outside the bidding window", async () => {
    // Sunday 22 Nov 2026 11:00 IST.
    expect(inBiddingWindow(Date.UTC(2026, 10, 22, 5, 30))).toBe(false);
    expect(inBiddingWindow(Date.UTC(2026, 10, 24, 5, 30))).toBe(true);
    expect(inBiddingWindow(Date.UTC(2026, 10, 24, 15, 0))).toBe(false); // 20:30 IST
  });
});
