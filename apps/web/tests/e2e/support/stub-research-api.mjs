#!/usr/bin/env node
/**
 * TEST-ONLY stub of IPO STAT's own research API (apps/api /v1/research/*),
 * started by Playwright for browser tests. It is NOT a provider simulation
 * and is never used outside `playwright test`. Every record is invented and
 * named "Fixture ... Test Ltd". It exists because no authorized provider is
 * connected; real-data evidence must come from the real API, never this.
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
  provider: "ipoguru",
  providerName: "IPO Guru",
  attributionUrl: "https://www.ipoguru.in",
  fetchedAt: "2026-11-23T08:30:00.000Z",
  stale: false,
  plan: "standard",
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
    priceBand: announced ? { minPaise: 10_000 + i * 500, maxPaise: 10_500 + i * 500 } : null,
    issuePricePaise: status === "listed" ? 10_500 + i * 500 : null,
    lotSize: announced ? 100 + i : null,
    minInvestmentPaise: announced ? (10_500 + i * 500) * (100 + i) : null,
    issueSizeCrore: announced ? `${100 + i * 10}.5` : null,
    gmp: i % 4 === 3 ? null : { premiumPaise: (i - 4) * 250, percentage: `${i - 4}`, observedAt: "2026-11-23T07:00:00.000Z" },
    subscriptionTotalTimes: status === "closed" || status === "listed" ? `${i}.25` : null,
    listing: status === "listed" ? { listingPricePaise: 11_000 + i * 500, listingGainPercent: "4.76" } : null,
    provenance: { provider: "ipoguru", providerRef: `fixture-${letter}-test-ipo`, sourceUrl: null },
  };
});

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
    gmpHistory: {
      status: "available",
      value: [
        { date: "2026-11-20", premiumPaise: 500, percentage: "4.76" },
        { date: "2026-11-21", premiumPaise: null, percentage: null },
        { date: "2026-11-22", premiumPaise: 0, percentage: "0" },
        { date: "2026-11-23", premiumPaise: -250, percentage: "-2.38" },
      ],
    },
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
        r.name.toLowerCase().includes(needle) &&
        (q.hasGmp !== "true" || r.gmp !== null),
    ).sort((a, b) => {
      if (sort === "gmpPercent") {
        const ap = a.gmp?.percentage == null ? -Infinity : Number(a.gmp.percentage);
        const bp = b.gmp?.percentage == null ? -Infinity : Number(b.gmp.percentage);
        return sign * (ap - bp);
      }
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
  if (url.pathname === "/v1/research/summary") {
    const byStatus = { upcoming: 0, open: 0, closed: 0, listed: 0 };
    const byBoard = { mainboard: 0, sme: 0 };
    for (const r of IPOS) {
      byStatus[r.status] += 1;
      byBoard[r.board] += 1;
    }
    return send(res, 200, {
      data: { total: IPOS.length, byStatus, byBoard, withGmp: IPOS.filter((r) => r.gmp).length, coverage: "Test-only stub coverage window" },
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
