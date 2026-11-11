# IPO STAT — decisions and approval register

Project status: **STAGE 1 IN PROGRESS** (see `TASKS.md`)  
Baseline date: 2026-11-11 (Asia/Kolkata)  
Product and architecture decisions: **PARTIALLY APPROVED — see Approval A01 below for D12–D21 and the stage reorder; D01 and D05–D11 remain PROPOSED and unapproved**

## Status and authority

`PROPOSED` means pending owner decision. `APPROVED` requires explicit human owner approval tied to an identifiable baseline and scope. `DEFERRED` requires a recorded decision to defer; it is not permission to implement a placeholder solution. `REJECTED` and `SUPERSEDED` preserve history. Editing a status is not evidence of approval.

No product or architecture proposal is approved by this file's creation. The user's initial instructions establish the operating constraints below, not acceptance of every implementation choice. Record actual approvals with date/time zone, owner reference or exact instruction reference, document version/commit or identified file baseline, approved items, exclusions, and follow-up conditions. Never invent a commit ID or approval reference.

## Confirmed operating constraints from the initial instruction

| ID | Constraint | Authority |
| --- | --- | --- |
| C01 | Stage 0 planning only; create seven documents and review contradictions; wait before Stage 1 | Human owner's initial project instruction |
| C02 | Claude is primary developer; Codex is independent architecture/security/QA reviewer; human owns final product and high-risk approvals | Human owner's initial project instruction |
| C03 | No application build, package installation, external service initialization, deployment, or real user data now | Human owner's initial project instruction |
| C04 | No PAN rental or third-party IPO application flow; no real lending without authorized integrations | Human owner's initial project instruction |
| C05 | No real PAN/bank information during prototyping; no unauthorized scraping; approved external financial sources only | Human owner's initial project instruction |
| C06 | No credentials, tokens, or financial data in AI logs | Human owner's initial project instruction |
| C07 | All product requirements remain proposed until owner approval; 10,000 RPS is a target, not demonstrated capacity | Human owner's initial project instruction |
| C08 | Never deploy without explicit owner approval | Human owner's initial project instruction for Claude; applied consistently to all project actors |

## Proposed decision register

D12–D21 below have status **APPROVED** (Approval A01, 2026-11-11 — see the Approval log for exact scope). All other entries (D01, D05–D11) have status **PROPOSED**; proposed defaults are recommendations for review, not permissions.

| ID | Decision / proposed direction | Tradeoff or unresolved choice | Approval needed before |
| --- | --- | --- | --- |
| D01 | Approve this planning baseline and Stage 1 scope; favor P01–P04 synthetic prototype first | Full vision includes later identity, stocks, notifications, and NBFC work; initial scope deliberately limited | Any Stage 1 assignment |
| D02 | Use Next.js/React/TypeScript web, Node.js/TypeScript API, PostgreSQL, selective Redis, workers, and a modular monolith | Backend framework, supported versions, module boundaries, contracts, and hosting remain to be selected; extra operational components need justification | Foundation choices or implementation |
| D03 | Use the proposed directory layout with workspace tooling and meaningful automated checks | Package manager, test tooling, version policy, CI provider, dependency review and install plan TBD | Scaffolding or package installation; owner must authorize installation scope |
| D04 | Use synthetic local development with separately authorized database/cache/job runtimes | Queue durability, local containers/processes, resource use, and service initialization boundaries TBD; no remote services implied | Runtime initialization or dependent data-layer work |
| D05 | Approve a source register for each financial dataset and provider | Rights to ingest, derive, display, retain, redistribute, and automate; provenance, costs and quotas must be established | Any live financial source connection or ingestion |
| D06 | Define quality, freshness, revision, GMP and stock/dividend methodologies | Unofficial indicators, missing data, corrections, corporate actions, and data-delay tolerances | Corresponding analytics or live data acceptance |
| D07 | Select investor and employee identity/session strategy and RBAC matrix | Managed vs application-managed identity, MFA, recovery, session controls, employee privilege and support access | Authentication/RBAC implementation or trust-boundary changes |
| D08 | Approve notification channels, preferences, consent, and delivery vendor | Delivery cost, opt-out semantics, privacy, deduplication and retry behavior | Notification provider initialization or real delivery |
| D09 | Define capacity workload, SLOs, RPO/RTO, topology and budget | CDN vs origin accounting, read/write mix, cache behavior, dataset size, sustained duration, cost and failure testing | Benchmark environment provisioning, load testing, or capacity claims |
| D10 | Approve data governance and launch readiness | Retention/deletion, source rights, privacy, real user collection, employee auditing, incident ownership, legal review, commercialization/billing scope, and release criteria | Applicable real data collection, live operation, or launch; every deployment still needs its own approval |
| D11 | Consider a future authorized NBFC partner integration | No partner selected; legal authority, contracts, consent, data minimization, security, reconciliation and prohibited-flow boundaries unresolved | Any regulated integration design beyond discovery or any partner connection |
| D12 | Use TypeScript across a monorepo workspace structure | Refines D03; package manager/workspace tool (e.g. pnpm/Turborepo workspaces) still TBD | Scaffolding or package installation |
| D13 | Enforce module boundaries via an ESLint dependency-direction rule set | Resolves prior review BLOCKER on missing boundary tooling (see `../reviews/stage-0-claude-review.md`); exact rule configuration TBD | Before any workspace scaffolding task |
| D14 | Use PostgreSQL as the sole canonical database | Refines D02; no substantive change from existing baseline | Foundation choices or implementation |
| D15 | Use Redis only for derived caches and rate-limiting infrastructure | Refines D02/D04; reaffirms no canonical storage in Redis; fail-open/fail-closed behavior per route class on Redis outage remains unresolved | Foundation choices or implementation |
| D16 | Use a PostgreSQL-based transactional outbox for reliable event publication, with durable worker processing and idempotency | Resolves prior review BLOCKER on undefined outbox mechanism and MAJOR on idempotency design, at the shape level; exact table schema, retry/backoff limits, and idempotency-key format remain TBD | Before any schema draft task |
| D17 | Use secure, server-managed sessions with HttpOnly cookies and an MFA-ready design | Resolves prior review BLOCKER on undecided identity/session shape (application-managed identity); recovery flow, MFA provider, CSRF defense, and session lifetime remain TBD; real account creation still requires separate approval before any live-user milestone | Authentication/RBAC implementation or trust-boundary changes |
| D18 | Enforce authorization centrally in the API, including resource-level ownership checks | Resolves prior review MAJOR on missing centralized authorization pattern, at the shape level; exact middleware/guard implementation TBD | Before any ownership-checked route is implemented |
| D19 | Design toward 10,000 HTTP RPS; make no performance claim without benchmark evidence | Reaffirms C07/D09; workload decomposition (edge/origin/auth/write split) is still required before any benchmark, and none has run | Benchmark environment provisioning or any capacity claim |
| D21 | Extend D20's Stage 1 UI-shell scope to also include P06 (sign-in/sign-up), P09 (watchlist/alerts), and P10 (employee/admin navigation) as synthetic-data UI prototypes only | No real identity, storage, accounts, or RBAC enforcement in any of these; production backend implementation of P06/P09/P10 remains gated as before | Approved by owner 2026-11-11 (see Approval log, Approval ID A01) |
| D20 | **APPROVED** (Approval A01, 2026-11-11). Reorder proposed stages: Stage 1 = frontend UI/UX (including P07 investor-dashboard and P08 advanced-screener UI shells on mocked data only); Stage 2 = backend engineering, PostgreSQL/Redis integration, identity/authorization/employee modules; Stage 3 = NBFC partner integration (gated); Later = performance/security/launch | Resolved the conflict this originally flagged against `PRODUCT_SPEC.md`'s phase map (P01–P04 initial scope; P06/P07/P08/P10 as later milestones): the owner's approval explicitly authorizes P07/P08 **UI shells only** (no backend, no persistence, no real identity) within the new Stage 1. Their backend/data implementation remains gated exactly as before under D06/D07/D10. Folding identity/authorization/employee-module design into the new Stage 2 does not authorize real account creation or live employee workflows without the separate approvals `AGENTS.md` already requires | Satisfied by Approval A01 — see Approval log below |

Detailed choices may be split into additional decision records during approved work. Do not label D02 approved while leaving an implemented trust boundary implicitly selected. Record what a partial approval covers and what remains open. Provider selection, external spend, destructive/production migrations, authentication changes, and deployment need the specific approval required by `../AGENTS.md`.

## Scope notes (documentation additions within Stage 0)

| ID | Note | Authority | Scope |
| --- | --- | --- | --- |
| SN01 | Owner directed creation of an additional Stage 0 review artifact, `docs/reviews/stage-0-claude-review.md`, containing Claude's independent architecture assessment of the existing seven planning documents | Human owner instruction, 2026-11-11 (session request to produce and save an architect-level review) | Limited to this one additional read-only review file; does not expand Stage 0 authorization to application code, packages, services, deployment, or real user data; does not itself approve any reviewed decision (D01–D11) or any document content it discusses |

This is a scope note, not a product or architecture approval. It exists so `AGENTS.md`'s "seven initial documentation files" authorization boundary has a recorded, non-assumed basis for the one additional file created alongside it.

## Approval log

```text
Approval ID: A01
Owner instruction/reference: Chat session instruction, "IPO STAT — OWNER APPROVAL AND STAGE 1 EXECUTION", received 2026-11-11
Date and time zone: 2026-11-11, Asia/Kolkata
Baseline/version: No git repository exists; baseline is the document set as it stood immediately before this approval (this edit)
Decision IDs and exact scope approved:
  - D12-D19 approved as the proposed technical architecture baseline, subject to implementation validation
  - D20 approved: revised stage order (Stage 1 = frontend UI/UX, Stage 2 = backend engineering, Stage 3 = NBFC (gated), Later = performance/security/launch)
  - D21 approved: Stage 1 UI-shell scope extended to P06 (sign-in/sign-up), P09 (watchlist/alerts), P10 (employee/admin navigation), all synthetic-data UI prototypes only
  - Package manager: pnpm; Frontend: Next.js + React + TypeScript; Styling: Tailwind CSS; Architecture: modular monorepo; future backend DB: PostgreSQL; future backend cache: Redis
Package installation/local runtime permissions, if any: Frontend/tooling package installation authorized for Stage 1 scope only (Next.js, React, TypeScript, Tailwind, ESLint and boundary tooling, test tooling). No backend runtime, database, or cache service installation or initialization is authorized by this approval.
Excluded actions and unresolved choices: No real authentication, no production backend or database connections, no real PAN/bank/financial/personal data, no live market-data ingestion, no lending/brokerage/IPO-application workflows, no production deployment, no secrets/API keys, no claim that 10,000 RPS is achieved, no scope outside the approved Stage 1 list
Conditions and next stage gate: Work proceeds in milestones; Milestone 1 (project init, shared layout/navigation, design system, landing page, synthetic IPO data contracts) runs first; lint/type/build/test checks reported; stop for review before Milestone 2; Stage 2 (backend) remains separately gated
Recorded by: Claude, on explicit owner instruction
```

No external financial provider, auth provider, cloud vendor, queue engine, deployment, or real user data collection is approved by A01.

```text
Approval ID: A02
Owner instruction/reference: Chat session instruction, "IPO STAT — MILESTONE 1 ACCEPTANCE", received 2026-11-12
Date and time zone: 2026-11-12, Asia/Kolkata
Baseline/version: Commit 0f83eb2 (git repository initialized under A01; this is the exact commit Codex independently verified and approved)
Decision IDs and exact scope approved:
  - Owner accepts Stage 1 Milestone 1 as complete at commit 0f83eb2, following Codex's independent verification and approval of that same commit
  - This is an acceptance of delivered work, not a new architecture or product decision; it does not approve, revise, or supersede D01-D21 or any item already recorded under A01
Package installation/local runtime permissions, if any: None granted by this approval; A01's existing frontend-only permissions are unchanged
Excluded actions and unresolved choices: Does not authorize Milestone 2 implementation (planning only was requested); does not authorize backend/database/cache work, external services, real user data, real authentication, financial integrations, or deployment — all remain gated exactly as under A01
Conditions and next stage gate: Milestone 1 code is complete and must not be modified except through its own scoped task; a Milestone 2 implementation plan (IPO Explorer and Research UI) is to be prepared for owner review; Milestone 2 implementation itself requires separate explicit owner authorization after that plan is reviewed
Recorded by: Claude, on explicit owner instruction
```

No application code was changed to record A02; Milestone 1 commit `0f83eb2` is unmodified.

```text
Approval ID: A03
Owner instruction/reference: Chat session instruction, "IPO STAT — STAGE 1 MILESTONE 2 AUTHORIZATION", received 2026-11-12 — distinct from, and later than, A02, which explicitly did not authorize this
Date and time zone: 2026-11-12, Asia/Kolkata
Baseline/version: Milestone 1 at commit 0f83eb2 / A02, plus the Milestone 2 plan presented in the same chat session for owner review before this authorization was given
Decision IDs and exact scope approved:
  - Owner authorizes Milestone 2 implementation: IPO Explorer (/ipos) and IPO Research (/ipos/[id]), per the implementation scope (A/B/C) given in this instruction
  - Design decisions approved: GMP chart as a reusable SVG-based chart, no charting dependency; NavBar.tsx may be modified only to activate the IPO Explorer route; default page size 10, default sort by IPO opening date descending, with deterministic handling of missing dates and URL query parameters for filters/sorting/pagination; search by company/IPO name only, case-insensitive, whitespace-normalized; synthetic fixtures expanded to 20 fictional IPOs (Mainboard and SME, covering open/upcoming/closed/listed); 5-8 synthetic GMP observations per IPO, sorted chronologically, with deterministic duplicate-timestamp handling and never treating missing data as zero
  - Shared components authorized: DataTable, FilterBar, SearchInput, Pagination, MetricStat, TrendChart, reusing the Milestone 1 design system
Package installation/local runtime permissions, if any: None — no new dependency was authorized or added for Milestone 2 (the SVG chart explicitly avoids one)
Excluded actions and unresolved choices: No real financial data, no backend/database/authentication, no external market-data integrations, no lending/IPO-application workflows, no production deployment, no modification outside the stated Milestone 2 scope
Conditions and next stage gate: Work in small implementation steps; after completion, run all relevant tests and report results; create the Milestone 2 implementation report; stop and wait for independent Codex review before Milestone 3
Recorded by: Claude, on explicit owner instruction
```

A03 is the actual authorization for Milestone 2 implementation. A02 remains, unedited, a planning-only acceptance of Milestone 1 that explicitly did not authorize Milestone 2 — the two are not the same approval and this record does not merge or backdate them into one.

## Stage 0 consistency review

Historical record of the Stage 0 baseline as Codex reviewed it on 2026-11-11, before Approval A01 opened Stage 1 for the frontend UI-shell scope. Preserved unedited below; current status is tracked in the banner at the top of this file and in `TASKS.md`, not here.

Codex checked this authored documentation for internal consistency; this is not an independent review of its own implementation. The baseline consistently:

- Keeps project status at **STAGE 0 - PLANNING** and product/architecture proposals pending owner approval.
- Assigns implementation to Claude, independent implementation review to Codex, and final approvals to the owner.
- Restricts current work to the seven documents, with no packages, application, services, deployments, or real user data.
- Separates the immediate owner restrictions from proposed technical controls and future capabilities.
- Uses a modular monolith with web, API, and worker processes sharing backend modules; no competing backend or microservice requirement.
- Treats live sources, identity, employee administration, notifications, and NBFC integrations as gated work rather than implicitly enabled dependencies.
- Separates Stage 1 foundations from a later synthetic prototype, real data collection, load testing, and release.
- Treats 10,000 HTTP RPS as an unverified target requiring a defined workload and measured evidence.

No unresolved contradiction was identified in this documentation review. Open design choices remain explicitly proposed; resolving them is not evidence that the product has been implemented, secured, legally cleared, or performance-tested.
