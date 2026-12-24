#!/usr/bin/env node
/**
 * TEST-ONLY stub of IPO STAT's own research API (apps/api /v1/research/*),
 * started by Playwright for browser tests. It is NOT a provider simulation
 * and is never used outside `playwright test`. Every record is invented and
 * named "Fixture ... Test Ltd". It exists so browser tests never depend on live data; real-data evidence must come from the real API, never this.
 *
 * Test hooks: catalogue search "upstream-down" and detail id
 * ipo_zzzzzzzzzzzzzzzzzzzz answer 503 upstream-unavailable; search
 * "provider-unconfigured" answers 503 provider-not-configured; search
 * "api-error" answers 500.
 */
import { createServer } from "node:http";

const PORT = Number(process.env.STUB_RESEARCH_PORT ?? 4199);
const TOKEN = process.env.STUB_RESEARCH_TOKEN ?? "";
if (TOKEN.length < 32) throw new Error("STUB_RESEARCH_TOKEN must be set (>= 32 chars)");

const SOURCE = {
  provider: "official_documents",
  providerName: "Offer documents filed with SEBI",
  attributionUrl: "https://www.sebi.gov.in/filings/public-issues.html",
  fetchedAt: "2026-11-23T08:30:00.000Z",
  stale: false,
  quarantined: 0,
};

const ALPHABET = "abcdefghijklmnopqrstuvwxyz";
const STATUSES = ["open", "upcoming", "closed", "listed"];
const IPOS = Array.from({ length: 12 }, (_, i) => {
  const letter = ALPHABET[i];
  const board = i % 3 === 2 ? "sme" : "mainboard";
  const status = STATUSES[i % 4];
  const day = String(5 + i).padStart(2, "0");
  const announced = !(status === "upcoming" && i % 8 === 1);
  return {
    id: `ipo_${letter.repeat(20)}`,
    name: `Fixture ${letter.toUpperCase()}${["lpha", "ravo", "edar", "elta", "cho", "oxtrot", "olf", "otel", "ndigo", "uliet", "ilo", "ima"][i]} Test Ltd`,
    board,
    status,
    datesAnnounced: announced,
    listingConfirmed: status === "listed",
    openDate: announced ? `2026-11-${day}` : null,
    closeDate: announced ? `2026-11-${String(8 + i).padStart(2, "0")}` : null,
    allotmentDate: null,
    listingDate: status === "listed" ? `2026-11-${String(12 + i).padStart(2, "0")}` : null,
    dateBasis: Object.fromEntries(["open", "close", "allotment", "listing"].map((k) => [k, status === "listed" ? "confirmed" : "scheduled"])),
    priceBand: announced ? { minPaise: 10_000 + i * 500, maxPaise: 10_500 + i * 500 } : null,
    issuePricePaise: status === "listed" ? 10_500 + i * 500 : null,
    lotSize: announced ? 100 + i : null,
    minInvestmentPaise: announced ? (10_500 + i * 500) * (100 + i) : null,
    issueSizeCrore: announced ? `${100 + i * 10}.5` : null,
    subscriptionTotalTimes: status === "closed" || status === "listed" ? `${i}.25` : null,
    listing: status === "listed" ? { listingPricePaise: 11_000 + i * 500, listingGainPercent: "4.76" } : null,
    lastClose: null,
    provenance: { provider: "official_documents", providerRef: `fixture-${letter}-test`, sourceUrl: null },
  };
});

const filingsOf = (ipo) =>
  ["rhp", "drhp"].map((type, n) => ({
    type,
    title: `${ipo.name} - ${type.toUpperCase()}`,
    url: `https://www.sebi.gov.in/filings/public-issues/nov-2026/${ipo.id}-${type}.html`,
    filedOn: n === 0 ? "2026-11-02" : "2026-06-10",
    version: 1,
    acquisition: "linked",
    sourceName: "SEBI",
    firstSeenAt: "2026-11-03T04:00:00.000Z",
    lastSeenAt: "2026-11-23T04:00:00.000Z",
    company: ipo.name,
    ipoId: ipo.id,
  }));

function detailOf(ipo) {
  return {
    ...ipo,
    refundDate: null,
    creditToDematDate: null,
    faceValuePaise: 1_000,
    saleType: "Fresh issue",
    exchanges: "BSE, NSE",
    nseSymbol: null,
    bseScripCode: null,
    isin: null,
    subscription: {
      status: "available",
      value: {
        observedAt: "2026-11-23T12:00:00.000Z",
        categories: [
          { key: "QIB", label: "Qualified Institutional Buyers (QIB)", times: "2.5" },
          { key: "RETAIL", label: "Retail", times: null },
          { key: "TOTAL", label: "Total", times: "1.25" },
        ],
      },
    },
    documents: filingsOf(ipo).map(({ company, ipoId, ...d }) => d),
    citations: [{ field: "schedule.open_date", url: filingsOf(ipo)[0].url, locator: "Cover page" }],
  };
}

function send(res, status, body, type = "application/json") {
  res.writeHead(status, { "content-type": type, "cache-control": "no-store" });
  res.end(JSON.stringify(body));
}
const problem = (res, status, slug) =>
  send(res, status, { type: `https://ipostat.invalid/problems/${slug}`, title: slug, status, detail: slug, instance: "urn:uuid:00000000-0000-0000-0000-000000000000" }, "application/problem+json");

createServer((req, res) => {
  if (req.headers.authorization !== `Bearer ${TOKEN}`) return problem(res, 401, "service-auth-required");
  const url = new URL(req.url ?? "/", "http://stub");
  if (url.pathname === "/v1/research/ipos") {
    const q = Object.fromEntries(url.searchParams);
    if (q.search === "upstream-down") return problem(res, 503, "upstream-unavailable");
    if (q.search === "provider-unconfigured") return problem(res, 503, "provider-not-configured");
    if (q.search === "api-error") return problem(res, 500, "internal");
    const needle = (q.search ?? "").toLowerCase();
    const sort = q.sort ?? "openDate";
    const sign = q.dir === "asc" ? 1 : -1;
    const rows = IPOS.filter(
      (r) =>
        (!q.board || r.board === q.board) &&
        (!q.status || r.status === q.status) &&
        r.name.toLowerCase().includes(needle),
    ).sort((a, b) => {
      const av = a[sort], bv = b[sort];
      if (av === null) return 1;
      if (bv === null) return -1;
      return sign * String(av).localeCompare(String(bv));
    });
    const pageSize = Math.min(50, Number(q.pageSize ?? 10));
    const totalPages = Math.max(1, Math.ceil(rows.length / pageSize));
    const page = Math.min(Math.max(1, Number(q.page ?? 1)), totalPages);
    return send(res, 200, {
      data: rows.slice((page - 1) * pageSize, page * pageSize),
      page: { page, pageSize, totalItems: rows.length, totalPages },
      source: SOURCE,
    });
  }
  if (url.pathname === "/v1/research/filings") {
    const stage = { draft: "drhp", rhp: "rhp", prospectus: "prospectus" }[url.searchParams.get("stage")];
    const rows = IPOS.flatMap(filingsOf).filter((f) => !stage || f.type === stage);
    const pageSize = Math.min(50, Number(url.searchParams.get("pageSize") ?? 20));
    const page = Number(url.searchParams.get("page") ?? 1);
    return send(res, 200, {
      data: rows.slice((page - 1) * pageSize, page * pageSize),
      page: { page, pageSize, totalItems: rows.length, totalPages: Math.max(1, Math.ceil(rows.length / pageSize)) },
      source: SOURCE,
    });
  }
  if (url.pathname === "/v1/research/summary") {
    const byStatus = { upcoming: 0, open: 0, closed: 0, listed: 0 };
    const byBoard = { mainboard: 0, sme: 0 };
    for (const r of IPOS) {
      byStatus[r.status] += 1;
      byBoard[r.board] += 1;
    }
    return send(res, 200, {
      data: { total: IPOS.length, byStatus, byBoard, coverage: "Test-only stub coverage window" },
      source: SOURCE,
    });
  }
  const m = /^\/v1\/research\/ipos\/(ipo_[a-z2-7]{20})$/.exec(url.pathname);
  if (m) {
    if (m[1] === "ipo_zzzzzzzzzzzzzzzzzzzz") return problem(res, 503, "upstream-unavailable");
    const ipo = IPOS.find((r) => r.id === m[1]);
    return ipo ? send(res, 200, { data: detailOf(ipo), source: SOURCE }) : problem(res, 404, "not-found");
  }
  return problem(res, 404, "not-found");
}).listen(PORT, "127.0.0.1");
