# Stage 2 — implementation plan (PROPOSED)

**Status:** PROPOSED. Nothing here is assigned or authorized.
- Each phase starts only after its gate is approved by the owner and recorded in `docs/DECISIONS.md`.
- Each phase ends with Claude's report and independent Codex review, and the owner accepts it before the next begins.

## 1. Sequencing overview

```mermaid
flowchart LR
  P0[2.0 Planning<br/>this document set] --> G0{G0: owner reviews<br/>proposal + Codex review}
  G0 --> L[2.L Licensing track<br/>owner-led, parallel]
  G0 --> A[2A Foundations<br/>synthetic only]
  A --> GA{GA accept}
  GA --> B[2B Read API + new routes<br/>synthetic only]
  L --> G3{G3: source approved,<br/>licence signed,<br/>key in secret store}
  B --> GB{GB accept}
  GB --> C[2C First provider<br/>non-production]
  G3 --> C
  C --> G4{G4: real-data<br/>import approved}
  G4 --> D[2D Backfill +<br/>historical analytics]
  D --> GD{GD accept}
  GD --> E[Later: deployment gate<br/>D09/D10, legal review]
```

The licensing track (2.L) runs in parallel with 2A and 2B. **2A and 2B need no provider and no real data**, so engineering can proceed while the owner negotiates licences.

## 2. Phases

### 2.0 Planning (this task)

- **Deliverable:** the eight documents in `docs/stage-2/`.
- **Exit:** independent Codex review of the proposal, then owner decisions on section 6.

### 2.L Licensing and source approval (owner-led; Claude supports with documentation)

1. The owner contacts the shortlisted vendors (`DATA_SOURCE_EVALUATION.md` section 4) with the question lists provided.
2. Written terms are captured, ideally reviewed by counsel; filled-in D05 checklists (`SECURITY_AND_LICENSING.md` section 5).
3. The owner selects a primary source (and optionally a secondary for reconciliation), approves the spend, and records the approval.
4. Decide whether manual extraction from official offer documents is an approved source type (legal confirmation).
5. Decide the GMP position: include via a licensed source, or "Not available".

### 2A Foundations on synthetic data (gate GA-entry)

The gate requires approval of SD-03 to SD-06 (package installation scope and local runtime). Work, in small commits:

1. Workspace packages: `research-contracts`, `research-domain`, `ingestion`, `apps/api`, `apps/worker`, `database/`; boundary-lint rules extended (D13).
2. Local PostgreSQL via Docker Compose. Migrations for the `DATA_MODEL.md` schema, with constraint tests.
3. Domain: the observation revision rule, source precedence, status derivation, and derived metrics, all with table-driven tests.
4. Ingestion framework: adapter interface, **fake adapter** serving invented fixtures, normalizer, validator, quarantine, idempotent writer, retry, backoff, circuit breaker, rate limiter.
5. Job runner (pg-boss or graphile-worker) with the outbox (D16).
6. Shared strict date validation (moved from `apps/web/src/lib/isoDate.ts`; resolves MT-01 **only if** the owner authorizes the contracts change).

Exit: acceptance criteria A-01 to A-09 and X-01 to X-07.

### 2B Read API and new routes on synthetic data (gate GB-entry: GA accepted)

1. `apps/api` endpoints, Zod schemas and the generated OpenAPI document; problem+json errors; cache headers.
2. `apps/web` data-access interface: switches between the existing synthetic in-process data (for Stage 1 tests) and the API.
3. New routes `/ipos/history`, `/ipos/upcoming` and `/compare`, plus additions to `/ipos/[id]` (structure, listing outcome, documents, sources and freshness, revisions), all in the Stage 1 visual system using `packages/ui`.
4. Comparison field registry and "Not comparable" logic.
5. Playwright: overflow, touch targets, axe and wording guards on the new routes.

Exit: B-01 to B-07 and the X criteria.

### 2C First licensed provider, non-production (gate G3)

1. Adapter and normalizer for the approved provider, built from its documentation with invented test payloads.
2. Staging environment (needs its own approval: hosting choice, spend). The owner places the key in the staging secret store.
3. Bounded trial ingestion of current and upcoming issues only. Reconciliation sample against official documents.

Exit: C-01 to C-05.

### 2D Historical backfill and analytics (gate G4: real-data import approval)

1. Resumable, quota-bounded backfill within the licensed history.
2. Coverage report; historical subscription and listing-performance statistics (methodology approved under D06).
3. Freshness alerting drill.

Exit: D-01 to D-04, then the Stage 2 exit.

## 3. Effort estimate (engineering, indicative)

| Phase | Estimated effort | Main uncertainty |
| --- | --- | --- |
| 2A | 2–3 weeks of focused work | Job-engine and migration-tooling choices; status-rule edge cases |
| 2B | 2–3 weeks | Comparison rules; UI for revision history |
| 2C | 1–2 weeks once a licence exists | The vendor's real schema quality and gaps |
| 2D | 1–2 weeks + backfill elapsed time | Quotas: e.g. 1,000 requests a day limits backfill speed |
| 2.L | Calendar time, owner-driven (weeks) | Vendor responsiveness, legal review |

These are planning estimates, not commitments. Each phase report states the actuals.

## 4. Cost estimates

### 4.1 Data (published prices verified on 2026-11-12, excluding GST unless stated; see `DATA_SOURCE_EVALUATION.md`)

| Option | Published price | Fit |
| --- | --- | --- |
| ipoalerts Pro | ₹4,499 / ₹8,999 / ₹12,499 per year (1,000 / 2,500 / 5,000 requests per month); GMP add-on price **unpublished** | Aggregator; overall subscription only (NSE); licence permits display but requires stopping use of the data on termination |
| IPO Guru Standard / Pro | ₹2,990 / ₹4,990 per year (1,000 / 3,000 requests per day) | Aggregator; no stated legal entity; conflicting site terms |
| CMOTS (APIDataFeed), Accord Fintech, Prime Database | **Not published** (contact sales; annual subscription) | Vendors that claim exchange empanelment (CMOTS, Accord; claim not independently verified). CMOTS's published template terms permit "exhibition on its website", with platforms set per contract. |
| NSE / BSE direct data licence | Not published in the material read (see `DATA_SOURCE_EVALUATION.md`) | Official; terms are typically institutional |

**Realistic data budget.** A low-cost aggregator could cover a prototype for under about ₹15,000 a year. However, the aggregators' licence gaps (section 5) make them weak foundations for a historical archive. An empanelled vendor licence is expected to cost substantially more, but **no price was published**, so no figure is given; obtaining quotes is task 2.L-1. No subscription will be bought without owner approval.

### 4.2 Infrastructure (rough, unverified order-of-magnitude; confirm against current provider price lists before approval)

| Item | Local / CI | Staging + small production (indicative) |
| --- | --- | --- |
| PostgreSQL | ₹0 (Docker) | A small managed Postgres instance with backups: typically tens of US dollars a month per environment |
| API + worker hosting | ₹0 | Small container or app instances: typically tens of US dollars a month |
| Redis | Not needed initially | ₹0 until measured need (D15) |
| Observability | Local | Free or low tiers initially |
| Secret store | `.env.local` | Platform-native, usually included |

No cloud resources are created in Stage 2 planning. Every environment and spend needs separate approval.

## 5. Risks

| Risk | Impact | Mitigation |
| --- | --- | --- |
| **No affordable source licenses category-wise subscription** | S2-PR-07 and comparison subscription rows degrade to overall-only or "Not available" | Ask vendors explicitly; consider an exchange data licence; design already supports partial facts |
| **Termination clauses void the historical archive** (e.g. ipoalerts: stop using data after termination) | The historical explorer depends on staying subscribed forever | Prefer licences with perpetual rights to stored history; record the termination effects in `source_licence`; enforce them in code |
| Aggregator provenance unclear (no legal entity, sources not named) | Accuracy disputes; contract enforceability | Use only as a secondary source or prototype; reconcile with official documents; prefer an empanelled vendor as primary |
| GMP has no licensable source | S2-PR-08 not delivered | Already "should", not "must"; show "Not available" |
| Issuer financials not in IPO feeds | S2-PR-10 and P/E comparisons are thin | Financials vendor (fallback) or reviewed manual extraction from offer documents, subject to legal confirmation |
| Vendor quotas slow the backfill | Phase 2D duration | Resumable backfill; negotiate a bulk export (several vendors offer one on Enterprise) |
| Legal or regulatory exposure of comparisons, statistics, GMP | Launch blocked | Legal review before launch; no recommendations; disclaimers |
| Scope creep into identity, watchlists, alerts | Delays | Explicitly out of Stage 2 (SD-01) |
| Stage 1 not formally closed | Ambiguous baseline | Owner decision SD-02 |

## 6. Decisions requested from the owner (proposed IDs; to be recorded in `DECISIONS.md` only when decided)

| ID | Decision | Recommendation |
| --- | --- | --- |
| SD-01 | Stage 2 scope: this brief replaces `TASKS.md`'s previous Stage 2 (backend foundation + identity/employee design); identity design moves to a later stage | Approve as stated |
| SD-02 | Stage 1 closure: accept the redesign; defer S1-UI-04/05/07/08/09 and S1-UI-06 (or schedule them) | Owner visual acceptance, then defer the remaining shells |
| SD-03 | Approve the architecture shape: `apps/api`, `apps/worker`, new packages, the boundary rules | Approve |
| SD-04 | Technology picks: Fastify, Kysely, pg-boss or graphile-worker, Zod, OpenTelemetry | Approve for 2A, with versions pinned at install |
| SD-05 | Local runtime: PostgreSQL in Docker Compose for development and CI (resolves D04 for Stage 2) | Approve |
| SD-06 | Package installation scope for 2A (the list to be presented in the 2A task plan) | Approve when presented |
| SD-07 | The data model and the `Field` envelope as the contract baseline (new `research-contracts`; existing contracts unchanged) | Approve after Codex review |
| SD-08 | The source strategy: primary = an empanelled licensed vendor (after quotes); aggregator only as secondary or prototype; official documents linked; GMP only if licensed | Approve the strategy; the vendor choice comes later (G3) |
| SD-09 | MT-01: move strict date validation into the shared contracts | Approve as part of 2A |
| SD-10 | Freshness thresholds and derived-metric formulas (D06 subset) | Review in 2A; approve before 2D |

## 7. Next approval gate (G0)

1. Codex independently reviews this proposal.
2. The owner decides SD-01 and SD-02, and SD-03 to SD-08 in principle.
3. The owner starts the licensing track (2.L).

Phase 2A can then be assigned. Nothing in 2A connects to a provider or uses real data.

**Pending, outside this proposal:**
- The GitHub "ipotrackr" repository investigation has **not been done**. The owner has not yet supplied that prompt, and this plan does not depend on it.
- The licensing assumptions U1–U10 (`DATA_SOURCE_EVALUATION.md` section 7.2) remain unverified until written vendor or regulator confirmation.
