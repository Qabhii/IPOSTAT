/**
 * Phase 01 against real PostgreSQL 17: filings collection (idempotent,
 * resumable, paused by a refusal), manual facts, identity across sources,
 * document versions and stored copies, and what the catalogue then serves.
 * Issuers are invented; no request leaves the machine.
 */
import { mkdtemp, readFile, writeFile } from "node:fs/promises";
import { tmpdir } from "node:os";
import path from "node:path";
import type pg from "pg";
import { afterEach, beforeEach, describe, expect, it } from "vitest";
import { defaultMigrationsDirectory, migrate } from "../../src/db/migrate.ts";
import { PgResearchService } from "../../src/modules/catalogue/pg-service.ts";
import { storeDocumentFile } from "../../src/modules/documents/store.ts";
import { importSavedList, syncFilings } from "../../src/modules/documents/sync.ts";
import { createOfficialImport } from "../../src/modules/ingest/manual-official.ts";
import { runIngest } from "../../src/modules/ingest/worker.ts";
import { listPage, row } from "../support/sebi-page.ts";
import { createTempDatabase, onDatabase, testRoles, type TempDatabase } from "./support.ts";

const DAY1 = new Date("2026-12-24T06:00:00Z");
const DAY2 = new Date("2026-12-25T06:00:00Z");
let db: TempDatabase;
let loader: pg.Pool;
let reader: pg.Pool;
const roles = testRoles(() => db);

const PAGES = {
  "10": listPage([row("Nov 20, 2026", "Alpha Looms Limited - DRHP", "alpha-drhp"), row("Dec 01, 2026", "Zeta Draft Limited - DRHP", "zeta-drhp")]),
  "11": listPage([row("Dec 10, 2026", "ALPHA LOOMS LTD. - RHP", "alpha-rhp", "Alpha Looms Ltd - Abridged Prospectus"), row("Dec 11, 2026", "Beta Foods Limite - RHP", "beta-rhp")]),
  "12": listPage([row("Dec 22, 2026", "Alpha Looms Limited - Prospectus", "alpha-prospectus")]),
};
type Answer = string | number | Error;
function source(answers: Partial<Record<keyof typeof PAGES, Answer>> = {}) {
  const asked: string[] = [];
  const fetchImpl = (async (url: string) => {
    const id = new URL(url).searchParams.get("smid") as keyof typeof PAGES;
    asked.push(id);
    const a = answers[id] ?? PAGES[id];
    if (a instanceof Error) throw a;
    return typeof a === "number" ? new Response("", { status: a }) : new Response(a);
  }) as unknown as typeof fetch;
  return { asked, fetchImpl };
}
const sync = (s: ReturnType<typeof source>, now = DAY1, extra = {}) => syncFilings(loader, { trigger: "manual", now: () => now, sleep: async () => undefined, fetchImpl: s.fetchImpl, ...extra });

async function rows<T extends pg.QueryResultRow>(sql: string, values: unknown[] = []): Promise<T[]> {
  return (await onDatabase(db, (c) => c.query<T>(sql, values))).rows;
}
const documents = () => rows<{ title: string; last_seen_at: Date }>("SELECT title, last_seen_at FROM ipostat.official_document ORDER BY document_id");

const url = (slug: string) => `https://www.sebi.gov.in/filings/${slug}.html`;
async function importFacts(facts: Record<string, unknown>, now = DAY1, extra: object = {}) {
  const file = path.join(await mkdtemp(path.join(tmpdir(), "ipostat-it-import-")), "f.json");
  const issue = { ref: "alpha", company: "Alpha Looms Limited", board: "sme", documents: { p: url("alpha-prospectus") }, facts };
  await writeFile(file, JSON.stringify({ schema: "ipostat.official-import/1", transcribedBy: "tester", transcribedOn: "2026-12-24", issues: [issue], ...extra }));
  return runIngest(loader, createOfficialImport({ path: file, now: () => now }), { trigger: "manual", monthlyBudgetUsd: 0, now: () => now });
}
const FACTS = {
  "schedule.open_date": ["2026-12-17", "p", "RHP cover"],
  "event.opened_date": ["2026-12-17", "p", "Cover"],
  "event.closed_date": ["2026-12-21", "p", "Cover"],
  "schedule.listing_date": ["2026-12-24", "p", "Timetable"],
  "issue.price": ["84.00", "p", "Cover"],
  "lot.shares": [null, "p", "Not stated"],
};

beforeEach(async () => {
  db = await createTempDatabase();
  await migrate(db.connection, defaultMigrationsDirectory());
  loader = await roles.login("ipostat_loader");
  reader = await roles.login("ipostat_api");
});
afterEach(async () => {
  await loader?.end().catch(() => undefined);
  await reader?.end().catch(() => undefined);
  await db.drop();
  await roles.drop();
});

describe("filings collection", () => {
  it("stores each filing once, however often it is collected", async () => {
    const first = await sync(source());
    expect(first).toMatchObject({ status: "succeeded", streams: [{ stream: "draft", seen: 2, added: 2 }, { stream: "rhp", seen: 3, added: 3 }, { stream: "prospectus", seen: 1, added: 1 }] });
    const before = await documents();
    const again = source();
    expect(await sync(again)).toMatchObject({ status: "skipped", reason: "already_collected_today" });
    expect(again.asked).toEqual([]);
    expect((await sync(source(), DAY2)).streams.map((s) => s.added)).toEqual([0, 0, 0]);
    const after = await documents();
    expect(after.map((d) => d.title)).toEqual(before.map((d) => d.title));
    expect(after.every((d) => d.last_seen_at.getTime() === DAY2.getTime())).toBe(true);
  });

  it("keeps finished streams after an outage and resumes at the unfinished one", async () => {
    const down = source({ "11": new Error("reset") });
    expect(await sync(down)).toMatchObject({ status: "failed", reason: "source_unavailable", streams: [{ stream: "draft" }] });
    expect(await documents()).toHaveLength(2);
    const back = source();
    expect(await sync(back)).toMatchObject({ status: "succeeded" });
    expect(back.asked).toEqual(["11", "12"]);
    expect(await documents()).toHaveLength(6);
  });

  it("recovers a cycle whose process died", async () => {
    await rows("INSERT INTO ipostat.sync_run (source_id, slot_key, trigger, status, started_at) VALUES ('src_sebi_filings', 'daily-2026-12-24-1', 'scheduled', 'started', now())");
    expect(await sync(source())).toMatchObject({ status: "succeeded" });
    expect(await rows("SELECT slot_key, status, error_class FROM ipostat.sync_run ORDER BY sync_run_id")).toEqual([
      { slot_key: "daily-2026-12-24-1", status: "failed", error_class: "interrupted" },
      { slot_key: "daily-2026-12-24-2", status: "succeeded", error_class: null },
    ]);
  });

  it("stops at a refusal and stays paused, also the next day, until a person resumes it", async () => {
    const refused = source({ "10": 530 });
    expect(await sync(refused)).toMatchObject({ status: "failed", reason: "access_refused" });
    expect(refused.asked).toEqual(["10"]);
    const next = source();
    expect(await sync(next, DAY2)).toMatchObject({ status: "skipped", reason: "paused_after_refusal" });
    expect(next.asked).toEqual([]);
    expect(await sync(next, DAY2, { resumeAfterRefusal: true })).toMatchObject({ status: "succeeded" });
  });

  it("stores nothing from a changed page and stops after three attempts a day", async () => {
    for (let i = 0; i < 3; i += 1) expect(await sync(source({ "10": "<html>new design</html>" }))).toMatchObject({ status: "failed", reason: "layout_changed" });
    expect(await sync(source())).toMatchObject({ status: "skipped", reason: "daily_attempts_used" });
    expect(await documents()).toHaveLength(0);
  });

  it("lets only one of two concurrent collections run", async () => {
    const out = await Promise.all([sync(source()), sync(source())]);
    expect(out.map((o) => o.status).sort()).toEqual(["skipped", "succeeded"]);
    expect(await documents()).toHaveLength(6);
  });

  it("backfills from a saved list page, once", async () => {
    await sync(source());
    const older = listPage([row("Nov 05, 2026", "Gamma Steel Limited - RHP", "gamma-rhp"), row("Dec 11, 2026", "Beta Foods Limite - RHP", "beta-rhp")]);
    expect(await importSavedList(loader, older, "rhp", DAY1)).toMatchObject({ status: "succeeded", streams: [{ seen: 2, added: 1 }] });
    expect(await importSavedList(loader, older, "rhp", DAY1)).toMatchObject({ status: "skipped", reason: "file_already_imported" });
    expect(await documents()).toHaveLength(7);
  });
});

describe("identity and versions", () => {
  it("joins one issuer's filings and IPO across spellings and sources", async () => {
    await sync(source());
    await importFacts(FACTS, DAY1, { aliases: [{ name: "Beta Foods Limite", company: "Beta Foods Limited" }] });
    expect(await rows("SELECT display_name FROM ipostat.company c WHERE EXISTS (SELECT 1 FROM ipostat.official_document d WHERE d.company_id = c.company_id) ORDER BY 1")).toEqual([
      { display_name: "Alpha Looms Limited" }, { display_name: "Beta Foods Limited" }, { display_name: "Zeta Draft Limited" },
    ]);
    // The misspelled title still resolves to the same issuer the next day.
    await sync(source(), DAY2);
    expect(await rows("SELECT count(*)::int AS n FROM ipostat.official_document d JOIN ipostat.company c USING (company_id) WHERE c.display_name = 'Beta Foods Limited'")).toEqual([{ n: 1 }]);
    expect(await rows("SELECT count(*)::int AS n FROM ipostat.ipo")).toEqual([{ n: 1 }]);
  });

  it("keeps an earlier version when a document is filed again", async () => {
    await sync(source());
    await sync(source({ "11": listPage([row("Dec 14, 2026", "Alpha Looms Limited - RHP", "alpha-rhp-2")]) }), DAY2);
    const versions = await rows<{ source_url: string; version_no: number }>("SELECT source_url, version_no FROM ipostat_read.official_document WHERE company_name = 'Alpha Looms Limited' AND doc_type = 'rhp' ORDER BY version_no");
    expect(versions).toEqual([{ source_url: url("alpha-rhp"), version_no: 1 }, { source_url: url("alpha-rhp-2"), version_no: 2 }]);
  });

  it("stores a copy only when permitted, by content, keeping every version", async () => {
    await sync(source());
    const root = await mkdtemp(path.join(tmpdir(), "ipostat-it-store-"));
    const pdf = (s: string) => Buffer.from(`%PDF-1.7 ${s}`);
    expect(await storeDocumentFile(loader, root, 1, pdf("a"), "manual_import")).toEqual({ status: "refused", reason: "file_storage_not_permitted" });
    await rows("UPDATE ipostat.source SET file_storage_status = 'permitted' WHERE source_id = 'src_sebi_filings'");
    const a = await storeDocumentFile(loader, root, 1, pdf("a"), "manual_import");
    expect(a).toMatchObject({ status: "stored", version: 1 });
    expect(await storeDocumentFile(loader, root, 1, pdf("a"), "manual_import")).toMatchObject({ status: "unchanged", version: 1 });
    expect(await storeDocumentFile(loader, root, 1, pdf("b"), "manual_import")).toMatchObject({ status: "stored", version: 2 });
    expect(await storeDocumentFile(loader, root, 1, Buffer.from("<html>"), "manual_import")).toEqual({ status: "refused", reason: "not_a_pdf" });
    const [first] = await rows<{ storage_path: string }>("SELECT storage_path FROM ipostat.document_file WHERE version_no = 1");
    expect((await readFile(path.join(root, first!.storage_path))).equals(pdf("a"))).toBe(true);
    await expect(rows("DELETE FROM ipostat.document_file")).rejects.toMatchObject({ code: "42501" });
  });
});

describe("catalogue over official data", () => {
  const service = (now = DAY1) => new PgResearchService(reader, { staleAfterHours: 36, now: () => now });

  it("serves facts with their basis, citations and documents, and does not assume a listing", async () => {
    await sync(source());
    expect(await importFacts(FACTS)).toMatchObject({ status: "succeeded", persisted: { ipos: 1, recordsQuarantined: 0 } });
    const { page } = await service(new Date("2027-01-05T06:00:00Z")).listIpos({ sort: "openDate", dir: "desc", page: 1, pageSize: 10 });
    // Only an issue with verified terms is an IPO: filings alone never become offerings.
    expect(page.totalItems).toBe(1);
    expect(page.items[0]).toMatchObject({
      name: "Alpha Looms Limited", board: "sme", status: "closed", listingConfirmed: false,
      openDate: "2026-12-17", closeDate: "2026-12-21", listingDate: "2026-12-24",
      dateBasis: { open: "confirmed", close: "confirmed", allotment: null, listing: "scheduled" },
      issuePricePaise: 8400, lotSize: null, lastClose: null, listing: null,
    });
    const { record } = await service().getIpo(page.items[0]!.id);
    expect(record.documents.map((d) => d.type)).toEqual(["prospectus", "abridged_prospectus", "rhp", "drhp"]);
    expect(record.documents.every((d) => d.acquisition === "linked")).toBe(true);
    expect(record.citations).toContainEqual({ field: "issue.price", url: url("alpha-prospectus"), locator: "Cover" });
    expect(record.citations.some((c) => c.field === "lot.shares")).toBe(false);
  });

  it("records a correction as a revision and a repeat as nothing new", async () => {
    await importFacts(FACTS);
    const n = () => rows<{ n: number }>("SELECT count(*)::int AS n FROM ipostat.observation").then((r) => r[0]!.n);
    const before = await n();
    expect(await importFacts(FACTS, new Date(DAY1.getTime() + 1_000))).toMatchObject({ reason: "duplicate_batch" });
    expect(await n()).toBe(before);
    await importFacts({ ...FACTS, "issue.price": ["85.00", "p", "Cover"] }, new Date(DAY1.getTime() + 2_000));
    expect(await n()).toBe(before + 1);
    const id = (await rows<{ ipo_id: string }>("SELECT ipo_id FROM ipostat.ipo"))[0]!.ipo_id;
    expect((await service().getIpo(id)).record.issuePricePaise).toBe(8500);
  });

  it("shows a listing price and the latest close with its trading day", async () => {
    await importFacts({ ...FACTS, "event.listed_date": ["2026-12-24", "p", "x"], "listing.price": ["90", "p", "x"], "market.close_price@2026-12-23": ["1", "p", "x"], "market.close_price@2026-12-24": ["91.5", "p", "x"] });
    const { page } = await service().listIpos({ sort: "name", dir: "asc", page: 1, pageSize: 10 });
    expect(page.items[0]).toMatchObject({ status: "listed", listingConfirmed: true, dateBasis: { listing: "confirmed" }, lastClose: { pricePaise: 9150, tradingDate: "2026-12-24" } });
  });

  it("keeps serving filings after the source fails, and searches them literally", async () => {
    await sync(source());
    await sync(source({ "10": 530 }), DAY2);
    const q = { page: 1, pageSize: 10 };
    const all = await service(new Date(Date.now() + 40 * 3_600_000)).listFilings(q);
    expect(all.page.totalItems).toBe(6);
    expect(all.source).toMatchObject({ provider: "sebi_filings", stale: true });
    expect((await service().listFilings({ ...q, stage: "draft" })).page.items.map((f) => [f.company, f.ipoId])).toEqual([["Zeta Draft Limited", null], ["Alpha Looms Limited", null]]);
    expect((await service().listFilings({ ...q, search: "%" })).page.totalItems).toBe(0);
    expect((await service().listFilings({ ...q, search: "beta" })).page.totalItems).toBe(1);
  });
});
