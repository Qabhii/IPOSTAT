import { readFileSync } from "node:fs";
import { describe, expect, it } from "vitest";
import { createIpoGuruCollector } from "../../../src/modules/legacy-gmp/ipoguru/collector.ts";
import { ProviderError } from "../../../src/modules/legacy-gmp/ipoguru/client.ts";
import { CollectionFailed } from "../../../src/modules/ingest/types.ts";

const catalogue = JSON.parse(readFileSync(new URL("../../fixtures/ipoguru/catalogue.json", import.meta.url), "utf8")) as unknown;
const NOW = new Date("2026-12-09T06:00:00Z");
const ctx = { signal: new AbortController().signal };

describe("ipoguru collector", () => {
  it("maps validated catalogue rows to neutral observations with provenance", async () => {
    const provider = createIpoGuruCollector({ client: { catalogue: async () => ({ body: catalogue, plan: "standard", remainingToday: 10 }) }, catalogueMonths: 6, now: () => NOW });
    expect(provider).toMatchObject({ sourceId: "src_ipoguru", billable: false, dailySlot: true });
    const batch = await provider.collect(ctx);
    expect(batch.records.length).toBeGreaterThan(0);
    for (const r of batch.records) {
      expect(r.providerRef).toMatch(/^[a-z0-9-]+$/);
      expect(r.observations.some((o) => o.fieldId === "lifecycle.status")).toBe(true);
      // An unpublished GMP is stored as unavailable, never as zero.
      for (const o of r.observations.filter((x) => x.state === "unavailable")) expect(o).not.toHaveProperty("int");
    }
  });

  it("reports provider failures as fixed error classes, never provider text", async () => {
    const provider = createIpoGuruCollector({ client: { catalogue: async () => { throw new ProviderError("rate-limited", 429); } }, catalogueMonths: 6 });
    await expect(provider.collect(ctx)).rejects.toMatchObject({ errorClass: "ipoguru_rate_limited" });
    const bad = createIpoGuruCollector({ client: { catalogue: async () => ({ body: { nope: true }, plan: null, remainingToday: null }) }, catalogueMonths: 6 });
    await expect(bad.collect(ctx)).rejects.toBeInstanceOf(CollectionFailed);
  });
});
