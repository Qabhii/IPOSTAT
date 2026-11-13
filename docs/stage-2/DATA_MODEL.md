# Stage 2 — data model (PROPOSED, revision 2)

**Status:** PROPOSED design, revised after Codex's REQUEST CHANGES review of `b2d1777` (see `CODEX_REMEDIATION_REPORT.md`). This is not a migration: no schema exists and no database is authorized (D04). PostgreSQL is the approved canonical store in principle (D14), but no runtime exists. Nothing here is approved until the owner records it (decisions SD-07, SD-11, SD-13, SD-14, SD-16 are **PENDING**).

**What changed from revision 1:**
- One row-level value state became **per-field atomic observations** (section 4, F04).
- The single "source time" became a **five-clock time model** with reproducible historical queries (sections 3 and 5, F05, F11).
- Hash uniqueness became **fact identities with head pointers**, defined transaction boundaries, leases and fencing (section 6, F06).
- Boolean display/storage flags became a **field × channel × representation rights model, enforced at selection and delivery** (section 7, F03).
- The lifecycle rules were rewritten to be **mutually exclusive** (section 9, F07).
- Subscription categories became **versioned by board and date** (section 10, F08).
- A wrong money example was corrected, and unit rules were defined (section 11, F09).
- Derived metrics became a **complete metric registry** (section 12, F10).

## 1. Principles

1. **Append-only observations.** An observation row is never updated or deleted by application code. A correction is a new revision. The only mutable state is bookkeeping: the head pointer and verification time on `fact_identity`, checkpoints, leases, and the rights tables. Each of these is changed only by named, scoped database functions (section 6.4).
2. **Five clocks, never conflated** (section 3): effective time, publication time, ingestion (commit) time, verification time, correction time.
3. **Atomic facts.** One observation holds one field's value and carries its own state and provenance (section 4). Partial disclosure is normal, not an error.
4. **Rights are data and fail closed.** No grant row means no right. Rights are checked when values are selected and again when they are delivered (section 7).
5. **Exact units.** Money is integer paise (`BIGINT`), counts are `BIGINT`, ratios and percentages are `NUMERIC` with a stated scale. No binary floats anywhere (section 11).
6. **The current view is derived and rebuildable.** "What we show" is computed from observations by a **versioned selection policy** (section 8). A published historical result must be reproducible from the same inputs (sections 5.4, 12.6).
7. **Existing contracts are untouched.** `packages/contracts` (synthetic, Stage 1) is unchanged. Stage 2 contracts are new and versioned (`API_CONTRACTS.md`).

## 2. Entities

```mermaid
erDiagram
    SOURCE ||--o{ SOURCE_LICENCE : "terms versions"
    SOURCE_LICENCE ||--o{ RIGHTS_GRANT : "field x channel x representation"
    SOURCE ||--o{ INGESTION_RUN : runs
    INGESTION_RUN ||--o{ INGESTION_BATCH : "one DB transaction each"
    INGESTION_BATCH ||--o{ OBSERVATION : commits
    FIELD_DEFINITION ||--o{ FACT_IDENTITY : "typed by"
    FACT_IDENTITY ||--|{ OBSERVATION : "revisions (append-only)"
    ISSUER ||--o{ IPO : issues
    IPO ||--o{ IPO_IDENTIFIER : "symbols, ISIN, vendor ids"
    IPO ||--o{ FACT_IDENTITY : "subject"
    ISSUER ||--o{ FACT_IDENTITY : "financial subject"
    CATEGORY_SCHEME ||--o{ CATEGORY_DEFINITION : defines
    INGESTION_RUN ||--o{ QUARANTINE_RECORD : "rejected input"
    SOURCE ||--o{ INGESTION_CHECKPOINT : "cursor and watermark"
    OBSERVATION ||--o{ DATA_CONFLICT : disagreements
```

### 2.1 Reference and catalogue tables

| Table | Key columns | Notes |
| --- | --- | --- |
| `source` | `id`, `code`, `name`, `kind`, `status` (`proposed`, `approved`, `suspended`, `retired`), `approval_ref`, `upstream_authority` (text: who the provider says licenses it) | One row per D05-registered source. Adapters refuse to run unless `approved`. |
| `source_licence` | `source_id`, `version`, `effective_from`, `effective_to`, `status` (`proposed`, `approved`, `suspended`, `terminated`), `terms_ref`, `on_termination` (`withhold_only`, `purge_raw`, `purge_all`, `retain_until:<date>`; **PENDING per contract**), `attribution_text`, `approved_by_ref`. **PK `(source_id, version)`.** | Contract-level facts. Per-field rights live in `rights_grant` (section 7); the former `permits_*` booleans are removed. |
| `rights_grant` | See section 7 | The field-level matrix. |
| `field_definition` | `field_id`, `family`, `value_type`, `unit`, `scale`, `identity_kind` (`state` or `series`), `rounding`, `description` | The registry of atomic fields (section 4.2). Seeded by migration, versioned. |
| `issuer` | `id`, `legal_name`, `former_names[]`, `cin`, `sector_code`, `sector_scheme` | Sector scheme to be chosen. |
| `ipo` | `id` (UUID), `slug`, `issuer_id`, `board` (`mainboard`, `sme`), `issue_method`, `relaunch_of` (nullable), `data_mode` (`synthetic`, `licensed`), `created_at` | Status is **not** stored; it is derived (section 9). `data_mode` can never be mixed within one deployment. |
| `ipo_identifier` | `ipo_id`, `scheme`, `value`, `valid_during daterange`, `source_id` | **Exclusion constraint:** `EXCLUDE USING gist (scheme WITH =, value WITH =, valid_during WITH &&)` (needs the `btree_gist` extension; flagged for runtime approval). A symbol is never assigned to two IPOs at overlapping dates. |
| `offer_document` | `ipo_id`, `kind`, `url`, `published_on`, `source_id`, `content_hash` | `url` must be `https` and on an allowlisted official domain (`SECURITY_AND_LICENSING.md` section 3.1, rule 6). We link and never rehost. |
| `category_scheme`, `category_definition` | Section 10 | Board- and date-versioned subscription categories. |
| `selection_policy` | `version`, `effective_from`, `definition_ref`, `status` | Immutable once `published` (section 8). |
| `rights_epoch` | single row: `epoch BIGINT` | Incremented in the same transaction as any rights change (section 7.4). |
| `ingest_clock` | single row: `seq BIGINT` | Commit-ordered sequence (section 5.4). |

### 2.2 Operations tables

| Table | Purpose |
| --- | --- |
| `ingestion_run` | One per job execution: `source_id`, `job_kind`, bounded `params` (no secrets, no provider payload), `started_at`, `finished_at`, `status`, counts, `error_class`, `fencing_token` |
| `ingestion_batch` | One per database transaction in a run (section 6.2): `run_id`, `commit_seq` (set last, section 5.4), `committed_at` |
| `raw_payload` | **Only if a `raw_payload`-representation grant exists** (section 7). Otherwise only hash and size are kept in memory and in `ingestion_run` counts. |
| `quarantine_record` | `run_id`, `source_record_ref`, `rule_failed`, `field_id`, `value_hash`; `excerpt` exists **only** if a `quarantine_excerpt` grant exists, else NULL |
| `data_conflict` | Disagreements and equal-time ties: `fact_key`, `obs_a`, `obs_b`, `kind`, `detected_at`, `resolution` |
| `provider_health` | Per-source circuit and quota state. **Separate from data state** (section 13). |
| `ingestion_checkpoint` | Cursor and watermark per `(source_id, job_kind, scope_key)` (section 13.3) |
| `coverage_manifest` | Expected vs received counts per `(source, board, year, family)` with a completeness enum (section 13.4) |
| `job`, `outbox` | Lease-based queue and transactional outbox (D16); engine choice pending (`ARCHITECTURE.md` section 7) |
| `purge_ledger` | Append-only record of every purge and revocation action: what class, which source and licence, when, by whom. **No values.** Replayed after any backup restore (section 7.6). |
| `operator_audit_log` | Every operator command: actor, command, approval reference, outcome |

## 3. Time model

Every fact distinguishes these clocks. A value in one column must never be used as a stand-in for another.

| Clock | Column | Meaning | Source |
| --- | --- | --- | --- |
| **Effective time** (valid time) | `effective_at` *or* `effective_date`, `effective_precision` (`instant` or `date`) | When the fact was true in the world: the IPO's open date; the cut-off of a subscription figure; the instant of a GMP quote | Provider, normalised |
| **Publication time** | `published_at`, `published_precision` (`instant`, `date`, `unknown`) | When the source made this assertion public | Provider. NULL if unknown. **Never defaulted to ingestion time.** |
| **Ingestion time** | `ingested_at` (statement time) and `batch.commit_seq` (commit order) | When IPO STAT first received and durably committed the assertion | Our database |
| **Verification time** | `fact_identity.last_verified_at` | Last time the provider *affirmatively covered* this fact and still asserted it (section 13.1) | Our database, set only by an affirmative covering response |
| **Correction time** | `observation.change_kind`, `revises_revision_no`, `revision_no` | That a later assertion corrects or retracts an earlier one for the same identity | Derived from ordering (section 5.2) |

**Date-only precision.** A date-only value is stored in `effective_date` (an Asia/Kolkata calendar date) and is **never converted to 00:00**. Rules:
- For interval logic a date-precision effective value covers `[00:00, 24:00)` IST of that date.
- For *knowability* a date-only `published_at` counts as knowable only from the **end** of that date (24:00 IST). This is conservative, so a historical "publicly knowable at T" query cannot leak a same-day publication.
- Constraint: exactly one of `effective_at`, `effective_date` is non-NULL, matching `effective_precision`.

## 4. Atomic observations and value states (F04)

### 4.1 Why not one row per record

A wide row with one state cannot represent a price band whose low and high are known while the final issue price is not, or revenue that is disclosed while diluted EPS is not. Each **field** is therefore its own observation with its own state, provenance and timing.

### 4.2 Field registry

`field_definition` types every atomic field. Examples (full list is part of the 2A migration task):

| `field_id` | `value_type` | Identity kind | Dimensions |
| --- | --- | --- | --- |
| `price_band.low`, `price_band.high` | `money_paise` (per share) | state | — |
| `issue_price.final` | `money_paise` (per share) | state | — |
| `lot.shares`, `lot.min_lots`, `lot.max_retail_lots` | `count` | state | — |
| `structure.fresh_amount`, `.ofs_amount`, `.total_amount` | `money_paise` (amount) | state | `amount_basis` (`upper_band`, `final_price`) |
| `structure.post_issue_shares`, `.pre_issue_shares` | `count` | state | `share_count_basis` (`outstanding`, `fully_diluted`) |
| `event.open`, `.close`, `.allotment`, `.refund`, `.demat_credit`, `.listing` | `date` | state | — |
| `event.open_at`, `.close_at` | `instant` | state | — (optional; section 9) |
| `subscription.shares_offered`, `.shares_bid`, `.times` | `count` / `ratio` | series | category, `category_scheme`, `bid_day`, `cutoff`, `consolidation_basis`, `offered_basis` (section 10) |
| `gmp.value` | `money_paise` (signed) | series | — (only if a GMP source is approved) |
| `listing.open`, `.high`, `.low`, `.close`, `.issue_price` | `money_paise` (per share) | state | `exchange` |
| `listing.volume` | `count` | state | `exchange` |
| `financial.revenue`, `.pat`, `.eps_diluted`, `.net_worth`, `.borrowings` | `money_paise` | state | `period_end`, `period_kind`, `months`, `accounting_basis`, `restated` |
| `lifecycle.event` | `enum` | series | event kind (section 9) |

Dimensions are normalised into `dimension_key` (sorted `k=v` pairs, canonical text) and stored as `jsonb` for readability.

### 4.3 Value states

| State | Meaning | Stored? | Value columns |
| --- | --- | --- | --- |
| `available` | A real value, **including a real zero** | stored | exactly the column for the field's type is non-NULL |
| `not_disclosed` | The source says it is not yet published (e.g. final price before pricing) | stored | all NULL |
| `not_applicable` | Does not apply (no employee quota) | stored | all NULL |
| `unavailable` | We tried and could not obtain it (gap, error, field absent from the provider's response) | stored, with `reason` | all NULL |
| `withheld_by_licence` | We hold it but may not show it on this channel | **never stored; computed at delivery** (section 7) | not delivered |

Rationale for `withheld_by_licence` being computed: a stored row state would have to be updated when rights change, which breaks append-only and cannot be atomic with every cache. Computing it at selection makes it automatic and instant.

Codex's four states map to these directly. `not_disclosed` is kept as a distinct refinement of `unavailable`: "the issuer has not published it yet" is a different statement from "our provider did not give it to us".

**Constraints:**
- `value_state = 'available'` iff exactly the field-typed value column is non-NULL (check constraint; failing-insert test per type).
- A provider omission or `null` never becomes `0`. A numeric `0` from the provider is stored as `available` only when the field's registry entry allows zero (e.g. `employee_discount` may be 0; `price_band.low` may not: validation quarantines it).

### 4.4 Partial records and cross-field consistency

- An ingested provider record becomes a set of observations that share one `source_record_ref` and one `batch`. A missing field produces `unavailable` for that field only. It never blanks or fails its siblings.
- Cross-field rules (`price_band.low ≤ price_band.high`; `final ∈ [low, high]` unless an official revision exists) are checked **over the selected values at ingest and at selection**. A violation quarantines the incoming observation (ingest) or raises a `data_conflict` and withholds the derived field (selection). It never "fixes" one side.
- Selection per field is independent (section 8), except that a **pair** such as band low and high is selected from the **same source** unless that source lacks one of them, to avoid mixing a revised low with a stale high.

## 5. Fact identity, revisions and historical queries (F05)

### 5.1 Fact identity

`fact_identity` is the logical thing an assertion is about, **per source**:

```text
UNIQUE (subject_type, subject_id, field_id, dimension_key, series_key, source_id)
series_key = '' for state facts; for series facts it is the canonical effective cut-off
             (e.g. the instant or date of a subscription figure)
```

Identity by data family:

| Family | `identity_kind` | Identity (beyond subject and source) | Same identity means |
| --- | --- | --- | --- |
| Offer terms: price band, lot, structure, dates | state | field + dimension | The source's *current assertion* of that term. A later value is an **update** (the term changed) unless the source labels it a correction. Validity over time is `effective_from` to the next update. |
| Subscription | series | field + category + day + cut-off | One figure at one cut-off. A different cut-off is a **different fact**, not a correction. |
| GMP | series | quote instant | A different quote time is a different fact. |
| Listing results | state | exchange + field | The listing-day datum. |
| Financials | state | period + basis + restated flag + field | One reported figure for a period and basis. A restatement is a **correction** only if the source says so, else a new `restated=true` identity. |
| Lifecycle events | series | event kind + effective instant/date | One event. Retractions and reversals are further events (section 9). |

A newer observation of a series fact is **not** a correction of an older one.

### 5.2 Revision, correction and ordering

`observation` columns beyond the clocks:

```text
fact_identity_id, revision_no (1..n, assigned under the identity row lock)
change_kind          initial | update | correction | retraction
revises_revision_no  nullable: which revision a correction supersedes
source_revision      the provider's own version/sequence marker, if any
ordering_basis       source_revision | published_at | ingestion_order  (recorded, not inferred later)
value_state, value_* (typed columns), reason
content_hash, idempotency_key, quality_flags[]
batch_id, ingested_at
```

**Ordering key** for deciding which revision of an identity is the head: compare in this order, using the first level that both revisions have:
1. `source_revision` (same source, so comparable);
2. `published_at` (after applying precision: a date-only value orders by date, ties fall through);
3. `revision_no` (ingestion order under the identity lock).

**Equal-time rule.** If two differing revisions tie at level 1 or 2, the one with the higher `revision_no` becomes head, `ordering_basis = ingestion_order` is recorded, and a `data_conflict` of `kind = 'equal_time_tie'` is raised for operator review. It is never silently resolved. Same content with the same markers is an idempotent no-op.

**Late arrival.** A revision whose ordering key is lower than the current head is stored as a historical revision and does not become head.

**Retraction.** A `retraction` observation applies to the **fact identity** (the source says its assertion is withdrawn), has no value, and becomes head. Selection then treats that source as contributing nothing for the fact. If no other source covers it, delivery reports `unavailable` with reason `retracted_by_source`. To restore an earlier value a source must publish a new `correction`. Nothing is deleted. (Absence from a response is **not** a retraction: section 13.2.)

**Superseding is not an update.** `fact_identity.head_revision_no` points to the head. Observation rows are never changed.

### 5.3 Two historical questions

Every read takes a **question** and a **data cutoff**:

| Question | Parameters | Selection |
| --- | --- | --- |
| **Q1. What was true at time V?** | `validAt = V`, cutoff = latest | For state facts: the head (under the policy) among revisions whose effective interval contains V, using **all** knowledge, so corrections published after V *are* applied. For series facts: the identity with the greatest cut-off ≤ V. |
| **Q2. What was publicly knowable at time K?** | `knownAt = K`, `knowledgeBasis = published` | Same as Q1, but only revisions with `published_at ≤ K` (after precision rules, section 3). **Revisions with `published_at` unknown are excluded** and counted in coverage ("publication time unknown"). |
| **Q3. What did IPO STAT show at time K?** (audit) | `knownAt = K`, `knowledgeBasis = recorded` | Revisions with `ingested_at ≤ K`, evaluated under the selection policy and rights in force then. Operator use only. |

Conceptual selection (pseudo-SQL; not a migration):

```sql
-- per identity: the revision that is head as of the question
SELECT DISTINCT ON (o.fact_identity_id) o.*
FROM observation o JOIN ingestion_batch b ON b.id = o.batch_id
WHERE b.commit_seq <= :data_cutoff                      -- reproducibility (5.4)
  AND (:basis <> 'published' OR knowable_at(o) <= :known_at)
ORDER BY o.fact_identity_id, ordering_key(o) DESC;      -- 5.2
-- then: drop retractions, apply effective-time filter for :valid_at, apply rights (7), then policy (8)
```

### 5.4 Reproducibility: the commit-ordered clock

A plain sequence is **not commit-ordered**: a transaction that took sequence 10 can commit after one that took 11, so a reader pinned at cutoff 11 could later gain a row numbered 10. To make `data_cutoff` stable:
- Each ingestion transaction ends with `UPDATE ingest_clock SET seq = seq + 1 RETURNING seq` and writes that value to `ingestion_batch.commit_seq` as its **last statement**.
- The row lock on `ingest_clock` is held until commit, so `commit_seq` order equals commit order, and no row with a lower `commit_seq` can appear after a reader has seen a higher one.
- Cost: ingestion commits are serialised at the final statement. That is acceptable at ingestion volumes; it must be measured (D09) and is **not** a read-path cost.

A historical result is identified by `(selection_policy, metric_registry, data_cutoff, rights_epoch, validAt/knownAt, basis)`. Same inputs give the same output, **unless** rights have since been revoked or data purged (then the result is withheld or reports `snapshot-unavailable`, never silently different values: `API_CONTRACTS.md` section 7).

## 6. Concurrency, integrity and crash recovery (F06)

### 6.1 Constraints

| Need | Mechanism |
| --- | --- |
| Exactly one head per identity | `fact_identity.head_revision_no` plus composite FK `(id, head_revision_no) → observation(fact_identity_id, revision_no)`. Head changes only under the identity row lock (6.3). Observations carry no `status` or `superseded_by` column. |
| No duplicate revision | `PRIMARY KEY (fact_identity_id, revision_no)`; `UNIQUE (fact_identity_id, idempotency_key)` where `idempotency_key = hash(content_hash, source_revision, published_at, change_kind)` |
| Non-overlapping validity | Exclusion constraints on identifier ranges (2.1) and on any `effective_during` range column for state facts that carry one. Needs `btree_gist`. |
| Source and licence integrity | `FK (source_id, licence_version) → source_licence(source_id, version)`; *in force at ingest* is checked inside `record_observation` (a time-dependent check cannot be a plain constraint). Test: an expired or suspended licence version is rejected. |
| Value-state validity | Check constraints (4.3). |
| Immutability | `REVOKE UPDATE, DELETE ON observation` from every application role; a trigger rejects UPDATE/DELETE even for the owner except via the purge function (7.5). |

### 6.2 Transaction boundaries

Fetching and normalising happen **outside** any database transaction; nothing in the fetch path holds a lock.

**TX-INGEST (one per provider page or logical batch; bounded size, e.g. ≤ 500 observations):**

```text
BEGIN (READ COMMITTED)
 1. Verify lease: SELECT ... FROM job WHERE id = :job AND fencing_token = :token FOR SHARE
    -> fail (stale_fence) if the token is not current                          [6.5]
 2. Verify source approved and licence version in force; verify a rights grant
    exists for every (field, representation) about to be written                [7]
 3. Sort candidate identities by id; for each:
      INSERT identity ON CONFLICT DO NOTHING; SELECT ... FOR UPDATE            [6.3]
      compare with head -> no-op (+ touch last_verified_at if the response
      affirmatively covers it) | insert revision and move head | insert as
      historical revision | raise data_conflict
 4. Insert outbox events (one per changed identity group) in the same transaction
 5. Insert/refresh coverage_manifest rows for this page
 6. Advance ingestion_checkpoint (cursor, and watermark only if the page was
    complete, 13.3), guarded by the same fencing token
 7. Update ingestion_run counters
 8. LAST: UPDATE ingest_clock ... RETURNING seq; set batch.commit_seq            [5.4]
COMMIT
```

Atomic means: observations, supersession (head move), outbox events, coverage and checkpoint become visible **together or not at all**. There is no state where a checkpoint advanced but its observations are missing, or observations exist without their outbox event.

**Failure and retry classes:** deadlock (`40P01`), serialization/lock-timeout (`40001`, `55P03`): retry the whole transaction, bounded (e.g. 5 attempts, jittered). Any other error: roll back, record `error_class`, leave the checkpoint unchanged.

### 6.3 Locking rules

1. Row locks only on `fact_identity` (and `job`, `ingest_clock`). No table locks and no advisory locks on the hot path.
2. Identities are always locked **in ascending id order**; one transaction never locks more than the page's identities. This prevents lock-order deadlocks between workers.
3. `ingest_clock` is locked only by the final statement; no other lock is acquired after it.
4. `statement_timeout` and `lock_timeout` are set per role (`SECURITY_AND_LICENSING.md` section 2.4), so a stuck worker cannot hold locks indefinitely.
5. Isolation is `READ COMMITTED` with explicit `FOR UPDATE` on identities. `SERIALIZABLE` is **not** required, because every invariant is protected by a lock or constraint. If a future query needs it, it is a documented exception.

### 6.4 Roles and scoped updates

The earlier "INSERT-only worker" rule conflicted with required operational updates (head pointer, checkpoints, leases, verification time). Resolved:

| Role | Direct table access | Capability |
| --- | --- | --- |
| `app_worker` | none on base tables | `EXECUTE` on `record_observations(batch)`, `advance_checkpoint(...)`, `acquire_lease(...)`, `heartbeat(...)`, `complete_run(...)`, `quarantine(...)`, `append_outbox(...)`. No other write path. |
| `app_api` | `SELECT` on **delivery functions/views only** (which apply rights, 7.3). No base-table `SELECT`. | read |
| `app_migrator` | DDL | schema changes only, not used at runtime |
| `app_operator` | none; `EXECUTE` on `purge_source(...)`, `set_rights(...)`, `resolve_conflict(...)`; every call writes `operator_audit_log` | CLI only, two-person approval for rights and purge (**PENDING** D07) |

Functions are `SECURITY DEFINER`, owned by a non-login owner role, with a fixed `search_path`, and take only validated parameters. Writes outside these functions are impossible by grants, and a test (K-12) enumerates the grants.

### 6.5 Queue leases and fencing

```text
job(id, kind, scope_key, state, lease_owner, lease_expires_at, fencing_token BIGINT NOT NULL DEFAULT 0, attempts, ...)

acquire_lease: UPDATE job SET lease_owner = :w, lease_expires_at = now() + :ttl,
                              fencing_token = fencing_token + 1, attempts = attempts + 1
               WHERE id = :id AND (lease_owner IS NULL OR lease_expires_at < now())
               RETURNING fencing_token       -- 0 rows => someone else holds a live lease
```

- Every write function receives `(job_id, fencing_token)` and re-verifies it inside the transaction (step 1 above). A worker whose lease expired and was re-acquired holds an **old token** and is rejected, even if it is still running (long GC pause, network partition). This is **application-level fencing**: it is required regardless of which job engine is chosen (pg-boss, graphile-worker or our own table). If an engine cannot expose a monotonic token to our write functions, we keep our own `job_lease` table beside it. The engine decision is pending (SD-04).
- The lease TTL is renewed by `heartbeat`. The TTL exceeds the maximum transaction duration, and `statement_timeout` is shorter than the TTL.
- A singleton scope (e.g. one backfill per `(source, range)`) is the lease key. Two workers cannot both hold it.

### 6.6 Crash and replay behaviour

| Crash point | Result | Why it is safe |
| --- | --- | --- |
| Before the fetch completes | Nothing written. Job lease expires; another worker retries. | No state changed. |
| After fetch, before TX-INGEST | Same. | Normalisation is pure; the checkpoint has not advanced. |
| Mid-transaction | Rolls back. | Single transaction. |
| After COMMIT, before the worker marks the job done | The job is retried; the replay finds every identity at the same head and does nothing (`idempotent no-op`, plus a verification touch). The checkpoint already advanced. | Idempotency key and checkpoint are in the same transaction as the data. |
| After commit, outbox not dispatched | The dispatcher processes pending events with `FOR UPDATE SKIP LOCKED`. At-least-once; consumers dedupe by event id. | Outbox row is in the data transaction. |
| Two workers, one job (stale lease) | The stale worker's writes are rejected by the fencing check. | 6.5 |
| Database failover mid-transaction | The transaction is lost (never committed) and retried. | As above. |

All rows of this table are covered by acceptance tests with injected failpoints (`ACCEPTANCE_CRITERIA.md`, K-series).

## 7. Rights model and enforcement (F03)

### 7.1 Principle

A fetched value is not a licensed value, and an API key is not a licence. Rights are granted **per source, per field, per channel, per representation** and are **default-deny**: no matching approved grant row means no right. Evidence for each grant is a pointer to a contract clause or written confirmation in the D05 register; "the provider's website says so" is recorded as `provider_claim`, not as a grant.

### 7.2 `rights_grant`

```text
rights_grant(
  id, source_id, licence_version,                 -- FK (source_id, version)
  field_pattern    text,    -- exact field_id or a family wildcard like 'subscription.*'
  channel          enum(public_web_display, internal_delivery, third_party_api,
                        export, derivation, edge_cache),
  representation   enum(raw_payload, normalized_observation, quarantine_excerpt,
                        derived_value, cache_entry, backup),
  effect           enum(allow, deny),             -- deny overrides allow
  delay_seconds    int  default 0,                -- if the licence requires delayed display
  max_retention_days int NULL,                    -- NULL means "not stated": treat as NOT granted for storage
  evidence_kind    enum(executed_contract, written_confirmation, provider_claim),
  evidence_ref     text,                          -- location of the clause, not its content
  status           enum(proposed, approved, suspended, terminated),
  effective_from, effective_to,
  approved_by_ref  text                           -- DECISIONS.md approval id
)
```

A grant is **usable** only if `status = 'approved'` AND `evidence_kind IN (executed_contract, written_confirmation)` AND `now()` is within `[effective_from, effective_to)` AND the parent licence version is `approved` and not terminated AND no matching `deny` exists. `provider_claim` rows are informational only and never usable. Time-based expiry is evaluated **at query time**, so a lapse needs no job to run.

### 7.3 Enforcement points (defence in depth, all fail closed)

| Point | Check | On failure |
| --- | --- | --- |
| **Write** (`record_observations`) | A usable grant exists for `(source, field, normalized_observation)`; raw payload and quarantine excerpt are written only with their own grants | Reject the field: store nothing, `quarantine` with `rule_failed = 'no_storage_right'`, value hash only |
| **Selection** (delivery functions) | Observation candidates are joined to usable grants for the requested **channel** and `normalized_observation`; those without a grant are not candidates | The field is delivered as `withheld_by_licence` (no value, no provenance beyond the source id) |
| **Derivation** | A derived value is computed only if **every input** has a usable `derivation` grant, and is delivered only if the channel grant also covers it. Each stored derived row records its `lineage` (input observation ids and source ids). | The derived field is `withheld_by_licence` or `unavailable` (reason `input_rights`) |
| **Delivery** (service layer, after the database) | A second check against the in-memory rights snapshot tagged with `rights_epoch`; every response carries the epoch | If the epoch is behind the database epoch beyond the allowed staleness (7.4), or the rights tables cannot be read: **503 `rights-unavailable`**, never serve |
| **Cache** | Keys include the `rights_epoch`; edge responses for rights-limited data carry `s-maxage` ≤ the revocation deadline (7.4) | A request after a bump misses the cache |

### 7.4 Revocation propagation and measurable deadlines (**PENDING owner approval, D10**)

1. Any change to `rights_grant`, `source_licence` or `source.status` runs through `set_rights()`, which **in the same transaction** increments `rights_epoch`, appends a `purge_ledger` row, and writes an outbox event `rights_changed`.
2. API instances read `rights_epoch` (one tiny query, cached locally for at most **5 s**). On a new epoch they reload the rights snapshot before answering.
3. Targets (proposed, to be approved by the owner and measured in staging):
   - **Database-level effect: immediate** at commit.
   - **Service layer (all replicas): ≤ 15 s** after commit.
   - **Edge/CDN and web page caches: ≤ 5 min**, enforced by capping `s-maxage` on rights-limited routes and by an outbox-driven purge request. If purge is unavailable, the TTL cap alone bounds exposure.
   - **Web server-rendered pages** use the API's `rights_epoch` in their revalidation tag; ISR/revalidate windows are ≤ the edge target.
4. **Worker outage does not weaken enforcement.** Enforcement lives in the read path (7.3). The daily `licence_enforcement` job is a **retention and cleanup** job only. It is not the control, and nothing depends on it running.
5. **Fail closed:** if the rights tables are unreachable, stale beyond the target, or inconsistent, deliveries stop for rights-governed data.

### 7.5 Retention versus deletion

**Withholding is not deleting.** Withholding (7.3) is immediate and reversible. Deletion is an obligation that comes from the contract (`source_licence.on_termination`, `max_retention_days`) and is carried out by `purge_source(source, class, reason, approval_ref)`:

| Representation | Purge action | Notes |
| --- | --- | --- |
| `raw_payload` | Delete objects and rows | Normally never stored (7.2) |
| `quarantine_excerpt` | NULL the excerpt, keep rule and hash | Normally never stored |
| `normalized_observation` | Delete via the purge function (the only path that bypasses the immutability trigger), and null `head_revision_no`; keep a tombstone identity with no values | Whether this is **required** or merely **withholding** is a per-contract answer: **PENDING**. Default posture: if the contract does not clearly permit retention, purge on termination. |
| `derived_value` | Delete or recompute from remaining permitted inputs, found by `lineage` | Includes materialised aggregates and stored comparison snapshots |
| `cache_entry` | Purge via outbox, plus the TTL cap | |
| `backup` | Not edited in place. Controlled by retention (backups expire after at most **35 days**, proposed) and by the restore procedure (7.6) | Whether providers allow backup copies at all is a licence question (new assumption U12) |

### 7.6 Backups and restore

A restore must never resurrect data that was revoked or purged:
1. After any restore, **before the service starts**, the restore runbook replays `purge_ledger` entries newer than the backup's timestamp and re-applies the current `rights_grant` state (the ledger itself is replicated outside the backed-up database, or restored from the most recent copy).
2. The service starts only if a startup check finds no observation of a source whose rights are not currently usable in any delivery path.
3. Tested by K/R-series criteria (backup taken before revocation, restored, asserted invisible).

## 8. Source precedence and selection policies

A **selection policy** chooses which usable observation is delivered when several sources cover a fact. It is versioned (`sel-1`, ...), immutable once published, and recorded in every historical result.

| Fact family | Precedence (highest first) |
| --- | --- |
| Offer terms (price band, lot, structure, dates) | official document or notice (manual official extract, if approved) → licensed vendor → aggregator |
| Final subscription | exchange-published final figures (if licensed) → licensed vendor |
| Intraday and day-wise subscription | exchange (if licensed) → licensed vendor; within one source the head by ordering key |
| Listing results | exchange data (if licensed) → licensed vendor |
| Financials | restated offer document → licensed vendor |
| GMP | approved GMP source only; never mixed with other classes |

Rules:
- Selection runs **after** the rights filter (7.3). A higher-precedence source whose grant is missing is not a candidate, and the field falls through to the next usable source, or to `withheld_by_licence` if the top source is the only one **and** it is rights-blocked.
- Disagreements beyond tolerance create `data_conflict` rows (exact match for prices, lots and dates; a documented tolerance for subscription multiples, because of source rounding: **±0.005 at the source's displayed scale, PENDING D06**).
- A policy change is a new version. Old versions remain evaluable until their data cutoff is purged.

## 9. Lifecycle status (F07)

### 9.1 Statuses are mutually exclusive

Primary status is a single enum, evaluated for an instant `t` (Asia/Kolkata), under `status-v2`:

`announced` | `upcoming` | `open` | `closed` | `postponed` | `withdrawn` | `listed` | `unknown`

Secondary attribute `post_close_stage`, set only when the primary status is `closed` or `listed`:
`bidding_closed` → `allotment_finalised` → `refunds_and_credit_done` → `listing_scheduled` → `trading_confirmed` (only with `listed`).

### 9.2 Event-driven derivation

Status is derived by **folding lifecycle events in order**, not by comparing today's date with date columns independently. Events (`lifecycle.event` observations): `announced`, `dates_fixed`, `postponed`, `resumed`, `withdrawn`, `bidding_opened`, `bidding_closed`, `allotment_finalised`, `refunds_credit_done`, `listing_scheduled`, `trading_commenced`. Event order: by `effective` time, then publication, then revision order (section 5.2). Scheduled dates from `event.open`, `event.close`, `event.listing` provide the *expected* event times when no explicit event exists.

**Allowed transitions** (anything else raises a `data_conflict` and sets status `unknown`):

| From | To (event) |
| --- | --- |
| (none) | `announced` |
| `announced` | `upcoming` (dates_fixed); `postponed`; `withdrawn` |
| `upcoming` | `open` (bidding_opened or scheduled open reached); `postponed`; `withdrawn` |
| `open` | `closed` (bidding_closed or scheduled close cut-off reached); `postponed` (suspension, only if the source explicitly reports it); `withdrawn` |
| `postponed` | `upcoming` (resumed with new dates); `open` (resumed while bidding); `withdrawn` |
| `closed` | `listed` (trading_commenced **evidence**); `withdrawn` (rare; source-attested); post-close stage moves forward only |
| `withdrawn`, `listed` | terminal for this `ipo_id`. A relaunch is a **new** `ipo` row with `relaunch_of`. |

**Reopening:** a close date extended while bidding is open is an *update* to `event.close`, not a state change. A reopening after `closed` is not modelled as a transition: it is `unknown` plus a conflict unless the source emits `resumed`, which a human then resolves.

### 9.3 The closing instant, resolving the OPEN/CLOSED overlap

Intervals are half-open and non-overlapping: **`open` = `[open_start, close_cutoff)`; `closed` = `[close_cutoff, …)`**, so at exactly `close_cutoff` the status is `closed`, never both.

| Information available | `open_start` | `close_cutoff` | Flag |
| --- | --- | --- | --- |
| `event.open_at` / `event.close_at` instants (provider or official notice) | the instant | the instant | none |
| Date only | 00:00 IST on the open date | **24:00 IST of the close date** (i.e. 00:00 the next day) | `transition_uncertain = true`, `status_precision = 'date'` |

Consequences:
- On the close date, with date-only data, the status is `open` all day and `transition_uncertain` is set. The UI can say "closing today (time not confirmed)". The earlier proposal classified the same day as both `open` and `closed`.
- An explicit `bidding_closed` event overrides the scheduled cut-off: after it, the status is `closed` even before the scheduled instant.
- Holidays and weekends do not alter any rule. Dates are facts, not computed.

### 9.4 `listed` needs evidence of trading

`listed` requires a **trading-commenced fact**: a `trading_commenced` event, or any `listing.*` observation for an exchange that includes a trading-day datum (open, close, volume). A scheduled listing date, even a `confirmed` one, only sets `post_close_stage = listing_scheduled` while the status stays `closed`. If the scheduled date passes without trading evidence, the status stays `closed` and the flag `listing_confirmation_overdue` is set after a grace period (**PENDING D06**, proposed 2 trading days). The status never flips to `listed` on a date alone.

### 9.5 Uncertainty

If the event fold hits an illegal transition, contradictory official notices, or too little data (e.g. a listing result without any dates), the status is `unknown` with `reasons[]`. `unknown` is never rendered as another status and is excluded from status filters other than an explicit `status=unknown`.

The rule is versioned (`status-v2`). The version is stored with derived results and tested with table-driven cases (`ACCEPTANCE_CRITERIA.md`, L-series).

## 10. Subscription categories by board and date (F08)

### 10.1 Versioned schemes

Subscription categories have changed over time and differ by board, so a timeless enum is wrong.

```text
category_scheme(scheme_id, board, effective_from DATE, effective_to DATE NULL,
                source_ref, status)                -- exclusion: no two schemes overlap for a board
category_definition(scheme_id, category_code, source_label, parent_code NULL,
                    aggregation_role enum(leaf, subtotal, grand_total),
                    investor_class, description)
```

- Each IPO's subscription observations reference the `scheme_id` that applied to that IPO (by its open date, board and the exchange's document), recorded as a dimension.
- **Original terminology is preserved** in `source_label`. The normalised `category_code` is for grouping only.
- **Retail versus Individual Investor:** Mainboard "Retail Individual Investors" and the SME "Individual Investor" classification introduced by the exchange's revised SME rules (reported effective **July 2025**; **dates and wording not independently verified by Claude, to be loaded from the exchange circular, PENDING**) get **separate** category codes (`retail_individual`, `individual_investor`). Cross-board comparison of these is **not** assumed to be like-for-like: the registry marks it "not directly comparable" until the owner approves a mapping (D06).
- **QIB, NII (and bNII/sNII where the scheme has them), anchor, employee, shareholder and market-maker portions** are scheme-defined leaves. A scheme lacking a category simply has no such definition; an observation for it is quarantined, never coerced.
- **Anchor treatment:** the anchor portion is its own leaf. `qib_ex_anchor` is a **scheme-defined** category, not computed by subtraction unless the scheme defines it so.

### 10.2 Denominators and consolidation

Every subscription observation records:

| Dimension | Values / meaning |
| --- | --- |
| `offered_basis` | What "offered" means: `category_allocation`, `category_ex_anchor`, `net_offer_to_public`, `total_issue`. A multiple is meaningful only with its basis. |
| `consolidation_basis` | `exchange_consolidated` (the exchange's own consolidated figure), `nse_only`, `bse_only`, `vendor_combined`. A consolidated figure is **never** added to per-exchange figures. |
| `cutoff` | Effective cut-off instant or date, plus `bid_day` |
| `source_category_label` | Verbatim |

### 10.3 Aggregation rules (no double counting)

- Only `leaf` rows are summed. `subtotal` and `grand_total` rows are used for display and for **consistency checks only**: `sum(leaf shares_offered) = grand_total shares_offered` within a stated tolerance (warning `subscription_sum_mismatch`, not silent correction).
- A total is never added to its own components or subcategories (e.g. `total` + `qib` + `nii`).
- Cross-IPO subscription statistics group by `category_code` **within one scheme family**, and show `n` per group. Different scheme families are not pooled unless the registry defines the mapping.
- A multiple whose `offered` is zero is `not_applicable`, not infinity and not zero.

## 11. Money, units and serialisation (F09)

### 11.1 Units

| Quantity | Storage | Notes |
| --- | --- | --- |
| Per-share price | `BIGINT` paise, **signed** only where the registry says (GMP may be negative; prices are `> 0`) | |
| Amount (issue size, revenue, PAT, market cap) | `BIGINT` paise. Signed where legitimate (PAT may be a loss). | |
| Share counts | `BIGINT`, ≥ 0 | |
| Multiples (times) | `NUMERIC(18,6)` stored; display scale per metric | |
| Percentages | `NUMERIC(18,6)` stored as the percentage number (`18.25` means 18.25%) | |

1 rupee = 100 paise. 1 lakh = 10^5 rupees = **10^7 paise**. 1 crore = 10^7 rupees = **10^9 paise**.

### 11.2 Correction of the revision-1 example (F09)

Revision 1 and `API_CONTRACTS.md` paired `"278700000000000"` paise with "₹27,870 crore". That value is ₹278,700 crore, ten times too large. Correct values:

| Amount | Paise (exact) | Power of ten |
| --- | --- | --- |
| ₹30,000 crore | `30000000000000` | 3 × 10^13 |
| ₹27,870 crore | `27870000000000` | 2.787 × 10^13 |
| ₹278,700 crore (what the wrong example actually was) | `278700000000000` | 2.787 × 10^14 |

Revision 1 also wrote "₹30,000 crore = 3 × 10^14 paise". The correct figure is **3 × 10^13**. All examples are corrected in `API_CONTRACTS.md`.

### 11.3 Bounds

- `BIGINT` max ≈ 9.22 × 10^18 paise. JavaScript `Number.MAX_SAFE_INTEGER` = 9,007,199,254,740,991 ≈ 9.007 × 10^15 paise, which is **₹90,07,199 crore (about ₹90 lakh crore)**.
- Even the largest plausible issue size (tens of thousands of crore, around 10^13 paise) is about 300 times below that. A market capitalisation of ₹20 lakh crore (2 × 10^15 paise) is within 5 times of it. **Policy:** every **amount** is serialised as a decimal-integer **string**; per-share prices (≤ ~10^7 paise) may be JSON numbers. This is a contract rule, not a precision workaround.
- Validation rejects `|paise| > 10^17` (a sanity bound, 10^8 crore).

### 11.4 Conversion rules (vendor units to paise)

- Parse vendor strings as **exact decimals** (no float). `rupees → paise`: shift two places. `lakh → paise`: × 10^7. `crore → paise`: × 10^9.
- A vendor value is accepted only if the result is an **exact integer** number of paise (`27870.35` crore = 27,870,350,000,000 paise is exact; `1.0000000001` crore is not: 9 decimal places of crore reach one paise, a tenth place does not). A value that is not exactly representable is **quarantined**, never rounded on ingest.
- Locale formats (`1,23,456.78`) are normalised by a strict parser (digits, one decimal point, optional Indian grouping), and anything else is quarantined.
- Currency must be INR. No cross-currency conversion.

**Conversion consistency test vectors** (all exact; used in `ACCEPTANCE_CRITERIA.md` M-series):

| Input | Output (paise) |
| --- | --- |
| ₹222.00 | 22,200 |
| ₹0.01 | 1 |
| ₹1,234.56 | 123,456 |
| 1 crore | 1,000,000,000 |
| 27,870 crore | 27,870,000,000,000 |
| 30,000 crore | 30,000,000,000,000 |
| 27,870.35 crore | 27,870,350,000,000 |
| 2.5 lakh | 25,000,000 |
| 1.0000000001 crore | quarantine (not exact) |
| −1.5 crore (a loss) | −1,500,000,000 |

Round-trip: paise → crore display → paise equals the original whenever the paise value is a multiple of 10^7 (displayed to two crore decimals is **not** guaranteed to round-trip, so display is never parsed back).

### 11.5 Rounding

Computation is **exact** (integer or `NUMERIC` with no intermediate rounding). Each metric rounds **once**, at the end, to its display scale, using `ROUND_HALF_EVEN` (stated in the registry per metric). Stored derived values keep 6 decimals. Display never feeds back into a calculation.

## 12. Metric registry and reproducible comparisons (F10)

### 12.1 Registry entry

Each metric is **data** (`metric_definition`, versioned, e.g. `mr-1`), never a code branch. An entry contains:

```text
metric_id, version, label, definition (shown in the UI),
inputs[]               (field_ids with required dimensions and states)
formula                (exact; see 12.3)
as_of_rule             offer_time | latest_known | at_listing
price_basis            e.g. upper_band | final_issue_price | raw_listing_day
period_rule, accounting_basis_rule, share_count_basis_rule
corporate_action_rule  v1: none applied; see 12.4
rounding (mode, scale), unit
undefined_rules        distinct outcomes: unavailable | not_applicable | not_meaningful | invalid
comparability_rule, cohort_rule, coverage_rule
rights_requirement     derivation grants needed for each input (7.3)
```

### 12.2 Outcomes for non-computable metrics

| Outcome | Meaning | Example |
| --- | --- | --- |
| `unavailable` | An input is missing, not disclosed, withheld or rights-blocked | final price not yet set |
| `not_applicable` | The metric does not apply | multiple for a category not offered (`offered = 0`) |
| `not_meaningful` | Inputs exist but the ratio has no meaning | P/E with EPS ≤ 0 |
| `invalid` | Inputs contradict (cross-field rule broken) | `price_low > price_high`; the field is withheld and a conflict raised |

A zero denominator **never** yields 0, infinity or NULL-as-zero. EPS = 0 is `not_meaningful` for P/E.

### 12.3 Metrics (formulas are exact; money in paise)

| Metric | Formula | Basis |
| --- | --- | --- |
| Minimum investment | `lot.shares × lot.min_lots × price` | `price` = final issue price if `available`, else upper band; **the basis is labelled in the output**. Requires lot ≥ 1 and price > 0. |
| Listing gain at open (%) | `(listing.open − issue_price) / issue_price × 100` | `issue_price` = **final issue price only** (never the band, never an employee/retail-discounted price). `listing.open` is the **raw** listing-day open for the stated exchange. |
| Listing gain at close (%) | same with `listing.close` | |
| Market cap at upper band | `post_issue_shares × price_high` | **Requires `structure.post_issue_shares`**, which revision 1 omitted from the data model (now a field with its `share_count_basis` dimension: `outstanding` vs `fully_diluted`). The basis is labelled; different bases are not compared. |
| P/E at upper band | `price_high / eps_diluted` | `eps_diluted` from the **latest full-year restated** financials *as disclosed at offer time* (12.5); basis labelled |
| Subscription multiple | Source's `times` if provided. Cross-check: `shares_bid / shares_offered` | Tolerance ±0.005 at the source's scale (PENDING D06). If both exist and differ more, a `data_conflict` is raised and the **raw-count computed** value is flagged, not substituted. |
| Issue size | `structure.total_amount` with `amount_basis` | Not recomputed from shares unless the basis is declared |

### 12.4 Corporate actions and price bases

- v1 uses **raw (unadjusted)** prices for all listing metrics, and issue price as disclosed. No split/bonus adjustment is applied, because the metrics span at most from pricing to the listing day.
- If a corporate action is recorded for the issuer between pricing and the listing day, listing-gain metrics are `not_meaningful` with reason `corporate_action`, rather than adjusted. Adjustment methodology, if ever needed, is a **separate owner decision** (D06).
- **Listing exchange:** a metric names its exchange. For IPOs listed on both, the registry defines a versioned **headline-exchange policy** (proposed: NSE if listed there, else BSE). Both values are always available per exchange. Aggregates declare the policy used. **PENDING D06.**

### 12.5 Offer-time versus latest-known

| `as_of_rule` | Meaning | Used for |
| --- | --- | --- |
| `offer_time` | Facts as publicly knowable at the IPO's **open date** (knowledge basis `published`) | P/E at upper band, market cap at upper band, issue structure |
| `latest_known` | Latest head as of the cutoff | Listing results, final subscription |
| `at_listing` | Value on the listing day | Listing gain |

So P/E "at offer" is not silently changed by a later restatement. The registry says which it uses and the response states it.

### 12.6 Comparison snapshots

A comparison is computed for a **snapshot**: `(ids, selection_policy, metric_registry, data_cutoff, rights_epoch, validAt/knownAt, knowledge_basis)`. The snapshot descriptor is returned and can be passed back to reproduce the same result (`API_CONTRACTS.md` section 5). `rights_epoch` is informational: a changed epoch may *withhold* values but cannot change non-withheld ones.

### 12.7 Comparability

Two IPOs' values for a metric are `comparable = true` only if all hold:
- same `accounting_basis` (`consolidated` vs `standalone`) and `restated` flag;
- same `period_kind` and `months` (12-month financial years with the same fiscal year label). **Different fiscal years or period lengths are shown, labelled, and marked "Not directly comparable"**;
- same `share_count_basis` and `price_basis`;
- for subscription: same `consolidation_basis`, `offered_basis`, scheme family and normalised category (10.3);
- no input is `withheld_by_licence`, `unavailable` or `not_meaningful`.

Otherwise the row shows each cell with its own period and basis and a reason. Nothing is extrapolated, normalised or ranked.

### 12.8 Cohorts and aggregates

- **Cohort definition** is part of the aggregate: `board`, listing year (by IST listing date, from the trading-evidence rule 9.4), headline-exchange policy, status `listed`; withdrawn and unknown excluded.
- **Coverage:** every aggregate returns `n_cohort`, `n_included`, and counts excluded by reason (`unavailable`, `withheld`, `not_meaningful`, `not_applicable`). `n_included = 0` returns `unavailable` (never 0 or NaN). A minimum `n` below which a statistic is flagged "small sample" is **PENDING D06** (proposed 5).
- **Median:** sort the included values (exact `NUMERIC`). Odd `n`: the middle value. **Even `n`: the arithmetic mean of the two middle values, computed exactly, rounded once.** Ties need no special handling for a median.
- **Share above issue price:** `count(listing_gain > 0) / n_included`, with a gain of exactly 0 **not** counted as above.
- Aggregates are stored (if at all) with `lineage`, so rights revocation invalidates them (7.3).

### 12.9 Worked examples (invented numbers, exact)

| Calculation | Working | Result |
| --- | --- | --- |
| Minimum investment | 67 shares × 1 lot × 22,200 paise | 1,487,400 paise = **₹14,874.00** |
| Listing gain at open | (25,530 − 22,200) / 22,200 × 100 = 3,330 / 22,200 × 100 = 0.15 × 100 | **15.00 %** |
| Listing gain at close | (21,100 − 22,200) / 22,200 × 100 = −1,100 / 22,200 × 100 = −4.954954… | **−4.95 %** (half-even at 2 dp) |
| Market cap at upper band | 150,000,000 shares × 22,200 paise = 3,330,000,000,000 paise | **₹3,330 crore** |
| P/E at upper band | 22,200 / 1,110 paise EPS (₹11.10) | **20.00 ×** |
| Subscription multiple | 1,234,567,800 / 10,000,000 = 123.45678 | **123.46 ×** (2 dp; stored 123.456780) |
| Median, even `n` | values 4.95, 10.00, 12.50, 20.00 → (10.00 + 12.50) / 2 | **11.25** |
| Median, odd `n` | values 4.95, 10.00, 12.50 | **10.00** |

## 13. Freshness, backfill and reconciliation (F11)

### 13.1 Freshness is not publication age

An unchanged disclosure that the provider re-confirmed an hour ago is fresh, even if it was published a year ago. A value published an hour ago by a provider that has since gone silent is not.

| Signal | Source | Used for |
| --- | --- | --- |
| `published_at` | provider | history ("as published") |
| `last_verified_at` | us, set **only** when a response affirmatively covers the identity and agrees with the head (or creates a new head) | **freshness**, and `stale` |
| `provider_health` | circuit, quota, last success | operator alerts, outage banner; **separate** from data state |
| `correction_state` | `open` (within a reconciliation horizon) or `settled` (13.5) | whether a historical value may still change |

`stale` = `now − last_verified_at > threshold(family, finality)` (**PENDING D06/SD-10**):

| Fact | Threshold |
| --- | --- |
| Subscription while open | 1 trading hour, or the provider's documented interval if longer |
| Upcoming or announced details | 24 h |
| Final subscription, listing results, financials | **Not "never stale".** Verified by the reconciliation sweeps in 13.5. Marked stale if no verification within 400 days of the last sweep due date (proposed) |
| GMP (if approved) | 24 h |

A provider outage does not advance `last_verified_at`, so staleness appears honestly. An outage also does not turn data into zero or blank.

### 13.2 Partial responses never imply deletion

A response that is partial (HTTP error mid-pagination, a truncated page, a `hasMore` we could not follow, a count that doesn't match the manifest, a rate-limit cut) may add or update facts that it **does** contain. It must never:
- advance the watermark (13.3);
- mark anything absent as retracted, deleted or withdrawn;
- advance `last_verified_at` for anything it does not contain.

Absence becomes meaningful only after a **complete verified sweep** (13.4) omits a previously seen record in **two consecutive** complete sweeps. Even then the record is flagged `missing_from_source` for operator review. It is never auto-retracted.

### 13.3 Cursors, watermarks, checkpoints

- **Stable cursors:** a provider-issued opaque cursor if it has one; otherwise keyset pagination on a stable `(sort_key, provider_id)`. Never page-number OFFSET, because inserts between pages shift offsets and skip records.
- `ingestion_checkpoint(source_id, job_kind, scope_key, cursor, watermark_low, watermark_high, fencing_token, updated_at)`.
  - `cursor`: where the next page starts within the current sweep.
  - `watermark_high`: everything ≤ this key has been **completely** enumerated by a verified-complete sweep. Moved only in TX-INGEST (6.2) and only when the page and the sweep are complete.
- The checkpoint is updated in the **same transaction** as the data, guarded by the fencing token (6.5).
- Resuming uses the checkpoint. The first page after a crash re-processes at most one page, idempotently.

### 13.4 Coverage manifests and identity reconciliation

- `coverage_manifest(source, board, year, family, expected_count NULL, received_count, completeness enum(complete, partial, unknown), sweep_id, completed_at)`. `expected_count` comes from the provider if it supplies totals. Otherwise `completeness` is `unknown`, **never assumed complete**.
- The coverage statements shown to users (`S2-PR-20`) are generated from manifests, not hard-coded.
- **Identity reconciliation:** provider records are matched to `ipo` by exact keys (ISIN, exchange symbol, CIN) recorded in `ipo_identifier`. Fuzzy name matches are only **suggestions** in `identity_candidate`, confirmed by an operator, and merges and splits are versioned and reversible. A vendor record that matches nothing creates **no** IPO automatically in backfills (it goes to a review queue), so duplicate issues can't be created by name drift.

### 13.5 Reconciliation schedule

| Sweep | When | Purpose |
| --- | --- | --- |
| Verification | each normal refresh | `last_verified_at` |
| Post-listing sweeps | listing +1 d, +7 d, +30 d, +90 d | catch late corrections of subscription and listing data |
| Long-tail sweep | annually while the licence lasts | corrections and restatements; `correction_state` stays `open` until the horizon ends, then `settled` (still re-verified annually) |
| Retraction/correction sweep | with each complete sweep | detect `missing_from_source` (13.2) |

### 13.6 Provider outage and recovery

1. The circuit opens after consecutive failures. The last good data is served with its **true** `last_verified_at` and the stale badge when the threshold passes.
2. On recovery the circuit goes half-open (one probe), then closes.
3. A `catch_up` job covers the outage window from the checkpoint. No watermark is advanced by anything but a complete sweep.
4. Ingestion gaps are visible as manifest rows with `completeness = partial`.

## 14. Retention and history

Observations are kept **only as long as their grants allow** (7.5). There is no "keep indefinitely" default: retention is the minimum of the contract's retention and the owner's data-governance decision (D10, PENDING). Backups expire (7.5). The historical archive's durability depends on licence terms that are still **unverified** (U3, U12).

## 15. Open questions (all **PENDING**)

1. Sector classification scheme and whether it is licensed.
2. Whether manual extraction from offer documents is an approved source type (legal confirmation, U7).
3. Subscription-multiple tolerance and "small sample" minimum `n` (D06).
4. Exchange scheme effective dates and mapping of Individual Investor vs Retail (D06), from the exchange circulars.
5. Headline-exchange policy for dual-listed issues (D06).
6. Per-contract termination effects (`on_termination`) and backup rights (D10).
7. Grace period for `listing_confirmation_overdue` (D06).
8. Revocation deadlines in 7.4 (D10).
