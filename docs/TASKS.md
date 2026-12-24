# IPO STAT — task register and stage gates

Project status: **STAGE 1 IN PROGRESS** (Milestones 1 and 2 accepted — A02, A04; premium UI redesign authorized — A05, implemented, remediated, **Codex re-review approved `83c66d1` (reported by the owner 2026-11-13); owner visual acceptance still pending**; Stage 2 planning Revision 3 (`43489db`) reviewed by Codex on 2026-11-17: **REQUEST CHANGES**, a documentation-only Revision 4 is required; **Stage 2 implementation not authorized, except the narrow Stage 2A.1 local backend foundation under Approval A06**) — Stage 0 planning closed on Approval A01, 2026-11-11

Status update (2026-11-20): Stage 2 planning Revision 3 (`43489db`) received **REQUEST CHANGES** from Codex on 2026-11-17. **Approval A06 (2026-11-19)** narrowly authorizes **Stage 2A.1, the local backend foundation only** (task S2A1-01 below), as an exception to the Stage 2 gate order. All other Stage 2 implementation remains **not authorized**: 2A.2 and later milestones, IPO domain schema, real or provider data, user authentication, admin endpoints, comparison APIs, frontend integration, Redis or queues, installation of any further system software, and deployment. S2A1-01 is in owner-authorized remediation of Codex findings: F01–F08 (remediated at `6d3e6d1`), then a targeted correction pass on the remaining F01, F02, F04, F05 and F08 items, then (after the owner authorized the local PostgreSQL 17 runtime on 2026-11-20; formal record pending, see `DECISIONS.md`) an A06 targeted remediation of F02, a migration-atomicity defect, and F08, then the A06 targeted remediation of R1 (CR comment-boundary atomicity, MAJOR) with R2 privilege risks documented and R3/R4 governance corrections, then a stabilization pass for findings F-A to F-G of Claude's adversarial self-review of `386c202..4f27622` (a self-review, not an independent one; summarized in `docs/reviews/stage-2/2a1-stabilization-claude-report.md`), then remediation of Findings 1 (MAJOR, backend identity) and 2 (MINOR, session isolation) of an acceptance review of `386c202..7945495` run by a separate Claude agent, which is not the required Codex review (summarized in `docs/reviews/stage-2/2a1-acceptance-remediation-claude-report.md`)

Product and architecture baseline: **PARTIALLY APPROVED** — D12–D21 and the reordered stage sequence are approved per Approval A01; D01, D05–D11 remain PROPOSED and unapproved  
Stage 1: **APPROVED (Approval A01, 2026-11-11) — frontend UI-shell scope only; see "Proposed stage order" section below, now the active sequence**  
Stage order: **D20/D21 approved (Approval A01) — the "Proposed stage order" section below is now the active sequence; the prior sequence is retained for history only**

Note on `CLAUDE.md`/`AGENTS.md`: both now reconciled to **STAGE 1 IN PROGRESS** / **PARTIALLY APPROVED**, matching this file and `DECISIONS.md` (Milestone 1 Final Corrections item 3). Only their status banners and the Stage-0-only restriction paragraph were touched — team roles, the approval chain, and every non-negotiable boundary in both files are unchanged.

“Documentation complete” means files were prepared and checked, not that their proposals were approved. Engineering review and owner approval are separate fields. Claude is the primary developer; Codex is the independent reviewer. No application work is assigned at Stage 0.

## Stage 0 — planning only

| Task | Owner | Status | Deliverable / evidence |
| --- | --- | --- | --- |
| S0-01 | Codex | Documentation complete; owner-approved (A01, 2026-11-11) | `../AGENTS.md` and `../CLAUDE.md` establish roles, boundaries, and workflow |
| S0-02 | Codex | Documentation complete; owner-approved (A01, 2026-11-11) | Product, architecture, security, task, and decision documents |
| S0-03 | Codex | Documentation consistency review complete | Checked stage/status labels, ownership, approval gates, data restrictions, scope, and RPS claims; no application/testing claim |
| S0-04 | Human owner | Done — approved (A01, 2026-11-11) | Approve or revise identified baseline and initial scope; record decision references and exclusions |

Codex authored the planning baseline and checked its consistency. This is a self-check of documentation, not an independent implementation review or owner approval. No independent application review has occurred because no application exists.

## Proposed stage order (session update, 2026-11-11) — D20/D21 APPROVED (Approval A01)

This reordering was approved by the owner on 2026-11-11 (Approval A01, recorded in `DECISIONS.md`). It supersedes the prior Stage 1–6 numbering below as the active sequence. The P05–P11 phase-gating question flagged for D20 is resolved for Stage 1 specifically as: UI-shell/mocked-data work on P06/P07/P08/P09/P10 is authorized; production backend/data/identity implementation for all of these remains gated exactly as `PRODUCT_SPEC.md` and `AGENTS.md` otherwise require.

### Stage 1 — frontend UI/UX prototype (APPROVED scope, Approval A01)

Scope: responsive frontend UI/UX, design system and reusable components, public landing page, IPO explorer and detail page, an investor SaaS dashboard **UI shell** (P07), an advanced screener **UI shell** (P08), a watchlist/alerts **UI shell** (P09, added by D21), sign-in/sign-up **UI prototypes** (P06, added by D21), and employee/admin **navigation mockups** (P10, added by D21). Synthetic/mocked data only; no backend API, no database, no real identity or session handling, no live query engine, no real RBAC enforcement.

Technology: pnpm workspaces, Next.js + React + TypeScript, Tailwind CSS, modular monorepo (all per Approval A01).

| Task | Intended implementer / reviewer | Dependencies | Proposed deliverable |
| --- | --- | --- | --- |
| S1-UI-01 | Claude / Codex | S0-04; D01; D12–D13, D20 | Design system and reusable presentational component library; no backend or API calls |
| S1-UI-02 | Claude / Codex | S1-UI-01 | Public landing page |
| S1-UI-03 | Claude / Codex | S1-UI-01 | IPO explorer and detail page against synthetic P02–P04 fixtures |
| S1-UI-04 | Claude / Codex | S1-UI-01; D20 | Investor dashboard UI shell — static/mocked investor data only, no real accounts, no backend calls |
| S1-UI-05 | Claude / Codex | S1-UI-01; D20 | Advanced screener UI shell — static/mocked dataset, no live query engine |
| S1-UI-06 | Claude / Codex | S1-UI-02 through S1-UI-05, S1-UI-07 through S1-UI-09 | Accessibility, responsive-layout, and loading/empty/error/stale-state review evidence across all pages above |
| S1-UI-07 | Claude / Codex | S1-UI-01; D21 | Sign-in/sign-up UI prototypes — client-side shape validation only, no real backend, no password storage |
| S1-UI-08 | Claude / Codex | S1-UI-01; D21 | Watchlist and alerts UI shell — static/mocked data only |
| S1-UI-09 | Claude / Codex | S1-UI-01; D21 | Employee/admin navigation mockup — structure/labels only, no functional privileged actions |

Milestone plan within Stage 1 (per Approval A01): Milestone 1 = project initialization, shared layout/navigation, design system, landing page, synthetic IPO data contracts (covers the start of S1-UI-01/02/03). Later milestones cover S1-UI-03's remaining detail screens, S1-UI-04/05/07/08/09, then S1-UI-06. Each milestone stops for review before the next begins.

**Milestone 1 status: DONE — accepted by owner (Approval A02, 2026-11-12).** Built, then remediated against 8 Codex review findings plus a Codex follow-up (4 items) and a final 3-item documentation correction (Next.js security upgrade, module-boundary lint fix with child-process/mutation regression tests, exact-decimal money contracts, accessibility contrast/focus/mobile fixes plus real-browser verification, real test infrastructure, Node engine alignment, git initialization, stale-approval-status corrections). See `docs/reviews/stage-1/milestone-1-claude-remediation.md` for the itemized record. Codex independently verified and approved Milestone 1 at commit `0f83eb2`; the owner then accepted it as complete. Scope is unchanged from what's listed above throughout — remediation fixed defects in the already-approved scope; it never added or removed deliverables. Milestone 1 code is complete and must not be modified as part of Milestone 2 planning or implementation except through its own scoped task.

**Milestone 2 status: DONE — Codex re-review approved commit `b60b5e6`; accepted by owner (Approval A04, 2026-11-12).** Built, then remediated against 5 Codex MAJOR findings and 8 additional corrections. Remaining minor issues are recorded as open (not fixed) under A04 in `DECISIONS.md`. IPO Explorer (`/ipos`) and IPO Research (`/ipos/[id]`) implemented per Approval A03 (2026-11-12, `DECISIONS.md`) — not A02, which was planning-only and explicitly did not authorize implementation: filters, search, sortable columns, pagination, GMP history chart + table, subscription breakdown, price band, lot size, and the shared `DataTable`/`FilterBar`/`SearchInput`/`Pagination`/`MetricStat`/`TrendChart` components. See `docs/reviews/stage-1/milestone-2-claude-report.md` for the initial build record and `docs/reviews/stage-1/milestone-2-claude-remediation.md` for the remediation (URL-state preservation, UTC-correct chronological ordering, preserved temporal position for missing GMP observations, timestamp-validated price-band selection, placeholder contrast, strict integer/search-length validation, non-finite chart-value handling, and this documentation reconciliation). Three Milestone 1 files were modified across Milestone 2, each individually authorized and justified in the reports: `NavBar.tsx` (IPO Explorer link activation only), `app/page.tsx` (preview capped at 3 cards + a link to `/ipos`, since the fixture expansion to 20 IPOs would otherwise have rendered all of them on the landing page), and `tests/e2e/landing.spec.ts` (two assertions updated to match the approved NavBar change). No backend, database, cache, real data, or authentication was introduced. Milestone 2 code at `b60b5e6` is the baseline for the redesign below and must not regress.

**Premium fintech UI redesign: AUTHORIZED (Approval A05, 2026-11-12) — implemented by Claude; independently reviewed by Codex at `2ca4fc6` (1 MAJOR, 3 MINOR, no BLOCKER); remediation committed; Codex re-review APPROVED at `83c66d1` (reported by the owner in chat on 2026-11-13; the Codex re-review report is not stored in this repository); not yet owner-visually-accepted.** Remediation record: `docs/reviews/stage-1/premium-fintech-ui-codex-remediation.md`. A separate Stage 1 frontend task: homepage redesign plus visual alignment of `/ipos` and `/ipos/[id]`, following `docs/design/ipo_stat_india_s_ipo_research_platform.png` and the scope, exclusions and testing conditions recorded under A05. Built in commits `1ad1ef1`, `8977741`, `3e27ab1`, `1133205`, `5e79d32`, `d9b3c3f`; implementation report, test results and screenshots in `docs/reviews/stage-1/premium-fintech-ui-claude-report.md`. Stage 1 engineering approval is not the same as formal owner visual acceptance: **owner visual acceptance is still required and no approval has been recorded for it** (proposed decision SD-02). The remaining Stage 1 UI shells (S1-UI-04/05/07/08/09) and S1-UI-06 are not part of this task and remain unscheduled.

**Open maintenance items** (from Codex's Milestone 2 re-review; MINOR, not blockers; see A04 in `DECISIONS.md`):

| Task | Item | Status |
| --- | --- | --- |
| MT-01 | Reject impossible calendar dates (e.g. 2026-02-30) in `parseInstant` (`packages/contracts/src/query.ts`) instead of relying on `Date.parse`, which normalizes them. Required before any broader or untrusted data input. | Open — unscheduled. Display side handled by redesign finding 3: `apps/web/src/lib/isoDate.ts` now rejects these for display, and is the proposed drop-in rule for `parseInstant`. Changing `parseInstant` modifies a shared contract and needs owner authorization. |
| MT-02 | Migrate `apps/web`'s lint script from the deprecated `next lint` to the ESLint CLI. | Open — unscheduled |

Proposed Stage 1 exit: all pages render against synthetic fixtures only; no API, database, or auth code introduced; accessibility and state-handling evidence recorded; Codex review blockers resolved; owner approves before Stage 2.

**Stage 2 planning status (2026-11-13).** A separate planning track, *Stage 2: real IPO data, history and comparison*, is documented under `docs/stage-2/`. It is **PROPOSED only and is not recorded as any Approval in `DECISIONS.md`**. Revision 1 (commit `b2d1777`) was independently reviewed by Codex with the verdict **REQUEST CHANGES** (1 BLOCKER on real-data licensing, 12 MAJOR findings, plus source-research corrections). Revision 2 (`6a272cc`) was reviewed again: **REQUEST CHANGES** (F02 and F04 fixed at design level; F01, F03 and F05 to F13 partially fixed; N01 new MAJOR; N02 new MINOR). Revision 3 (`43489db`), the documentation-only targeted remediation, is recorded in `docs/stage-2/CODEX_REMEDIATION_REPORT.md` (Part B). Codex reviewed it on 2026-11-17 with the verdict **REQUEST CHANGES** (`docs/reviews/stage-2/revision-3-codex-review.md`); a documentation-only Revision 4 is required before G0 or GA-entry can be requested. *Historical (as of 2026-11-13, superseded):* Revision 3 awaited re-review, and no backend code, package or PostgreSQL runtime had been authorized or created. **Current (2026-11-20):** only the Stage 2A.1 local backend foundation (`apps/api`, local PostgreSQL 17, Approval A06) has been authorized and created; no provider connection, API key, real financial data, purchase or deployment has been authorized or created. The GitHub "ipotrackr" investigation remains pending and unaudited. The owner decisions SD-01 to SD-17 are all PENDING. Whether this track replaces the Stage 2 below is itself an owner decision (SD-01).

**Stage 2A.1 backend foundation (2026-11-19): AUTHORIZED by Approval A06**. This is a narrow exception to the Stage 2 gate order and does not approve the Stage 2 architecture.

| Task | Implementer / reviewer | Scope | Status |
| --- | --- | --- | --- |
| S2A1-01 | Claude / Codex | `apps/api` (Fastify, strict TypeScript); environment validation; bounded `pg` pool; redacting logger; problem+json errors; request bounds; service-token auth; `/v1/health/live` and `/v1/health/ready`; graceful shutdown; custom forward-only SQL migration runner; extended boundary rules; PostgreSQL 17 compose file (loopback only); tests | **In review (Codex), not done.** Current runtime status (2026-11-20): the owner authorized a local PostgreSQL 17 runtime. It runs as a Colima 0.10.3 VM `ipostat` (2 CPUs, 2 GB RAM, 20 GB disk, no host mounts) with loopback-only port forwarding through the Lima override `~/.colima/_lima/_config/override.yaml`, plus a PostgreSQL 17.11 container on `127.0.0.1:55432` with synthetic credentials in the untracked `.env.local`. **Override scope (corrected under R4):** Lima applies that file to every instance in its Lima home, `~/.colima/_lima`, which Colima shares across all of its profiles; it therefore covers every Colima profile on this macOS account, current or future, not only this VM. Today `colima-ipostat` is the only instance and no `~/.lima` exists; behaviour for another profile is untested. The runtime authorization itself has no Approval entry yet (see "Pending owner items under A06" in `DECISIONS.md`). Integration results on real PostgreSQL 17.11: **29 / 29 at `a744775`**, 41 / 41 after the F02 remediation (12 new regression tests; record: `docs/reviews/stage-2/2a1-f02-atomicity-claude-report.md`), 47 / 47 after the R1 remediation (6 new; record: `docs/reviews/stage-2/2a1-r1-atomicity-claude-report.md`), 60 / 60 after the stabilization pass (13 new, code commit `0148246`; API unit tests 324; record: `docs/reviews/stage-2/2a1-stabilization-claude-report.md`), and **63 / 63 after the acceptance-review remediation** (3 new, code commit `02a9cef`; API unit tests 329; record: `docs/reviews/stage-2/2a1-acceptance-remediation-claude-report.md`). Open items: Codex re-review of `386c202..HEAD` is pending, and the R2 local-only risk acceptance and the runtime-authorization record are pending owner items (`DECISIONS.md`). *Historical, preserved:* the integration tests were **BLOCKED** (no container runtime) at 18 tests at `f6034e5`, 21 at `6d3e6d1` and 29 at `6b15654`. Records: `2a1-backend-foundation-claude-report.md`, `2a1-remediation-claude-report.md`, `2a1-correction-pass-claude-report.md`. Codex reviewed `f6034e5` (REQUEST CHANGES, F01–F08). Originally implemented in `76ed945`, `f689915` and `aa6e89d`. Awaiting Codex review and owner acceptance. |

**Stage 2A.2 focused design proposal (2026-11-20): PROPOSED, design only.** On the owner instruction "IPO STAT — STAGE 2A.2, Revision 4 — Focused Backend Design Proposal" (design work only), Claude drafted `docs/stage-2/REVISION_4_STAGE_2A2_FOCUSED_DESIGN.md` (baseline `32e30be`). Two companion proposals came from separate documentation-only owner instructions: `docs/stage-2/MVP_REQUIREMENTS_PROPOSAL.md` (research MVP requirements freeze proposal) and `docs/stage-2/MVP_REVISION4_RECONCILIATION.md` (consistency reconciliation of the two drafts). All three were committed for independent review in `b466009`, and a documentation-consistency correction followed. Committing them is not approval. None is approved or has been reviewed by Codex, and none authorizes implementation, migration, dependency, role, data load or frontend change. Owner decisions O-1 to O-10 (Revision 4 section 9) and MVP-D-1 to MVP-D-12 (MVP proposal section 10; reconciliation section 6) are PENDING; none is taken.

Exclusions are those listed under A06 in `DECISIONS.md`: no domain tables, real data, providers, user authentication, admin endpoints, comparison APIs, frontend integration, Redis, queues or deployment. *Historical (until 2026-11-20):* no container runtime was installed, so the PostgreSQL integration tests were **BLOCKED**. Current: they run against the owner-authorized local PostgreSQL 17.11 (see S2A1-01).

### Stage 2 — backend engineering and API architecture (proposed)

Scope: backend engineering and API architecture, PostgreSQL and Redis integration, identity/authorization/employee module design, market-data integration planning. This absorbs the prior sequence's Stage 1 (engineering foundation) plus design-level identity/authorization/employee work previously scoped to later stages.

Contradiction flag: `PRODUCT_SPEC.md` scopes P06 (investor auth) to a "subsequent identity milestone" and P10 (employee administration) to "before any employee-controlled live data workflow," both after the initial prototype in the existing phase map. Designing identity/authorization/employee modules here is schema- and contract-level work, not real account creation or a live employee workflow; `AGENTS.md`'s requirement for separate owner approval before real personal/financial data collection, authentication/RBAC trust-boundary changes, and any live employee-controlled workflow remains in force regardless of this stage's numbering.

| Task | Intended implementer / reviewer | Dependencies | Proposed deliverable |
| --- | --- | --- | --- |
| S2-01 | Claude / Codex | S0-04; D01–D03, D12–D19 | Finalize foundation contracts and tooling selection; record the module-boundary ESLint configuration (D13), outbox/idempotency shape (D16), and session/identity shape (D17) before closing this task |
| S2-02 | Claude / Codex | S2-01; explicit package-installation scope | Minimal TypeScript workspace and API entry points; enforce dependency direction via ESLint (D13); no deferred feature modules |
| S2-03 | Claude / Codex | S2-02 | Lint/type/test checks and synthetic fixture conventions |
| S2-04 | Claude / Codex | S2-02; D04 before a running database or cache | Schema/migration draft including outbox table (D16) and idempotency-key support; validate with synthetic data only when separately authorized |
| S2-05 | Claude / Codex | S2-01; D17–D18; D07 | Identity, authorization (central enforcement per D18), and employee/RBAC module design and schema — design-level only; no real account creation or live employee-data workflow without the separate approval `AGENTS.md` requires |
| S2-06 | Claude / Codex | S2-03 through S2-05 | Backend foundation review, test evidence, documentation update, and proposal for Stage 3 |

Stage 2 approval must explicitly identify whether package installation and local runtime setup are included. No remote service, cost, deployment, live feed, or real data is implied. Local database/cache/worker startup is not authorized by Stage 0 documentation or merely drafting its configuration.

Proposed Stage 2 exit: module boundaries enforced by tooling; relevant local checks pass; synthetic data rules enforced; identity/authorization/employee module design reviewed; Codex review blockers resolved; owner approves before Stage 3.

### A07 — local-only real-data integration (Approval A07, 2026-11-23)

Local development and testing only; see `DECISIONS.md` A07 for scope, exclusions and the exact blockers.

| Task | Implementer / reviewer | Status | Deliverable and evidence |
| --- | --- | --- | --- |
| A07-01 | Claude / Codex | Implemented, awaiting independent review | `IPOGuruGMPWidget` on the IPO Explorer: sandboxed provider iframe, provider resize protocol, loading/unavailable/off states, attribution and unofficial / not-advice labels, local-only release gate. Unit/component tests, default E2E (no third-party requests) and live E2E (`IPOSTAT_E2E_LIVE_WIDGET=1`) |
| A07-02 | Claude / Codex | BLOCKED (owner: Xflot commercial licence or another licensed source) | Xflot adapter and ingestion. Only terms, reachability and schema shape were verified; no adapter, no stored data |
| A07-03 | Claude / Codex | BLOCKED (owner: O-3 / Amendment B role provisioning; and A07-02) | Database-backed research catalogue and detail services |
| A07-04 | Claude / Codex | BLOCKED (A07-02, A07-03) | Explorer and Detail pages on the real research service |
| A07-05 | Owner | PENDING | Release decision for the widget, after resolving the IPO Guru widgets-page vs Terms conflict |

Follow-up (2026-11-23):
- A07-01: the author found and fixed a hydration race before review (`976863f`). The review package is `docs/reviews/a07/A07-01_REVIEW_REQUEST.md`; Codex verdict pending.
- A07-03: the smallest O-3 approval wording is in `docs/stage-2/O3_OWNER_APPROVAL_REQUEST.md`; owner decision pending.
- A07-02: provider letters and the IPO Guru API comparison are in `docs/providers/PROVIDER_PERMISSION_REQUESTS.md`; not sent.

### Owner real-data directive (2026-11-23) — local only

Each acceptance state is tracked separately. "Done" here means the code is done and tested; it does not mean real data is flowing.

| State | Status | Evidence |
| --- | --- | --- |
| Synthetic data removed from runtime paths | DONE (`7670425`, plus the placeholder fix) | ESLint `no-restricted-imports` rule; `apps/web/src/noSyntheticRuntime.test.ts`; retired demo URLs return 404 |
| IPO Guru v2 adapter: code complete | DONE (`0e82e5e`) | Contract tests on the provider's documented examples, plus client, service and route tests |
| Research API (`/v1/research/ipos`, `/:id`) | DONE (cache-backed) | Tests for authentication, validation, 503, 404 and paging |
| Frontend on the research API (home, Explorer, Detail, snapshot) | DONE | Component tests; 73 E2E tests against a test-only stub API |
| Provider credentials configured | BLOCKED (owner: buy a plan, obtain a key) | `IPOGURU_ENABLED=false`; real API answers 503 `provider-not-configured` |
| Provider connection successful | BLOCKED (depends on the row above) | No live IPO Guru API call has been made |
| Records persisted in PostgreSQL | BLOCKED (O-3 roles, and written storage rights from IPO Guru) | No domain schema; data is held in an in-memory cache within the provider's 5–15 minute guidance |
| Frontend rendering real records | BLOCKED (depends on credentials) | Real stack shows the honest `provider-not-configured` state |

Master product directive (2026-11-24), separate acceptance states:

| Milestone | Code | Provider access | Live data fetched | Stored under rights | Pages on real data | Reviewed | Owner accepted |
| --- | --- | --- | --- | --- | --- | --- | --- |
| 1 Product preservation (nav, premium layout, honest states) | Done (`7249e0c`) | n/a | n/a | n/a | n/a | No | No |
| 2 IPO Guru connection | Done (`0e82e5e`, lifecycle fix `8fb2f8b`) | BLOCKED: no key | No | n/a | No | No | No |
| 3 Historical database | Not started | — | — | BLOCKED: O-3 and storage rights | — | — | — |
| 4 Lifecycle sync | Done in-memory (`8fb2f8b`); persistence and restart recovery wait for milestone 3 | BLOCKED: no key | No | No | — | No | No |
| 5 Native GMP and research experience | Done (`99e4c58`) | BLOCKED | No | n/a | No | No | No |
| 6 Comparison and analytics | Comparison and GMP ranking done (`99e4c58`); historical analytics need milestone 3 | BLOCKED | No | No | No | No | No |

IPO Guru widget note: on 2026-11-23, after repeated automated E2E runs, the provider frame showed headless Chromium "Automated access to this site is not permitted". Live widget checks are now owner-approved and rare only.

### Stage 3 — regulated NBFC partner integration (proposed, gated)

Scope unchanged from the existing P11/D11 gating: integration only after a new threat model, authorized-partner verification, and separate legal, security, privacy, and owner approval. Renumbering this as "Stage 3" does not move it earlier in practice and does not imply it follows automatically once Stage 2 completes — D11's approval chain is the actual entry condition, not the stage label.

### Later — performance validation, production security testing, infrastructure, controlled launch (proposed)

Scope unchanged from the prior sequence's Stage 6: capacity workload definition (D09), production security testing, infrastructure decisions, and launch readiness (D10), each requiring its own owner approval. No 10,000 RPS claim without evidence (D19). Listed-stock research, dividend analytics, and licensed-data work (prior Stage 5) remain gated on licensed coverage and calculation methodologies regardless of where they fall in this renumbering.

Security, tests, accessibility, and observability apply throughout approved implementation at every stage above. The owner may further revise this sequencing by explicit decision. No stage transition itself authorizes deployment.

## Prior stage sequence (superseded by Approval A01's D20/D21 reordering above)

This sequence was the recorded baseline before Approval A01 (2026-11-11) adopted the reordering above as the active sequence. It is kept here for traceability only, not as a parallel option to execute.

### Stage 1 — proposed engineering foundation

| Task | Intended implementer / reviewer | Dependencies | Proposed deliverable |
| --- | --- | --- | --- |
| S1-01 | Claude / Codex | S0-04; D01–D03 | Finalize foundation contracts and tooling selection within the approved architecture; record versions and dependency plan before installing |
| S1-02 | Claude / Codex | S1-01; explicit package-installation scope | Create minimal TypeScript workspace and web/API entry points; enforce safe dependency direction; no deferred feature modules |
| S1-03 | Claude / Codex | S1-02 | Configure relevant lint/type/test checks and synthetic fixture conventions; demonstrate local checks |
| S1-04 | Claude / Codex | S1-02; D04 before a running database or cache | Draft minimal schema/migration and local runtime approach for the approved scope; validate with synthetic data only when separately authorized |
| S1-05 | Claude / Codex | S1-03 and S1-04 | Foundation review, test evidence, documentation update, and proposal for the next stage |

### Later stages — proposed sequence only

| Stage | Proposed focus | Entry conditions |
| --- | --- | --- |
| Stage 2 | P01–P04 synthetic public research prototype | Stage 1 exit; owner approves prototype criteria and scope |
| Stage 3 | Approved-source ingestion, data quality, freshness, and necessary employee controls | Separate stage approval; D05–D06 and D10; authorized sources and employee access controls before live workflow |
| Stage 4 | Authentication, dashboard, watchlists, saved filters, opt-in notifications | Separate stage approval; D07–D08 and D10; explicit approval before any real user collection |
| Stage 5 | Listed-stock research, dividend analytics, advanced screeners | Separate stage approval; licensed coverage and calculation methodologies |
| Stage 6 | Reliability, capacity benchmarking, release readiness | Separate stage approval; D09–D10; authorized environment and budget; no 10,000 RPS claim without evidence |
| Future gated work | NBFC partner discovery and possible integration | D11 and separate product/legal/security/partner approvals; no implementation authorization now |

## Task record format

For each implementation assignment record: task ID, approved requirement/decision references, assignee, scope and exclusions, dependencies, acceptance criteria, changed files/purpose, exact checks/results/evidence, Codex reviewer findings and resolution, owner approvals required, and final status. Distinguish `proposed`, `ready`, `assigned`, `in progress`, `in review`, `blocked`, and `done`.

Do not assign a task until its scope and blocking choices are approved. A task is not done while acceptance checks or review blockers remain unresolved. High-risk tasks also need the applicable owner approval; deployment always needs its own approval.

## Original Stage 0 approval request — resolved by Approval A01

The original request here asked the owner to approve or revise the document baseline, P01–P04 prototype direction, Stage 1 scope, D01–D03, and package/local-runtime authorization boundaries, and asked specifically whether D20 (stage reordering) and D12–D19 should be approved. **Approval A01 (2026-11-11, recorded in `DECISIONS.md`) resolved this**: the document baseline and the frontend-UI stage sequence are approved; D12–D21 are approved for the Stage 1 UI-shell scope specifically (package manager, frontend stack, module-boundary tooling, outbox/session/authorization shape, and the P06/P07/P08/P09/P10 UI-shell extension); frontend package installation and the Milestone 1 local workspace are authorized.

## Still outstanding

D01 (full initial scope and ordering beyond the Stage 1 UI-shell work), D04 (local database/cache/job runtime — must be resolved before S2-04), and D05–D11 (source licensing, methodology, identity/session implementation, notifications, capacity workload, data governance, NBFC) remain **PROPOSED and unapproved**. No backend package installation, external service initialization, real user data, or deployment is authorized by Approval A01.

### A08 — research persistence and ingestion (Approval A08, 2026-12-09)

Local development only; see `DECISIONS.md` A08. Awaiting independent review.

| ID | Owner | Status | Scope |
|---|---|---|---|
| A08-01 | Claude | Implemented, awaiting independent review | Migration 0002 (11 tables, rights gate, append-only history, `ipostat_read` views, roles), provisioning CLI |
| A08-02 | Claude | Implemented, awaiting independent review | Apify adapter (capped async run, no auto-retry of uncertain billable calls), unit-tested with mocked fetch only |
| A08-03 | Claude | Implemented, awaiting independent review | Ingestion worker: daily slot guard, budget reservation, change detection, synthetic source |
| A08-04 | Claude | Implemented, awaiting independent review | `PgResearchService`, `RESEARCH_STORE=postgres`; web source attribution now comes from the response |
| A08-05 | Owner | Open | Establish provider permission before any live data is stored or shown; rotate the pasted Apify token |

Runbook: `pnpm db:migrate`; `pnpm --filter @ipo-stat/api db:provision-roles` (needs API_DB_PASSWORD, LOADER_DB_PASSWORD); `pnpm --filter @ipo-stat/api ingest --source synthetic`; `pnpm dev:api` with `RESEARCH_STORE=postgres`; web: `IPOSTAT_API_URL=http://127.0.0.1:4100 IPOSTAT_API_TOKEN="$SVC_WEB_TOKEN" pnpm dev`.

### A09 — real-data integration path (Approval A09, 2026-12-09)

| ID | Owner | Status | Scope |
|---|---|---|---|
| A09-01 | Claude | Implemented, awaiting independent review | IPO Guru collector in the PostgreSQL pipeline; `--source synthetic\|apify\|ipoguru` |
| A09-02 | Claude | Implemented, awaiting independent review | Migration 0003 source isolation; cost recorded before persistence; refusals keep the slot free |
| A09-03 | Claude | Implemented, awaiting independent review | Daily scheduler (`ingest:daemon`), restart recovery, default Apify cap $0.125 |
| A09-04 | Claude | Implemented, awaiting independent review | IPO Guru widget hidden by default; GMP/Explorer source attribution from the stored source |
| A09-05 | Owner | OPEN — blocks live data | (1) Written storage + display permission from each provider (InvestorGain via the Apify actor; IPO Guru) and record it on the `ipostat.source` row; (2) add `IPOGURU_API_KEY` and/or `APIFY_API_TOKEN` (rotated) to `.env.local`; (3) set `PROVIDER_MONTHLY_BUDGET_USD` (>= 0.125 for Apify) and `SYNC_ENABLED=true` |

Activation SQL (owner, after permission exists; replace the reference text): `UPDATE ipostat.source SET storage_status='permitted', display_status='permitted', permission_ref='<where the permission is recorded>' WHERE source_id='src_ipoguru';` (use `src_apify_india_ipo_tracker` for the Apify source). Run as the owner/admin login, not the loader.

### A10 — Phase 01 real data foundation (Approval A10, 2026-12-24)

Status: **PARTIAL, about 90%**. Checkpoints 1.1, 1.2, 1.3, 1.6 and 1.7 are verified by the developer; 1.4 (IPO data) and 1.5 (documents) are partial and need owner action on exchange data and older filings. Independent review: not done. Details: `docs/PHASE_01_TRACKER.md`.
