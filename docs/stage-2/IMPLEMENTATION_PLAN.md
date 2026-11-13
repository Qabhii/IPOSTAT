# Stage 2 — implementation plan (PROPOSED, revision 3)

**Status:** PROPOSED, revised after Codex's REQUEST CHANGES review (F13 and the gate effects of F01 to F12; see `CODEX_REMEDIATION_REPORT.md`). Nothing here is assigned or authorized. Revision 2 separates **five approvals** that revision 1 blurred (section 1.1), adds **SD-07 and the new decisions SD-11 to SD-16** to the 2A entry gate, and moves the first licensed staging import to its own gate **G3**, distinct from historical backfill **G4**.

**Revision 3 additions (targeted remediation of the review of `6a272cc`):** Phase 2B now needs its **own explicit owner authorization** (gate **GB-entry**), not merely acceptance of 2A (F13); section 1.2 lists **exactly what G3 and G4 each require** and separates outstanding commercial requirements from blockers to synthetic engineering (F01); acceptance tests are mapped to their first implementable phase (`ACCEPTANCE_CRITERIA.md`, Phase map).

**Original status:** PROPOSED. Nothing here is assigned or authorized.
- Each phase starts only after its gate is approved by the owner and recorded in `docs/DECISIONS.md`.
- Each phase ends with Claude's report and independent Codex review, and the owner accepts it before the next begins.

## 1. Sequencing overview

```mermaid
flowchart LR
  P0[2.0 Planning<br/>revision 2] --> R{Codex re-review<br/>of revision 2}
  R --> G0{G0: synthetic<br/>architecture approval}
  G0 --> L[2.L Licensing track<br/>owner-led, parallel]
  G0 --> GA0{GA-entry: synthetic<br/>implementation authorization}
  GA0 --> A[2A Foundations<br/>synthetic only]
  A --> GA{GA accept}
  GA --> GBE{GB-entry: explicit owner<br/>authorization of 2B}
  GBE --> B[2B Read service + new routes<br/>synthetic only]
  B --> GB{GB accept}
  L --> G3{G3: bounded licensed<br/>STAGING import}
  GB --> G3
  G3 --> C[2C First provider<br/>bounded staging import]
  C --> GC{GC accept}
  GC --> G4{G4: historical backfill<br/>authorization}
  G4 --> D[2D Backfill +<br/>historical analytics]
  D --> GD{GD accept}
  GD --> G5{G5: public production<br/>launch approval}
```

The licensing track (2.L) runs in parallel with 2A and 2B. **2A and 2B need no provider and no real data**, so synthetic engineering is not blocked by F01. F01 blocks **real-data integration and live acceptance** only.

### 1.1 The five approvals (F13)

| Gate | Authorises | Does **not** authorise | Required before it (all recorded in `DECISIONS.md`, all **PENDING**) |
| --- | --- | --- | --- |
| **G0: Synthetic architecture approval** | The *design* in `docs/stage-2/` as the baseline for synthetic engineering | Any code, package, runtime | Codex re-review passes; SD-01, SD-02, SD-03, SD-08 in principle; owner reads the F01 to F13 remediation |
| **GA-entry: Synthetic implementation authorization** | Phase 2A work on synthetic data, locally | Provider contact, real data, staging, deployment | **SD-07 (schema and contract approval, which revision 1 omitted)**, SD-04 (dependencies and versions), SD-05 (local PostgreSQL runtime, including the `btree_gist` extension), SD-06 (installation scope), **SD-11** (rights model), **SD-12** (service boundary), **SD-13** (metric registry and selection policy baseline), **SD-14** (lifecycle rules), SD-15 (this gate structure), the 2A task plan with exact package list |
| **GB-entry: Phase 2B authorization** | Phase 2B work on synthetic data: the internal service, its routes and the new web routes | Provider contact, real data, staging, deployment | **GA accepted by the owner** (necessary, **not sufficient**); an explicit owner decision recorded in `DECISIONS.md` (**SD-17**) approving the 2B task plan, the added dependencies (e.g. the HTTP framework) and the `apps/web` changes; SD-12 (service boundary) confirmed against the GA outcome |
| **G3: Bounded licensed staging import** | A **bounded** trial import (current and upcoming issues, a named maximum, named fields) into a **non-production** environment | Historical backfill, public display, production | Executed licence **and a completed field-rights matrix for every field the import writes** (`DATA_SOURCE_EVALUATION.md` section 9); D05 register entry approved; staging environment and spend approved; key placed in the secret store by the owner; **GA and GB accepted, including all R-series (rights enforcement) tests passing**; SD-16 revocation deadlines approved |
| **G4: Historical backfill authorization** | Resumable, quota-bounded backfill within licensed history | Public launch | G3 import accepted (C-series); rights confirmed for **historical coverage, retention, derivation and post-termination use**; D06 methodology approved for each published statistic; D10 retention approved; coverage manifests and reconciliation plan approved |
| **G5: Public production launch approval** | Public display of licensed data | — | D09/D10, legal review of disclaimers and regulatory position, deployment approval for the specific deployment, a rights-revocation drill passed in staging, F01 licences covering public display executed |

Revision 1 started real staging imports in 2C *before* the real-data import approval (G4), which contradicted its own gate. Revision 2 fixes this: a bounded staging import is authorised by **G3 only**; **G4 governs backfill only**.

### 1.2 What G3 and G4 each require, and what blocks what (F01)

No vendor licence is granted. Every provider is "NOT GRANTED" until an executed agreement or written confirmation exists (`DATA_SOURCE_EVALUATION.md` section 9). The default-deny rule (`DATA_MODEL.md` 7.3) means a missing licence blocks **access**, never grants it.

**Outstanding commercial and legal requirements (they block real data, not synthetic engineering):**

| Requirement | Blocks | Does **not** block |
| --- | --- | --- |
| An executed licence or written confirmation for each source | G3 | 2A, 2B |
| The completed field-by-field rights matrix with clause references | G3 | 2A, 2B |
| Upstream-authority confirmation (U11) | G3 | 2A, 2B |
| Vendor choice, price, spend approval | G3 | 2A, 2B |
| SEBI permission for offer-document metadata or extracts (U7) | any use of SEBI-derived facts | 2A, 2B |
| Counsel review of disclaimers and regulatory position | G5 | 2A to 2D |

**What does block synthetic engineering (2A):** Codex's re-review passing; GA-entry approvals SD-04 to SD-07 and SD-11 to SD-14; the exact package list (SD-06); the local runtime including `btree_gist` (SD-05).

**G3: bounded licensed staging import requires ALL of:**
1. GA accepted **and** GB accepted (the rights, revocation, cache and boundary tests have passed on synthetic data).
2. An executed licence or written confirmation for the source, recorded in the D05 register.
3. The rights matrix completed **for every field the import writes**, as `rights_grant` rows with `executed_contract` or `written_confirmation` evidence and clause references; no field written without a grant.
4. Upstream authority recorded (U11); backup and termination terms recorded (U12, U14).
5. The staging environment and spend approved; the key placed in the staging secret store by the owner; no key value seen by Claude or Codex.
6. The import bounded in writing: sources, fields, the maximum number of issues and requests, the date range, and the end date.
7. SD-16 (revocation deadlines and retention) approved, and the C-06 revocation drill planned.

**G4: historical backfill requires ALL of:**
1. G3 import accepted (C-series passed).
2. Rights confirmed for **historical coverage**, retention, derivation and **continued use after termination**.
3. D06 methodology approved for every statistic to be published; D10 retention approved.
4. The coverage-manifest and reconciliation plan approved; quota and cost approved.
5. A backfill scope in writing (board, years, families, request budget).

## 2. Phases

### 2.0 Planning (this task)

- **Deliverable:** the eight documents in `docs/stage-2/` plus `CODEX_REMEDIATION_REPORT.md`.
- **Status:** revision 1 (`b2d1777`) was reviewed by Codex: REQUEST CHANGES. Revision 2 is the remediation.
- **Exit:** Codex re-review of revision 2 passes, then owner decisions on section 6.

### 2.L Licensing and source approval (owner-led; Claude supports with documentation)

1. The owner contacts the shortlisted vendors (`DATA_SOURCE_EVALUATION.md` section 4) with the question lists provided.
2. Written terms are captured, ideally reviewed by counsel; filled-in D05 checklists (`SECURITY_AND_LICENSING.md` section 5).
3. The owner selects a primary source (and optionally a secondary for reconciliation), approves the spend, and records the approval.
4. Decide whether manual extraction from official offer documents is an approved source type (legal confirmation).
5. Decide the GMP position: include via a licensed source, or "Not available".

### 2A Foundations on synthetic data (gate GA-entry)

The gate requires the approvals listed in section 1.1, **including SD-07 (schema and contracts), SD-11 to SD-14, and SD-03 to SD-06**. Work, in small commits:

1. Workspace packages: `research-contracts`, `research-domain`, `ingestion`, `apps/api`, `apps/worker`, `database/`; boundary-lint rules extended (D13).
2. Local PostgreSQL via Docker Compose. Migrations for the revision-2 `DATA_MODEL.md` schema: atomic fact observations, fact identities with head pointers, immutability and role grants, rights tables, the commit-ordered `ingest_clock`, lease/fencing tables, and the exclusion constraints, with constraint tests.
3. Domain: the time model and revision ordering, selection policy, event-folding lifecycle status (`status-v3`), versioned category schemes, the metric registry with exact money arithmetic, comparability rules, and the rights engine (default-deny), all with table-driven tests.
4. Ingestion framework: adapter interface, **fake adapter** serving invented fixtures (including partial and truncated pages), normalizer, validator, quarantine, the single `commit_batch` function (lease checks at the write boundary, group locks, transaction-specific authorisation), retry, backoff, circuit breaker, rate limiter, SSRF-safe HTTP client tested against fakes.
5. Job runner (pg-boss or graphile-worker, subject to the fencing and no-payload-in-queue requirements in `ARCHITECTURE.md` section 7) with leases, fencing tokens, the outbox (D16), `rights_epoch` propagation and the purge/restore ledger procedure.
6. Shared strict date validation (moved from `apps/web/src/lib/isoDate.ts`; resolves MT-01 **only if** the owner authorizes the contracts change).

Exit: acceptance criteria A-01 to A-09, **T-, K-, R-, L-, S-, M- series** and X-01 to X-07 (`ACCEPTANCE_CRITERIA.md`).

### 2B Read API and new routes on synthetic data (gate **GB-entry**: explicit authorization, SD-17; GA accepted is not enough)

1. `apps/api` as an **internal service**: service authentication, trusted-proxy handling, endpoints, Zod schemas and the generated OpenAPI document; problem+json errors; cache headers; rights-aware delivery with `rights_epoch`; the browser-facing limits on `apps/web` route handlers.
2. `apps/web` data-access interface: switches between the existing synthetic in-process data (for Stage 1 tests) and the API.
3. New routes `/ipos/history`, `/ipos/upcoming` and `/compare`, plus additions to `/ipos/[id]` (structure, listing outcome, documents, sources and freshness, revisions), all in the Stage 1 visual system using `packages/ui`.
4. Comparison field registry and "Not comparable" logic.
5. Playwright: overflow, touch targets, axe and wording guards on the new routes.

Exit: B-01 to B-09 and the X criteria, plus the R-series delivery tests.

### 2C First licensed provider, bounded staging import (gate G3)

1. Adapter and normalizer for the approved provider, built from its documentation with invented test payloads. Only fields with usable grants in the completed matrix are written.
2. Staging environment (own approval: hosting, spend). The owner places the key in the staging secret store.
3. **Bounded** import of current and upcoming issues only, up to the maximum agreed in G3. Reconciliation sample against official documents. A rights-revocation drill (revoke, observe withholding within the deadlines, restore a backup, verify nothing reappears).

Exit: C-01 to C-06. **No historical backfill and no public display.**

### 2D Historical backfill and analytics (gate G4)

1. Resumable, quota-bounded backfill by stable cursor, within the licensed history, with coverage manifests and reconciliation sweeps.
2. Coverage report; historical subscription and listing-performance statistics (methodology approved under D06).
3. Freshness alerting drill and a provider-outage recovery drill.

Exit: D-01 to D-06, then the Stage 2 exit. Public launch is **G5**, separately.

## 3. Effort estimate (engineering, indicative)

| Phase | Estimated effort | Main uncertainty |
| --- | --- | --- |
| 2A | **Larger than revision 1's 2–3 weeks** (the review added fencing, rights enforcement, the time model and the adversarial test suite); re-estimate in the 2A task plan | Job-engine fencing support; concurrency and crash test harness; commit-clock throughput |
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
| Stage 1 not formally closed (redesign Codex-approved at `83c66d1`; **owner visual acceptance pending**) | Ambiguous baseline | Owner decision SD-02 |
| **No executed licence covers the complete product (F01)** | Real data cannot be integrated or displayed | Field-rights matrix (`DATA_SOURCE_EVALUATION.md` section 9); owner-approved scope change where a field is unlicensable; synthetic engineering proceeds meanwhile |
| Revoked data lingering in caches, derived values, backups | Contract breach | Rights enforced at selection and delivery; `rights_epoch`; lineage; purge ledger replay on restore; measured deadlines |
| Serialised commit clock limits ingestion throughput | Slow bulk backfill | Measure in 2A; commit batches are ≤ 500 observations; the lock is held only for the final statement |

## 6. Decisions requested from the owner (proposed IDs; **all PENDING**; to be recorded in `DECISIONS.md` only when decided)

| ID | Decision | Recommendation | Gate |
| --- | --- | --- | --- |
| SD-01 | Stage 2 scope: this brief replaces `TASKS.md`'s previous Stage 2 (backend foundation + identity/employee design); identity design moves to a later stage | Approve as stated | G0 |
| SD-02 | Stage 1 closure: **owner visual acceptance of the redesign** (Codex approved `83c66d1`; acceptance not yet recorded); defer or schedule S1-UI-04/05/07/08/09 and S1-UI-06 | Owner visual acceptance, then defer the remaining shells | G0 |
| SD-03 | Architecture shape: `apps/api` (internal), `apps/worker`, new packages, boundary rules | Approve | G0 |
| SD-04 | Technology picks: Fastify, Kysely, pg-boss or graphile-worker (subject to fencing requirement), Zod, OpenTelemetry | Approve for 2A, versions pinned at install | GA-entry |
| SD-05 | Local runtime: PostgreSQL in Docker Compose for development and CI, including the `btree_gist` extension (resolves D04 for Stage 2) | Approve | GA-entry |
| SD-06 | Package installation scope for 2A (list presented in the 2A task plan) | Approve when presented | GA-entry |
| **SD-07** | **Schema and contract baseline**: `DATA_MODEL.md` revision 2 and `API_CONTRACTS.md` revision 2 (new `research-contracts`; existing contracts unchanged). **Required before 2A migrations.** | Approve after Codex re-review | GA-entry |
| SD-08 | Source strategy: primary = a licensed vendor (after quotes **and a completed rights matrix**); aggregator only as secondary or prototype; official documents linked; GMP only if licensed | Approve the strategy; the vendor comes at G3 | G0 (principle), G3 |
| SD-09 | MT-01: move strict date validation into the shared contracts | Approve as part of 2A | GA-entry |
| SD-10 | Freshness thresholds, reconciliation horizon and derived-metric formulas (D06 subset) | Review in 2A; approve before G4 | G4 |
| **SD-11** | **Rights model**: field × channel × representation, default-deny, enforcement at write, selection, derivation, delivery and cache, lineage, fail-closed | Approve | GA-entry |
| **SD-12** | **Service boundary**: internal research service, service identities, no third-party API, no export, operator CLI only | Approve | GA-entry |
| **SD-13** | **Metric registry and selection policy** baseline (`mr-1`, `sel-1`): formulas, rounding, comparability, cohorts, headline-exchange policy, subscription tolerance, minimum `n` | Approve baseline; per-statistic approval at G4 | GA-entry (baseline) |
| **SD-14** | **Lifecycle rules** (`status-v3`): event folding, reopening and resumption, operator resolution, authority and simultaneous-event precedence, closing-instant rule, listing-evidence rule, overdue grace period | Approve | GA-entry |
| **SD-15** | **Gate structure** in section 1.1 (five approvals) | Approve | G0 |
| **SD-16** | **Revocation deadlines and retention** (database immediate, replicas ≤ 15 s, last cached copy ≤ 15 s + `T_MAX`, `T_MAX` proposed 300 s, backups ≤ 35 days, per-contract withhold-versus-purge) (D10 subset) | Approve proposals; contract-specific terms at G3 | G3 |
| **SD-17** | **Phase 2B authorization**: the 2B task plan, added dependencies and `apps/web` changes (GB-entry) | Decide after GA acceptance | GB-entry |
| SC-n | Scope change for any field that cannot be licensed (`DATA_SOURCE_EVALUATION.md` 9.3) | Decide when evidence exists | G3 / G4 |

## 7. Next approval gate (G0)

1. **Done once:** Codex reviewed revision 1 (`b2d1777`) and returned REQUEST CHANGES (1 BLOCKER, 12 MAJOR). This revision is the remediation.
2. **Next:** Codex re-reviews revision 2 (scope in `CODEX_REMEDIATION_REPORT.md` section 4). The initial review is not requested again.
3. Only after that review passes does the owner decide SD-01, SD-02, SD-03, SD-08 (in principle) and SD-15 (**G0**), and start the licensing track (2.L).
4. Phase 2A can be assigned **only after GA-entry** (section 1.1): SD-04 to SD-07 and SD-11 to SD-14 recorded. Nothing in 2A connects to a provider or uses real data.

**Pending, outside this proposal:**
- The GitHub "ipotrackr" repository investigation has **not been done**. The owner has not yet supplied that prompt, and this plan does not depend on it.
- The licensing assumptions U1–U10 (`DATA_SOURCE_EVALUATION.md` section 7.2) remain unverified until written vendor or regulator confirmation.
