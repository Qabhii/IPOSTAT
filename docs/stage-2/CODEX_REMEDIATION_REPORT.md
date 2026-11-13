# Stage 2 — Codex review remediation report

| | |
| --- | --- |
| Task | Stage 2 architecture remediation and project status reconciliation (documentation only) |
| Reviewed commit | `b2d1777` (revision 1 of the Stage 2 planning documents) |
| Review baseline | `d9139df` |
| Codex verdict on revision 1 | **REQUEST CHANGES**: 1 BLOCKER (F01), 12 MAJOR (F02 to F13), plus source-research corrections |
| This revision | Revision 2 of the eight documents in `docs/stage-2/`, plus this report |
| Date | 2026-11-13 (Asia/Kolkata) |
| Status | **Awaiting independent Codex re-review.** Nothing here is approved, and nothing is owner-accepted. |

**Provenance of the findings.** The review text was supplied by the owner in chat on 2026-11-13. It is **not stored in this repository**, and it is **not a new audit and not an executed test run**. This report restates each finding in my words from that text. If the owner wants the verbatim review kept as a source record, it can be added at `docs/reviews/stage-2/` without changing anything here.

**What this report is not.** It does not record owner acceptance, does not mark anything independently reviewed, and does not authorise Stage 2A. No application code, package, database, provider call, key, purchase or deployment was touched.

## 1. Status reconciliation (Task A)

Verified from the repository on 2026-11-13, and from the owner's statement where the repository has no record:

| Item | Evidence | Result |
| --- | --- | --- |
| Git HEAD at start | `git log`: `b2d1777` on `main`; working tree clean | Verified |
| Milestones 1 and 2 | `DECISIONS.md` A02 and A04 (owner acceptance recorded) | Verified in repo |
| Premium redesign authorised | `DECISIONS.md` A05 | Verified in repo |
| Codex re-review **approved the redesign remediation at `83c66d1`** | Owner's statement in chat; the Codex report is **not in the repository** | **Owner-reported, not verifiable in the repo.** Recorded as such. |
| Owner **visual acceptance** of the redesign | No approval record exists | **Still pending.** Stage 1 engineering approval is not owner visual acceptance. |
| Documentation correction `d9139df` | `git log` | Verified |
| Stage 2 planning `b2d1777` | `git log`: eight files under `docs/stage-2/` | Verified |
| Codex Stage 2 verdict REQUEST CHANGES | Owner's statement and the supplied review text | Owner-reported; not in the repo |
| Stage 2 backend implementation | No source, package or runtime changes since `b2d1777` | Not started. Not authorised. |
| Provider, key, PostgreSQL, real data, deployment | None authorised or created | Confirmed |
| GitHub "ipotrackr" investigation | No file records it as done | Still pending, unaudited, unused |

**Status text changed** (historical approvals are not rewritten):
- `docs/TASKS.md`: the status banner, the premium-redesign paragraph, and a new "Stage 2 planning status" paragraph.
- `docs/SESSION_HANDOFF.md`: one further-update note in the existing superseded-in-part banner.
- `docs/DECISIONS.md` is **not touched**: no approval record is added, because none was given.
- `docs/stage-2/PRODUCT_REQUIREMENTS.md` header rows: baseline and review state.

**Unresolved owner decisions** are in section 5.

## 2. Findings at a glance

| ID | Severity | Topic | Main documents revised | Blocks synthetic engineering? | Blocks real-data integration? |
| --- | --- | --- | --- | --- | --- |
| F01 | BLOCKER | Source licensing and field-level rights | `DATA_SOURCE_EVALUATION` §7.2, §9, §10; `PRODUCT_REQUIREMENTS`; `SECURITY_AND_LICENSING` §4, §5; `IMPLEMENTATION_PLAN` §1.1 | **No** | **Yes** |
| F02 | MAJOR | Internal versus public API | `API_CONTRACTS` §1; `ARCHITECTURE` §1, §2; `SECURITY_AND_LICENSING` §2.2 | Phase 2B only | Yes |
| F03 | MAJOR | Rights enforcement, revocation, retention | `DATA_MODEL` §7; `ARCHITECTURE` §5, §6, §10; `SECURITY_AND_LICENSING` §4.2 | Yes (design approval) | Yes |
| F04 | MAJOR | Partial financial records | `DATA_MODEL` §4 | **Yes** (2A migrations) | Yes |
| F05 | MAJOR | Revision and bitemporal semantics | `DATA_MODEL` §3, §5 | **Yes** (2A) | Yes |
| F06 | MAJOR | PostgreSQL concurrency, crash recovery | `DATA_MODEL` §6; `ARCHITECTURE` §4, §7; `SECURITY_AND_LICENSING` §2.1 | **Yes** (2A) | Yes |
| F07 | MAJOR | Mutually exclusive lifecycle | `DATA_MODEL` §9 | **Yes** (2A) | Yes |
| F08 | MAJOR | Mainboard/SME subscription categories | `DATA_MODEL` §10 | **Yes** (2A schema) | Yes |
| F09 | MAJOR | INR and paise conversions | `DATA_MODEL` §11; `API_CONTRACTS` §2.3 | **Yes** (2A) | Yes |
| F10 | MAJOR | Reproducible comparisons and calculations | `DATA_MODEL` §12; `API_CONTRACTS` §5 | Metric acceptance (2A) and 2B comparison | Yes |
| F11 | MAJOR | Freshness, backfill, reconciliation | `DATA_MODEL` §13; `ARCHITECTURE` §5 | Time model (2A); freshness (2B) | Backfill (2D) |
| F12 | MAJOR | Complete API contracts and security | `API_CONTRACTS` §3 to §7; `SECURITY_AND_LICENSING` §2, §3 | Phase 2B | Provider/operator work in 2C |
| F13 | MAJOR | Approval gates and adversarial tests | `IMPLEMENTATION_PLAN` §1.1, §6; `ACCEPTANCE_CRITERIA` | Planning approval | Gates |

Design choices Codex **supported** are unchanged: PostgreSQL as canonical store; separate ingestion workers and read services; server-side provider credentials; adapters and pure normalisers; quarantine, bounded retries and idempotency; exact arithmetic; explicit missing values; historical corrections with source attribution; synthetic development before licensed data; Redis only on measured need; no unlicensed GMP and no invented returns.

## 3. Per-finding remediation

Each entry gives: root cause, the exact correction, data invariants, a counterexample from revision 1, acceptance tests, remaining uncertainty, affected files and sections, and what it blocks.

### F01 — BLOCKER: real-data licensing

**Root cause.** Revision 1 treated *published provider terms* as if they were rights for the whole product. Rights were also captured as three booleans on a licence row (`permits_display`, `permits_storage`, `permits_derived_stats`), which cannot say which field, which channel or which stored form. No document recorded who the *upstream* authority was, or what happens to history, backups and derived statistics after termination.

**Exact correction.**
- `DATA_SOURCE_EVALUATION.md` §9 adds the **field-by-field rights matrix**: required fields; per provider the upstream authority, claimed coverage, published-terms position, exclusions and an **evidence level**; per channel and representation the grant columns. Every grant is **NOT GRANTED** today.
- A **scope-change record template** (§9.3): a required field that cannot be licensed is recorded as an owner decision, never silently dropped. Default until decided: "Not available from an authorized source".
- §7.2 splits each assumption into **provider claim / legally confirmed / runtime tested**. Today none is legally confirmed or runtime tested. New assumptions U11 (upstream authority), U12 (backups), U13 (latency, history, SME), U14 (termination timing).
- `SECURITY_AND_LICENSING.md` §4 adds principle 0: *an API key is not a licence, and a missing licence is never authorisation*; the checklist (§5) now requires the matrix, upstream authority, backups, termination obligations and post-termination use.
- `PRODUCT_REQUIREMENTS.md`: governance item 4 states the blocker; S2-PR-07 becomes conditional on licensing; §8 states what is and is not blocked.
- `IMPLEMENTATION_PLAN.md` §1.1: G3 requires the completed matrix for every field the staging import writes.

**Data invariants.**
- No usable grant means no write, no selection, no delivery (default-deny).
- A grant is usable only with `evidence_kind ∈ {executed_contract, written_confirmation}`, `status = approved`, a current effective window, and no matching deny. `provider_claim` is never usable.

**Counterexample (revision 1).** A vendor whose website permits "exhibition on its website" is connected on the strength of an API key; the archive is built; the contract (not read) ends use on termination; the product's history and its comparisons become unlicensed overnight, and no field-level record says which values were affected.

**Acceptance tests.** C-01 (executed licence, complete matrix, no `provider_claim` rows usable); R-01, R-02 (default-deny; claim is not usable); X-04 (no live call in dev/CI).

**Remaining uncertainty.** Everything about actual rights: no vendor has been contacted; whether any source licenses category-wise subscription (IPO Guru discrepancy, U1); exchange IPO products (U6); SEBI permission (U7); prices (U8). Claude's reading and Codex's statements disagree in two places (IPO Guru's subscription schema; ipoalerts' derived-analysis clause), and both are flagged for re-verification, not resolved.

**Affected files.** `DATA_SOURCE_EVALUATION.md` (banner, §1, §6, §7.2, §9, §10), `PRODUCT_REQUIREMENTS.md`, `SECURITY_AND_LICENSING.md`, `IMPLEMENTATION_PLAN.md`, `ACCEPTANCE_CRITERIA.md`.

**Blocks.** Real-data integration and live acceptance only. **Does not block fully synthetic engineering.**

### F02 — MAJOR: internal versus public API

**Root cause.** The API was described as "public, unauthenticated" while the architecture assumed only the website server calls it, and "no CORS" was offered as if it were access control. Provider licences that allow delivery to our own front end may still forbid redistribution through an API.

**Exact correction.** `API_CONTRACTS.md` §1 defines an **internal research service** and separates five audiences: visitors' browsers (reach only `apps/web`; web route handlers are capped first-party helpers, not a data API); `apps/web` server (service identity `svc-web`, mTLS or short-lived signed token, no public ingress); operators (CLI only, no HTTP admin); **third-party programs (not offered)**; and **export/scraping (no bulk or feed endpoints, a page-depth cap, anomaly alerts)**. The service sends no CORS headers and rejects browser `Origin` requests; only `/v1/health/live` is unauthenticated. Each route declares its rights channel (§1.3). `ARCHITECTURE.md` hard boundaries and component table follow; `SECURITY_AND_LICENSING.md` §2.2 specifies service authentication.

**Data invariants.** Every non-health request carries a valid service identity; no CORS header exists; a third-party API needs its own licence, channel grant and approval.

**Counterexample.** A partner site calls the "public" API directly from a browser; because CORS is not enforcement, a server-side script does the same, bulk-copying licensed data the provider only allowed on our own pages.

**Acceptance tests.** B-08 and Z-01 (auth matrix, `Origin`, health route, loopback binding, no CORS); B-09 (no export path; crawl bounded at 1,000 rows per query shape); R-03 (channel separation).

**Remaining uncertainty.** Network placement and the choice between mTLS and signed tokens are deployment decisions (PENDING). Whether a provider permits "internal delivery" and forbids "API redistribution" for our shape must be confirmed in writing.

**Affected.** `API_CONTRACTS.md` §1, §6, §7; `ARCHITECTURE.md` §1, §2; `SECURITY_AND_LICENSING.md` §2.2.

**Blocks.** API architecture approval and Phase 2B. Not 2A.

### F03 — MAJOR: rights enforcement, revocation, retention

**Root cause.** A daily licence job plus per-source booleans cannot make revoked data stop being served: expired data lives on in current views, historical comparisons, derived analytics, cached responses, stale pages, raw and normalised rows, quarantine excerpts and backups. Withholding was also conflated with deletion.

**Exact correction.** `DATA_MODEL.md` §7:
- `rights_grant` per source × field × **channel** × **representation** (raw, normalised, quarantine excerpt, derived, cache, backup), effect allow/deny, delay, retention, evidence, status, window. Default-deny.
- **Enforcement at five points**: write, selection, derivation (every input needs a `derivation` grant; stored derived rows carry `lineage`), delivery (second check against a rights snapshot tagged with `rights_epoch`), and cache (keys include the epoch; TTL capped).
- **Revocation propagation:** any rights change runs through `set_rights()`, which bumps `rights_epoch`, writes a `purge_ledger` row and an outbox event in one transaction. **Measurable deadlines (proposed, PENDING D10):** database immediate; service replicas ≤ 15 s; edge/CDN ≤ 5 min.
- **Worker outage:** enforcement lives in the read path; the daily job is renamed `retention_cleanup` and is explicitly *not* the control. If rights are unreadable or stale beyond target: 503 `rights-unavailable` (fail closed).
- **Retention versus deletion:** withholding is immediate and reversible; deletion is a per-contract obligation executed by `purge_source`, with a per-representation table (§7.5), including derived values by lineage and backups (bounded retention, ≤ 35 days proposed).
- **Backup restore (§7.6):** replay the `purge_ledger` and re-apply current rights *before* the service starts, with a startup check.
- `ARCHITECTURE.md` §5, §6, §10 and `SECURITY_AND_LICENSING.md` §4.2 are aligned.

**Data invariants.** At any instant, a delivered value has a usable grant for its field, channel and the stored representation; a derived value's inputs all have `derivation` grants; a restored database never serves data from a source whose rights are not currently usable; a rights change is atomic with its epoch bump and ledger row.

**Counterexample.** A vendor licence lapses at midnight. The daily job fails on the weekend (worker outage). Responses cached for an hour, a stored median built from that vendor's data, and a restored backup all keep serving the data. Revision 1 had no mechanism to stop any of these.

**Acceptance tests.** R-04 (warm caches, the job not running), R-05 (worker outage), R-06 (rights store down), R-07 (derived data), R-08 (backup restore), R-09 (prohibited-storage canary), R-10, R-11 (withhold vs purge), R-12 (no hint of withheld values), R-13 (ETag/cache keys), R-14 (dual control); C-06 (measured revocation drill).

**Remaining uncertainty.** The deadline numbers are proposals: they need owner approval and measurement in staging. Whether a contract *requires* purge or merely withholding, whether backup copies are allowed at all (U12), and the legal effect of retaining withheld rows are per-contract and PENDING (D10).

**Affected.** `DATA_MODEL.md` §2, §7, §8, §14; `ARCHITECTURE.md`; `SECURITY_AND_LICENSING.md`; `ACCEPTANCE_CRITERIA.md`.

**Blocks.** Rights-model approval (SD-11) and live data use; part of the GA-entry design approval for synthetic engineering (the model is implemented and tested on synthetic grants).

### F04 — MAJOR: partial financial data

**Root cause.** One row-level `AVAILABLE/UNAVAILABLE` state could not represent a price band whose low and high are known while the final price is not, or disclosed revenue with unavailable diluted EPS. A missing field risked becoming `0`.

**Exact correction.** `DATA_MODEL.md` §4: per-field **atomic observations** typed by a `field_definition` registry. Each carries its own state (`available`, `not_disclosed`, `not_applicable`, `unavailable`; `withheld_by_licence` is **computed at delivery and never stored**, so rights changes need no row updates), provenance and timing. Check constraints tie the typed value column to `available`. A provider omission never becomes `0`; zero is accepted only where the registry allows it. Cross-field rules (`low ≤ high`, final within band) are checked at ingest and selection and quarantine or withhold, never "fix" one side. Pairs (band low/high) are selected from the same source.

**Data invariants.** Value columns non-NULL iff `available`; no field's state depends on a sibling's; `0` only from an explicit provider zero on a field that permits it.

**Counterexample.** Revision 1: a provider record has `price_low`, `price_high`, no final price. Under one row state the whole record is `unavailable`, or the final price is stored as `0` and a listing gain is computed against it.

**Acceptance tests.** A-02 (value-state constraints, per type); M-09 (undefined outcomes); R-01; B-06 (zero versus unavailable renders differently).

**Remaining uncertainty.** The exact `field_definition` list is finalised in the 2A migration task (examples in §4.2). `not_disclosed` is kept as a refinement of Codex's `UNAVAILABLE`; the owner/Codex may prefer to fold it.

**Affected.** `DATA_MODEL.md` §2, §4; `API_CONTRACTS.md` §2.2.

**Blocks.** Phase 2A migrations (synthetic). Real data: yes.

### F05 — MAJOR: historical revisions and bitemporal semantics

**Root cause.** Observation time, publication time and correction time were conflated in one "source time". A newer observation was treated as a correction of an older one. Same-timestamp corrections, retractions and date-only precision were undefined, and "what was knowable then" could not be answered.

**Exact correction.** `DATA_MODEL.md` §3 and §5:
- **Five clocks:** effective, publication, ingestion (with a commit-ordered sequence), verification, correction (`change_kind`, `revision_no`).
- **Fact identity per data family** (§5.1): state families update; **series families (subscription cut-offs, GMP quotes) are different facts, never corrections**.
- **Ordering key:** `source_revision`, then `published_at`, then `revision_no`; recorded as `ordering_basis`.
- **Equal-time rule:** deterministic winner plus an `equal_time_tie` conflict for review. **Late arrivals** are history, not head. **Retraction** is an event on the identity; absence is not retraction.
- **Date-only precision:** stored as `effective_date`, never converted to 00:00; a date-only publication is knowable only from the end of that date.
- **Q1/Q2/Q3:** what was true at V; what was publicly knowable at K (revisions without a publication time are excluded and counted); what IPO STAT showed at K (operator audit).
- **Versioned selection policies** (§8).
- **Reproducibility (§5.4):** a plain sequence is not commit-ordered, so `data_cutoff` would not be stable. The fix is a `commit_seq` assigned as the last statement under a row lock, so sequence order equals commit order.

**Data invariants.** Observations are never updated; one head per identity; head has the greatest ordering key; a result is a function of `(selection_policy, metric_registry, data_cutoff, rights_epoch, as-of, basis)`.

**Counterexample.** Two corrections with the same publication timestamp: revision 1's "newer `source_time` wins" has no answer. Separately, a subscription figure at 17:00 on day 3 and another at 17:00 on day 4 would have superseded each other.

**Acceptance tests.** T-01 to T-13 (equal-time, idempotency, late arrival, series-not-correction, retraction, absence, Q1 vs Q2, date-only publication, unknown publication time, date-only effective, reproducibility after 100 more batches, commit-ordered clock under 1,000 seeded interleavings, policy versioning).

**Remaining uncertainty.** Whether providers expose revision markers or publication times at all (U13); both are optional in the model. The serialised commit clock must be benchmarked (D09). The `knownAt` semantics for providers with no publication time reduce coverage and must be accepted by the owner.

**Affected.** `DATA_MODEL.md` §1, §3, §5, §8; `API_CONTRACTS.md` §5.

**Blocks.** Phase 2A and historical reproducibility. Real data: yes.

### F06 — MAJOR: PostgreSQL concurrency and crash recovery

**Root cause.** Hash uniqueness allowed two conflicting "active" observations; identifier-range uniqueness did not prevent overlapping validity ranges; observation writes, supersession, outbox and checkpoint had no shared transaction; and "INSERT-only worker" contradicted the required updates (head pointer, checkpoints, leases).

**Exact correction.** `DATA_MODEL.md` §6:
- Append-only observations (no `status`/`superseded_by` columns); a `fact_identity` row with a **head pointer** (composite FK) changed only under the identity row lock. Active-row uniqueness is structural.
- **Exclusion constraints** (`btree_gist`) for identifier validity; composite FK `(source_id, licence_version)`; "in force at ingest" checked in the write function. `btree_gist` is part of the runtime approval.
- **TX-INGEST** (§6.2): one transaction per page, with the ordered steps (fence check, rights check, ascending-id locks, writes, outbox, coverage, checkpoint, counters, commit sequence last). Retries on `40P01/40001/55P03`, bounded.
- **Locking rules** (§6.3): row locks only; ascending order; `READ COMMITTED` plus explicit `FOR UPDATE`; timeouts.
- **Scoped update procedures** (§6.4): `SECURITY DEFINER` functions; `app_worker` has no table DML; `app_api` reads delivery functions only; observations immutable except via `purge_source`.
- **Leases and fencing** (§6.5): a monotonic fencing token checked inside every write transaction; required whichever job engine is chosen.
- **Crash table** (§6.6): crash before fetch, before the transaction, mid-transaction, after commit, outbox pending, stale worker, failover.

**Data invariants.** One head per identity; no `(identity, revision_no)` duplicate; observations, head move, outbox, coverage and checkpoint are visible together or not at all; a stale worker's write fails closed.

**Counterexample.** Two workers ingest the same corrected figure at once. Under hash uniqueness both insert (different `content_hash` per source revision marker) and both are "active"; a worker that paused past its lease resumes and overwrites a newer checkpoint.

**Acceptance tests.** K-01 to K-15 (concurrent writers, lock-order deadlocks, stale-worker fencing, crashes before/mid/after commit, outbox, checkpoint atomicity, exclusion constraint, licence integrity, grant audit, retry exhaustion, lease contention, timeouts), using a seeded scheduler and named failpoints.

**Remaining uncertainty.** Whether pg-boss or graphile-worker can expose a monotonic fencing token (otherwise we keep our own lease table); whether serialising commits on `ingest_clock` is acceptable at real volumes (benchmark under D09); PostgreSQL version specifics (16/17) are to be confirmed at install.

**Affected.** `DATA_MODEL.md` §2.2, §6; `ARCHITECTURE.md` §4, §7; `SECURITY_AND_LICENSING.md` §2.1, §2.4.

**Blocks.** Phase 2A migrations and ingestion (synthetic). Real data: yes.

### F07 — MAJOR: mutually exclusive lifecycle

**Root cause.** Rules compared "today" with date columns independently, so on the closing date the IPO matched both `open` (`open ≤ today ≤ close`) and `closed` (`close ≤ today < listing`). Date-only data cannot decide intraday closing. Postponement, withdrawal, reopening and resumption were incomplete, and a scheduled listing date was treated as proof of listing.

**Exact correction.** `DATA_MODEL.md` §9:
- One primary status `announced | upcoming | open | closed | postponed | withdrawn | listed | unknown`, plus a secondary `post_close_stage` (allotment progression).
- **Derived by folding ordered lifecycle events** through an explicit **allowed-transition table**; illegal transitions give `unknown` plus a conflict. `withdrawn` and `listed` are terminal; a relaunch is a new `ipo` row.
- **Half-open intervals:** `open = [open_start, close_cutoff)`, `closed = [close_cutoff, …)`. With date-only data the cut-off is the **end of the close date**, so the status is `open` all day with `transitionUncertain` set; an explicit `bidding_closed` event overrides.
- **`listed` requires trading evidence**; a scheduled date only sets `listing_scheduled`, and an overdue flag follows after a grace period.

**Data invariants.** For any instant and event history, exactly one primary status; `listed` implies a trading-evidence fact; `closed` and `open` never overlap.

**Counterexample.** Close date 14 Jan, evaluated 14 Jan 18:00 IST: revision 1 returned both `open` and `closed`. A listing date of 19 Jan passing on a holiday with no trading would have flipped the status to `listed`.

**Acceptance tests.** L-01 to L-11 (exact instant, date-only close date at 00:00/12:00/23:59:59 and the next midnight, explicit early close, postponement and resumption, withdrawal, extension, overdue listing, trading evidence, contradictory events, exhaustive exclusivity over generated sequences, relaunch).

**Remaining uncertainty.** Whether providers publish bidding open/close *times* (otherwise statuses carry `transitionUncertain`); the grace period (proposed 2 trading days); how a suspension mid-bidding is reported by any source.

**Affected.** `DATA_MODEL.md` §9; `API_CONTRACTS.md` §4.2.1; `PRODUCT_REQUIREMENTS.md` S2-PR-02.

**Blocks.** Phase 2A lifecycle implementation. Real data: yes.

### F08 — MAJOR: Mainboard/SME subscription categories

**Root cause.** A timeless category enum cannot represent categories that differ by board and have changed over time (Codex cites NSE SME category rules revised effective July 2025, including the Individual Investor classification). Original labels, denominators and consolidation bases were lost, and totals risked being added to their own components.

**Exact correction.** `DATA_MODEL.md` §10: **board- and date-versioned** `category_scheme` and `category_definition`; original `source_label` always kept; **separate codes for Retail Individual and Individual Investor** with cross-board comparison marked "not directly comparable" until approved; anchor as its own leaf (no derived subtraction); explicit `offered_basis` and `consolidation_basis`; `leaf/subtotal/grand_total` roles so only leaves are summed and a total is never added to its parts; zero offered gives `not_applicable`.

**Data invariants.** Schemes do not overlap per board; every subscription observation names the scheme applicable at its IPO's date; an aggregate never sums a role other than `leaf`; per-exchange and consolidated figures are never summed together.

**Counterexample.** Aggregating all rows for an SME IPO including its grand total double-counts the total; comparing a 2024 SME "Retail" multiple with a post-July-2025 "Individual" multiple as like-for-like.

**Acceptance tests.** S-01 to S-09; M-13 (comparability).

**Remaining uncertainty.** **I did not independently verify the July 2025 rule change**; the scheme dates and wording must be loaded from the exchange circulars (PENDING D06). Whether a Retail-to-Individual mapping is acceptable is an owner/methodology decision.

**Affected.** `DATA_MODEL.md` §2.1, §4.2, §10; `API_CONTRACTS.md` §4.4.

**Blocks.** Phase 2A schema and subscription comparisons. Real data: yes.

### F09 — MAJOR: monetary conversion error

**Root cause.** A worked example paired `278700000000000` paise with "₹27,870 crore". That string is 2.787 × 10^14 paise = ₹278,700 crore. Revision 1 also stated "₹30,000 crore = 3 × 10^14 paise"; the correct figure is 3 × 10^13.

**Exact correction.** Corrected everywhere (`DATA_MODEL.md` §11.2, `API_CONTRACTS.md` §2.3):

| Amount | Paise | Power |
| --- | --- | --- |
| ₹30,000 crore | 30,000,000,000,000 | 3 × 10^13 |
| ₹27,870 crore | 27,870,000,000,000 | 2.787 × 10^13 |
| (the old wrong value) | 278,700,000,000,000 | = ₹278,700 crore |

§11 also defines units (1 lakh = 10^7 paise; 1 crore = 10^9 paise), signedness, bounds (safe-integer limit ≈ ₹90,07,199 crore; amounts always serialised as strings), exact-decimal parsing with **quarantine for non-exact paise (no rounding on ingest)**, a single final rounding per metric (`ROUND_HALF_EVEN`), and ten conversion test vectors.

**Data invariants.** Amounts are integer paise (strings in the API); conversion is exact or rejected; display is never parsed back; one rounding at the end.

**Counterexample.** The wrong example, loaded as a fixture, renders ten times the real issue size and inflates every derived market-cap and share-of-issue figure.

**Acceptance tests.** M-01 (all vectors, zero tolerance), M-02 (the wrong pair is rejected), M-03, M-04, M-05, M-07.

**Remaining uncertainty.** Display rounding mode (half-even) is a proposal for D06; whether the owner prefers half-up for display.

**Affected.** `DATA_MODEL.md` §2.2 (old overflow note replaced), §11; `API_CONTRACTS.md` §2, §8; `ARCHITECTURE.md` §4.

**Blocks.** Monetary-contract approval and Phase 2A.

### F10 — MAJOR: reproducible comparisons and calculations

**Root cause.** Comparison definitions did not fix the listing exchange, raw versus adjusted prices, offer-time versus latest-known values, knowledge cutoffs, fiscal periods, corporate actions, rounding or the market-cap share count. Market cap needed `post_issue_shares`, which the data model lacked.

**Exact correction.** `DATA_MODEL.md` §12: a versioned, data-driven **metric registry** with the entry fields Codex listed; four distinct non-computable outcomes (`unavailable`, `not_applicable`, `not_meaningful`, `invalid`); formulas with explicit price, period, accounting and share-count bases; **`post_issue_shares` added** (with `share_count_basis`); raw prices and a v1 "no adjustment; corporate action makes listing metrics not meaningful" rule; a versioned headline-exchange policy; `as_of_rule` (`offer_time`, `latest_known`, `at_listing`); comparable-period rules (same basis, restated flag, period length and fiscal year); cohort and coverage denominators; **median with exact even-count averaging**; and worked examples. `API_CONTRACTS.md` §5 adds the **snapshot descriptor** (`dataCutoff`, `selectionPolicy`, `metricRegistry`, `validAt`/`knownAt`) that reproduces a comparison, and `410 snapshot-unavailable` if purged.

**Data invariants.** A metric is a pure function of its snapshot; a zero or negative denominator never yields 0/∞; an aggregate always reports `n_cohort`, `n_included` and exclusion counts.

**Counterexample.** P/E "at upper band" silently changes after a later restatement; a comparison of an FY2025 consolidated P/E with an FY2026 standalone one is shown side by side; a median of four listing gains is computed as the lower middle value.

**Acceptance tests.** M-06 to M-16, T-11 (reproducibility), S-06 (denominators).

**Remaining uncertainty.** Headline-exchange policy, small-sample minimum `n`, subscription tolerance, and corporate-action methodology are owner/D06 decisions. Fiscal-year labelling for odd reporting periods needs data to test.

**Affected.** `DATA_MODEL.md` §12; `API_CONTRACTS.md` §5; `PRODUCT_REQUIREMENTS.md` S2-PR-15, S2-PR-31, S2-PR-32.

**Blocks.** Metric acceptance (2A); comparison implementation (2B).

### F11 — MAJOR: freshness, backfill and reconciliation

**Root cause.** Publication age was used as freshness (an unchanged disclosure re-verified an hour ago looked stale). "Final" data was never stale while reconciliation ended early. Backfill cursors, watermarks and partial-page behaviour were undefined, so an absent record could be read as a deletion.

**Exact correction.** `DATA_MODEL.md` §13: `last_verified_at` (set only by an affirmative covering response) drives `stale`; provider health is separate; `correction_state` open/settled; **no class is "never stale"**, and reconciliation continues (+1 d, +7 d, +30 d, +90 d, annually). **Partial responses never advance the watermark, never advance verification for facts they don't contain, and never imply deletion**; absence matters only after two consecutive complete sweeps, and then only as an operator-review flag. Stable keyset or provider cursors (no OFFSET), `ingestion_checkpoint` updated inside TX-INGEST under fencing, **coverage manifests** (`unknown` is never treated as complete), identity reconciliation (exact keys; fuzzy names are suggestions; unmatched records go to a review queue and create no IPO), and an outage-recovery procedure.

**Data invariants.** A watermark moves only on a verified-complete sweep; `last_verified_at` moves only on affirmative coverage; no automatic retraction from absence.

**Counterexample.** A provider returns page 3 of 5 then errors. Revision 1 reads the missing records as withdrawn and the run's end as a complete sweep.

**Acceptance tests.** F-01 to F-09; K-09 (checkpoint atomicity); K-13 (retry exhaustion); D-04 to D-06.

**Remaining uncertainty.** Provider cursor and total-count support (U13); the 400-day long-tail horizon and sweep schedule are D06 proposals.

**Affected.** `DATA_MODEL.md` §2.2, §13; `ARCHITECTURE.md` §4, §5, §8.

**Blocks.** Foundation time model (2A), freshness (2B), historical backfill (2D).

### F12 — MAJOR: incomplete API contracts and security controls

**Root cause.** Several endpoints lacked schemas, defaults, filter semantics, ordering rules, bounds and synthetic-mode identity; security omitted trusted-proxy handling, SSRF controls, redirect validation, private-address restrictions, operator authentication and service authentication.

**Exact correction.** `API_CONTRACTS.md` §4 to §7: parameter tables with types, bounds and defaults; AND/OR filter semantics; repeated-key arrays (max 8); `ipo_id` tie-break; **`NULLS LAST` both directions**; page and `pageSize` bounds with a **depth cap**; keyset pagination for revisions and GMP; synthetic-mode identity (`dataMode`, reserved UUIDv5 namespace, `synthetic-` slugs, no mixing); comparison snapshot versions; a **full error catalogue** with an example; a 256 KiB response-size guard; indexes and query limits; service identities and timeouts. `SECURITY_AND_LICENSING.md` §2.2 to §2.5 and §3: service authentication, **trusted-proxy rules**, DB timeouts, operator CLI with audit and dual control, and **SSRF controls** (hostname allowlist, resolve-check-pin, blocked ranges including metadata and IPv4-mapped forms, redirects off or re-validated, HTTPS only, caps, never fetching URLs found in payloads).

**Data invariants.** Every list has a total order; every bound is enforced; no URL from data is ever requested; client IP is honoured only from trusted proxies and authenticated `svc-web`.

**Counterexample.** A provider payload's `prospectusUrl` points to `http://169.254.169.254/…`; a worker that follows it leaks cloud credentials. Equal sort keys reorder between pages, so the UI skips or repeats rows.

**Acceptance tests.** Z-01 to Z-10; B-01, B-02, B-08, B-09; K-12.

**Remaining uncertainty.** Index choices are untested until `EXPLAIN` on synthetic volumes in 2A, and nothing is a performance claim. Timeout values are proposals (D09). Operator identity and MFA belong to P10/D07 and are not designed here.

**Affected.** `API_CONTRACTS.md`; `SECURITY_AND_LICENSING.md` §2, §3; `ARCHITECTURE.md` §8.

**Blocks.** Phase 2B and provider/operator work in 2C.

### F13 — MAJOR: approval gates and adversarial acceptance tests

**Root cause.** The Phase 2A entry gate omitted SD-07 (schema and contract approval). Phase 2C began real staging imports *before* the real-data import approval (G4), contradicting the plan's own gate. Acceptance tests omitted high-risk failure cases.

**Exact correction.** `IMPLEMENTATION_PLAN.md` §1.1 separates **five approvals**: G0 (synthetic architecture), GA-entry (synthetic implementation, including **SD-07**), **G3 (bounded licensed *staging* import)**, **G4 (historical backfill only)**, and G5 (public production launch). Each lists what it does *not* authorise and its required approvals. New decisions SD-11 to SD-16 (rights, boundary, metrics, lifecycle, gate structure, revocation/retention) plus a scope-change record SC-n; all PENDING. `ACCEPTANCE_CRITERIA.md` adds the **T, K, R, L, S, M, F and Z series** (134 criteria IDs in the file after this revision), each with a measurable pass condition, including equal-time corrections, concurrent writers, crash points, stale-worker fencing, expired licences with warm caches, backup restoration, prohibited-storage paths, retry exhaustion, reconciliation coverage and monetary rounding tolerances. Phase exits are updated (B-08/B-09, C-06, D-05/D-06).

**Data invariants (process).** No phase starts before its gate is recorded; no gate authorises more than it says.

**Counterexample.** 2A begins without a schema approval, migrations bake in the revision-1 model, and the first provider key is used for an import that no gate authorised.

**Acceptance tests.** The criteria themselves; the plan's gates are verified by Codex review and owner records, not by a test run.

**Remaining uncertainty.** Whether Codex wants additional criteria; thresholds (deadlines, tolerances, minimum `n`) are proposals. Effort for 2A is now larger than revision 1's estimate and will be re-estimated in the 2A task plan.

**Affected.** `IMPLEMENTATION_PLAN.md` §1, §2, §5, §6, §7; `ACCEPTANCE_CRITERIA.md`.

**Blocks.** Planning approval and the relevant phase gates.

### Additional source-research corrections

Reconciled in `DATA_SOURCE_EVALUATION.md` §10 (SEBI, NSE, BSE, CMOTS, Accord, ipoalerts, IPO Guru). Two **disagreements** between Codex's statements and my 2026-11-12 reading are kept visible rather than overwritten, and flagged for re-verification before anything relies on them:
1. **IPO Guru:** Codex says a category/subcategory subscription schema is published; I found the endpoint but no schema.
2. **ipoalerts:** Codex says published terms permit derived analysis; I had not recorded that clause.

NSE's restriction on automated collection is adopted as the operating assumption, **not independently verified by me** (the pages timed out). U1 to U10 are reconciled and U11 to U14 added (`DATA_SOURCE_EVALUATION.md` §7.2).

## 4. Validation results (Task D)

These checks were run on 2026-11-13 against the files in this commit. **They are documentation-consistency checks, not tests of any implementation.**

| Check | Method | Result |
| --- | --- | --- |
| All 13 findings addressed | Each F01 to F13 has an entry in section 3 with the required fields | Yes (by inspection) |
| Monetary calculations | Python `Decimal`: all conversion vectors in `DATA_MODEL.md` 11.4 and all worked examples in 12.9 (minimum investment ₹14,874.00; gains 15.00 % and −4.95 %; market cap ₹3,330 crore; P/E 20.00; multiple 123.46; medians 11.25 and 10.00; half-even 0.125→0.12, 0.135→0.14) | **All match.** `1.0000000001` crore is correctly non-exact. 278,700,000,000,000 paise = 278,700 crore confirmed. |
| Cross-references | Script: every "`FILE.md` section N" and "`FILE.md` N.M" reference resolves to an existing heading | No broken references |
| Test-ID references | Script: every test ID cited in any document is defined in `ACCEPTANCE_CRITERIA.md` | None undefined (134 IDs defined) |
| Stale revision-1 terms | Script/grep for `permits_display`, `source_time`, `licence_enforcement` as a control, "public, unauthenticated", `recorded_seq`, the wrong money pair | Only deliberate occurrences remain (correction notes, the M-02 regression test, one note that observations carry no `superseded_by`, and the statement that the daily job is *not* the control) |
| Contradictions across documents | Manual read of the gate names, statuses, channel names, state names and endpoint paths across the eight documents | None found. This is a manual check and is not exhaustive. |
| API examples match contracts | Manual: examples use `Field` keys of §2.2, correct money pairs, the status enum of the data model | Consistent. **Examples are abbreviated with a note** (they elide repeated `Field` keys); the contract tests generate full payloads from the Zod schemas. |
| Rights enforcement fail-closed | Manual: default-deny, five enforcement points, 503 on unreadable rights, backup startup check | Specified at every point |
| Transaction boundaries specified | Manual: `DATA_MODEL.md` 6.2 to 6.6 | Specified, with a crash table |
| Concurrency and crash tests included | K-series and T-12 | Included (not run) |
| Stage 1 functionality untouched | `git status`: only `docs/` files changed; no files under `apps/` or `packages/`; no `package.json`, lockfile or config changes | **Confirmed** (see section 6) |

**Not verified.** No Stage 1 test suite was re-run, because no application file changed. No SQL in this documentation was executed (all DDL and pseudo-SQL is illustrative, and PostgreSQL was not started). No provider terms were re-read. The design has not been independently reviewed.

## 5. Unresolved external dependencies and owner decisions

**External dependencies (outside engineering control):**
1. Executed licences or written confirmations from one or more providers, with the completed rights matrix (F01).
2. Vendor answers on category-wise subscription, upstream authority, history depth, SME, termination and backups (U1 to U3, U11 to U14).
3. Exchange (NSE, BSE) answers on whether IPO data is a licensed product, its fees and display rules (U6).
4. SEBI permission, by email, for offer-document metadata or extracted facts, and acknowledgement wording (U7).
5. Exchange circulars for SME and Mainboard category scheme dates and wording (F08).
6. Counsel on disclaimers, regulatory position of comparisons and statistics, and the legal effect of withheld-but-retained data.
7. Re-verification of the IPO Guru schema and ipoalerts derived-analysis clause.
8. The Codex review report (for the repository record).

**Owner decisions still required (all PENDING; none is recorded in `DECISIONS.md`):**
- **SD-01** Stage 2 scope replaces the old Stage 2.
- **SD-02** owner visual acceptance of the redesign; deferral of remaining Stage 1 shells.
- **SD-03** architecture shape (internal `apps/api`).
- **SD-04, SD-05, SD-06** technology picks, local PostgreSQL runtime (including `btree_gist`), package installation scope.
- **SD-07** schema and contract baseline (required before 2A migrations).
- **SD-08** source strategy.
- **SD-09** MT-01 shared strict date validation.
- **SD-10** freshness thresholds, reconciliation horizon and formulas (D06 subset).
- **SD-11** rights model. **SD-12** service boundary. **SD-13** metric registry and selection policy baseline. **SD-14** lifecycle rules. **SD-15** gate structure. **SD-16** revocation deadlines and retention (D10 subset).
- **SC-n** scope changes for any field that cannot be licensed.
- The D04/D05/D06/D09/D10 items they depend on remain PROPOSED.

## 6. Files changed and verification of scope

| File | Change |
| --- | --- |
| `docs/stage-2/DATA_MODEL.md` | Rewritten as revision 2 (F03 to F11) |
| `docs/stage-2/API_CONTRACTS.md` | Rewritten as revision 2 (F02, F09, F10, F12) |
| `docs/stage-2/ARCHITECTURE.md` | Edited: internal service, transactions, jobs, caching, failure behaviour, selection constraints |
| `docs/stage-2/SECURITY_AND_LICENSING.md` | Edited: internal auth, trusted proxies, SSRF, operator, rights, retention, backups, checklist |
| `docs/stage-2/DATA_SOURCE_EVALUATION.md` | Edited: banner, matrix (§9), reconciliation (§10), U1 to U14 |
| `docs/stage-2/IMPLEMENTATION_PLAN.md` | Edited: five-gate structure, phases, risks, SD-01 to SD-16 |
| `docs/stage-2/ACCEPTANCE_CRITERIA.md` | Edited: T, K, R, L, S, M, F, Z series and phase additions |
| `docs/stage-2/PRODUCT_REQUIREMENTS.md` | Edited: status rows, F01 blocker, S2-PR-02/07/13/21/22 revised, S2-PR-29 to S2-PR-32 added |
| `docs/stage-2/CODEX_REMEDIATION_REPORT.md` | **New** (this file) |
| `docs/TASKS.md`, `docs/SESSION_HANDOFF.md` | Status text reconciled; historical approvals untouched |

Not modified: any file under `apps/`, `packages/`, `database/`, `.github`, lockfiles or configuration; `docs/DECISIONS.md`; `AGENTS.md`; `CLAUDE.md`.

## 7. Exact scope for Codex's re-review

Please verify, against `docs/stage-2/` at the new HEAD:

1. **F01:** the rights matrix and scope-change template are sufficient and fail closed; the U-table's three-way split is correct; the two flagged source disagreements are the right ones.
2. **F02:** the audience separation, the absence of a third-party/export path, and the authentication-plus-network layering.
3. **F03:** the `rights_grant` model, five enforcement points, `rights_epoch`, the deadlines' *structure* (not their numbers), purge versus withhold, lineage, and backup restore.
4. **F04 and F05:** the atomic-observation design, the five clocks, fact identity per family, ordering and equal-time rules, retraction, date-only precision, Q1/Q2, and the commit-ordered clock argument in `DATA_MODEL.md` 5.4.
5. **F06:** TX-INGEST ordering, locking rules, head-pointer design, role/grant model, fencing, and the crash table, with particular attention to whether any crash point is missing.
6. **F07 and F08:** the transition table, half-open interval rule, listing-evidence rule, and scheme versioning, denominators and anti-double-counting.
7. **F09 and F10:** the corrected conversions and vectors, bounds, rounding rule, and the completeness of the metric registry, comparability and cohort rules.
8. **F11:** the verification-time model, partial-response rule, sweep schedule, and coverage manifests.
9. **F12:** API schemas, ordering and bounds, error catalogue, trusted proxy, SSRF and operator controls.
10. **F13:** the five-gate separation, the decision list SD-01 to SD-16, and whether the T, K, R, L, S, M, F and Z criteria are measurable and sufficient.
11. **Reconciliation:** `TASKS.md` and `SESSION_HANDOFF.md` status text; confirm nothing records an approval that was not given.

**Out of scope for this re-review:** implementation (none exists); the initial Stage 2 review (already done); Stage 1 code.

**Do not treat as decided:** any number labelled "proposed" (deadlines, tolerances, minimum `n`, grace periods, sweep horizons, timeouts), the headline-exchange policy, the Retail/Individual mapping, display rounding mode, or any vendor choice.
