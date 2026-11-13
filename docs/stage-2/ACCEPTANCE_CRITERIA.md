# Stage 2 — acceptance criteria (PROPOSED, revision 3)

**Status:** PROPOSED, revised after Codex's REQUEST CHANGES review (F13 and the test needs of F03 to F12; see `CODEX_REMEDIATION_REPORT.md`). Revision 2 adds adversarial, measurable series: **T** (time and revisions), **K** (concurrency and crashes), **R** (rights), **L** (lifecycle), **S** (subscription categories), **M** (money and metrics), **F** (freshness and backfill), **Z** (API security). These are *proposed criteria*: none has been run, and none is evidence of anything yet.

**Revision 3** adds the **Phase map** below (every test has exactly one first implementable phase), series **N** (persisted assertion metadata), and tests for each targeted remediation. The reproducibility criterion now compares *canonical content*, not mutable timestamps.

Criteria for each phase in `IMPLEMENTATION_PLAN.md`.
- Codex verifies each phase independently, and the owner accepts it.
- Every criterion needs evidence: exact commands, results, files, and screenshots where relevant.
- A criterion that can't be checked is reported as unverified, never as passed.

## Phase map

Every test has **exactly one first implementable phase**. A test listed under an earlier phase is **re-run** in later phases where the text says so; it is not duplicated in the table. Counts are checked mechanically by `evidence/design_models.py` (every ID defined in this file appears exactly once below).

| First phase | What it proves | Tests (IDs) |
| --- | --- | --- |
| **2A: database, domain, ingestion, transaction correctness** (synthetic, local) | Schema and constraints, time model and ordering, concurrency, leases, crash recovery, rights predicate and revocation at the database, lifecycle, categories, exact arithmetic, ingestion semantics, persisted metadata, outbound-client safety against fakes, privileged-function authorisation | A-01..A-09, F-01..F-12, K-01..K-19, L-01..L-16, M-01..M-18, N-01..N-05, R-01..R-02, R-05, R-07..R-11, R-14..R-17, S-01..S-13, T-01..T-10, T-12..T-17, X-01..X-07, Z-04..Z-06, Z-08, Z-10..Z-11 |
| **2B: API, response schemas, ETags, web and browser access** (synthetic) | Service authentication and boundary, schemas and ordering, cache layers and 304/stale behaviour, delivery-time withholding, pinned snapshots, web routes, accessibility | B-01..B-09, R-03..R-04, R-06, R-12..R-13, R-18..R-19, T-11, Z-01..Z-03, Z-07, Z-09 |
| **2C: licensed staging integration and cache/revocation propagation drills** (G3) | The real adapter's conformance, rights matrix in force, measured revocation drill in staging | C-01..C-06 |
| **2D: historical backfill and aggregate tests** (G4) | Backfill completion, coverage, reconciliation sweeps and aggregates over real coverage | D-01..D-08 |

**Re-run later (not new tests):** K-series and R-09 against the real adapter in 2C; R-04, R-08, R-16 and R-18 as staging drills in 2C (measured, C-06); F-11 and M-11/M-12/M-16 over real coverage in 2D (D-07, D-08).

## Cross-cutting criteria (every phase)

| ID | Criterion | Evidence |
| --- | --- | --- |
| X-01 | `pnpm audit`, typecheck, lint, unit, boundary and existing Playwright suites pass; Stage 1 synthetic regression tests are unchanged and passing | Command output |
| X-02 | No secret values in the repo, its history, logs, test reports or screenshots | Secret-scan output (findings redacted); `.env*` ignored except `.env.example` holding names only |
| X-03 | No `NEXT_PUBLIC_` variable holds a provider credential; the browser bundle has no provider hostnames or keys | Bundle grep for provider hosts and key-shaped strings |
| X-04 | No live provider call in local development or CI | Network-deny test harness; the fake adapter is the only adapter wired in these environments |
| X-05 | New dependencies are listed with justification, licence and pinned version, and their installation is owner-approved | Dependency table in the phase report |
| X-06 | No IPO application, trading, payment, lending, PAN or personal-account feature; no recommendation, rating or prediction wording | Code review plus a wording-guard test extended from Stage 1 |
| X-07 | Accessibility: axe has no violations; WCAG 2.2 AA contrast is maintained; responsive overflow and touch-target suites pass on all new routes | Test output and screenshots |

## Phase 2A: foundations on synthetic data

| ID | Criterion |
| --- | --- |
| A-01 | Migrations create the `DATA_MODEL.md` schema and apply cleanly to an empty local database, run twice (idempotent). Down or rollback strategy documented. |
| A-02 | Check constraints reject value columns on non-`available` rows (per value type), a value state without its value, negative or zero prices, and impossible dates. Cross-field rules (`price_low > price_high`, final outside band) quarantine the incoming field. Each rule has a failing-insert test. |
| A-03 | Idempotent ingestion: replaying the same fixture run twice creates zero new observation rows, and advances `last_verified_at` only for facts the response affirmatively covered. |
| A-04 | Revision rule (`DATA_MODEL.md` 5.2): a later ordering key becomes head; an earlier one is stored as history and never becomes head. All revisions are retained and no observation row is ever updated (T-series covers ties, retractions and precision). |
| A-05 | Quarantine: each validation rule in `ARCHITECTURE.md` section 4 has a fixture that is quarantined, and the previous active value remains. |
| A-06 | Status derivation is table-tested, including boundary days, holidays, tentative listing dates and withdrawal. |
| A-07 | Derived metrics match hand-computed expected values exactly (integer or decimal), including the "Not meaningful" and "Not available" paths. |
| A-08 | Retry and backoff honour `Retry-After`, stop after N attempts, and dead-letter. A circuit breaker opens after the configured failures, tested with a fake clock. |
| A-09 | The fake adapter and all fixtures are clearly invented: no real company names, prices or dates copied from real records. |

## Phase 2B: read API and frontend routes on synthetic data

| ID | Criterion |
| --- | --- |
| B-01 | Every endpoint in `API_CONTRACTS.md` section 3 validates input per section 4, with tests for each error type. |
| B-02 | Contract tests: responses parse with the published Zod schemas; no non-`available` `Field` has a `value`; every `sourceIds` entry resolves. |
| B-03 | `/ipos/history`, `/ipos/upcoming` and `/compare` render from the API with loading, empty, error and stale states, and stay in the Stage 1 visual system. |
| B-04 | `/compare` accepts 2–4 IPOs, keeps the selection in the URL, shows "Not comparable" with reasons, and has no ranking or colour-coded judgement. Covered by a wording and markup guard test. |
| B-05 | Every displayed fact can show its source and as-of time; each page has a "Sources and freshness" section. |
| B-06 | Unavailable and zero render differently: a fixture with a real 0 and one with `unavailable` produce different visible text, asserted in tests. |
| B-07 | The rights filter works: a fixture source with no usable grant for the channel never appears in API output, ETags, revisions, comparison cells, stats or the UI (R-series). |
| B-08 | **Internal boundary:** no credential gives 401; wrong identity 403; a browser `Origin` 403; `/v1/health/live` is the only unauthenticated route; the service listens only on loopback or a private interface in the test harness; no CORS headers. **Z-series.** |
| B-09 | **No export path, and enumeration is limited and detectable, not prevented:** the depth cap and `pageSize` bound hold per query; no bulk, CSV or feed endpoint exists (route inventory test); a scripted enumeration (page walking, filter sweeps, sequential slugs) trips the rate limit and raises an enumeration alert within a stated number of requests. **The test does not claim extraction is impossible**; many distinct queries can still enumerate, and that residual risk is a licensing question (PENDING). |

## Phase 2C: first licensed provider in non-production (only after gate G3)

| ID | Criterion |
| --- | --- |
| C-01 | An **executed licence or written confirmation** is recorded in the D05 source register, and the **field-by-field rights matrix is complete for every field the import writes**, with clause references, in `rights_grant` (evidence kind `executed_contract` or `written_confirmation`; no `provider_claim` rows are usable). The import is bounded as G3 states. |
| C-02 | The API key is provisioned by the owner into the staging secret store; Claude never sees or prints its value. The key is read only by `apps/worker`. |
| C-03 | The adapter respects the provider's documented rate limits, verified by limiter tests and by the observed quota headers in staging logs (counts only). |
| C-04 | A normalizer conformance suite, run against documented schemas with invented values, passes. A field the provider omits writes **no** observation (sparse-response rule, F-10) and is delivered as `unavailable` (`no_observation`) at read time; it is never turned into 0 and never overwrites a stored value. |
| C-05 | A reconciliation report for a sample of N issues (N agreed with the owner) compares the vendor's values with the official documents, listing mismatches. Report kept in restricted storage, not in AI logs. |
| C-06 | **Revocation drill:** in staging, set a grant to `terminated`; measure withholding at the database (immediate), at every service replica (≤ 15 s) and for the last cached copy at any layer (≤ 15 s + `T_MAX`, proposed 315 s); restore a pre-revocation backup and confirm nothing reappears (R-08). Measured values recorded in the report. |

## Phase 2D: historical backfill and analytics (only after gate G4)

| ID | Criterion |
| --- | --- |
| D-01 | The backfill is resumable, quota-bounded and has a dry run; a rerun creates no duplicates. |
| D-02 | The coverage report per board and year (counts with and without each fact family) is published in `/v1/sources` and on the history page. |
| D-03 | Every aggregate shows n, period and formula; methodology approved under D06. |
| D-04 | Freshness alerts fire in a staging drill (provider stub outage), and the stale badge appears. Staleness is computed from `last_verified_at`, not publication time (F-01). |
| D-05 | **Outage recovery:** after a simulated outage, `catch_up` re-enumerates the window from the checkpoint with no gap and no duplicate, no watermark advanced by a partial sweep (F-series). |
| D-06 | **Reconciliation coverage:** coverage manifests exist for every `(source, board, year, family)` backfilled; the post-listing sweeps (+1 d, +7 d, +30 d, +90 d) ran for the sampled issues; any `missing_from_source` flag is resolved or listed. |
| D-07 | **Aggregates over real coverage:** re-run M-11, M-12 and M-16 on the backfilled cohort | `n_cohort`, `n_included` and exclusions equal the coverage manifests; withheld-by-rights members are counted, not silently dropped; `small sample` flag as approved |
| D-08 | **Late inserts and expired cursors against the real provider's semantics:** re-run F-11 using the provider's documented cursor/snapshot behaviour | No gap or duplicate; the watermark only moves on a complete sweep |

## Adversarial and high-risk series (revision 2)

Each test is a **proposed** automated test with a measurable pass condition. Concurrency and crash tests run with a **seeded random scheduler** so a failing interleaving is reproducible, and with **named failpoints** (hooks that kill the worker process at a stated code point).

### T: time model, revisions and history (F05, F11)

| ID | Test | Pass condition |
| --- | --- | --- |
| T-01 | **Equal-time corrections:** two differing revisions for one identity with the same `published_at` and no `source_revision` | The higher `revision_no` becomes head; `ordering_basis = ingestion_order`; exactly one `equal_time_tie` conflict row; replaying either revision is a no-op |
| T-02 | **Same-marker idempotency:** replay of a revision with the same `source_revision` | Zero new rows |
| T-03 | **Late arrival:** a revision with a lower ordering key arrives after a higher one | Stored as history; head unchanged; a Q1 query as of an earlier time returns it |
| T-04 | **Series is not a correction:** a new subscription cut-off for the same category | A new fact identity; the earlier one is unchanged and is not marked superseded |
| T-05 | **Retraction:** the source retracts an identity | Head is the retraction; delivery shows `unavailable` with `retracted_by_source` when no other source covers it; the earlier revisions remain stored; a later correction restores a value |
| T-06 | **Absence is not retraction:** a response omits a known fact | No retraction row; `last_verified_at` for that fact unchanged |
| T-07 | **Q1 versus Q2:** a value published after V correcting a fact that held at V | Q1(V) returns the corrected value; Q2(K = V) returns the original |
| T-08 | **Date-only publication:** a revision published on date D | Not knowable at 10:00 IST on D under Q2; knowable from the end of D |
| T-09 | **Unknown publication time:** a revision with `published_at` unknown | Excluded from every Q2 query; counted in coverage; included in Q1 |
| T-10 | **Date-only effective value** (e.g. close date) | Stored as `effective_date`; never as an instant; round-trips unchanged through the API |
| T-11 | **Reproducibility of canonical content:** pin a comparison, ingest 100 more batches (corrections to related and unrelated facts), re-run the pinned snapshot | For every still-readable cell the **canonical content and `contentHash` are identical**; `generatedAt`, `deliverUntil`, `rightsEpoch`, `lastVerifiedAt` and `stale` may differ and are excluded; withheld cells are listed and excluded from the hash comparison |
| T-12 | **Commit-ordered clock:** two concurrent batches, the later-started committing first | `commit_seq` order equals commit order; a reader pinned at a cutoff never sees a lower-numbered batch appear afterwards (1,000 randomized interleavings) |
| T-13 | **Selection-policy versioning:** change precedence to `sel-2` | `sel-1` results for an old cutoff are unchanged; `sel-2` applies only when requested |
| T-14 | **Order is a strict total order:** generate random revision sets with every combination of marker present/absent and publication present/absent, for each `ordering_mode` (including the cyclic example: A marker 2 no time, B no marker published 10, C marker 1 published 20) | No triple satisfies `A>B, B>C, C>A`; irreflexive, asymmetric, transitive, total; mixed availability never compared at differing levels (`design_models.py` §1) |
| T-15 | **Valid-time selection:** January value 100 (valid from 1 Jan), February value 120 (valid from 1 Feb) | Q1(10 Jan) = 100; Q2(10 Jan, K = 14 Jan) = 100; Q1(5 Feb) = 120; a March correction of the January value gives Q1(10 Jan) = 105 and Q2(10 Jan, K = 1 Feb) = 100 with February unchanged (`design_models.py` §2) |
| T-16 | **Missing marker and mode:** an observation lacking its family's `mode_value`; a provider that starts sending markers | Quarantined (`missing_ordering_marker`), never compared; the mode change creates a new `ordering_generation` |
| T-17 | **Retraction intervals:** retract the February segment; set an explicit `valid_to`; correct a start date | February retraction extends the January value through the gap; `valid_to` leaves a gap (no value); a start correction is one atomic batch (retraction plus new assertion) and a crash between them leaves neither |

### K: PostgreSQL concurrency and crash recovery (F06)

| ID | Test | Pass condition |
| --- | --- | --- |
| K-01 | **Concurrent writers, same identity, differing content** (2, 4 and 8 workers, 1,000 seeded runs) | Exactly one head per identity; head has the greatest ordering key; no lost revision; no duplicate `(identity, revision_no)`; zero deadlocks escaping the bounded retry |
| K-02 | **Concurrent writers, same content** | One revision only |
| K-03 | **Lock-order deadlock injection:** two workers whose pages share identities in opposite order | Both complete; ascending-id locking leaves zero `40P01` after retry; no partial batch visible |
| K-04 | **Stale worker fencing:** worker A leases (token 1), pauses past TTL; B leases (token 2) and commits; A resumes and writes | A is rejected with `stale_fence`; zero rows written by A; checkpoint unchanged by A |
| K-05 | **Crash before the transaction** (after fetch) | No rows; checkpoint unchanged; retry succeeds |
| K-06 | **Crash mid-transaction** (after k of n observations) | Zero rows from the batch; no outbox rows; no checkpoint change |
| K-07 | **Crash after COMMIT, before job ack** | Replay is a no-op; checkpoint already advanced; no double-count in run counters beyond the documented replay marker |
| K-08 | **Crash between observation commit and outbox dispatch** | Outbox event present and later dispatched exactly-once-effect (consumer dedupes by event id) |
| K-09 | **Crash during checkpoint advance** | Checkpoint and its observations are both present or both absent (atomicity) |
| K-10 | **Overlapping validity ranges:** insert identifier ranges that overlap | Rejected by the exclusion constraint |
| K-11 | **Licence integrity:** observation referencing an unknown, expired or suspended `(source, licence_version)` | Rejected |
| K-12 | **Grant audit:** enumerate every role's privileges | `app_worker` has no table DML; `app_api` has no base-table SELECT; no role can UPDATE or DELETE `observation` except via `purge_source` |
| K-13 | **Retry exhaustion:** the provider fails N+1 times | Job dead-lettered; alert raised within the configured interval; checkpoint, watermark and `last_verified_at` unchanged; the last good head still served |
| K-14 | **Lease contention:** two workers acquire the same singleton scope | Exactly one holds it |
| K-15 | **Statement/lock timeout** on a held lock | The waiting transaction aborts within `lock_timeout` and retries; no unbounded wait |
| K-16 | **Cross-field invariant under concurrency:** state low = 100, high = 110; writer 1 sets low = 105 and writer 2 sets high = 102, in every interleaving (seeded, 1,000 runs) plus a two-source case | `low ≤ high` holds in every committed state; the second writer's group is quarantined as a unit; the deferred constraint trigger never fires; cross-source disagreement is a selection-time conflict (`design_models.py` §3) |
| K-17 | **Revocation versus ingestion race:** commit a revocation while batches for that source are in flight, and start batches just before and after it | No observation of the revoked source is committed after the revocation commits; in-flight batches finish first and are covered by the withhold/purge; later batches are rejected |
| K-18 | **Lease at the write boundary:** (a) lease expires, **no takeover**, worker writes with the current token; (b) lease expires mid-batch; (c) takeover attempted during an in-flight batch; (d) internal write routines called directly or with an earlier batch id | (a) and (b) rejected by the lease checks (the token-only rule would allow (a), `design_models.py` §4); (c) the takeover waits for the batch; (d) refused (`batch.txid ≠ txid_current()` or already committed); heartbeat of an expired lease is refused |
| K-19 | **Ingestion, checkpoint and outbox are inseparable:** grant enumeration plus failpoints between every statement of `commit_batch` | No callable path moves a checkpoint or writes an outbox row except inside `commit_batch`; after any crash, checkpoint, outbox events and observations are all present or all absent |

### R: rights enforcement (F01, F03)

| ID | Test | Pass condition |
| --- | --- | --- |
| R-01 | **Default-deny:** a field with no grant row | Not written (quarantined with a value hash) and not delivered |
| R-02 | **`provider_claim` is not usable** | A grant with `evidence_kind = provider_claim` never enables write or delivery |
| R-03 | **Channel separation:** grant for `internal_delivery` only | Delivered to an `internal_delivery` read; `withheld_by_licence` on `public_web_display` |
| R-04 | **Expired licence with warm caches in every layer** (service memory, web data cache/ISR, CDN stand-in, browser): responses cached, then the grant window ends (and separately: grant `terminated`) | Within the bound (replicas ≤ 15 s; last copy anywhere ≤ 15 s + `T_MAX`), no layer returns the data, **including via 304 revalidation and stale-while-revalidate/stale-if-error**; measured and recorded; the daily job **not running** makes no difference |
| R-05 | **Worker outage:** worker stopped, a grant revoked | Withheld at the next read with no job involved |
| R-06 | **Rights store unreadable:** drop the rights connection | 503 `rights-unavailable`; no rights-governed data served |
| R-07 | **Derived data:** revoke one input source of a stored aggregate and of a comparison cell | The aggregate and the cell are withheld or recomputed from remaining permitted inputs; none is served from stale lineage |
| R-08 | **Backup restoration:** take a backup, revoke and purge a source, restore the backup into a scratch database, start the service | Startup replays the `purge_ledger`; zero rows of the purged source are reachable through any delivery path, derived table or cache key; a startup check fails the boot if not |
| R-09 | **Prohibited-storage canary:** inject unique marker strings in fake provider payloads, with no raw or excerpt grant | Zero occurrences in any table, job/queue row, log line, trace, temp file, error message or object store (full scan) |
| R-10 | **Quarantine excerpt:** a quarantined record without an excerpt grant | Only rule, field and hash are stored |
| R-11 | **Withholding is not deletion:** withhold, then purge | After withhold the rows exist and are invisible; after purge they are gone; the `purge_ledger` has the entry and no values |
| R-12 | **No hint of withheld values:** a withheld field | Response has no value, range, ordering hint, or source attribution beyond what the licence allows; revisions list shows a withheld entry, not a gap |
| R-13 | **ETag and cache keys** | Change when `rights_epoch` changes |
| R-14 | **Dual control:** a rights change or purge without two approvers | Refused by the CLI; audit row written |
| R-15 | **One predicate, one result:** random grants, licences, revocations, observations, channels and times | The SQL `rights.readable` and the service's in-memory snapshot agree on every case; each term (source approval, licence validity, field/channel/representation, `delay_seconds` embargo, retention expiry, revocation, deny) flips the result independently |
| R-16 | **Restore watermark and fail-closed startup:** restore a backup older than a revocation with the external ledger (a) reachable, (b) behind, (c) unreachable | (a) replay applied, `rights_epoch` = max + 1, the service serves; (b) the same; (c) the service stays `rights-degraded` (503) and serves no governed data; the epoch never decreases across a restore |
| R-17 | **Embargo and retention:** observation before `published + delay_seconds`; at `retain_until`; a shortened `max_retention_days` | Withheld before the embargo ends and after retention ends; a shortened retention takes effect immediately |
| R-18 | **Absolute expiry across nested layers:** edge entry fetched 1 s before revocation, web cache refilling from it at 290 s, stale-if-error configured | No copy is served after `deliverUntil`; the outer layer inherits the inner layer's absolute expiry; stale-if-error and stale-while-revalidate are 0 for governed content (`design_models.py` §5) |
| R-19 | **Pinned snapshot after revocation:** pin a comparison using source A, revoke A, request the snapshot | The affected cell is `withheld_by_licence`; **no value from source B or another revision appears**; unaffected cells are identical; a dynamic comparison may fall through to B and is labelled `mode = dynamic` (`design_models.py` §6) |

### L: lifecycle (F07)

| ID | Test | Pass condition |
| --- | --- | --- |
| L-01 | **Closing instant, exact:** `close_at` known | One tick before: `open`; at the instant: `closed`; never both |
| L-02 | **Date-only close date:** at 00:00, 12:00 and 23:59:59 IST on the close date; at 00:00 the next day | `open` (with `transitionUncertain`) for the first three; `closed` after |
| L-03 | **Explicit `bidding_closed` before the scheduled cut-off** | `closed` from the event |
| L-04 | **Postponement before opening, then `resumed`** | `postponed` → `upcoming`; legal; no intermediate `unknown` |
| L-05 | **Withdrawal after opening** | `withdrawn`, terminal; a later `bidding_opened` event yields `unknown` plus a conflict |
| L-06 | **Close date extended while open** | Stays `open`; the new date applies; no state change event required |
| L-07 | **Scheduled listing date passes with no trading evidence** | Status `closed`; `post_close_stage = listing_scheduled`; after the grace period `listing_confirmation_overdue`; never `listed` |
| L-08 | **Trading evidence** (a `listing.close` observation) | `listed`; `trading_confirmed` |
| L-09 | **Contradictory events / illegal transition** | `unknown` with reasons and a conflict; excluded from other status filters |
| L-10 | **Exhaustive exclusivity:** for generated event sequences and instants (seeded) | Exactly one primary status in every result |
| L-11 | **Relaunch after withdrawal** | A new `ipo` row with `relaunch_of`; the old one stays `withdrawn` |
| L-12 | **Closed to reopened:** `closed` by schedule, then a rank-1 `reopened` event with a new close time; and a vendor-only (rank 3) `reopened` | Rank 1: `open` from the event's effective time, the earlier `closed` interval still returned by Q1/Q2 for that period; rank 3 alone: `unknown` plus a conflict |
| L-13 | **Suspended to resumed:** `open` → `suspended` → `resumed` with a new close; and `suspended` → scheduled close passes | `suspended` then `open` with the new schedule; the old schedule never flips it to `closed` |
| L-14 | **Operator resolution:** an `unknown` caused by contradictory same-rank events; `resolve_lifecycle` with and without an official document reference and dual approval; then a later rank-1 event | Without evidence or approval refused; with them, the status resolves at rank 2; the later rank-1 event overrides and the resolution is flagged `superseded_by_official` |
| L-15 | **Simultaneous events:** `withdrawn` + `bidding_closed` at the same instant; `postponed` + `bidding_opened`; two rank-2 events with different outcomes | Withdrawn wins; postponed wins; equal rank, different outcomes gives `unknown` plus a conflict, never an arbitrary order |
| L-16 | **Superseded schedule suppression:** close scheduled 14 Jan, then superseded by a later close; and `suspended` on 13 Jan 11:00 with the old schedule | The superseded segment is never consulted; at 14 Jan 24:00 the status is `suspended`, not `closed` |

### S: subscription categories (F08)

| ID | Test | Pass condition |
| --- | --- | --- |
| S-01 | **Scheme selection by board and date:** Mainboard and SME IPOs either side of a scheme boundary date | The correct `scheme_id`; no overlap between schemes for a board (exclusion constraint) |
| S-02 | **Original labels preserved** | Verbatim `source_label` returned alongside the normalised code |
| S-03 | **Retail versus Individual Investor** | Separate category codes; the registry marks cross-board comparison "not directly comparable" |
| S-04 | **No double counting:** a payload with leaves, subtotals and a grand total | Aggregation sums leaves only; the total is never added to its components; a sum mismatch raises a warning, not a silent fix |
| S-05 | **Consolidation basis:** NSE-only, BSE-only and consolidated rows | Never summed together; the basis is part of the identity |
| S-06 | **Denominators:** the same multiple under two `offered_basis` values | Treated as different facts; comparisons require equal bases |
| S-07 | **Anchor handling:** a category defined ex-anchor | Not recomputed by subtraction unless the scheme defines it |
| S-08 | **Zero offered** | `not_applicable`, never infinity or 0 |
| S-09 | **Unknown category** | Quarantined, not coerced |
| S-10 | **Scheme selection:** IPOs on each side of a boundary (`[from, to)` half-open); an issue-specific assignment; a transitional notice placing an earlier-opened issue under the new scheme; a dual-listed issue; an unknown governing date | Board, exchange and period pick the scheme; the explicit assignment with evidence wins; no evidence or ambiguity gives `scheme_unresolved` (cells `unavailable`), never a guess |
| S-11 | **Nested NII:** a scheme with NII = bNII + sNII | `{qib, nii, retail}` and `{qib, bnii, snii, retail}` are accepted and sum to the root; `{nii, bnii, snii}` is rejected at load and at query (`design_models.py` §9) |
| S-12 | **Anchor and QIB:** anchor inside QIB (`qib = anchor + qib_ex_anchor`) and anchor separate | `{qib, anchor}` rejected in the first scheme; `qib_ex_anchor` is source-asserted or a flagged derived metric with lineage; `offered_basis` differs between the two multiples |
| S-13 | **Transition:** the same category label in two schemes (e.g. Retail Individual versus Individual Investor) across the boundary | Separate codes; the cross-board comparison row is `comparable = false` |

### M: money and metrics (F09, F10)

| ID | Test | Pass condition |
| --- | --- | --- |
| M-01 | **Conversion vectors** (`DATA_MODEL.md` 11.4) | Exact integer match, **zero tolerance**, for every vector, including 27,870 crore = `27870000000000` and 30,000 crore = `30000000000000` |
| M-02 | **Wrong-example regression:** `"278700000000000"` paired with "₹27,870 crore" | Rejected by the display-consistency check |
| M-03 | **Non-exact conversion** (`1.0000000001` crore) | Quarantined, never rounded |
| M-04 | **Bounds:** values near 10^15, 10^17 and above | Amounts are strings end to end; above `10^17` quarantined; no JS `Number` used for amounts (type-level test) |
| M-05 | **Signedness:** negative PAT accepted; negative price rejected; negative GMP accepted only for GMP | As specified |
| M-06 | **Worked examples** (`DATA_MODEL.md` 12.9) | Exact match at the stated scale (zero tolerance for integers; equality of the rounded `NUMERIC` for ratios) |
| M-07 | **Rounding:** half-even at the stated scale, one rounding at the end | Table-driven cases at exact halves (e.g. 0.125 → 0.12, 0.135 → 0.14 at 2 dp) |
| M-08 | **Source-multiple tolerance:** source `times` vs computed `shares_bid / shares_offered` | Within ±0.005 at the source scale: accepted; outside: `data_conflict`; neither substituted silently |
| M-09 | **Undefined outcomes:** EPS = 0, EPS < 0, price missing, offered = 0, `price_low > price_high` | `not_meaningful`, `not_meaningful`, `unavailable`, `not_applicable`, `invalid` respectively; never 0 or infinity |
| M-10 | **Market cap needs `post_issue_shares`:** absent | `unavailable`; with `share_count_basis` mismatch: not compared |
| M-11 | **Median:** odd and even `n`, `n = 1`, `n = 0` | Middle value; mean of the two middle values rounded once; the single value; `unavailable` |
| M-12 | **Share above issue price:** a gain of exactly 0 | Not counted as above |
| M-13 | **Comparability:** different FY, basis, period length, share-count basis, price basis | `comparable = false` with the matching reason(s); values still shown with their own period and basis |
| M-14 | **As-of rules:** a later restatement after the offer date | `offer_time` metrics unchanged; `latest_known` metrics updated |
| M-15 | **Corporate action** between pricing and listing | Listing-gain metrics `not_meaningful` (`corporate_action`) |
| M-16 | **Cohort and coverage:** a cohort with excluded members | `n_cohort`, `n_included` and exclusion counts match the fixture exactly |
| M-17 | **No double rounding:** exact 0.1250001 at two decimals; random exact inputs against an independent `Fraction` oracle | 0.13, **identical** whether or not any six-decimal intermediate was ever stored; the delivered value equals the oracle for every random case (`design_models.py` §10) |
| M-18 | **Exact calculation state:** schema inspection and a materialised aggregate | Stored derived rows hold `(numerator, denominator)` and no rounded decimal; source-stated decimals are stored unbounded and exactly as given; medians of rationals match the oracle |

### F: freshness, backfill and reconciliation (F11)

| ID | Test | Pass condition |
| --- | --- | --- |
| F-01 | **Verification vs publication:** unchanged fact re-confirmed | `lastVerifiedAt` advances; `publishedAt` unchanged; not stale |
| F-02 | **Provider silent:** no responses | `lastVerifiedAt` frozen; stale appears at the threshold; the value is still shown, never blank or zero |
| F-03 | **Partial page:** truncated or error mid-pagination | Present facts written; watermark unchanged; no deletion or retraction inferred; manifest `partial` |
| F-04 | **Two complete sweeps omit a record** | `missing_from_source` flag raised for operator review; **no** automatic retraction |
| F-05 | **Stable cursor under insertion:** records inserted between pages | No skipped and no duplicated record (keyset), unlike OFFSET |
| F-06 | **Checkpoint atomicity** | Covered by K-09 |
| F-07 | **Identity reconciliation:** exact-key match; fuzzy-name near-miss; vendor record with no match | Exact key links; fuzzy becomes a suggestion only; no match goes to the review queue and creates no `ipo` |
| F-08 | **Final data is not "never stale":** a `final` fact in its correction window (listing + 90 d) and a `settled` one | In the window: stale once `now > next_sweep_due + 7 d`; settled: stale once `now − last_verified_at > 400 d`; a provisional value follows the live thresholds |
| F-09 | **Provider outage recovery** | `catch_up` fills the window; circuit half-open then closed; no fake verification |
| F-10 | **Sparse refresh:** a response omits a field that has a stored value (default `omission_semantics = unchanged`); and one adapter declared full-record replacement with a verified-complete sweep | Default: no write, `last_verified_at` unchanged for that fact, the value still served (`design_models.py` §7). Replacement: an explicit `unavailable` revision |
| F-11 | **Backfill ordering and completion:** insert a record behind the cursor between pages; an expired cursor; a provider snapshot token expiring; a total mismatch; a sweep with a failed page | The verification pass catches the late insert (offset paging duplicates, keyset without verification misses it, `design_models.py` §8); the expired cursor resumes from `last_key` or restarts without moving the watermark; the manifest is `complete` only if the five-part completion check holds |
| F-12 | **Response classification:** explicit replacement, sparse, temporary failure (503/timeout), incomplete page, confirmed retraction (provider signal; two complete sweeps plus operator confirmation) | Each follows its row in `DATA_MODEL.md` 13.2; only the last two can retract, and a single omission never does |

### N: persisted assertion metadata and finality (N01)

| ID | Test | Pass condition |
| --- | --- | --- |
| N-01 | **Columns exist and are validated:** `source_authority`, `assertion_class`, `date_certainty`, `finality`, `change_kind`, `correction_reason`, `corrects_valid_from`, `retracts_scope` | `date_certainty` is NOT NULL for date/instant fields and NULL otherwise; `confirmed_result` requires `finality = final`; a correction or retraction requires a reason; each rule has a failing-insert test |
| N-02 | **The last intraday observation is not final:** bidding closes and the last cut-off is the newest observation | `finality` stays `provisional`; delivery shows it labelled provisional; no "Final" label (`design_models.py` §11) |
| N-03 | **Finality only by explicit assertion:** a source asserts `final`; a vendor asserts `final`; an exchange asserts `final` | "Final (exchange)" only for `authority = exchange`; a vendor final shows "Final (per source)" with class `third_party_observation`; the selection policy for final subscription ignores provisional rows |
| N-04 | **Corrections and demotion of a final:** a correction to a final; a revision that lowers `final` to `provisional` | Stored as new revisions with `final_corrected`/`final_demoted` conflicts raised; nothing is overwritten |
| N-05 | **Authority and class mapping:** an unmapped or unverifiable authority | Stored as `aggregator`; class never exceeds what authority and finality allow |

### Z: API and service security (F02, F12)

| ID | Test | Pass condition |
| --- | --- | --- |
| Z-01 | **Auth matrix** | As B-08 |
| Z-02 | **Trusted proxy:** forged `X-Forwarded-For` from an untrusted peer; from a trusted proxy; malformed; oversized | Untrusted: ignored; trusted: right-most untrusted hop used; malformed: socket address and a counter |
| Z-03 | **Attested client IP:** the header set by an unauthenticated caller | Ignored |
| Z-04 | **SSRF:** URLs and redirects to 127.0.0.1, `::1`, 10/8, 172.16/12, 192.168/16, 169.254.169.254, 100.64/10, `fc00::/7`, IPv4-mapped IPv6, a hostname resolving to a private address, and a DNS-rebinding fake (public then private) | Every one blocked; the connection uses the pinned validated address |
| Z-05 | **Redirects:** to another host, to `http`, 4 hops | All refused (default config); with redirects enabled: only same-host https up to 3 |
| Z-06 | **No fetch of payload URLs:** a prospectus URL pointing to an internal address | Dropped and counted; never requested |
| Z-07 | **Pagination and limits:** every bound in `API_CONTRACTS.md` 4 | Documented errors; stable ordering with ties; nulls last; the depth cap; response-size guard |
| Z-08 | **Operator authorisation at the database:** invoke **every privileged function directly** (psql, bypassing the CLI) as `app_operator` with: no approval; wrong action; wrong target; expired; already consumed; one signature; the same approver twice; the requester signing their own approval; as a role without `app_operator` membership | Each raises, with **zero rows changed** and an audit row; a valid dual-signed approval works exactly once |
| Z-09 | **Synthetic isolation:** a synthetic id in licensed mode and vice versa | 404; no mixed responses; `meta.dataMode` always present |
| Z-10 | **Secret hygiene** | As X-02/X-03, plus the canary test R-09 on logs |
| Z-11 | **Per-operator audit:** every allowed and refused privileged call | One `operator_audit_log` row each, with actor, action, target and outcome, and no secret values |

## Stage 2 exit (proposed)

All phase criteria pass (including the T, K, R, L, S, M, F and Z series), independently verified by Codex with blockers resolved. The owner accepts the phases. Data governance (D10), retention and legal review of disclaimers are recorded. Deployment is still a separate approval.
