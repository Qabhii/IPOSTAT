# Stage 2 — research service API contracts (PROPOSED, revision 3)

**Status:** PROPOSED, revised after Codex's REQUEST CHANGES review (F02, F09, F10, F12; see `CODEX_REMEDIATION_REPORT.md`). Nothing here is approved or implemented. The approval decisions are SD-07 (contracts) and SD-12 (service boundary), both **PENDING**.

**Revision 3 (targeted remediation of Codex's review of `6a272cc`):** a **normative type definition for every endpoint** (section 3.1) with **machine-validated full synthetic examples** in `evidence/api_examples/` (generated and checked by `evidence/api_examples.py`); the full field-state union; `deliverUntil` on every response; **dynamic versus pinned** comparisons (section 5); a corrected statement about bulk extraction (section 1.1); the `suspended` status; persisted finality and authority on fields.

**What changed from revision 1:**
- The API is no longer described as "public and unauthenticated". It is an **internal research service** with enforced network and authentication boundaries. CORS is not access control (section 1).
- Browser access, internal service access, operator access and third-party programmatic access are specified separately (section 1).
- Every endpoint now has defaults, filter semantics, sorting with tie-breaks, null ordering, pagination bounds, response size limits and a complete error catalogue (sections 4 to 7).
- Examples use real fields and **correct monetary conversions** (section 2.3).
- Comparisons carry a reproducible snapshot descriptor (section 5).

**Versioning:**
- Path prefix `/v1`. Changes within v1 are additive; a breaking change means `/v2`.
- Schemas live in a new `packages/research-contracts` (Zod) and are published as OpenAPI 3.1. The existing synthetic `packages/contracts` is unchanged.

## 1. Access boundaries (F02)

### 1.1 Who may call what

| Audience | Surface | Authentication and network | Notes |
| --- | --- | --- | --- |
| **Visitors' browsers** | **Only `apps/web` pages** (HTML rendered by the Next.js server) and, if needed, `apps/web` route handlers that return a **page-scoped subset** | Public internet to `apps/web` only. Browsers never reach the research service. | Web route handlers are first-party rendering helpers, not a data API: same-origin, per-IP rate-limited, row- and response-size capped (6.4), no bulk or cursor-walkable listing beyond the UI's own pagination limits. |
| **`apps/web` server** | `GET /v1/**` on the research service | **Service identity `svc-web`**: mutual TLS or a short-lived signed token (audience `research-service`, lifetime ≤ 5 min) from the secret store. The service has **no public ingress**: it listens on a private network interface only, reachable from `svc-web` and `svc-operator` hosts. Local development binds `127.0.0.1` and uses a synthetic dev token so the auth code path is exercised. | The authentication check is the control. Network placement is a second, independent layer (deployment decision, **PENDING**). |
| **Operators** | A CLI on a trusted host. **No operator web UI or HTTP admin API in Stage 2.** | Database role `app_operator` plus a ticket/approval reference on every command (`operator_audit_log`). Two-person approval for rights changes and purges (**PENDING D07**). | Health and quarantine views are CLI output. |
| **Third-party programs** (API consumers, partner sites, bots) | **Not offered.** | No keys are issued. | Provider licences may permit delivery to our own front end while prohibiting redistribution through an API. Any third-party API product needs its own licence review, rights channel (`third_party_api`), authentication, quotas and terms: a separate approval. |
| **Export and scraping** | **No bulk export, CSV, JSON-dump, feed or data-sitemap endpoints.** | Per-identity and per-IP rate limits; response-size and `pageSize` caps; enumeration-pattern alerts (sequential slugs, page walking, filter sweeps); terms of use; field minimisation | **These controls slow and expose extraction. They do not prevent it.** A per-query depth cap of 1,000 rows limits one query shape, but many different queries (filters, sorts, years, slugs) can enumerate far more over time. Whether the residual risk is acceptable for a given provider's redistribution clause is a **licensing question (PENDING)**, not something this design claims to solve. |

### 1.2 CORS and public access

- The research service sets **no CORS headers** and rejects browser `Origin` requests with 403 `origin-not-allowed`. **CORS is a browser policy, not access control**, and nothing in this design relies on it.
- Unauthenticated requests get 401 `service-auth-required` (no data, no hints). A valid token with the wrong service identity gets 403 `forbidden-service`.
- `/v1/health/live` is the only unauthenticated route and returns no data or dependency details. `/v1/health/ready` requires service authentication.

### 1.3 Channel and rights

Each route declares its **delivery channel** for the rights check (`DATA_MODEL.md` section 7):
- `apps/web` page data and web route handlers use `public_web_display`.
- Routes called by `svc-web` for server-side rendering of public pages use `public_web_display`; **internal-only reads** (e.g. operator tooling) use `internal_delivery`.
- A field without a usable grant for the route's channel is delivered as `withheld_by_licence`.

## 2. Conventions

| Topic | Rule |
| --- | --- |
| Format | JSON, UTF-8, `camelCase`. No trailing unknown fields: a client must ignore unknown response fields. |
| IDs | IPO `id` is an opaque UUID. `slug` is a readable alias. Both resolve. Synthetic and licensed data never share an ID space (section 2.5). |
| Dates | Market calendar dates are `"YYYY-MM-DD"` (Asia/Kolkata calendar dates, strictly validated). Instants are RFC 3339 with an offset. |
| Time precision | A date-only fact is delivered as a date with `precision: "date"`. It is never delivered as an instant at 00:00. |
| Money: per-share price | `{ "paise": 22200, "display": "₹222.00" }`: `paise` is a **JSON integer**, `≥ 0` except a signed GMP. |
| Money: amount | `{ "paise": "27870000000000", "display": "₹27,870 crore" }`: `paise` is a **decimal-integer string**, optionally with a leading `-` (a loss). |
| Counts | JSON integers `≥ 0`, up to 2^53−1. A count above that is a validation failure at ingest. |
| Ratios and percentages | `{ "value": "20.00", "scale": 2, "unit": "times" }` or `"unit": "percent"`. `value` is a decimal **string**; the API never sends binary floats. |
| Pagination | Offset pagination for catalogues (section 4); keyset cursors for revisions (section 4.3). |
| Errors | RFC 9457 `application/problem+json` (section 7). No stack traces, SQL, paths or internal ids. |
| Caching | `ETag` on every GET. `Cache-Control: private, max-age=…` on responses to `svc-web` (the service is not a public cache). Pages that `apps/web` renders set their own public headers, capped by the revocation deadline for rights-limited data (`DATA_MODEL.md` section 7.4). |
| Rate limiting | Per **service identity** and per attested client IP (6.3); 429 with `Retry-After`. |

### 2.1 Money formatting and conversion

- `display` is generated server-side from the integer `paise`. A client never parses `display`.
- Crore display: `paise / 10^9`, grouped Indian-style, **two decimals only when needed**: 27,870,000,000,000 paise → "₹27,870 crore".
- Rounding for display follows the metric's registry entry (`ROUND_HALF_EVEN`, scale stated).

### 2.2 The `Field<V>` envelope: full state union

Every displayable fact is a discriminated union on `state`, so state, provenance, timing and rights travel with the value. Normative definitions are in section 3.1.

| `state` | `value` | Provenance fields | Meaning |
| --- | --- | --- | --- |
| `available` | **present** | **all present** | A real value, including a real zero |
| `not_disclosed` | absent (`null`) | present (a stored observation) | The issuer has not published it yet |
| `not_applicable` | absent | present | Does not apply |
| `unavailable` | absent | present if a stored observation says so (e.g. provider replacement); otherwise all `null` with `reason` (`no_observation`, `not_yet_valid`, `retracted_by_source`, `input_rights`, `scheme_unresolved`) | We do not have it |
| `withheld_by_licence` | absent | **all `null`, `sourceIds = []`, `reason = null`, `note = null`** | We hold it but may not show it on this channel. **No hint**: no range, ordering, timestamps or source |

Provenance fields: `class`, `authority` (persisted `source_authority`), `certainty` (**non-null for date and instant values**), `finality` (`provisional`/`final`, only for fields with finality; **never inferred**), `valid` (`{from, precision, to}`), `publishedAt`, `lastVerifiedAt`, `stale`, `sourceIds` (non-empty, resolving in `meta.sources`). `stale` is computed from `lastVerifiedAt` and never replaces the value.

**Final labels (N01).** "Final" is shown only when `finality = "final"`. "Final (exchange)" requires `authority = "exchange"`; a vendor-asserted final carries `class = "third_party_observation"`. The last intraday figure is never promoted to final by position.

### 2.3 Money examples, corrected (F09)

| Amount | `paise` (string) | `display` |
| --- | --- | --- |
| ₹27,870 crore | `"27870000000000"` | ₹27,870 crore |
| ₹30,000 crore | `"30000000000000"` | ₹30,000 crore |
| ₹222.00 per share | `22200` (number) | ₹222.00 |

**Correction note:** revision 1 paired `"278700000000000"` with "₹27,870 crore". That string is ₹278,700 crore. It is invalid in revision 2 and appears nowhere below. The contract tests include the conversion vectors in `DATA_MODEL.md` section 11.4.

### 2.4 Provenance block

```jsonc
"meta": {
  "dataMode": "synthetic",            // synthetic | licensed (section 2.5)
  "generatedAt": "2026-11-12T09:00:00+05:30",
  "deliverUntil": "2026-11-12T09:05:00+05:30",   // ABSOLUTE expiry; every cache layer may only shorten it (DATA_MODEL 7.4)
  "rightsEpoch": 17,
  "selectionPolicy": "sel-1",
  "sources": {
    "src_synthetic_a": { "name": "Synthetic fixture source (invented)", "kind": "synthetic", "attribution": null, "url": null }
  },
  "disclaimers": ["synthetic_data", "past_performance"]
}
```

### 2.5 Synthetic-mode identity

- A deployment runs in exactly one `IPOSTAT_DATA_MODE`: `synthetic` or `licensed`. The mode is stamped on every response (`meta.dataMode`) and on every `ipo` row.
- Synthetic IPO ids are **UUIDv5 in a reserved synthetic namespace**; slugs start with `synthetic-`; names end with `(illustrative)`; sources have `kind = "synthetic"`.
- In `licensed` mode, synthetic ids return 404, and in `synthetic` mode licensed ids return 404. Real and synthetic values are never mixed in one response. This preserves S2-PR-26.
- `apps/web` shows a persistent "Synthetic data: not real" banner when `meta.dataMode = "synthetic"`, and **never** renders any real-looking company name from synthetic fixtures (A-09).

## 3. Endpoints

| Method and path | Purpose | Channel |
| --- | --- | --- |
| `GET /v1/ipos` | Combined explorer | public_web_display |
| `GET /v1/ipos/upcoming` | Announced, upcoming, open, ordered by open date | public_web_display |
| `GET /v1/ipos/history` | Listed and withdrawn | public_web_display |
| `GET /v1/ipos/{idOrSlug}` | Research summary | public_web_display |
| `GET /v1/ipos/{idOrSlug}/subscription` | Category × cut-off matrix plus final | public_web_display |
| `GET /v1/ipos/{idOrSlug}/price-bands` | Price-band revisions and final issue price | public_web_display |
| `GET /v1/ipos/{idOrSlug}/financials` | Restated periods | public_web_display |
| `GET /v1/ipos/{idOrSlug}/gmp` | Unofficial GMP series; 404 `gmp-not-available` if no approved source | public_web_display |
| `GET /v1/ipos/{idOrSlug}/revisions` | Revision history (keyset-paginated) | public_web_display |
| `GET /v1/compare` | Comparison of 2–4 IPOs | public_web_display |
| `POST /v1/compare/snapshots` | Pin a comparison (internal, `svc-web`, idempotent by descriptor hash); stores identities and metadata only | public_web_display |
| `GET /v1/compare/snapshots/{snapshotId}` | Reproduce a pinned comparison (never re-selects) | public_web_display |
| `GET /v1/compare/fields` | The metric registry | public_web_display |
| `GET /v1/stats/subscription` | Historical subscription aggregates | public_web_display |
| `GET /v1/stats/listing-performance` | Listing-gain distribution | public_web_display |
| `GET /v1/sources` | Attribution and coverage per source (from manifests) | public_web_display |
| `GET /v1/health/live`, `/v1/health/ready` | Liveness (unauthenticated, no detail) and readiness (service-authenticated) | n/a |

### 3.1 Normative type definitions (all endpoints)

TypeScript notation. Every property listed is **always present**; "nullable" means the value may be `null`. Full, validated examples for each endpoint are in `evidence/api_examples/` (see section 8).

```ts
type Instant = string;              // RFC 3339 with offset, strictly validated
type IstDate = string;              // YYYY-MM-DD, strictly validated calendar date (Asia/Kolkata)
type PricePaise  = { paise: number; display: string };   // integer, 0..2^53-1 (GMP only may be negative)
type AmountPaise = { paise: string; display: string };   // /^-?(0|[1-9][0-9]*)$/, |value| <= 10^17; display consistent with paise
type Ratio  = { value: string; scale: number; unit: "times" | "percent" };  // /^-?(0|[1-9][0-9]*)(\.[0-9]+)?$/, decimals == scale
type Count  = number;               // integer >= 0, <= 2^53-1
type Cls = "official_disclosure" | "confirmed_result" | "third_party_observation" | "unofficial_indicator";
type Authority = "regulator" | "exchange" | "registrar" | "issuer_filing" | "vendor_derived" | "aggregator" | "operator_extract";
type Reason = "no_observation" | "not_yet_valid" | "retracted_by_source" | "input_rights" | "scheme_unresolved";

interface Provenance {
  class: Cls; authority: Authority;
  certainty: "confirmed" | "tentative" | "estimated" | null;       // non-null iff value is a date or instant
  finality: "provisional" | "final" | null;                         // non-null only for finality fields
  valid: { from: IstDate | Instant; precision: "date" | "instant"; to: IstDate | Instant | null };
  publishedAt: Instant | null; lastVerifiedAt: Instant; stale: boolean;
  sourceIds: string[];                                              // non-empty; keys of meta.sources
}
type NoProvenance = { class: null; authority: null; certainty: null; finality: null; valid: null;
                      publishedAt: null; lastVerifiedAt: null; stale: null; sourceIds: [] };

type Field<V> =
  | ({ state: "available"; value: V; reason: null; note: string | null } & Provenance)
  | ({ state: "not_disclosed" | "not_applicable"; value: null; reason: null; note: string | null } & Provenance)
  | ({ state: "unavailable"; value: null; reason: Reason | null; note: string | null } & (Provenance | NoProvenance))
  | ({ state: "withheld_by_licence"; value: null; reason: null; note: null } & NoProvenance);   // no hint

interface Meta {
  dataMode: "synthetic" | "licensed"; generatedAt: Instant; deliverUntil: Instant; rightsEpoch: number;
  selectionPolicy: string; sources: Record<string, { name: string; kind: string; attribution: string | null; url: string | null }>;
  disclaimers: string[];
}
type ListMeta = Meta & { page: number; pageSize: number; total: number; totalExact: boolean; withheldCount: number;
                         sort: string; dir: "asc" | "desc"; dataCutoff: number };
type KeysetMeta = Meta & { nextCursor: string | null; cursorExpiresAt?: Instant };

type IpoStatus = { value: "announced"|"upcoming"|"open"|"suspended"|"closed"|"postponed"|"withdrawn"|"listed"|"unknown";
                   postCloseStage: "bidding_closed"|"allotment_finalised"|"refunds_and_credit_done"|"listing_scheduled"|"trading_confirmed"|null;
                   transitionUncertain: boolean; statusPrecision: "date" | "instant"; rule: string; reasons: string[] };

interface IpoListItem { id: string; slug: string; name: string; board: "mainboard"|"sme"; exchanges: string[]; status: IpoStatus;
  openDate: Field<IstDate>; closeDate: Field<IstDate>; listingDate: Field<IstDate>;
  priceBandHigh: Field<PricePaise>; issueSize: Field<AmountPaise>; }
// GET /v1/ipos, /upcoming, /history  ->  { data: IpoListItem[]; meta: ListMeta }

interface IpoDetail extends Omit<IpoListItem, "openDate"|"closeDate"|"listingDate"|"priceBandHigh"|"issueSize"> {
  issueMethod: "book_built" | "fixed_price"; sector: Field<string>;
  dates: { open: Field<IstDate>; close: Field<IstDate>; allotment: Field<IstDate>; refund: Field<IstDate>; dematCredit: Field<IstDate>; listing: Field<IstDate> };
  priceBand: { low: Field<PricePaise>; high: Field<PricePaise>; finalIssuePrice: Field<PricePaise> };
  lot: { shares: Field<Count>; minLots: Field<Count>; minInvestment: Field<AmountPaise> };   // note labels the price basis
  structure: { freshAmount: Field<AmountPaise>; ofsAmount: Field<AmountPaise>; totalAmount: Field<AmountPaise>; postIssueShares: Field<Count> };
  subscriptionSummary: { total: Field<Ratio> };
  listing: Array<{ exchange: string; open: Field<PricePaise>; high: Field<PricePaise>; low: Field<PricePaise>; close: Field<PricePaise>;
                   gainOpen: Field<Ratio>; gainClose: Field<Ratio> }>;                       // empty until trading evidence exists
  documents: Array<{ kind: "drhp"|"rhp"|"prospectus"|"addendum"|"basis_of_allotment"|"anchor_allocation"; url: string; publishedOn: IstDate; sourceId: string }>;
}
// GET /v1/ipos/{idOrSlug} -> { data: IpoDetail; meta: Meta }

interface SubscriptionCell { categoryCode: string; bidDay: number; cutoff: Instant;
  offeredBasis: "category_allocation"|"category_ex_anchor"|"net_offer_to_public"|"total_issue";
  consolidationBasis: "exchange_consolidated"|"nse_only"|"bse_only"|"vendor_combined";
  sharesOffered: Field<Count>; sharesBid: Field<Count>; times: Field<Ratio>; }
// GET .../subscription -> { data: { scheme: { schemeId; board; exchange; basis: "effective_period"|"issue_specific"|"transitional_notice"; label };
//   partitions: Record<string, string[]>;   // named antichains; never sum across or within a non-antichain set
//   categories: Array<{ code; sourceLabel; aggregationRole: "leaf"|"subtotal"|"grand_total"; parentCode: string | null }>;
//   matrix: SubscriptionCell[]; finalFigure: Field<Ratio> }; meta: Meta }

// GET .../price-bands -> { data: { segments: Array<{ validFrom: IstDate; validTo: IstDate | null; low: Field<PricePaise>; high: Field<PricePaise> }>;
//                                  finalIssuePrice: Field<PricePaise> }; meta: Meta }
// GET .../financials  -> { data: { periods: Array<{ periodEnd: IstDate; periodKind: "fy"|"h1"|"9m"|"q"|"stub"; months: number;
//                                  basis: "consolidated"|"standalone"; restated: boolean; revenue: Field<AmountPaise>; pat: Field<AmountPaise>; epsDiluted: Field<PricePaise> }> }; meta: Meta }
// GET .../gmp         -> { data: { series: Array<{ effectiveAt: Instant; gmp: Field<PricePaise> }> }; meta: KeysetMeta }       // class always unofficial_indicator
// GET .../revisions   -> { data: Array<{ fieldId: string; revisionNo: number; changeKind: "initial"|"update"|"correction"|"retraction";
//                                  validFrom: IstDate | Instant | null; publishedAt: Instant | null; ingestedAt: Instant;
//                                  previous: Field<unknown>; current: Field<unknown> }>; meta: KeysetMeta }   // a withheld revision is an entry, not a gap

type Outcome = "value"|"unavailable"|"not_applicable"|"not_meaningful"|"invalid"|"withheld_by_licence";
interface CompareCell { ipoId: string; outcome: Outcome; reason?: string; period: string | null; basis: string | null;
                        inputs: Array<{ factIdentityId: string; revisionNo: number }>; field: Field<unknown> }
interface CompareRow { fieldId: string; group: string; label: string; unit: "times"|"percent"|"money"; scale: number;
                       asOfRule: "offer_time"|"latest_known"|"at_listing"; comparable: boolean; comparabilityReasons: string[]; cells: CompareCell[] }
interface SnapshotDescriptor { selectionPolicy: string; metricRegistry: string; dataCutoff: number; validAt: Instant | null; knownAt: Instant | null;
                               knowledgeBasis: "published" | null; headlineExchangePolicy: string; contentHash: string; hashScope?: "readable_cells_only" }
// GET /v1/compare and GET /v1/compare/snapshots/{id} ->
//   { data: { snapshotId?: string; ipos: Array<{id; name}>; rows: CompareRow[]; withheldCells?: Array<{fieldId; ipoId}> };
//     meta: Meta & { mode: "dynamic"|"pinned"; snapshot: SnapshotDescriptor } }
// POST /v1/compare/snapshots  body { ids; descriptor-controls }  ->  201 { snapshotId, descriptor }   (idempotent: same descriptor, same id)

// GET /v1/compare/fields -> { data: Array<{ fieldId; group; label; unit; scale; asOfRule; definition; comparabilityRule;
//                                  roundingMode: "half_even"; undefinedOutcomes: Outcome[] }>; meta: Meta }

type Coverage = { nCohort: number; nIncluded: number; excluded: { unavailable: number; withheld_by_licence: number; not_meaningful: number; not_applicable: number } };
// GET /v1/stats/subscription        -> { data: { board; fromYear; toYear; category; schemeFamily; median: Field<Ratio>; coverage: Coverage; smallSample: boolean }; meta: Meta }
// GET /v1/stats/listing-performance -> { data: { board; fromYear; toYear; metric: "gain_open"|"gain_close"; exchangePolicy; median: Field<Ratio>;
//                                  shareAboveIssuePrice: Field<Ratio>; coverage: Coverage; smallSample: boolean }; meta: Meta }
// GET /v1/sources -> { data: Array<{ sourceId; name; kind; attribution: string | null;
//                      coverage: Array<{ board; year; family; expectedCount: number | null; receivedCount: number;
//                                        completeness: "complete"|"partial"|"unknown"; completedAt: Instant | null }> }>; meta: Meta }
// GET /v1/health/live  -> { status: "ok" }                                              (unauthenticated, no detail)
// GET /v1/health/ready -> { status: "ready"|"degraded"; rightsState: "ok"|"degraded"; rightsEpoch: number }   (service-authenticated)
```

**Defaults and bounds** are in section 4 per endpoint; **errors** per endpoint are the section 7 slugs that apply: every endpoint can return `service-auth-required`, `forbidden-service`, `origin-not-allowed`, `rate-limited`, `internal`, `rights-unavailable`, `unavailable`, `uri-too-long`; list endpoints add `invalid-query`, `page-out-of-range`; keyset endpoints add `invalid-cursor`, `cursor-expired`; item endpoints add `not-found`; compare adds `compare-count`, `ids-not-found`; snapshots add `snapshot-not-found`, `snapshot-unavailable`; `/gmp` adds `gmp-not-available`.

## 4. Query schemas

### 4.1 Common rules

- **Unknown parameters are rejected** (400 `invalid-query`), not ignored. Duplicate scalar parameters are rejected. This is deliberately stricter than Stage 1's forgiving `parseExplorerQuery`: `apps/web` translates its forgiving browser URLs into valid calls.
- **Array parameters** are repeated keys (`status=open&status=upcoming`), max 8 values, values distinct.
- **Combining filters:** AND across different parameters; OR across repeated values of one parameter.
- Strings are NFC-normalised, trimmed and length-bounded; control characters are rejected.
- Maximum URL length 2,048 bytes (else 414 `uri-too-long`).

### 4.2 `GET /v1/ipos`, `/upcoming`, `/history`

| Param | Type and bounds | Default | Notes |
| --- | --- | --- | --- |
| `status` | repeated enum: `announced`, `upcoming`, `open`, `suspended`, `closed`, `postponed`, `withdrawn`, `listed`, `unknown` | all except `unknown` | `/upcoming` forces `announced,upcoming,open`; `/history` forces `listed,withdrawn`. Passing a conflicting `status` is 400. |
| `board` | enum `mainboard`, `sme` | both | |
| `exchange` | repeated enum `NSE`, `BSE`, `NSE_EMERGE`, `BSE_SME` | all | |
| `year` | integer 1990–(current year + 1), listing/open year in IST | none | Mutually exclusive with `fromYear`/`toYear` (400 `invalid-query`) |
| `fromYear`, `toYear` | integers, `fromYear ≤ toYear` | none | |
| `sector` | string ≤ 64 | none | exact match on `sector_code` |
| `minIssueSizeCr`, `maxIssueSizeCr` | decimal string, 0 to 10,000,000, **≤ 2 decimals**, `min ≤ max` | none | converted exactly to paise server-side |
| `q` | string ≤ 100 chars after trim | none | case-insensitive prefix/word match on name and symbol. An empty or whitespace `q` is 400. |
| `sort` | enum `openDate`, `closeDate`, `listingDate`, `name`, `issueSize` | `openDate` | |
| `dir` | `asc`, `desc` | `desc` for dates and size, `asc` for `name` | |
| `page` | integer ≥ 1 | 1 | |
| `pageSize` | integer 1–50 | 20 | |

**Stable ordering:** every sort appends `ipo_id ASC` as the final tie-breaker, so equal sort keys never reorder between requests. **Null ordering:** `NULLS LAST` for both `asc` and `desc`, so missing values never rank first. The sort key is the *selected* value under the active policy; a withheld or unavailable key sorts as null.

**Depth cap:** `page × pageSize ≤ 1,000`; beyond that 400 `page-out-of-range`. This prevents scraping through deep pagination (section 1.1). A UI needing more narrows its filters.

**Response:**

```jsonc
{
  "data": [ { /* IpoListItem, section 4.2.1 */ } ],
  "meta": { "page": 1, "pageSize": 20, "total": 3, "totalExact": true, "sort": "openDate", "dir": "desc",
            "dataMode": "synthetic", "generatedAt": "…", "sources": { }, "rightsEpoch": 17, "selectionPolicy": "sel-1" }
}
```

`total` counts rows matching the filters that are **visible under rights** (a withheld row still counts only if its identity fields may be shown; otherwise it is excluded and counted in `meta.withheldCount`).

#### 4.2.1 `IpoListItem`

Defined in section 3.1. Full example: `evidence/api_examples/ipos.list.json` (three items: upcoming, listed, and an announced SME issue with undisclosed dates and a withheld issue size, ordered by `openDate` descending with the null last).

**List behaviour.** List endpoints are **dynamic, not snapshot-consistent**: if data changes between page requests, rows can move between pages. `meta.dataCutoff` states the commit sequence the page was computed at. Keyset endpoints (revisions, GMP) are stable because their cursor embeds `commit_seq ≤ X`. Cursors expire after **10 minutes** (`cursor-expired`, 410); a mismatched or malformed cursor is `invalid-cursor` (400). A response is never silently truncated.

### 4.3 `GET /v1/ipos/{idOrSlug}/revisions`

| Param | Type and bounds | Default |
| --- | --- | --- |
| `field` | repeated `field_id` (from the registry), max 8 | all revisable fields |
| `limit` | integer 1–100 | 50 |
| `cursor` | opaque token from `meta.nextCursor` | none |
| `order` | `desc` (newest first) | `desc` |

Keyset pagination on `(commit_seq DESC, fact_identity_id, revision_no)`. Cursors are bound to the same filters and expire after 10 minutes; a mismatched or expired cursor is 400 `invalid-cursor`. Response: `data[]` entries `{ fieldId, revisionNo, changeKind, effective, publishedAt, ingestedAt, previous: Field, current: Field }` plus `meta.nextCursor` (null at the end). **Rights apply per entry:** a withheld revision is returned as an entry with `state: "withheld_by_licence"` and no values. It is not skipped, so the sequence does not hint at withheld data.

### 4.4 `GET /v1/ipos/{idOrSlug}/subscription`

| Param | Type | Default |
| --- | --- | --- |
| `basis` | `exchange_consolidated`, `nse_only`, `bse_only`, `vendor_combined` | `exchange_consolidated` |
| `view` | `final`, `daywise`, `all` | `all` |
| `validAt`, `knownAt`, `knowledgeBasis`, `dataCutoff` | snapshot controls (section 5.1) | latest |

Response: `data.scheme` (`{ schemeId, board, label }`), `data.categories[]` (each `{ code, sourceLabel, aggregationRole, parentCode }`, in scheme order), `data.matrix[]` (cells: `{ categoryCode, bidDay, cutoff, sharesOffered: Field, sharesBid: Field, times: Field, offeredBasis, consolidationBasis }`). `subtotal` and `grand_total` rows are labelled and never summed with their components (`DATA_MODEL.md` 10.3). Original source category labels are always present.

### 4.5 Other endpoints

| Endpoint | Params (all optional unless stated) | Notes |
| --- | --- | --- |
| `/v1/ipos/{idOrSlug}` | snapshot controls | `idOrSlug`: UUID or `[a-z0-9-]{1,100}`; anything else is 400. |
| `/price-bands` | snapshot controls | Revisions of band low/high/final with effective ranges |
| `/financials` | `basis` (`consolidated`, `standalone`; default both), `restated` (`true`,`false`; default both), snapshot controls | Each row has `period_end`, `period_kind`, `months`, `basis`, `restated` |
| `/gmp` | `fromAt`, `toAt` (instants, ≤ 366 days apart), `limit` ≤ 200 (default 100), `cursor` | Series, keyset-paginated on `effective_at DESC` |
| `/stats/subscription` | `board`, `fromYear`, `toYear`, `category` (a `category_code`), `schemeFamily` | Returns `n_cohort`, `n_included`, exclusion counts (`DATA_MODEL.md` 12.8) |
| `/stats/listing-performance` | `board`, `fromYear`, `toYear`, `metric` (`gain_open`, `gain_close`), `exchangePolicy` (default `headline-1`) | Same coverage block |
| `/sources` | none | From `coverage_manifest` and `source` |

**Response-size limit (all routes):** a response over **256 KiB** is a server error (500 `response-too-large`, logged and alerted), because it indicates a bug in bounds. It is never silently truncated.

## 5. Comparison: dynamic and pinned (F10)

Two different things share the word "comparison". Revision 2 treated a descriptor as enough to reproduce one; that fails after a revocation, because re-running selection substitutes the next source (`DATA_MODEL.md` 12.6).

| | Dynamic (`GET /v1/compare`) | Pinned (`POST` then `GET /v1/compare/snapshots/{id}`) |
| --- | --- | --- |
| Selection | Re-run on every request with current data, policy and rights | **Never re-run**; cells come from the stored manifest |
| `meta.mode` | `dynamic` | `pinned` |
| Guarantee | none; may change | canonical content reproducible while readable; **never substituted** |

### 5.1 Dynamic comparison controls

| Param | Meaning | Default |
| --- | --- | --- |
| `ids` | **Required.** 2–4 distinct ids or slugs, comma-separated | — |
| `validAt` | Instant for the Q1 question | now |
| `knownAt` | Q2 question (basis `published`) | not set |
| `dataCutoff` | `commit_seq` to compute against | latest |
| `selectionPolicy`, `metricRegistry` | e.g. `sel-1`, `mr-1` | current |

**Offer-time precedence.** For metrics whose `asOfRule` is `offer_time`, the effective cutoffs are `min(request value, offer instant)`: explicit controls can only **tighten** a metric's own rule, never extend it past the offer instant (`DATA_MODEL.md` 12.5).

A dynamic response carries `meta.snapshot` (the descriptor with `contentHash`) so a caller can pin it.

### 5.2 Pinning and reproducing

`POST /v1/compare/snapshots` (internal, `svc-web` only) accepts the ids and controls, computes the comparison, stores the **manifest** (selected observation identities and selection-relevant metadata, never values) and returns `201 { snapshotId, descriptor }`. It is **idempotent**: the same descriptor returns the same id.

`GET /v1/compare/snapshots/{snapshotId}`:
1. Reads each pinned observation by identity. Observations are immutable, so content is the same.
2. Applies the **current** read predicate to every input. A cell with any unreadable input is `withheld_by_licence` (no hint). **No other source or revision is substituted, and nothing is re-selected.**
3. Recomputes each metric from the pinned inputs.
4. Returns **410 `snapshot-unavailable`** once the manifest has outlived the shortest retention of its inputs.

### 5.3 Canonical content versus mutable metadata

- **Canonical content:** the descriptor and, per cell, `inputs`, `outcome`, the rounded value, `period`, `basis`, `comparable` and `comparabilityReasons`. `meta.snapshot.contentHash` is `sha256` over its canonical JSON.
- **Mutable metadata, excluded from the hash:** `generatedAt`, `deliverUntil`, `rightsEpoch`, `lastVerifiedAt`, `stale`, attribution text, `requestId`, ETag.
- **Reproducibility criterion:** for every still-readable cell the canonical content and hash are identical to the original. Withheld cells are listed in `data.withheldCells`, the hash is computed over readable cells only (`hashScope = readable_cells_only`), and timestamps and epochs may differ without failing the criterion. `api_examples.py` checks that changing `generatedAt` or `rightsEpoch` does not change the hash.

### 5.4 Response

Full examples: `evidence/api_examples/compare.dynamic.json` and `compare.pinned.json` (the pinned example shows one cell withheld after a revocation). `cells[].outcome` is one of `value`, `unavailable`, `not_applicable`, `not_meaningful`, `invalid`, `withheld_by_licence` (`DATA_MODEL.md` 12.2). The API never returns rankings, scores, "winner" markers or recommendations.

## 6. Security controls on the service

### 6.1 Service identities, authentication and timeouts

| Identity | Holds | May |
| --- | --- | --- |
| `svc-web` | A token or client certificate for the research service | Call `GET /v1/**` and `POST /v1/compare/snapshots` |
| `svc-api` (the research service itself) | DB role `app_api` | Execute delivery functions and `create_comparison_snapshot` only |
| `svc-worker` | DB role `app_worker`, provider keys | Run ingestion functions |
| `svc-operator` | DB role `app_operator` | CLI only |

Timeouts (proposed; set under D09): server header timeout 10 s, request timeout 15 s, DB `statement_timeout` 3 s for API reads and 5 s for `commit_batch` (with `transaction_timeout` ≤ 10 s = lease TTL/3, `DATA_MODEL.md` 6.5), `lock_timeout` 2 s, outbound provider connect 5 s and total 30 s. Request bodies are rejected on every route except `POST /v1/compare/snapshots` (≤ 2 KiB, JSON, strict schema).

### 6.2 Query limits and indexes

Limits: `pageSize ≤ 50`, depth cap (4.2), `ids ≤ 4`, repeated params ≤ 8, `q ≤ 100`, URL ≤ 2,048 bytes, statement timeout 3 s.

Proposed indexes (to be validated with `EXPLAIN` on synthetic volumes in 2A and benchmarked under D09; nothing here is a performance claim):
- `ipo(board, slug)`, `ipo(slug)`, `ipo_identifier(scheme, value)`;
- `fact_identity(subject_id, field_id)`, `fact_identity(subject_id, field_id, dimension_key, series_key, source_id)` (unique);
- `observation(fact_identity_id, revision_no)` (PK), `observation(batch_id)`;
- delivery tables or materialised current views keyed by `(status, open_date, ipo_id)`, `(board, listing_year, ipo_id)` for explorer sorts, each ending with `ipo_id` for stable ordering;
- trigram or prefix index for `q` on name and symbol;
- `rights_grant(source_id, status)`.

### 6.3 Trusted proxies and client IP

- `apps/web` and the research service trust `X-Forwarded-For` **only** from sources in a configured `TRUSTED_PROXY_CIDRS` allowlist. Otherwise the socket peer address is the client address. The client IP is the **right-most address not in the trusted list**. A malformed header is ignored (socket address used) and counted.
- `apps/web` forwards the end-client IP to the research service in a header that the service **honours only when the call is authenticated as `svc-web`**, and rate-limits per `(svc-web identity, attested client IP)` plus a global per-identity ceiling.
- Private, loopback and link-local addresses never count as distinct clients for rate limiting (they are collapsed to "internal").

### 6.4 Browser-facing limits (web route handlers)

Same-origin only (`Origin`/`Sec-Fetch-Site` checks), `pageSize ≤ 50` and the depth cap, no cursor walking beyond the UI's needs, per-IP rate limit, no `Access-Control-Allow-Origin`, `Cache-Control` honouring the revocation deadline.

### 6.5 Outbound controls (worker): SSRF and redirects

Specified in `SECURITY_AND_LICENSING.md` section 3: hostname allowlist, DNS pinning, blocked private/loopback/link-local/metadata ranges, redirects disabled by default, HTTPS only, size and time caps, and no fetch of any URL found inside provider payloads.

## 7. Error catalogue

All errors are `application/problem+json` with `type` (`https://ipostat.invalid/problems/<slug>`: a non-resolving placeholder until a domain is chosen), `title`, `status`, `detail` (safe text), `instance` (request id, not a path with data), and optional `errors[]` for validation (`{ param, code }`).

| `type` slug | Status | When |
| --- | --- | --- |
| `invalid-query` | 400 | Unknown or duplicate parameter, bad value or bound, conflicting filters, empty `q` |
| `invalid-cursor` | 400 | Cursor malformed, expired or bound to different filters |
| `page-out-of-range` | 400 | `page × pageSize` over the depth cap |
| `compare-count` | 400 | Fewer than 2 or more than 4 ids, or duplicates |
| `uri-too-long` | 414 | URL over 2,048 bytes |
| `service-auth-required` | 401 | Missing or invalid service credential |
| `forbidden-service` | 403 | Valid identity lacking permission |
| `origin-not-allowed` | 403 | A browser `Origin` header on the service |
| `not-found` | 404 | Unknown IPO (also: id from the other data mode) |
| `ids-not-found` | 404 | Compare with unknown ids (lists them) |
| `gmp-not-available` | 404 | No approved GMP source |
| `snapshot-not-found` | 404 | Unknown `snapshotId` |
| `snapshot-unavailable` | 410 | A pinned snapshot's manifest has outlived the retention of its inputs |
| `cursor-expired` | 410 | A keyset cursor older than 10 minutes |
| `rate-limited` | 429 | Limit exceeded; includes `Retry-After` |
| `response-too-large` | 500 | Safety bound (4.5) |
| `internal` | 500 | Unexpected; generic text only |
| `rights-unavailable` | 503 | Rights state unreadable or stale beyond the target: **fail closed**, no data |
| `unavailable` | 503 | Database not ready; includes `Retry-After` |

Example:

```json
{
  "type": "https://ipostat.invalid/problems/page-out-of-range",
  "title": "Page out of range",
  "status": 400,
  "detail": "page × pageSize must not exceed 1000.",
  "instance": "req_8f3a",
  "errors": [{ "param": "page", "code": "depth_cap" }]
}
```

## 8. Contract tests

- **Machine-validated examples.** `evidence/api_examples.py` generates `evidence/api_examples/*.json` (16 files, one per endpoint plus errors and health) and checks them against these rules: the field-state union (value iff `available`; withheld has no provenance and no hint; non-withheld provenance has non-empty resolving `sourceIds`; date-valued fields have `certainty`; `confirmed_result` requires `final`); money formats and display consistency (the invalid revision-1 pair `"278700000000000"` ↔ "₹27,870 crore" is rejected); ratio scale; list ordering (date descending, nulls last, `id` tie-break); depth cap; reserved-namespace synthetic ids and naming; subscription partitions are antichains and no last-intraday figure is final; canonical `contentHash` recomputation and independence from mutable metadata; the problem+json shape.
- **Implementation tests (2B).** Zod schemas generated from section 3.1 parse every example; the OpenAPI snapshot is reviewed on change; the full response of every endpoint is round-tripped.
- **Auth and boundary (Z-series).** No credential gives 401; wrong identity 403; browser `Origin` 403; only `/v1/health/live` is open.
- **Pagination and ordering.** Stable across repeated calls; ties by `ipo_id`; nulls last in both directions; depth cap; cursors expire after 10 minutes.
- **Snapshots.** Pinned reproduction after revoking one source returns that cell withheld and **no substituted value**; `contentHash` stable under mutable metadata changes.
- **Rights.** A source without a usable grant for the channel never appears in any response, including revisions, comparison cells, stats lineage and ETags; `deliverUntil` is absolute and never extended by a 304.
