# IPO STAT — proposed architecture

Project status: **STAGE 1 IN PROGRESS** (see `TASKS.md`, `DECISIONS.md` Approval A01)  
Architecture status: **PROPOSED baseline, PARTIALLY APPROVED for Stage 1 frontend-UI-shell scope** — a Next.js/TypeScript/Tailwind frontend workspace now exists (Milestone 1). **Approval A06 (2026-11-19)** authorizes only the Stage 2A.1 local backend foundation as an exception to the Stage 2 gate order: `apps/api` (Fastify, health endpoints, service-token authentication), a forward-only migration runner with no domain schema, and a loopback-only PostgreSQL 17 compose file for local development. No IPO domain schema, cache, provider connection, shared or deployed environment, or other backend runtime is authorized

This proposal follows the owner's technology preferences. Framework versions, providers, libraries, deployment topology, and service-level targets remain undecided beyond what Approval A01 fixed for the Stage 1 frontend (Next.js, React, TypeScript, Tailwind, pnpm workspaces — see D12–D19). No backend packages or services may be initialized beyond those A06 authorizes for Stage 2A.1 (fastify, zod, pg, @types/pg; local PostgreSQL 17) without a further, separate Stage 2 approval.

## Proposed system shape

```mermaid
flowchart TD
    U[Public visitors and investors] --> E[CDN and WAF]
    E --> W[Next.js web application]
    E --> L[API load balancer]
    W --> L
    L --> A[Node.js TypeScript API: modular monolith]
    A --> P[(PostgreSQL)]
    A --> R[(Redis: cache and rate limits)]
    P --> J[Outbox dispatcher and job system]
    J --> K[Background workers]
    K --> P
    K --> R
    S[Separately approved data providers] --> K
    K --> N[Separately approved notification providers]
    A --> O[Metrics, traces and redacted operational logs]
    W --> O
    K --> O
```

All components and external connections in the diagram are proposed future components. Monitoring payloads must exclude credentials, tokens, and financial data. The durable job system's implementation is TBD; Redis caching does not itself provide durable job guarantees.

## Runtime responsibilities

| Component | Proposed responsibility | Boundary |
| --- | --- | --- |
| Next.js + React + TypeScript | Public pages, investor/employee interfaces, rendering, accessibility, presentation | No parallel copy of domain logic or direct database access; server rendering calls the API |
| Node.js + TypeScript API | Validation, identity enforcement, RBAC, domain use cases, API contracts | Modular monolith; backend framework TBD |
| PostgreSQL | Canonical records, revisions, identities if approved, ownership, transactional outbox and audit metadata | Source of truth; schema and migration rules reviewed before implementation |
| Redis | Disposable derived caches, bounded counters and distributed rate limits | No canonical financial or investor record storage; eviction must not lose business state |
| Workers | Approved ingestion, normalization, scheduled processing and alerts | Separate process entry point using the same domain modules; idempotent, bounded jobs |
| CDN / WAF / load balancing | Cache eligible public content, filter abusive traffic, route requests, health checks | Defense in depth; not a substitute for API authorization |
| Observability and CI/CD | Operational signals, automated checks, build artifacts and controlled releases | Redacted output, scoped identities, explicit deployment approval |

Use a same-origin web/API route arrangement where practical to simplify browser policy, with the API still responsible for authorization. Hosting and routing details require approval. Any Next.js server actions or route handlers must remain thin presentation adapters and must not bypass the API's authorization or duplicate business rules.

## Modular monolith boundaries

Proposed backend modules are `identity`, `investors`, `ipos`, `market-data`, `stocks`, `screeners`, `watchlists`, `notifications`, `admin`, and `audit`. These are a full-product map; create modules only as approved tasks need them. A future `partner-integrations` boundary is reserved conceptually and must not be implemented yet.

Each module owns its domain model, use cases, persistence access, and public internal interface. Other modules use those interfaces rather than reaching into private repositories or mutating another module's tables. A single PostgreSQL cluster initially may hold these tables; logical ownership does not imply separate databases or microservices. Avoid a shared library that accumulates unrelated business logic.

## Proposed directory structure

*Historical (Stage 0):* only the seven documentation files existed then. The paths below remain a proposal. What exists now is `apps/web`, `packages/contracts` and `packages/ui` (Stage 1), and `apps/api` and `database/migrations` (Stage 2A.1, A06); the backend modules listed below are not built.

```text
IPO/
  AGENTS.md
  CLAUDE.md
  docs/
    PRODUCT_SPEC.md
    ARCHITECTURE.md
    SECURITY.md
    TASKS.md
    DECISIONS.md
  apps/                         # future, after approval
    web/                        # Next.js UI and presentation adapters
    api/                        # HTTP composition root and middleware
    worker/                     # worker composition root
  packages/                     # future; create only when needed
    backend/                    # backend-only domain modules and persistence
      src/modules/
    contracts/                  # safe DTOs and validation contracts; no secrets
    ui/                         # reusable presentation components
    config/                     # shared lint/type/build configuration
  database/                     # migrations and synthetic seed definitions
  tests/                        # cross-application integration and E2E tests
  infra/                        # reviewed infrastructure definitions, later
```

Co-locate unit tests with their modules; use `tests/` for behavior crossing process or module boundaries. Browser bundles may import safe contracts and UI code, never backend modules or server configuration. Workspace tooling and dependency direction checks require a Stage 1 decision. Do not create empty scaffolding for deferred modules.

## Proposed records and data flows

Canonical concepts include IPOs and revisions, securities and exchange identifiers, price-band revisions, subscription observations by category, GMP observations, source provenance, stock prices/corporate actions/dividends, users/sessions, watchlists, saved filters, notification preferences/deliveries, employee roles/permissions, audit metadata, and outbox jobs. This is a conceptual model, not an approved schema.

- **Public research reads:** edge cache when eligible; API validates bounded query inputs; Redis can serve a versioned derived response; PostgreSQL supplies canonical data on a miss. Responses carry as-of/freshness metadata. Never publicly cache personalized responses or authenticated content.
- **Investor writes:** authenticate, authorize ownership, validate, and commit canonical state plus any outbox record in one PostgreSQL transaction. Invalidate or version relevant caches after commit. Define idempotency for retryable operations.
- **Ingestion:** only approved provider adapters; enforce source rights, timeouts, payload validation, provenance, revision rules, deduplication keys, and quarantine of invalid input. Retry with limits and backoff. Preserve prior valid observations. Prototype adapters use synthetic fixtures and make no external calls.
- **Alerts:** dispatch committed outbox records to workers, re-check consent and current permissions before delivery, use delivery idempotency keys, track outcomes and dead-letter failures. Assume at-least-once execution; design for retries without duplicate user effects.

Use exact decimal representations for prices and amounts; serialize explicitly rather than silently rounding with binary floating-point arithmetic. Store timestamps in UTC and distinguish market-local dates. Define stable pagination and indexed query paths from approved access patterns. Preserve methodology and revision information for historical calculations. Raw licensed payload storage and retention require source-specific approval; do not assume redistribution or indefinite retention rights.

## Performance and scaling plan

Start with a modular monolith, stateless API replicas, connection pooling, appropriate indexes, bounded pagination/query complexity, public caching, and workers. Scale processes independently when evidence warrants it. Do not introduce sharding, microservices, replicas, or partitioning merely to claim readiness; each requires measured need and an approved decision.

The **10,000 HTTP RPS target is not demonstrated capacity**. Before a benchmark, approve and record:

- Whether the target includes edge hits, origin requests, and which routes count; report each separately.
- Endpoint mix, authentication mix, read/write ratio, cache hit rate, dataset size, hot-key distribution, and freshness rules.
- Infrastructure sizes, replica counts, database connection limits, provider quotas, geographic/client behavior, and cost ceiling.
- Warm-up, sustained duration, bursts, concurrency, p50/p95/p99 latency, errors, saturation, and correctness checks.
- Cold-cache and invalidation behavior, worker backlog, slow dependencies, database failover, and recovery scenarios.

Numerical SLOs and pass thresholds are TBD and need owner approval before testing. Run load tests only against authorized environments and synthetic datasets. Preserve sanitized reports with commit/build references and limitations; passing one workload does not establish all workloads.

Prevent cache stampedes through bounded refresh/coalescing behavior, cap expensive screeners, apply timeouts and backpressure, and make stale-data behavior explicit. Rate limits must combine edge and API protections. Decide route-specific behavior when Redis fails: protected authentication/admin/write routes should fail safely rather than silently bypass abuse controls; public reads may use bounded degraded behavior. Exact policies need review.

## Delivery and operation proposal

CI should run formatting/linting, type checks, relevant unit/integration/E2E tests, secret and dependency checks, and architecture/security review gates. Builds should be reproducible from a locked dependency graph. Do not install tooling or set up CI in Stage 0.

Later environments should isolate development, test/staging, and production identities/data. Every deployment needs explicit owner approval. Use reviewed, backward-compatible migrations, recovery plans, health/readiness checks, graceful shutdown, and rollback criteria. Test backup restoration against approved RPO/RTO values, both TBD. Metrics should cover latency/errors/saturation, database pools, cache behavior, data freshness, ingestion failures, alert delivery, and authorization failures without recording sensitive payloads.

## Main tradeoffs and unresolved choices

A modular monolith reduces initial operational complexity but needs enforced module boundaries and ownership. Redis improves selected read paths but adds stale-data and outage risks. A separate API/worker process supports scaling but introduces deployment and contract coordination. Live financial analytics depend on licensing and quality as much as throughput. Approval items are tracked in `DECISIONS.md`; no provider, identity library, queue engine, budget, or production SLO has been selected.
