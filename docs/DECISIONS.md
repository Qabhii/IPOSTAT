# IPO STAT — decisions and approval register

Project status: **STAGE 1 IN PROGRESS** (see `TASKS.md`)  
Baseline date: 2026-11-11 (Asia/Kolkata)  
Product and architecture decisions: **PARTIALLY APPROVED — see Approval A01 below for D12–D21 and the stage reorder; D01 and D05–D11 remain PROPOSED and unapproved**  
Delivery approvals: Milestone 1 accepted (A02); Milestone 2 authorized (A03) and accepted (A04); premium UI redesign authorized (A05), implemented, independently reviewed by Codex at `2ca4fc6` (1 MAJOR, 3 MINOR, no BLOCKER) and remediated; **Codex re-review approved `83c66d1`** (engineering approval, reported by the owner on 2026-11-13; the Codex report is not stored in this repository); **owner visual acceptance is still pending and no approval for it is recorded** (see `TASKS.md`).  
Stage 2 planning (`docs/stage-2/`): **PROPOSED only; no Approval record exists**. Codex returned REQUEST CHANGES on `b2d1777`, on `6a272cc` and on Revision 3 (`43489db`, 2026-11-17); a documentation-only Revision 4 is required before G0 or GA-entry can be requested. Decisions SD-01 to SD-17 are PENDING, and none is recorded in this register, except the partial, 2A.1-only approvals of SD-03, SD-04, SD-05, SD-06 and SD-12 under Approval A06 (2026-11-19).

Stage 2A.1 backend foundation: **authorized (A06, 2026-11-19)** as a narrow exception ahead of G0. It covers no IPO domain tables, real data, providers, frontend integration or deployment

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

```text
Approval ID: A04
Owner instruction/reference: Chat session instruction, "IPO STAT — CODEX APPROVAL AND PREMIUM UI HANDOFF", received 2026-11-12
Date and time zone: 2026-11-12, Asia/Kolkata
Baseline/version: Commit b60b5e6 (Milestone 2 targeted remediation), which Codex's independent re-review approved as "the stable synthetic-data frontend baseline for redesign". HEAD at the time of recording was 26a368a, which adds only docs/SESSION_HANDOFF.md on top of b60b5e6.
Decision IDs and exact scope approved:
  - Owner accepts Stage 1 Milestone 2 (IPO Explorer /ipos and IPO Research /ipos/[id], as authorized by A03) as complete for the scoped synthetic-data frontend, at commit b60b5e6
  - This is an acceptance of delivered work, not a new architecture or product decision; it does not approve, revise, or supersede D01-D21 or A01-A03
Package installation/local runtime permissions, if any: None granted by this approval
Excluded actions and unresolved choices: Does not authorize backend/database/cache work, external services or market-data APIs, real user or financial data, real authentication, financial integrations, or deployment. Remaining minor issues are recorded below as open, not fixed.
Conditions and next stage gate: Milestone 2 code at b60b5e6 is the baseline for the separately authorized premium UI redesign (A05); existing functionality, contracts, accessibility, and tests must be preserved through that work
Recorded by: Claude, on explicit owner instruction
```

**Remaining minor issues at A04.** Codex's independent re-review approved `b60b5e6` and identified three MINOR issues, as relayed by the owner on 2026-11-12. None is a blocker.

| ID | Codex finding | Status |
| --- | --- | --- |
| M2-R1 | `packages/contracts/src/query.ts` (`parseInstant`, around line 196): `Date.parse` normalizes impossible calendar dates into valid instants instead of rejecting them. The current controlled fixtures pass validation. Must be addressed before broader or untrusted data inputs. | **Open, not fixed.** Reproduced by Claude on Node v22.22.3: `Date.parse("2026-02-30T00:00:00+05:30")` returns 2026-03-01T18:30:00Z, and `"2026-04-31T12:00:00Z"` returns 2026-05-01T12:00:00Z. `compareInstants` and `selectLatestPriceBand` therefore treat such values as valid. |
| M2-R2 | `docs/TASKS.md`: the old Milestone 2 "not started" status was stale. | **Resolved in documentation.** Evidence: the header line was corrected in the governance update recorded alongside A04/A05, and a search of `AGENTS.md`, `CLAUDE.md` and `docs/` for "Milestone 2 not started" returns no matches. |
| M2-R3 | `next lint` is deprecated. | **Open, not fixed.** Recorded as a maintenance task in `TASKS.md`. |

These known limitations were reported separately by Claude in `docs/reviews/stage-1/milestone-2-claude-remediation.md`. They are Claude-reported, not Codex findings:

- No route-level `loading.tsx` on `/ipos` or `/ipos/[id]`, because a parent-segment `loading.tsx` made `notFound()` return HTTP 200 instead of 404.
- `jest-axe` cannot verify color contrast under jsdom; contrast relies on manual WCAG calculation and Playwright computed-style checks.
- Playwright keyboard/focus coverage does not include every control.
- The deprecated `next lint` command has not been migrated to the ESLint CLI (same as M2-R3).

```text
Approval ID: A05
Owner instruction/reference: Chat session instruction, "IPO STAT — CODEX APPROVAL AND PREMIUM UI HANDOFF", received 2026-11-12, referring to the premium fintech redesign specification the owner gave earlier in the same session ("IPO STAT — PREMIUM FINTECH DESIGN IMPLEMENTATION, OWNER-APPROVED VISUAL DIRECTION"), which Claude did not start at the time because Milestone 2 was not yet approved
Date and time zone: 2026-11-12, Asia/Kolkata
Baseline/version: Starts from commit b60b5e6 as accepted under A04 (HEAD 26a368a at the time of recording)
Decision IDs and exact scope approved:
  - The premium fintech UI redesign is authorized as the next, separate Stage 1 frontend task, distinct from Milestones 1 and 2
  - Scope: homepage redesign (header, hero, integrated research preview, value strip, features, market snapshot, footer) and visual alignment of /ipos and /ipos/[id], following the owner-approved reference image docs/design/ipo_stat_india_s_ipo_research_platform.png
  - Design direction: deep navy / ink-blue primary, warm off-white surfaces, controlled emerald accent, restrained slate and status colors, all as reusable design tokens; editorial display typography for headlines with a legible sans-serif for navigation, tables and metrics; an original architectural illustration (not a third-party photograph); a hero research preview built from real React components; self-hosted fonts where their licenses allow; figures only from the existing synthetic fixtures, never the reference image's sample names or numbers
Package installation/local runtime permissions, if any: None granted by default. The specification forbids new dependencies without a documented technical justification; any proposed font files or packages must be justified and their licenses checked before being added
Excluded actions and unresolved choices: No real authentication, backend or database integration, external market-data APIs, financial transactions, lending, IPO application submission, real personal or financial data, or deployment. Unbuilt sections (Research, Screeners, Watchlist, Dashboard, Sign In) must not be presented as working. No invented legal registrations, regulatory approvals, user statistics, investment recommendations, or return claims. Existing search, filters, sorting, pagination, URL synchronization, financial formatting, GMP history, missing-data handling, accessibility, and tests must not regress
Conditions and next stage gate: Claude reports the implementation plan before modifying UI code; implementation proceeds in small steps with typecheck, lint, unit/component tests, the module-boundary suite, production build, audit, and Playwright tests, including real-browser desktop and mobile screenshots compared against the reference; a report is written at docs/reviews/stage-1/premium-fintech-ui-claude-report.md; work stops for independent Codex review
Recorded by: Claude, on explicit owner instruction
```

A05 authorizes the redesign task only. It does not mark the redesign implemented, reviewed, or accepted.

**Owner decisions under A05** (chat instruction "IPO STAT — OWNER DECISIONS AND AUTHORIZATION", 2026-11-12). These settle choices A05 left open; they are not a separate approval.

1. **Fonts — approved.** Inter and Source Serif 4 via pinned, self-hosted Fontsource packages. These two dependencies are authorized for the redesign, subject to verifying licenses, package compatibility and security before use. Source Serif 4 is for editorial display headlines; Inter is for application UI, financial tables, navigation and body text.
2. **Governance commit — approved.** The A04/A05 governance updates and the reference image are committed together as one documentation-only commit, separate from application source changes.
3. **Data contracts — unchanged.** The redesign must not add issue-size or listing-date fields solely to match the reference image. It uses the existing synthetic contracts and fixtures and must not fabricate missing values. Any future data-model extension needs a separately documented decision.

```text
Approval ID: A06
Owner instruction/reference: Chat session instruction, "IPO STAT — OWNER APPROVAL A06, Stage 2A.1 Backend Foundation", received 2026-11-19, in response to Claude's readiness assessment and approval request in the same session
Date and time zone: 2026-11-19, Asia/Kolkata
Baseline/version: Private repository commit 86d8c44; Stage 2 planning Revision 3 at 43489db; Codex Revision 3 review (docs/reviews/stage-2/revision-3-codex-review.md, verdict REQUEST CHANGES)
Gate amendment: A narrow, explicit exception to the Stage 2 gate order in docs/stage-2/IMPLEMENTATION_PLAN.md section 1.1. Milestone 2A.1 (backend foundation) is authorized AHEAD of G0 and GA-entry because it implements none of the mechanisms with open Codex findings. SD-15 (gate structure) is amended for this slice only; G0, GA-entry and GB-entry remain required for everything else. This does not approve the Stage 2 architecture.
Decision IDs and exact scope approved (2A.1 only):
  - SD-03 (partial): create apps/api as an internal service in the existing pnpm monorepo, strict TypeScript; add database/migrations; extend the D13 module-boundary rules and their test suite
  - SD-04 (partial): Fastify, Zod and pg with their TypeScript types; the HTTP framework is brought forward from 2B for the health endpoints only
  - SD-05: PostgreSQL 17, local development only, Option A (Docker-compatible runtime with a compose file), bound to loopback only
  - SD-06: installation limited to the packages reviewed for this milestone (fastify, zod, pg, @types/pg, plus workspace-existing dev tooling); any other dependency must be reported before it is added
  - SD-12 (partial): svc-web service-token authentication with timing-safe verification, loopback binding, Origin rejection as a separate (non-authentication) control, /v1/health/live as the only unauthenticated route
  - Also in scope: environment validation, bounded connection pooling, secure logging with sensitive-field redaction, problem+json error handling, request size and timeout bounds, graceful shutdown, a reviewed migration mechanism, health endpoints, automated tests
Owner conditions:
  - Container runtime: check whether Docker or an equivalent is installed; do not install Docker, OrbStack, Homebrew or any system-level software without further approval; if unavailable, complete code and unit tests and report PostgreSQL integration tests as BLOCKED; never substitute mocked PostgreSQL tests for integration evidence
  - Security: service authentication independently tested; Origin rejection is not an authentication mechanism; timing-safe token comparison; never log credentials, cookies or connection strings; parameterized queries; bounded request sizes and timeouts; development credentials local and uncommitted; API not exposed publicly
  - Migrations: evaluate established migration libraries before writing a custom runner; if custom, document why and test concurrency, checksums, rollback and failure recovery
Package installation/local runtime permissions: fastify, zod, pg, @types/pg (exact versions pinned at install and reported); a compose file for PostgreSQL 17 may be written; no system software may be installed
Excluded actions: IPO domain tables; real IPO data; external financial APIs; production credentials; user authentication; employee modules; privileged administrative endpoints; comparison APIs; frontend integration; Redis or queues; cloud or production deployment; Milestone 2A.2 or any later milestone
Conditions and next stage gate: small commits; report with exact test results including any BLOCKED integration tests; stop for independent Codex review and owner acceptance. 2A.2 additionally requires the Revision 4 documentation remediation of F03, F05, F06, F07, F10, F11, F12, F13 and N02, a passing Codex re-review, G0 and the remaining GA-entry decisions (SD-07, SD-11, SD-13, SD-14)
Recorded by: Claude, on explicit owner instruction
```

**Migration mechanism evaluation under A06** (registry metadata and READMEs read 2026-11-19; nothing installed). The requirement is a strong checksum on applied files, a lock against concurrent runners, one transaction per migration with full rollback on failure, and forward-only operation.

| Option | Checksums | Concurrency lock | Transaction per migration | Added dependencies | Fit |
| --- | --- | --- | --- | --- | --- |
| postgrator 8.0.1 | MD5, SQL files only | Not documented | Left to the migration author ("wrap in a transaction") | glob | Missing lock and automatic transactions |
| node-pg-migrate 9.0.0 | None | Yes (advisory lock) | Yes | glob, jiti, yargs (CLI tooling) | Missing checksum validation; larger dependency surface |
| Custom plain-SQL runner | SHA-256 | `pg_advisory_lock` | Yes, automatic | None | Meets all four requirements |

Decision: a small custom runner in `apps/api/src/db/migrate.ts`, with concurrency, checksum, rollback and failure-recovery tests as the owner required. Down migrations are deliberately not supported; a correction is a new forward migration.

**Pending owner items under A06** (added 2026-11-20 during the R1–R4 remediation; these are open requests, **not approvals**, and nothing below is in effect until the owner records it):

1. **Local runtime record (R3).** A06 forbade installing system software without further approval. A Colima 0.10.3 VM (`ipostat`), a Lima `override.yaml` and a PostgreSQL 17.11 container are installed and in use. `TASKS.md` (S2A1-01), commit `386c202` and the override file's own comment say the owner authorized this on 2026-11-20 (loopback-only forwarding, "Option 1"). The owner's instruction of 2026-11-20 for the R1 remediation also directs that tests run against PostgreSQL 17. **No Approval entry with an exact instruction reference exists in this log**, and Claude does not hold the text of the original authorization. The header comment of the Lima override file attributes it to "Approval A06, owner Option 1"; A06 as recorded contains no such option, so that attribution is unsupported by this log (the file is infrastructure and was not edited). It is not recorded here as an approval; the owner should supply the instruction reference so it can be entered as one, including its scope: the Colima VM (2 CPUs, 2 GB, 20 GB disk, no host mounts), the override's scope (every Lima instance under `~/.colima/_lima`, i.e. every Colima profile on this macOS account), and the container on `127.0.0.1:55432`.
2. **Proposed local-only risk acceptance (R2), PENDING.** Migration SQL runs with the session's full privileges, and the local role is a superuser. Verified on PostgreSQL 17.11 through production `migrate()`: a migration file that passes every static check can call `pg_advisory_unlock_all()` (a second runner then acquires the migration lock mid-run), `SET LOCAL statement_timeout = 0` and `SET LOCAL transaction_timeout = 0` (each server-side budget is disabled; only the client-side per-statement timeout remains), and, as superuser, anything the server allows (roles, `ALTER SYSTEM`, server-side file and program access). The runner's lock and timeout guarantees therefore protect against **mistakes**, not against a **hostile** migration file; migration files are trusted, reviewed source. **Update after the stabilization pass (2026-11-20):** the runner now detects, before a migration is recorded, a changed execution limit (`statement_timeout`, `transaction_timeout`, `lock_timeout`, `idle_in_transaction_session_timeout`, `client_connection_check_interval`, `standard_conforming_strings`) or a lost migration advisory lock, and rolls the migration back; it also resets session state between migrations. This narrows R2 but does not close it: a hostile file still runs unbounded while it executes (the limits are checked after its SQL, not during it), the role is still a superuser, and the checks live in the same process that runs the file. Proposal, still PENDING owner approval: accept the remaining risk for local synthetic 2A.1 only, on the condition that a dedicated non-superuser migration-owner role (and a server-side enforcement design) is designed before any shared, staging or real-data environment (no new role or schema is added now). Details: `docs/reviews/stage-2/2a1-r1-atomicity-claude-report.md` section 3 and `docs/reviews/stage-2/2a1-stabilization-claude-report.md`. **Further items an owner should weigh (from the acceptance review of `386c202..7945495`; inferred from the code, not run):** a failed migration does not roll back sequence advances, large-object changes or delivered NOTIFY; as superuser a migration can act outside its transaction (for example `COPY ... PROGRAM`, `dblink`); it can write rows into `ipostat_meta.schema_migrations` or alter that table; a migration that calls `pg_advisory_unlock(key)` and keeps running is only detected when it finishes, so a second runner can start meanwhile; and the test seams (`staticValidation: false`, `skipTerminationForTest`, `controlConnectionForTest`) are options of the exported `applyMigrationFiles`, so nothing in the module stops a caller from disabling static validation. Session-level state is now reset between migrations (Finding 2), which does not change any of these. The R2 acceptance remains **PENDING**.
3. **Behavior choices made inside the A06 remediation instruction (owner may revise).** (a) The migrations directory is strict: any entry that is not a regular file named `NNNN_name.sql` is an error, including dotfiles such as `.DS_Store` (macOS Finder can create one; remove it). (b) A migration may not change the execution limits above, even to tighten its own (for example `SET LOCAL lock_timeout`); it is rolled back. (c) Migration text is normalised CRLF to LF once at load, so the executed text is the hashed text; the checksum contract is unchanged, so applied migrations still verify. None of these is an approval; they are recorded so the owner can accept or change them.
4. **Review records not archived.** The review that raised R1 to R4 is not stored in this repository, and the later adversarial review (findings F-A to F-G) was Claude's own self-review, delivered in chat. Neither is independent. An acceptance review of `386c202..7945495` was then run by a separate Claude agent given no prior findings (verdict REQUEST CHANGES; Findings 1 MAJOR and 2 MINOR, both reproduced and remediated in `02a9cef`); its report was delivered in chat and is summarized in `docs/reviews/stage-2/2a1-acceptance-remediation-claude-report.md`. It is not the Codex review the governance requires. Independent Codex review of `386c202..HEAD` has not happened; no acceptance is recorded or claimed.

```text
Approval ID: A07
Owner instruction/reference: Chat session instruction, "IPO STAT — A07 REAL DATA INTEGRATION EXECUTION", received 2026-11-23
Date and time zone: 2026-11-23, Asia/Kolkata
Baseline/version: git HEAD df4a552, with the uncommitted Amendment B edit to docs/stage-2/REVISION_4_STAGE_2A2_FOCUSED_DESIGN.md preserved untouched
Scope approved (local development and testing only):
  - Priority 1: the official IPO Guru GMP widget (https://www.ipoguru.in/ipo-widgets), embedded from the provider's genuine embed code, reusable component, visible provider attribution, unofficial / not-advice labelling, loading/unavailable/failure states; no scraping or storage of widget data
  - Priority 2: Xflot public API (https://www.xflot.com/api-docs): verify terms, accessibility, schema, attribution, polling limits, GMP history and provenance first; build an adapter and ingest ONLY if the published permission covers the intended commercial product
  - Priority 3: minimum database-backed IPO research backend (entities, board, dates, price bands, lots, issue size, provenance, GMP/subscription observations where rights permit, revisions, read-only catalogue/detail services), preserving reviewed role restrictions and migration-safety controls; no superuser-owned functions for runtime access; no provider ingestion before its permission gate is satisfied
  - Priority 4: server-side connection of Explorer and Detail pages to the real research service; no browser API keys; no synthetic fallback in real-data mode; attribution, last-updated and unavailable states; no claim that GMP predicts listing gains; no raw-data feed
  - Priority 5: verification (typecheck, lint, unit/component, PostgreSQL 17 integration, adapter contract, E2E, security, dependency audit); fixtures in tests only
Excluded actions: public deployment; commercial data redistribution; acceptance of third-party contracts or terms on the owner's behalf; purchasing plans; creating accounts; obtaining credentials; granting new database privileges; changing a previous security gate; push or publish. Each such action stops and is reported for a separate owner decision
Recorded by: Claude, on explicit owner instruction
```

**Findings and status under A07** (2026-11-23; engineering record, not approvals):

1. **IPO Guru widget — implemented, local only.** Embed parameters were read from the provider's own builder script and loader (`https://www.ipoguru.in/widget.js`), not guessed; the frame URL responds with `Content-Security-Policy: frame-ancestors *`. The widgets page states "Use them free on any blog, news site, forum or newsletter page. No sign-up needed", and forbids hiding the "Data by IPO Guru" credit, editing the figures, or presenting GMP as advice. **Open conflict for the owner:** the site-wide Terms (`/terms-conditions`) license material "for your own personal use" and forbid republishing or redistribution, with no widget carve-out. The widget is therefore gated: on by default only under `next dev`, otherwise off unless `IPOSTAT_IPOGURU_WIDGET=enabled`. Release needs owner approval and, ideally, written confirmation from IPO Guru covering commercial use.
2. **Xflot — BLOCKED on permission; no adapter built, nothing ingested or stored.** The API is reachable without a key (verified 2026-11-23: HTTP 200, `cache-control: max-age=60`, `x-ratelimit-remaining` header, 191 records; the detail endpoint returns a `gmp` history array). Exact blocker: `https://www.xflot.com/terms` §5 grants use "for your own information and your own investing" only; neither the terms nor `/api-docs` grant commercial use, storage or redistribution (the API page asks only for a link-back, at most one poll per minute, and that the disclaimer accompany the data). Owner decision needed: obtain a written commercial licence from XDQ Labs Private Limited (contact listed: their enquiry address on `/contact`), or choose another licensed source. The live schema also differs from the docs (extra fields such as `id`, `lifecycle`, `exchange`, `issuePrice`, `listingPrice`; `lastSubX` was null on every record), and the GMP history observed came from one upstream source (`investorgain`), whose own licence terms are unknown.
3. **Research backend — BLOCKED on privilege decision O-3; not started.** The API connects with the single `DATABASE_URL` role, which is the compose superuser. A runtime read path needs the least-privilege roles and grants in Amendment B (PROPOSED, pending), which A07 excludes ("granting new database privileges"). With no licensed source (item 2) there is also no real record to store. Domain migrations were not written, so the pending Revision 4 / Amendment B design is not pre-empted.
4. **Frontend real-data integration — BLOCKED by items 2 and 3.** Only the widget (item 1) shows real data. The site-wide "synthetic" statements were narrowed to IPO STAT's own figures so they stay true while the third-party panel is enabled.

### Approval A08 — research persistence and ingestion (2026-12-09, owner instruction)

Authorized for local development: provider-independent PostgreSQL research schema (migration `0002_research_domain.sql`), least-privilege roles (`ipostat_api`/`ipostat_loader` groups, `_rt` logins provisioned by `db:provision-roles`), an Apify adapter (`data_daemon/india-ipo-tracker`), an ingestion worker with its own entry point (`pnpm --filter @ipo-stat/api ingest`), a database-backed research reader (`RESEARCH_STORE=postgres`), and a clearly labelled synthetic demonstration source. This relaxes the 2A.2 "no workers" rule to exactly this worker.

Not authorized and enforced in code: paid plans; further billable requests without `SYNC_ENABLED=true`, a token, a monthly budget and `--confirm-billable`; storing or displaying any provider's data until the owner records permission on that `ipostat.source` row (`storage_status`/`display_status`, `permission_ref`). The Apify source (InvestorGain-derived) and IPO Guru are seeded `not_established`. Redis/queues/Kubernetes, deployment.

Engineering record: batch replay on the same IST day is a no-op; identical content on a later day records confirmations; changed values add a revision (history is append-only, enforced by triggers). GMP "₹--" is stored as unavailable, never zero. Pasted Apify token must be rotated (it appeared in a chat transcript).

### Approval A09 — real-data integration path (2026-12-09, owner instruction)

Authorized for local development, extending A08: IPO Guru and Apify as selectable sources of the same PostgreSQL ingestion pipeline (`synthetic`, `apify`, `ipoguru`); migration 0003 source isolation; an opt-in daily scheduler (`ingest:daemon`, one run per source per IST day, PostgreSQL-tracked); restart recovery; cost recorded before persistence; the IPO Guru embedded widget hidden by default.

Unchanged and enforced in code: no source is stored or displayed until its `ipostat.source` row records permission (`storage_status`, `display_status`, `permission_ref`); a refusal does not use up the day's slot; an uncertain billable run is never retried; the monthly budget defaults to 0 and the Apify per-run cap to $0.125; synthetic records are not served once an authorized provider has stored data.

Live activation status: BLOCKED on owner actions (provider permission, credentials in `.env.local`); see `docs/TASKS.md` A09-05.

### Approval A10 — Phase 01, architecture restructuring and real data foundation (2026-12-24, owner instruction)

Authorized for local development: retire grey market data from the product; a separate `ipostat_v2` database on a named volume; free, permitted official sources only; discovery and linking of DRHP, RHP and prospectus filings; manual import of cited facts; minimal website changes; local commits. Not authorized: paid or billable calls, bypassing access controls, push, deployment, deleting the old database or volume, and everything in Phase 02 and later.

Engineering decisions made under it, open to owner revision:

1. NSE and BSE are not collected, because their terms prohibit it or require written consent. SEBI list pages are collected once a day as links and filing details. Offer document copies are not stored.
2. The SEBI paging request answered "Unauthorized Request Blocked" and is not used. Five such requests had already been sent in one loop before the first reply was read.
3. Migration `0004_official_sources.sql` marks `src_sebi_filings` and `src_official_documents` as permitted, on the basis of this instruction and SEBI's linking policy, for local development only. SEBI's permission to reproduce material is still needed before launch.
4. The IPO Guru and Apify adapters stay in `modules/legacy-gmp`, unreachable from the API and the ingestion command.

Status, sources, gaps and commands: `docs/PHASE_01_TRACKER.md`. Independent review: not done.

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
