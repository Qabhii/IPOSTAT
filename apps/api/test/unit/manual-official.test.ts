/** Rules for facts transcribed from official documents. Issuers and values are invented. */
import { mkdtemp, writeFile } from "node:fs/promises";
import { tmpdir } from "node:os";
import path from "node:path";
import { describe, expect, it } from "vitest";
import { createOfficialImport, toRecord } from "../../src/modules/ingest/manual-official.ts";

const ctx = { issuerHosts: ["example-issuer.in"], transcribedOn: "2026-12-24" };
const documents = { p: "https://www.sebi.gov.in/filings/example.html" };
type Facts = Record<string, [string | null, string, string]>;
const issue = (facts: Facts, docs: Record<string, string> = documents) => ({ ref: "example", company: "Example Limited", board: "sme" as const, documents: docs, facts });
const check = (facts: Facts, docs?: Record<string, string>) => {
  const r = toRecord(issue(facts, docs), ctx);
  return "issues" in r ? r.issues : r.observations;
};

describe("toRecord", () => {
  it("converts values exactly and keeps the citation", () => {
    expect(check({ "issue.price": ["84.50", "p", "Cover page"], "issue.size_crore": ["3672.803", "p", "p. 1"], "market.close_price@2026-12-23": ["90", "p", "x"], "subscription.times:QIB": ["1.25", "p", "x"] })).toEqual([
      { fieldId: "issue.price", state: "available", int: 8450, sourceUrl: documents.p, sourceLocator: "Cover page" },
      { fieldId: "issue.size_crore", state: "available", num: "3672.803", sourceUrl: documents.p, sourceLocator: "p. 1" },
      { fieldId: "market.close_price", seriesKey: "2026-12-23", state: "available", int: 9000, sourceUrl: documents.p, sourceLocator: "x" },
      { fieldId: "subscription.times", dimensionKey: "QIB", state: "available", num: "1.25", sourceUrl: documents.p, sourceLocator: "x" },
    ]);
  });

  it("stores a checked but missing value as unavailable, and never accepts zero for a price", () => {
    expect(check({ "lot.shares": [null, "p", "Not stated"] })).toMatchObject([{ state: "unavailable" }]);
    expect(check({ "issue.price": ["0", "p", "x"] })).toEqual(["invalid_paise"]);
    expect(check({ "lot.shares": ["0", "p", "x"] })).toEqual(["invalid_count"]);
  });

  it.each<[string, Facts, string]>([
    ["impossible date", { "schedule.open_date": ["2026-02-30", "p", "x"] }, "invalid_date"],
    ["close before open", { "schedule.open_date": ["2026-12-10", "p", "x"], "schedule.close_date": ["2026-12-09", "p", "x"] }, "close_before_open"],
    ["listing before close", { "schedule.close_date": ["2026-12-10", "p", "x"], "schedule.listing_date": ["2026-12-09", "p", "x"] }, "schedule-listing-date_before_close"],
    ["event that has not happened", { "event.closed_date": ["2026-12-25", "p", "x"] }, "event_in_future"],
    ["price outside the band", { "price_band.low": ["80", "p", "x"], "price_band.high": ["84", "p", "x"], "issue.price": ["85", "p", "x"] }, "price_outside_band"],
    ["half a band", { "price_band.low": ["80", "p", "x"] }, "incomplete_price_band"],
    ["grey market premium", { "gmp.value": ["10", "p", "x"] }, "unknown_field"],
    ["closing price without a day", { "market.close_price": ["10", "p", "x"] }, "trading_date_mismatch"],
    ["unknown document", { "issue.price": ["10", "q", "x"] }, "citation_not_official"],
  ])("quarantines the issue: %s", (_name, facts, code) => expect(check(facts)).toEqual([code]));

  it("accepts citations only from official or named issuer hosts over https", () => {
    const f: Facts = { "issue.price": ["10", "p", "x"] };
    for (const url of ["http://www.sebi.gov.in/a", "https://sebi.gov.in.evil.example/a", "https://news.example/a", "https://u@www.sebi.gov.in/a"]) expect(check(f, { p: url }), url).toEqual(["citation_not_official"]);
    expect(check(f, { p: "https://www.example-issuer.in/ir/doc.pdf" })).toHaveLength(1);
  });
});

describe("createOfficialImport", () => {
  const importFile = async (body: unknown) => {
    const file = path.join(await mkdtemp(path.join(tmpdir(), "ipostat-import-")), "f.json");
    await writeFile(file, typeof body === "string" ? body : JSON.stringify(body));
    return createOfficialImport({ path: file, now: () => new Date("2026-12-24T06:00:00Z") }).collect({ signal: new AbortController().signal });
  };
  const head = { schema: "ipostat.official-import/1", transcribedBy: "tester", transcribedOn: "2026-12-24" };

  it("returns valid issues and quarantines the others", async () => {
    const batch = await importFile({ ...head, issues: [issue({ "issue.price": ["10", "p", "x"] }), { ...issue({ "issue.price": ["-1", "p", "x"] }), ref: "bad" }] });
    expect(batch.records.map((r) => r.providerRef)).toEqual(["example"]);
    expect(batch.quarantined).toEqual([{ providerRef: "bad", issues: ["invalid_paise"] }]);
  });

  it("refuses malformed files, unknown keys, repeated refs and future transcriptions", async () => {
    const good = issue({});
    await expect(importFile("{")).rejects.toMatchObject({ errorClass: "invalid_import_file" });
    await expect(importFile({ ...head, issues: [{ ...good, gmp: 1 }] })).rejects.toMatchObject({ errorClass: "invalid_import_file" });
    await expect(importFile({ ...head, issues: [good, good] })).rejects.toMatchObject({ errorClass: "duplicate_issue_ref" });
    await expect(importFile({ ...head, transcribedOn: "2026-12-25", issues: [good] })).rejects.toMatchObject({ errorClass: "transcribed_in_future" });
  });
});
