# Stage 2 — architecture (PROPOSED, revision 3)

**Status:** PROPOSED, revised after Codex's REQUEST CHANGES review of `b2d1777` (F02, F03, F06, F11; see `CODEX_REMEDIATION_REPORT.md`). Revision 3 aligns this document with the revised data model (single `commit_batch`, lease checks at the write boundary, one read predicate, absolute `deliverUntil` across caches). Revision 2 changes: an **internal** research service with enforced boundaries (sections 1, 2), transaction boundaries, leases and fencing (section 4), rights enforcement in the read path (sections 6, 10), and the corrected job set (section 5).

**Original status:** PROPOSED for review. It refines the root `docs/ARCHITECTURE.md` (whose overall shape is D02, still PROPOSED) for the Stage 2 real-data scope.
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
      A[apps/api<br/>INTERNAL research service<br/>no public ingress]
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
    W -->|server-side fetch<br/>service identity svc-web| A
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

**Hard boundaries (revised, F02):**
- The browser talks only to `apps/web`. **`apps/api` is an internal research service, not a public API.** It has no public ingress, authenticates every call by service identity (mTLS or short-lived signed token), sends no CORS headers, and rejects browser `Origin` requests. CORS is not access control (`API_CONTRACTS.md` section 1).
- No third-party programmatic access, bulk export or data feeds are offered. A third-party API would be a separate licensed product and a separate approval.
- Only `apps/worker` holds provider credentials and makes outbound provider calls.
- The database is reachable only from the research service (`app_api`, delivery functions only), the worker (`app_worker`, write functions only), the operator CLI (`app_operator`) and migrations (`app_migrator`). Roles are in `DATA_MODEL.md` section 6.4.
- Rights are enforced **in the read path at selection and at delivery**, not by a scheduled job (`DATA_MODEL.md` section 7).

## 2. Components

| Component | Responsibility | Must not |
| --- | --- | --- |
| `apps/web` (exists) | Render pages; call `apps/api` from server components or route handlers; HTTP caching headers; Stage 1 UI and synthetic regression tests | Hold provider keys; query the database directly; compute financial metrics (it displays API values) |
| `apps/api` (new, **internal**) | Versioned read-only REST for `apps/web` (`API_CONTRACTS.md`); input validation; the metric registry; **rights-aware selection and delivery** (second check against the rights snapshot, `rights_epoch` on every response, fail closed); cache headers; per-identity and attested-client rate limiting | Be reachable from the internet; write domain data; call providers; return data without a usable grant for the channel |
| `apps/worker` (new) | Scheduler, ingestion pipeline, backfills, reconciliation sweeps, retention clean-up, provider health. **Not** the rights control. | Serve public traffic; write outside the `app_worker` functions; write without a current fencing token |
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
- Currency is INR. Amounts in crore or lakh are converted to paise by exact decimal arithmetic (lakh × 10^7, crore × 10^9), never floating point. A value that is not an exact integer number of paise is quarantined, not rounded (`DATA_MODEL.md` 11.4).
- Timestamps carry a zone; a date-only value is kept as an IST calendar date with `precision: date` and is **never converted to 00:00**.
- **Rights check on write:** every field written needs a usable `normalized_observation` grant under the single read predicate (`DATA_MODEL.md` 7.3); raw payloads and quarantine excerpts are written only with their own grants (default: not stored). Otherwise the field is quarantined with a value hash only.
- Offer-document URLs are accepted only as `https` links on allowlisted official domains and are never fetched.
- Unknown enum values are quarantined, never coerced.

**Transaction boundaries (F06)**, specified in `DATA_MODEL.md` section 6:
- Fetch, hash and normalise run **outside** any database transaction.
- **`commit_batch`** is the only write path for the worker: one function, one transaction per page or logical batch (≤ 500 observations), with no separate checkpoint, outbox or quarantine calls. Order: rights-epoch share lock → lease check (token, owner, unexpired by the database clock) → source/licence/rights check → group locks then identity locks (ascending) → revisions and segment-head moves (outbox rows written by trigger) → quarantine, coverage, checkpoint, counters → second lease check → commit sequence last (`DATA_MODEL.md` 6.2). It commits as a whole or not at all.
- Retried on deadlock/serialisation/lock-timeout, bounded; other errors roll back and leave the checkpoint unchanged.
- Crash behaviour for every point (before fetch, mid-transaction, after commit, outbox pending, lease expired with and without takeover, revocation in flight) is tabulated in `DATA_MODEL.md` 6.6 and tested with failpoints.
- **Timing bounds (proposed, D09):** lease TTL 30 s, heartbeat 10 s, `commit_batch` timeout ≤ 10 s; takeover only after expiry by the database clock (`DATA_MODEL.md` 6.5).

**Idempotency, leases and retries:**
- Each job has an idempotency key `(job_kind, source, params hash, scheduled_slot)` and a **lease with a monotonic fencing token** (`DATA_MODEL.md` 6.5). `commit_batch` verifies token, owner **and unexpired lease** inside its transaction, twice, so a worker that lost its lease (taken over or not) cannot write even if it is still running.
- Observation inserts are idempotent by `(fact_identity_id, idempotency_key)`; a replay is a no-op plus a verification touch.
- Retries use exponential backoff with jitter, a bounded number of attempts, and respect `Retry-After`. **After exhaustion** the job goes to a dead letter with an operator alert, the checkpoint is **not** advanced, and `last_verified_at` is not advanced.
- Jobs are at-least-once, and every step is safe to repeat.
- **A response is classified before anything is written** (explicit replacement, sparse, temporary failure, incomplete page, confirmed retraction). Sparse responses write nothing, partial pages never advance the watermark, and absence never implies deletion (`DATA_MODEL.md` 13.2).

## 5. Scheduling (proposed cadences, bounded by each licence's rate limits)

| Job | Cadence | Notes |
| --- | --- | --- |
| `refresh_open_issues` | During bidding days, every 15–30 min, 09:00–19:00 IST | Within the vendor quota; subscription is published by exchanges at intervals |
| `refresh_upcoming` | Every 6 h | New announcements, date and price-band revisions |
| `finalize_closed` | Daily, until listing + 1 day | Final subscription, allotment date, listing result |
| `refresh_gmp` | 2–3 times a day while the issue is open or upcoming | **Only if** a GMP source is approved |
| `backfill_range` | Manual (CLI), resumable by stable cursor and checkpoint (never OFFSET paging) | Bounded by quota; dry-run mode; only within licensed history; singleton per `(source, range)` lease; unmatched provider records go to a review queue, not new IPOs |
| `retention_cleanup` | Daily | **Clean-up only**: purge data past `max_retention_days` or after `on_termination` obligations, via `purge_source`. **Not the rights control**: revocation is enforced at selection and delivery and takes effect without this job running (`DATA_MODEL.md` 7.4). |
| `reconciliation_sweep` | Listing +1 d, +7 d, +30 d, +90 d, then annually | Verification and correction/retraction detection (`DATA_MODEL.md` 13.5) |
| `catch_up` | After a provider outage | Re-enumerate the outage window from the checkpoint |
| `freshness_audit` | Every 15 min | Emits stale-data metrics (based on `last_verified_at`) and alerts |
| `rights_epoch_watch` | Continuous | Confirms replicas picked up each `rights_epoch` within the target; alerts otherwise |

The market calendar (trading holidays) is a maintained table, from an official source or entered manually and reviewed.

## 6. Read path and caching

1. `apps/web` server components fetch `apps/api` with a short revalidate window (e.g. 60 s for open issues, 1 h for historical pages).
2. `apps/api` reads **delivery functions** that apply rights and the selection policy (not base tables). Responses carry `ETag`, `meta.rightsEpoch`, `meta.selectionPolicy` and per-field `lastVerifiedAt` (`API_CONTRACTS.md` section 2).
3. A CDN can sit in front of the **web pages** later (deployment is a separate approval). Every governed response carries an **absolute `deliverUntil`**; every layer (service, web data cache/ISR, CDN, browser) may only shorten it, and `stale-while-revalidate`/`stale-if-error` are 0 for governed content. Conditional requests return 304 only after the service re-evaluates rights (`DATA_MODEL.md` 7.4). Cache keys and ETags include `rights_epoch`. The research service itself is never behind a public cache.
4. **Redis is not needed for the first release.** Postgres with indexed current-view tables, plus HTTP caching, is enough for the expected data volume: thousands of IPOs and hundreds of thousands of observations. Redis is added (D15) only on measured need, e.g. API rate-limit counters across replicas or hot-response caching.

Cache invalidation goes through the outbox (D16): an ingestion commit records an `ipo_changed` event, and a rights change records `rights_changed` in the same transaction as the `rights_epoch` bump. A dispatcher purges or bumps the relevant cache keys. The TTL cap bounds exposure even if purge fails.

## 7. Technology choices requiring decision (recommendations)

| Area | Recommendation | Why | Alternative |
| --- | --- | --- | --- |
| API framework | **Fastify** + Zod type provider | Mature, fast, schema-first, small surface | NestJS (heavier); Next.js route handlers only (couples API to web, weaker separation) |
| Job queue | **pg-boss** or **graphile-worker** (Postgres-backed) | Durable without new infrastructure; transactional with the outbox (D16) | BullMQ (needs Redis as a durable store, which conflicts with D15's derived-only rule) |
| Database access | **Kysely** (typed SQL builder) + plain SQL migrations | Explicit SQL for time-series and observation queries; no ORM magic over revisions | Drizzle; Prisma (weaker fit for append-only and bitemporal patterns) |
| Validation | **Zod** (a **new** dependency: the Stage 1 contracts use hand-written validators) | One schema language for API input, output and OpenAPI generation | Keep hand-written validators (more code, no OpenAPI generation) |
| Local runtime | PostgreSQL 16/17 via Docker Compose (local only) | Reproducible | Native Postgres install |
| Observability | OpenTelemetry SDK + structured JSON logs with an allowlisted field logger | Vendor-neutral | Vendor SDK directly |

**Selection constraints added by the review (F06).** Whichever job engine is chosen must be evaluated against, and may not weaken:
- application-level **lease fencing**: our write functions verify `(job_id, fencing_token)` inside the data transaction. If an engine cannot expose a monotonic token, we keep our own lease table beside it;
- **no provider payload in job or queue rows** (job parameters are bounded and contain no payload; otherwise queue tables become an unlicensed storage path, tested by the prohibited-storage canary test);
- participation in the same transaction as the outbox and data writes;
- the PostgreSQL **`btree_gist`** extension (for exclusion constraints) is a runtime extension and is part of the runtime approval (SD-05), not an assumed default.

Each new package is a dependency addition that needs a documented justification and owner approval of the installation scope (`AGENTS.md`). Exact versions are pinned at the time of the install task.

## 8. Monitoring and provider health

| Signal | Alert when |
| --- | --- |
| Freshness lag per fact family (open issues especially) | Over its freshness threshold (`DATA_MODEL.md` section 9) |
| Ingestion run failures per source | 3 consecutive failures, or circuit open |
| Quarantine rate | Over 2% of records in a run (threshold proposed) |
| Unresolved data conflicts | Any conflict on a price, lot or date fact |
| Quota headroom | Under 20% of the daily quota before 15:00 IST |
| Rights epoch propagation | Any replica behind the database `rights_epoch` for more than the target |
| Fencing rejections | Any (expected only after a lease loss); sustained rate means lease TTL is mis-set |
| Outbox backlog | Oldest undispatched event older than the cache-purge target |
| Coverage manifests | Any `partial` or `unknown` manifest older than 7 days |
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
- **Invalid payload:** quarantine. The previous head stays the head.
- **Partial or truncated provider response:** accepted facts are written; the watermark does not advance; nothing is inferred deleted (`DATA_MODEL.md` 13.2).
- **Licence suspended, expired or revoked:** the next read withholds the affected values (`withheld_by_licence`) with no job involved; the UI shows "Not available". Targets: database immediate, service replicas ≤ 15 s, last cached copy anywhere ≤ 15 s + `T_MAX` (proposed 300 s) = 315 s after the commit (**PENDING owner approval, D10**).
- **Worker outage:** has no effect on rights enforcement (it lives in the read path). Freshness degrades honestly because `last_verified_at` stops advancing.
- **Rights state unreadable or stale beyond target:** fail closed with 503 `rights-unavailable`; no rights-governed data is served.
- **Stale worker / lost lease:** writes are rejected by the fencing check; the job is retried by the current lease holder.
- **Backup restore / startup:** the service starts in `rights-degraded` (503 for governed routes) and serves only after the external ledger is reconciled, the epoch is advanced past it, and the startup scan passes. An unreachable ledger keeps it degraded (`DATA_MODEL.md` 7.6).
- **Database unavailable:** the API returns 503 problem+json, and web shows its error state. The CDN may serve stale-if-error for public pages (to be configured at deployment).

## 11. What changes in the existing codebase (later, after approval)

- `apps/web`: new routes `/ipos/history`, `/ipos/upcoming` and `/compare`. `/ipos` and `/ipos/[id]` switch data source **behind a data-access interface**, so synthetic mode stays available for tests. Tests on synthetic data continue unchanged.
- `packages/contracts`: unchanged. MT-01 (strict `parseInstant`) is a separate, owner-gated change.
- No changes to the Stage 1 visual identity.
