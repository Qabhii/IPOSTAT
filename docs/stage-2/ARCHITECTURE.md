# Stage 2 — architecture (PROPOSED)

**Status:** PROPOSED for review. It refines the root `docs/ARCHITECTURE.md` (whose overall shape is D02, still PROPOSED) for the Stage 2 real-data scope.
- **Builds on approved decisions:** D12–D19 (Approval A01), notably PostgreSQL as the sole canonical store (D14), Redis only for derived caches (D15), a Postgres transactional outbox (D16), central authorization (D18), and no capacity claim without a benchmark (D19).
- **Authorizes nothing:** no package installation, runtime, provider connection or deployment.

## 1. System context

```mermaid
flowchart LR
    subgraph Public
      V[Visitors]
    end
    subgraph IPOSTAT[IPO STAT - proposed]
      W[apps/web<br/>Next.js, server-rendered]
      A[apps/api<br/>read-only research API]
      K[apps/worker<br/>ingestion + scheduler]
      P[(PostgreSQL<br/>canonical + jobs + outbox)]
      C[(Redis - optional, later<br/>derived cache, rate counters)]
      O[Observability<br/>metrics, redacted logs, alerts]
    end
    subgraph Sources[Approved sources only]
      S1[Licensed vendor API]
      S2[Exchange data licence<br/>if obtained]
      S3[Official documents<br/>SEBI / NSE / BSE links]
    end
    V -->|HTTPS| W
    W -->|server-side fetch| A
    A --> P
    A -.-> C
    K --> P
    K -->|server-side, keys in env| S1
    K --> S2
    K -->|metadata + links only unless licensed| S3
    A --> O
    K --> O
    W --> O
```

**Hard boundaries:**
- The browser talks only to `apps/web`.
- Only `apps/worker` holds provider credentials and makes outbound provider calls.
- `apps/api` is read-only toward the public, and the database is reachable only from the API, the worker and migrations.

## 2. Components

| Component | Responsibility | Must not |
| --- | --- | --- |
| `apps/web` (exists) | Render pages; call `apps/api` from server components or route handlers; HTTP caching headers; Stage 1 UI and synthetic regression tests | Hold provider keys; query the database directly; compute financial metrics (it displays API values) |
| `apps/api` (new) | Versioned read-only REST (`API_CONTRACTS.md`); input validation; the response field registry; licence-aware output filtering; cache headers; per-client rate limiting | Write domain data from public requests; call providers |
| `apps/worker` (new) | Scheduler, ingestion pipeline, backfills, reconciliation, licence-expiry enforcement, provider health | Serve public traffic |
| `packages/research-domain` (new) | Domain modules: `catalog` (issuers, IPOs, identifiers), `observations` (fact tables, revisions, precedence, status derivation), `metrics` (documented formulas), `comparison` (field registry) | Import Next.js, HTTP frameworks or provider SDKs |
| `packages/ingestion` (new) | Provider adapter interface, adapters, normalizers, validators, rate limiter and circuit breaker | Be importable by `apps/web` (enforced by the D13 boundary lint) |
| `packages/research-contracts` (new, v1) | Zod schemas and TypeScript types for API DTOs, shared by API and web | Contain secrets or server configuration |
| `packages/contracts`, `packages/ui` (exist) | Unchanged. Synthetic contracts stay for Stage 1 tests; UI components are reused. | Be modified without a scoped, approved task |
| `database/` (new) | Versioned SQL migrations; synthetic seed data only | Contain real data or credentials |

The module boundaries extend the existing ESLint dependency-direction rule (D13):
- `web` → `research-contracts`, `ui`;
- `api` → `research-domain`, `research-contracts`;
- `worker` → `ingestion`, `research-domain`.

The boundary test suite gains cases for the new packages.

## 3. Provider adapter interface

```ts
// Proposed shape: illustrative, not code to be committed in this task.
interface ProviderAdapter {
  readonly sourceCode: string;                 // must match an approved `source` row
  readonly capabilities: ReadonlySet<Capability>;  // e.g. "issue_list", "issue_detail",
                                               // "subscription_by_category", "subscription_daywise",
                                               // "listing_result", "financials", "gmp", "documents"
  readonly limits: { perMinute: number; perDay: number; minIntervalMs?: number };

  // Each call returns raw payload + fetch metadata; no normalization here.
  listIssues(window: DateWindow, ctx: FetchContext): Promise<FetchResult<RawIssueList>>;
  getIssue(ref: SourceIssueRef, ctx: FetchContext): Promise<FetchResult<RawIssue>>;
  getSubscription?(ref: SourceIssueRef, ctx: FetchContext): Promise<FetchResult<RawSubscription>>;
  getGmpHistory?(ref: SourceIssueRef, ctx: FetchContext): Promise<FetchResult<RawGmp>>;
  // ...one method per capability
}

interface Normalizer<Raw> {
  // Pure function: raw → candidate observations + quarantine items. No I/O.
  normalize(raw: Raw, meta: FetchMeta): { candidates: ObservationCandidate[]; rejects: Reject[] };
}
```

**Design rules:**
- Adapters are thin I/O. All mapping logic lives in **pure normalizers**, tested with invented fixture payloads that mirror the documented schemas. No captured real payloads are committed to the repository.
- A capability the plan or licence doesn't cover is simply absent. It is not "faked from another field": for example, overall subscription is never split into categories.
- `FetchContext` carries a deadline, a correlation ID and the run ID. It never carries secrets in loggable fields.
- Adapters run only for `source.status = 'approved'`, with a licence version in force (`DATA_MODEL.md` section 2.1).

## 4. Ingestion pipeline

```mermaid
flowchart LR
  T[Scheduled or backfill job] --> G{Source approved,<br/>licence in force,<br/>circuit closed,<br/>quota available?}
  G -- no --> X[Skip + record reason]
  G -- yes --> F[Adapter fetch<br/>timeout, retry with backoff]
  F --> H[Hash payload<br/>store raw only if permitted]
  H --> N[Normalize - pure]
  N --> V[Validate<br/>schema + domain rules]
  V -- fail --> Q[Quarantine]
  V -- pass --> U[Idempotent insert<br/>supersede by revision rule]
  U --> R[Reconcile vs other sources<br/>record conflicts]
  R --> D[Refresh current views<br/>enqueue cache invalidation via outbox]
  D --> M[Metrics: counts, freshness, health]
```

**Validation rules (examples):**
- Prices > 0 and ≤ a sanity bound; `price_low ≤ price_high`; final price within the band unless an official revision exists.
- Lot size a positive integer.
- Dates are real calendar dates, reusing the strict rules from `apps/web/src/lib/isoDate.ts` (proposed to move into a shared package with MT-01); `open ≤ close ≤ listing`.
- Subscription multiples ≥ 0, with shares bid and offered consistent with the multiple within tolerance.
- Currency is INR. Amounts in crore or lakh are converted to paise by exact decimal arithmetic, never floating point.
- Timestamps carry a zone; a date-only value is treated as an IST calendar date.
- Unknown enum values are quarantined, never coerced.

**Idempotency and retries:**
- Each job has an idempotency key: `(job_kind, source, params hash, scheduled_slot)`.
- Observation inserts are idempotent (`DATA_MODEL.md` section 4).
- Retries use exponential backoff with jitter, a bounded number of attempts, and respect `Retry-After`. After exhaustion, the job goes to a dead letter with an operator alert.
- Jobs are at-least-once, and every step is safe to repeat.

## 5. Scheduling (proposed cadences, bounded by each licence's rate limits)

| Job | Cadence | Notes |
| --- | --- | --- |
| `refresh_open_issues` | During bidding days, every 15–30 min, 09:00–19:00 IST | Within the vendor quota; subscription is published by exchanges at intervals |
| `refresh_upcoming` | Every 6 h | New announcements, date and price-band revisions |
| `finalize_closed` | Daily, until listing + 1 day | Final subscription, allotment date, listing result |
| `refresh_gmp` | 2–3 times a day while the issue is open or upcoming | **Only if** a GMP source is approved |
| `backfill_range` | Manual (CLI), resumable with a checkpoint per page or year | Bounded by quota; dry-run mode; only within licensed history |
| `licence_enforcement` | Daily | Withhold or remove data past a licence's retention or termination |
| `freshness_audit` | Every 15 min | Emits stale-data metrics and alerts |

The market calendar (trading holidays) is a maintained table, from an official source or entered manually and reviewed.

## 6. Read path and caching

1. `apps/web` server components fetch `apps/api` with a short revalidate window (e.g. 60 s for open issues, 1 h for historical pages).
2. `apps/api` reads the current-view tables. Responses carry `Cache-Control` and `ETag`, plus `meta.asOf`/`freshness` (`API_CONTRACTS.md` section 2).
3. A CDN cache can sit in front of public GETs later (deployment is a separate approval).
4. **Redis is not needed for the first release.** Postgres with indexed current-view tables, plus HTTP caching, is enough for the expected data volume: thousands of IPOs and hundreds of thousands of observations. Redis is added (D15) only on measured need, e.g. API rate-limit counters across replicas or hot-response caching.

Cache invalidation goes through the outbox (D16): an ingestion commit records an `ipo_changed` event, and a dispatcher purges or bumps the relevant cache keys.

## 7. Technology choices requiring decision (recommendations)

| Area | Recommendation | Why | Alternative |
| --- | --- | --- | --- |
| API framework | **Fastify** + Zod type provider | Mature, fast, schema-first, small surface | NestJS (heavier); Next.js route handlers only (couples API to web, weaker separation) |
| Job queue | **pg-boss** or **graphile-worker** (Postgres-backed) | Durable without new infrastructure; transactional with the outbox (D16) | BullMQ (needs Redis as a durable store, which conflicts with D15's derived-only rule) |
| Database access | **Kysely** (typed SQL builder) + plain SQL migrations | Explicit SQL for time-series and observation queries; no ORM magic over revisions | Drizzle; Prisma (weaker fit for append-only and bitemporal patterns) |
| Validation | **Zod** (a **new** dependency: the Stage 1 contracts use hand-written validators) | One schema language for API input, output and OpenAPI generation | Keep hand-written validators (more code, no OpenAPI generation) |
| Local runtime | PostgreSQL 16/17 via Docker Compose (local only) | Reproducible | Native Postgres install |
| Observability | OpenTelemetry SDK + structured JSON logs with an allowlisted field logger | Vendor-neutral | Vendor SDK directly |

Each new package is a dependency addition that needs a documented justification and owner approval of the installation scope (`AGENTS.md`). Exact versions are pinned at the time of the install task.

## 8. Monitoring and provider health

| Signal | Alert when |
| --- | --- |
| Freshness lag per fact family (open issues especially) | Over its freshness threshold (`DATA_MODEL.md` section 9) |
| Ingestion run failures per source | 3 consecutive failures, or circuit open |
| Quarantine rate | Over 2% of records in a run (threshold proposed) |
| Unresolved data conflicts | Any conflict on a price, lot or date fact |
| Quota headroom | Under 20% of the daily quota before 15:00 IST |
| API latency and errors | p95 or 5xx error rate over thresholds (to be set under D09) |

Health is visible to operators via a CLI or protected internal endpoint in Stage 2. The employee web UI waits for P10/D07.

**Logging rules:** route templates, durations, status codes, run IDs and counts only. Never payloads, API keys, request headers or full URLs with query strings (keys can be query parameters for some vendors).

## 9. Environments

| Environment | Data | Provider calls |
| --- | --- | --- |
| Local development | Synthetic seed + invented fixture payloads | **None** (a fake adapter serves fixtures) |
| CI | Same as local | None |
| Staging (later approval) | Licensed data, if the licence permits non-production use | Real provider, sandbox or trial key, under an approved licence |
| Production (later approval) | Licensed data | Real provider |

## 10. Failure behaviour

- **Provider down:** the circuit opens, the last good data is served with its as-of time, and the stale badge appears when the threshold passes. No blanking, and no zero substitution.
- **Invalid payload:** quarantine. The previously active observation stays active.
- **Licence suspended or expired:** `licence_enforcement` withholds affected values (`withheld_by_licence`) and the UI shows "Not available".
- **Database unavailable:** the API returns 503 problem+json, and web shows its error state. The CDN may serve stale-if-error for public pages (to be configured at deployment).

## 11. What changes in the existing codebase (later, after approval)

- `apps/web`: new routes `/ipos/history`, `/ipos/upcoming` and `/compare`. `/ipos` and `/ipos/[id]` switch data source **behind a data-access interface**, so synthetic mode stays available for tests. Tests on synthetic data continue unchanged.
- `packages/contracts`: unchanged. MT-01 (strict `parseInstant`) is a separate, owner-gated change.
- No changes to the Stage 1 visual identity.
