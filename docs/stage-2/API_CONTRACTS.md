# Stage 2 — public research API contracts (PROPOSED)

**Status:** PROPOSED. Read-only, public, unauthenticated research API, served by `apps/api` and consumed server-side by `apps/web`. No write endpoints are public. Internal operator operations are a CLI in Stage 2.

**Versioning:**
- The path prefix is `/v1`. Changes within v1 are additive only; a breaking change means `/v2`.
- Schemas live in a new `packages/research-contracts` (Zod) and are published as an OpenAPI 3.1 document generated from them.
- The existing synthetic `packages/contracts` is unchanged.

## 1. Conventions

| Topic | Rule |
| --- | --- |
| Format | JSON, UTF-8, `camelCase` |
| IDs | IPO `id` is an opaque UUID; `slug` is a readable alias (both resolve) |
| Dates | Market calendar dates are `"YYYY-MM-DD"`, meaning Asia/Kolkata calendar dates. Instants are RFC 3339 with an offset (`"2026-11-05T10:30:00+05:30"`). |
| Prices per share | `{ "paise": 22200, "display": "₹222.00" }`; `paise` is an integer JSON number (per-share values are far below 2^53) |
| Amounts (issue size, revenue, PAT) | `{ "paise": "278700000000000", "display": "₹27,870 crore" }`; `paise` is a **decimal-integer string**, because amounts can approach JavaScript's safe-integer limit |
| Multiples and percentages | Decimal **strings** with stated scale: `"12.4500"` for times, `"18.25"` for percent. The API never sends binary floats for financial values. |
| Pagination | `page` (≥ 1), `pageSize` (1–50, default 20). The response has `meta.page`, `meta.pageSize`, `meta.total`. |
| Errors | RFC 9457 `application/problem+json` with `type`, `title`, `status`, `detail`, `instance`. Never stack traces or internal identifiers. |
| Caching | `Cache-Control: public, max-age=…, stale-while-revalidate=…` per route class; `ETag` on all GETs |
| Rate limiting | Per client IP at the edge and API; 429 with `Retry-After` |
| CORS | None. Same-origin server-side use by `apps/web` only, unless a public API product is approved later. |

## 2. The `Field<T>` envelope

Every displayable fact is wrapped, so state, provenance and freshness travel with the value:

```jsonc
{
  "state": "available",            // available | not_disclosed | not_applicable | unavailable | withheld_by_licence
  "value": { "paise": 22200, "display": "₹222.00" },   // present only when state = available
  "class": "official_disclosure",  // official_disclosure | confirmed_result | third_party_observation | unofficial_indicator
  "certainty": "confirmed",        // dates only: confirmed | tentative | estimated
  "asOf": "2026-11-03T18:00:00+05:30",
  "stale": false,                  // computed at read time from the freshness policy
  "sourceIds": ["src_vendor_x"],   // keys into the response's meta.sources
  "note": null                     // e.g. "Not meaningful: EPS ≤ 0"
}
```

Responses carry the sources used:

```jsonc
"meta": {
  "generatedAt": "2026-11-12T09:00:00+05:30",
  "asOfRange": { "oldest": "...", "newest": "..." },
  "sources": {
    "src_vendor_x": { "name": "…", "kind": "licensed_vendor", "attribution": "Data: … (link)", "url": "…" }
  },
  "disclaimers": ["gmp_unofficial", "past_performance"]
}
```

A `Field` with `state: "available"` and value 0 is a **real zero**. Every other state carries no `value`.

## 3. Endpoints

| Method and path | Purpose | Key query parameters |
| --- | --- | --- |
| `GET /v1/ipos` | Combined explorer | `status[]`, `board` (`mainboard`, `sme`), `exchange[]`, `year`, `sector`, `minIssueSizeCr`, `maxIssueSizeCr`, `q` (≤ 100 chars), `sort` (`openDate`, `closeDate`, `listingDate`, `name`, `issueSize`), `dir`, `page`, `pageSize` |
| `GET /v1/ipos/upcoming` | Announced, upcoming and open, ordered by open date | `board`, `page`, `pageSize` |
| `GET /v1/ipos/history` | Listed (and withdrawn) | `board`, `fromYear`, `toYear`, `sector`, `sort`, `page`, `pageSize` |
| `GET /v1/ipos/{idOrSlug}` | Research summary: issue facts, dates, structure, latest subscription summary, listing outcome, document links | — |
| `GET /v1/ipos/{idOrSlug}/subscription` | Category × day matrix plus the final figure | `basis` (default `exchange_consolidated`) |
| `GET /v1/ipos/{idOrSlug}/price-bands` | Price-band revisions and the final issue price | — |
| `GET /v1/ipos/{idOrSlug}/financials` | Restated periods with basis | `basis` (`consolidated`, `standalone`) |
| `GET /v1/ipos/{idOrSlug}/gmp` | Unofficial GMP series; **404 problem `gmp-not-available`** when no approved source exists | — |
| `GET /v1/ipos/{idOrSlug}/revisions` | Revision history of key facts | `fact` |
| `GET /v1/compare` | Comparison of 2–4 IPOs over the field registry | `ids` (2–4 comma-separated; duplicates rejected) |
| `GET /v1/compare/fields` | The field registry: definitions, units, comparability rules | — |
| `GET /v1/stats/subscription` | Historical subscription aggregates | `board`, `fromYear`, `toYear`, `category` |
| `GET /v1/stats/listing-performance` | Listing-gain distribution by year and board | `board`, `fromYear`, `toYear` |
| `GET /v1/sources` | Attribution and coverage statement per source | — |
| `GET /v1/health/live`, `/v1/health/ready` | Liveness and readiness (no data and no dependency detail in the public response) | — |

### 3.1 Example: `GET /v1/ipos/{id}` (shape only, invented values)

```jsonc
{
  "data": {
    "id": "6f1c…", "slug": "example-industries-2027",
    "name": "Example Industries Ltd (illustrative)",
    "board": "mainboard", "exchanges": ["NSE", "BSE"], "issueMethod": "book_built",
    "status": { "value": "upcoming", "derivedAt": "…", "rule": "status-v1" },
    "dates": {
      "open":    { "state": "available", "value": "2027-01-12", "certainty": "confirmed", "class": "official_disclosure", "...": "..." },
      "listing": { "state": "available", "value": "2027-01-19", "certainty": "tentative", "...": "..." }
    },
    "priceBand": { "low": { "...Field": "" }, "high": { "...Field": "" }, "finalIssuePrice": { "state": "not_disclosed" } },
    "lot": { "shares": { "...Field": "" }, "minInvestment": { "...Field": "", "note": "At upper band" } },
    "structure": { "totalAmount": { "...Field": "" }, "freshAmount": { "...Field": "" }, "ofsAmount": { "...Field": "" }, "reservations": { "...": "" } },
    "subscriptionSummary": { "total": { "state": "not_disclosed" } },
    "listing": null,
    "documents": [{ "kind": "rhp", "url": "https://…official…", "publishedOn": "2027-01-05", "sourceId": "src_official_doc" }]
  },
  "meta": { "...": "see section 2" }
}
```

### 3.2 `GET /v1/compare`

```jsonc
{
  "data": {
    "ipos": [{ "id": "…", "name": "…" }],          // 2–4, in the requested order
    "rows": [
      {
        "fieldId": "pe_upper_band",
        "group": "valuation",
        "label": "P/E at upper price band",
        "unit": "times",
        "comparable": false,
        "comparabilityNote": "Different fiscal periods: FY2026 vs FY2025",
        "cells": [ { "...Field": "", "period": "FY2026", "basis": "consolidated" }, { "...": "" } ]
      }
    ]
  },
  "meta": { "...": "", "disclaimers": ["no_recommendation", "gmp_unofficial"] }
}
```

The API never returns rankings, scores, "winner" markers or recommendations. Validation rules for `ids`:
- 400 for fewer than 2 or more than 4 IDs, or duplicates;
- 404 problem listing the unknown IDs.

## 4. Validation and error catalogue

| Problem `type` (suffix) | Status | When |
| --- | --- | --- |
| `invalid-query` | 400 | Unknown parameter value, out-of-range page or pageSize, overlong `q`, bad year |
| `compare-count` | 400 | Fewer than 2 or more than 4 IPOs |
| `not-found` | 404 | Unknown IPO |
| `gmp-not-available` | 404 | No approved GMP source for this IPO |
| `rate-limited` | 429 | Limit exceeded |
| `unavailable` | 503 | Database not ready; includes `Retry-After` |

Unknown or invalid query parameters are rejected with 400, not silently ignored.

This is **deliberately stricter** than Stage 1's `parseExplorerQuery`. For browser URLs, that parser falls back to defaults, clamps out-of-range page values, and truncates long searches. The split is:
- the public pages in `apps/web` keep Stage 1's forgiving URL behaviour and translate it into valid API calls;
- the API itself, a machine interface, fails loudly.

## 5. Contract tests

- Zod schemas round-trip the example payloads above. Example values are invented.
- Property tests check that no `Field` with a non-`available` state carries `value`, and that every `sourceIds` entry resolves in `meta.sources`.
- Snapshot of the generated OpenAPI document, so any change is reviewed.
- Licence filter test: a source with `permits_display = false` never appears in any response.
