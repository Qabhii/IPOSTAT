# Stage 2 — data model (PROPOSED, revision 3)

**Status:** PROPOSED design, revised after Codex's REQUEST CHANGES review of `b2d1777` (see `CODEX_REMEDIATION_REPORT.md`). This is not a migration: no schema exists and no database is authorized (D04). PostgreSQL is the approved canonical store in principle (D14), but no runtime exists. Nothing here is approved until the owner records it (decisions SD-07, SD-11, SD-13, SD-14, SD-16 are **PENDING**).

**Revision 3 (targeted remediation of Codex's review of `6a272cc`; see `CODEX_REMEDIATION_REPORT.md` Part B).** Changes, by section:
- §3, §5: **five concepts separated** (identity, assertion validity, date-valued content, publication/revision chronology, transaction visibility); a **transitive total order** per identity; **valid-time segment selection** (F05).
- §4.4, §4.5, §13.2: omitted fields write nothing; **persisted** `finality`, `source_authority`, `assertion_class`, `date_certainty`, correction/retraction fields (N01, F11).
- §6: single `commit_batch`, lease-at-write-boundary checks, group locks for cross-field invariants, transaction-specific authorisation (F06).
- §7: **one read predicate**, absolute `deliverUntil` across cache layers, race-safe revocation, durable revocation records, restore watermarks, DB-enforced operator approval (F03, F12).
- §9: reopening, suspension/resumption, operator resolution, authority and simultaneous-event precedence, superseded-schedule suppression (F07).
- §10: scheme selection by board/exchange/period/issue/notice; **antichain partitions** (F08).
- §11.5, §12: exact rational calculation state, single rounding (F09); dynamic versus **pinned** comparisons, offer-time instant (F10).

Revision 2's content that Codex marked FIXED (F02 boundary, F04 atomic observations) is preserved.

## 1. Principles

1. **Append-only observations.** An observation row is never updated or deleted by application code. A correction is a new revision. The only mutable state is bookkeeping: segment heads and verification time, checkpoints, leases, and the rights tables. Each is changed only inside named, scoped database functions (6.2, 6.4).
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
| `field_definition` | `field_id`, `family`, `value_type`, `unit`, `scale`, `identity_kind` (`state` or `series`), `rounding`, `has_finality`, `correction_policy`, `ordering_mode` default, `description` | The registry of atomic fields (section 4.2). Seeded by migration, versioned. |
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
| `fact_segment`, `fact_group` | Segment heads (5.2) and cross-field lock domains (6.7) |
| `rights_revocation` | **Durable, append-only** revocations (7.3, 7.4a); mirrored to the external ledger (7.6) |
| `operator_approval`, `operator_approval_signature` | Single-use, dual-signature approvals verified inside privileged functions (7.7) |
| `comparison_snapshot` | Pin manifests: observation identities and metadata, **no values** (12.6) |
| `category_scheme`, `category_definition`, `ipo_scheme_assignment` | Board/exchange/period schemes and per-IPO assignment (10) |
| `purge_ledger` | Append-only record of every purge and revocation action: what class, which source and licence, when, by whom. **No values.** Replayed after any backup restore (section 7.6). |
| `operator_audit_log` | Every operator command: actor, command, approval reference, outcome |

## 3. Time model and the five separated concepts

Five concepts are kept in separate columns. A value from one must never stand in for another (revision 2 blurred "effective time" across the first three).

| Concept | Columns | Question it answers |
| --- | --- | --- |
| **Fact identity** | `fact_identity` (section 5.1) | Which assertion is this, from which source? |
| **Assertion validity interval** | `valid_from`, optional `valid_to`, `valid_precision` (`instant`/`date`), `valid_from_basis` | Over what world-time period does this assertion say the value applies? |
| **Date-valued content** | typed value columns (`value_date`, `value_paise`, …) | *What* the value is. A close date of 14 Jan (content) can be asserted on 3 Jan (`valid_from`). |
| **Publication and revision chronology** | `published_at`, `published_precision`, `source_revision`, `revision_no`, `change_kind`, `ordering_basis` | In what order do assertions about the *same* validity segment supersede each other? |
| **Transaction visibility** | `batch.commit_seq`, `ingested_at` | Had our database committed it at a given data cutoff? |

Plus **verification time** (`fact_identity.last_verified_at`, section 13.1): the last affirmative confirmation by the provider.

**`valid_from` rules.** State families: the instant/date from which the source says this value applies (an update announced on 3 Jan to apply from 5 Jan has `valid_from = 5 Jan`). Series families: the cut-off instant (= `series_key`). If the source gives none, `valid_from = published_at` with `valid_from_basis = 'published'`; if that is also unknown, `valid_from = first ingested_at` with `valid_from_basis = 'ingested'`. A value is **never** back-dated earlier than evidence we hold.

**Date-only precision.** A date-only value is kept as an Asia/Kolkata calendar date (`valid_precision = 'date'`) and **never converted to 00:00**. It covers `[00:00, 24:00)` IST for interval logic. For *knowability* a date-only `published_at` counts only from the **end** of that date, so Q2 cannot leak a same-day publication. Constraint: exactly one of `valid_from_at`/`valid_from_date` is non-NULL, matching `valid_precision`.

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

### 4.4 Partial records, omissions and cross-field consistency

- A provider record becomes observations for the fields it **contains**. A field the response **omits writes nothing** (it is not turned into a new `unavailable` fact), unless the adapter declares documented full-record replacement semantics (section 13.2). At delivery, a field with no readable observation is reported as `unavailable` with `reason = "no_observation"`. That is a *delivery state*, not a stored fact, so a sparse refresh can never overwrite a real value.
- An explicit provider null that the adapter's capability declares as "now unknown or withdrawn" is a **replacement assertion**: it is stored as a new revision with state `unavailable` or `not_disclosed`.
- Cross-field rules (`price_band.low ≤ price_band.high`; `final ∈ [low, high]` unless an official revision exists) are protected by **group-level locking** (section 6.7), not by independent per-field checks. A violating incoming group is quarantined as a unit. A violation between *different sources* is checked at selection: a `data_conflict` is raised and the derived field is withheld.
- Selection is per field (section 8), except that a **group** such as band low and high is selected from the **same source**, unless that source lacks one member.

### 4.5 Persisted assertion metadata (N01)

Revision 2 dropped these from the observation. They are restored as **persisted, validated columns**, never recomputed at read time.

| Column | Values | Rule |
| --- | --- | --- |
| `source_authority` | `regulator`, `exchange`, `registrar`, `issuer_filing`, `vendor_derived`, `aggregator`, `operator_extract` | Authority of *this assertion*, set by the adapter's mapping and checked against the licence's recorded upstream authority (U11). An unmapped or unverifiable authority is `aggregator`, the lowest rank. |
| `assertion_class` | `official_disclosure`, `confirmed_result`, `third_party_observation`, `unofficial_indicator` | Derived at write by a versioned `class_rule` from `(source_authority, field, finality)` and stored. `confirmed_result` requires `finality = final`. |
| `date_certainty` | `confirmed`, `tentative`, `estimated` | **NOT NULL** for date- and instant-valued fields, NULL otherwise (check constraint). |
| `finality` | `provisional`, `final` | For fields flagged `has_finality` in `field_definition` (subscription, listing results, financials). **Set only from an explicit source assertion** that the adapter maps to `final`; default `provisional`. **Never inferred** from being the latest observation, from bidding having closed, or from age. |
| `change_kind` | `initial`, `update`, `correction`, `retraction` | Section 5.2. |
| `correction_reason` | `source_error`, `restatement`, `late_data`, `operator_resolution` | Required when `change_kind` is `correction` or `retraction`. |
| `corrects_valid_from` | validity start of the segment corrected | Section 5.2. |
| `retracts_scope` | `segment`, `identity` | Required for `retraction`. |

`field_definition.correction_policy` (`replace_segment` | `append_series` | `final_requires_conflict`) fixes the behaviour: a correction to a `final` observation is accepted as a new revision but raises a `data_conflict` (`kind = 'final_corrected'`) for operator review; a revision that lowers `final` to `provisional` is stored and raises `final_demoted`.

**Final-subscription authority.**
1. The selection policy for "final subscription" considers only `finality = final` observations. With none, delivery shows the latest `provisional` figure labelled provisional with its cut-off.
2. The label "Final (exchange)" requires `source_authority = exchange`. A vendor-asserted final shows as "Final (per <source>)", with class `third_party_observation`. The last intraday observation never becomes final by position.
3. Precedence among finals: `exchange` > `registrar` > `vendor_derived` > `aggregator` (section 8).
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
| Offer terms: price band, lot, structure, dates | state | field + dimension | The source's *current assertion* of that term. A later value is an **update** (the term changed) unless the source labels it a correction. Validity over time is carried by **segments** (5.2): one per asserted `valid_from`. |
| Subscription | series | field + category + day + cut-off | One figure at one cut-off. A different cut-off is a **different fact**, not a correction. |
| GMP | series | quote instant | A different quote time is a different fact. |
| Listing results | state | exchange + field | The listing-day datum. |
| Financials | state | period + basis + restated flag + field | One reported figure for a period and basis. A restatement is a **correction** only if the source says so, else a new `restated=true` identity. |
| Lifecycle events | series | event kind + effective instant/date | One event. Retractions and reversals are further events (section 9). |

A newer observation of a series fact is **not** a correction of an older one.

### 5.2 Observation columns, segments, total order, corrections and retractions

```text
observation(
  fact_identity_id, revision_no,             -- PK; revision_no assigned under the identity lock (unique, ingestion order)
  valid_from_at | valid_from_date, valid_to (nullable), valid_precision, valid_from_basis,   -- section 3
  published_at, published_precision, source_revision, ordering_basis,
  change_kind, correction_reason, corrects_valid_from, retracts_scope,                       -- 4.5
  value_state, typed value columns, reason,
  source_authority, assertion_class, date_certainty, finality,                               -- 4.5
  content_hash, idempotency_key, quality_flags[], batch_id, ingested_at, retain_until )
fact_segment(fact_identity_id, valid_from, head_revision_no, retracted bool)   -- one row per asserted validity start
```

**Segments.** Observations with the same `(identity, valid_from)` are revisions of one **segment**; `fact_segment` points at the segment head. `fact_identity.current_segment` names the latest `valid_from`; it drives the current view and no-op detection. A candidate whose `content_hash` equals the current segment head's is a no-op plus a verification touch, even if its `valid_from_basis` is `ingested`. A re-fetch of an unchanged value therefore never creates a new segment.

**Total order (F05).** Each `(source, field family)` adapter capability declares exactly **one** `ordering_mode`: `marker` (provider `source_revision`), `published` (`published_at`, with a date-only value ordered by the end of that date), or `ingestion`. Within a segment the key is the lexicographic pair

```text
key(o) = (mode_value(o), revision_no(o))      -- both components totally ordered; revision_no is unique
```

so the relation is a **strict total order**: irreflexive, asymmetric, transitive, and total. The revision-2 rule ("compare at the first level both revisions have") was not transitive: with A(marker 2, no publication time), B(no marker, published 10), C(marker 1, published 20), it gives A>C, C>B and B>A. The mode is fixed per `(identity, ordering_generation)`, never per pair.
- **Missing marker:** an observation lacking its family's `mode_value` is **quarantined** (`missing_ordering_marker`) and never compared. It cannot silently order by something else. A family that cannot supply markers declares `ordering_mode = ingestion`.
- **Mode change** (a provider starts sending markers) is a new `ordering_generation`, hence a new identity, so keys are never mixed.
- **Ties** on `mode_value` break by `revision_no` and raise a `data_conflict` (`equal_time_tie`) for review; the same content and markers is an idempotent no-op.
- **Late arrival:** a revision whose key is below its segment head's is stored as history and is not head.

**Corrections.**
- *Value correction, same validity start:* a new revision in the same segment (`change_kind = correction`).
- *Start correction* (the source says the change really took effect on another date): one batch holds a `retraction` of the old segment (`retracts_scope = segment`, `valid_from = old`) and an assertion with the new `valid_from` and `corrects_valid_from = old`. Both commit together or neither.

**Retractions and interval construction.**
- `segment` retraction: the segment is dropped from the timeline, and the previous remaining segment extends to the next remaining segment's start (the retracted change never took effect). If a later revision in that same segment has a higher key, it re-establishes the segment.
- `identity` retraction: every segment is dropped, and the source contributes nothing.
- Explicit `valid_to`: the interval ends there and leaves a **gap** until the next segment. It never extends.
- Interval of a segment head: `[valid_from, min(valid_to, next remaining segment's valid_from))`.
- Absence from a response is **never** a retraction (13.2).

### 5.3 Historical questions and selection (Q1, Q2, Q3)

| Question | Parameters | Visible revisions (step 1) |
| --- | --- | --- |
| **Q1. What was true at V?** | `validAt = V`, cutoff `C` | `commit_seq ≤ C`; **all** knowledge, so later corrections are applied |
| **Q2. What was publicly knowable at K?** | `validAt = V`, `knownAt = K`, basis `published` | `commit_seq ≤ C` and `knowable_at ≤ K` (3); revisions with unknown publication time are **excluded** and counted in coverage |
| **Q3. What did IPO STAT show at K?** (operator audit) | basis `recorded` | `ingested_at ≤ K`, under the rights and policy then |

**Selection (per identity, deterministic):**
1. Take the visible revisions (table above).
2. Group by `valid_from` into segments; the segment head is the maximum `key` (5.2) among that segment's visible revisions; drop retracted segments; apply an identity retraction.
3. Sort the remaining heads by `valid_from` and build intervals (5.2).
4. The result for `V` is the head whose interval contains `V`. If none does, the field has **no value at V** (delivered as `unavailable`, reason `no_observation` or `not_yet_valid`).
5. Apply the read predicate (7.3), then source precedence among sources that have a segment containing `V` (8).

*Example.* High price band: 100 valid from 1 Jan (published 1 Jan), 120 valid from 1 Feb (published 1 Feb).
- Q1(V = 10 Jan) → **100** (revision 2's global-head rule found only the Feb revision and returned no value).
- Q2(V = 10 Jan, K = 14 Jan) → 100. Q1(V = 5 Feb) → 120.
- A March correction "the January value was 105" (same `valid_from`) gives Q1(10 Jan) = 105, Q2(10 Jan, K = 1 Feb) = 100, and leaves February at 120.
- A March retraction of the February *segment* makes Q1(5 Feb) = 100 again, while Q2(5 Feb, K = 20 Feb) is still 120.

*Series facts* have one identity per cut-off, so there is one segment each, and Q1(V) uses the identity with the greatest cut-off ≤ V (subject to finality rules in the selection policy).

(Reproduced by `evidence/design_models.py` §1 and §2.)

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
| One head per segment | `fact_segment(fact_identity_id, valid_from)` is the primary key; `head_revision_no` has a composite FK `(fact_identity_id, head_revision_no) → observation`. Heads change only under the identity lock (6.3). Observations carry no `status` or `superseded_by`. |
| No duplicate revision | `PRIMARY KEY (fact_identity_id, revision_no)`; `UNIQUE (fact_identity_id, idempotency_key)` where `idempotency_key = hash(content_hash, mode_value, valid_from, change_kind)` |
| Non-overlapping validity | Exclusion constraints on identifier ranges (2.1) and scheme periods (10.1) (`btree_gist`) |
| Source and licence integrity | `FK (source_id, licence_version) → source_licence`; *in force at ingest* is checked inside `commit_batch` |
| Value-state validity | Check constraints (4.3, 4.5) |
| Cross-field invariants | Group locks plus a deferred constraint trigger (6.7) |
| Immutability | `REVOKE UPDATE, DELETE ON observation` from every application role; a trigger rejects UPDATE/DELETE except from `purge_source` |

### 6.2 Transaction boundary: one function, one transaction

The worker has **no separate** checkpoint, outbox, quarantine or observation write calls. It calls **`commit_batch(job_id, fencing_token, batch)`**, one `SECURITY DEFINER` function whose body is one transaction. Checkpoint, outbox and quarantine writes exist only inside it, so they cannot be separated from the observation writes by any caller.

```text
BEGIN  (READ COMMITTED; SET LOCAL statement_timeout, lock_timeout, transaction_timeout per 6.5)
 0. SELECT ... FROM rights_epoch FOR SHARE                  -- 7.4: a revocation cannot interleave with this batch
 1. LEASE CHECK #1: SELECT ... FROM job WHERE id = :job
        AND fencing_token = :token AND lease_owner = :worker
        AND lease_expires_at > clock_timestamp()  FOR SHARE   -- held until COMMIT (blocks takeover, 6.5)
    INSERT ingestion_batch(txid = txid_current())            -- transaction-specific authorisation
 2. source approved; licence version in force; write-grant exists for every (field, representation)  [7.3]
 3. lock fact_group rows (ascending id), then fact_identity rows (ascending id)                      [6.3, 6.7]
 4. per observation: no-op | new revision + move segment head | history | data_conflict
    per group: evaluate invariants on the post-write heads under the group lock                      [6.7]
 5. quarantine rows; coverage_manifest; ingestion_checkpoint (guarded by the same token); run counters
    outbox rows are written by an AFTER trigger on every segment-head move (not by the caller)
 6. LEASE CHECK #2: lease_expires_at > clock_timestamp() + :commit_margin
 7. LAST: UPDATE ingest_clock ... RETURNING seq  ->  batch.commit_seq                                [5.4]
COMMIT
```

**Transaction-specific authorisation.** Only `commit_batch` can create an `ingestion_batch` row, and every internal write routine asserts `batch.txid = txid_current() AND batch.commit_seq IS NULL`. A worker cannot call internal routines directly, cannot reuse an earlier batch id in a later transaction, and cannot write after its batch committed.

**Atomic means:** observations, segment-head moves, outbox events, coverage, checkpoint, counters and the commit sequence become visible together or not at all. Retries (`40P01`, `40001`, `55P03`) re-run the whole function, bounded (5, jittered). Any other error rolls back, records the error class through `fail_run` (which cannot touch checkpoints) and leaves the checkpoint unchanged.

### 6.3 Locking rules

1. **Global lock order:** `rights_epoch` (shared) → `job` (shared) → `fact_group` (ascending id) → `fact_identity` (ascending id) → `ingest_clock`. No transaction acquires out of order.
2. Row locks only; no table locks; no advisory locks on the hot path.
3. `READ COMMITTED` with explicit `FOR UPDATE`/`FOR SHARE`. `SERIALIZABLE` is not required, because every invariant is protected by a lock or a constraint.
4. `ingest_clock` is locked only by the last statement, so the serialised section is the commit itself.
5. `lock_timeout` bounds every wait.

### 6.4 Roles and scoped functions

| Role | Direct table access | Execute |
| --- | --- | --- |
| `app_worker` | none | `commit_batch`, `acquire_lease`, `heartbeat`, `fail_run`. Nothing else (no checkpoint, outbox or quarantine call). |
| `app_api` | none on base tables | delivery functions; `create_comparison_snapshot` (12.6) |
| `app_operator` | none | `set_rights`, `purge_source`, `resolve_conflict`, `resolve_lifecycle`, `start_backfill`: each enforces approval **inside the function** (7.7) |
| `app_approver` | none | `sign_approval` only (cannot run privileged functions) |
| `app_migrator` | DDL | not used at runtime |

Functions are `SECURITY DEFINER`, owned by a non-login role with a fixed `search_path`. A grant-enumeration test (K-12) asserts this table.

### 6.5 Leases, heartbeats, takeover and duration bounds

```text
job(id, kind, scope_key, lease_owner, lease_expires_at, fencing_token BIGINT, attempts, ...)

acquire_lease(job, worker): UPDATE job SET lease_owner = :w, lease_expires_at = clock_timestamp() + :ttl,
                                           fencing_token = fencing_token + 1
                            WHERE id = :id AND (lease_owner IS NULL OR lease_expires_at < clock_timestamp())
                            RETURNING fencing_token
heartbeat(job, worker, token): UPDATE ... SET lease_expires_at = clock_timestamp() + :ttl
                               WHERE id AND lease_owner = :w AND fencing_token = :token
                                 AND lease_expires_at > clock_timestamp()       -- an expired lease cannot be renewed
```

- **The write predicate** (6.2 steps 1 and 6) requires **all** of: current fencing token, matching lease owner, and an unexpired lease measured by the **database clock** (`clock_timestamp()`, not the worker's clock and not `now()`, which is the transaction start). A token match alone is not enough: a worker whose lease expired **without anyone taking over** still holds the current token and would otherwise be allowed to write. It must re-acquire (which increments the token).
- **No check-then-steal race.** Check #1 takes `FOR SHARE` on the job row and holds it to `COMMIT`. `acquire_lease` needs the row lock, so a takeover **waits for the in-flight batch to finish**. The batch that passed check #2 commits as the sole writer; the new holder starts afterwards.
- **Bounds (proposed, PENDING D09):** lease TTL **30 s**; heartbeat every **10 s** (TTL/3); `transaction_timeout` and `statement_timeout` for `commit_batch` ≤ **10 s** (TTL/3) so at least one full heartbeat interval remains before expiry; `commit_margin` 2 s. A worker that misses two consecutive heartbeats stops issuing writes (self-fencing). Takeover happens only after expiry measured by the database clock.
- **Singleton scopes** (one backfill per `(source, range)`): the lease key is the scope; two workers cannot both hold it.
- This is **application-level fencing** and is required whichever job engine (pg-boss, graphile-worker, ours) is chosen; if an engine cannot pass our token into `commit_batch`, we keep our own lease table beside it.

### 6.6 Crash and replay behaviour

| Crash or fault point | Result | Why it is safe |
| --- | --- | --- |
| Before the fetch completes, or after fetch before `commit_batch` | Nothing written; lease expires; another worker retries | No state changed |
| Mid-`commit_batch` | Rolls back entirely | One transaction |
| After `COMMIT`, before the job is acked | Replay is a no-op plus a verification touch; checkpoint already advanced | Idempotency key and checkpoint are in the data transaction |
| Outbox events pending | Dispatcher uses `FOR UPDATE SKIP LOCKED`; at-least-once; consumers dedupe by event id | Outbox rows are written by trigger inside the data transaction |
| Lease expired, **no takeover** | The worker's `commit_batch` fails check #1 or #2; it must re-acquire | 6.5 |
| Lease expired and taken over | The stale worker is rejected (stale token); the new holder proceeds | 6.5 |
| Takeover attempted while a batch is in flight | `acquire_lease` waits for the batch; no interleaving | `FOR SHARE` on the job row |
| Revocation commits while a batch is in flight | The revocation waits for the batch (which holds `rights_epoch` shared), then covers its rows; a batch starting after it sees the revocation | 7.4 |
| Database failover mid-transaction | The uncommitted transaction is lost and retried | As above |

All rows are covered by failpoint tests (K-series).

### 6.7 Cross-field financial invariants: group-level locking

Per-field checks are unsafe under concurrency. With `low = 100, high = 110`, a writer setting `low = 105` and a writer setting `high = 102` each pass an independent check, and together violate `low ≤ high`. The exhaustive-interleaving model (`evidence/design_models.py` §3) finds 4 of 6 schedules violating the invariant without a group lock and none with it.

- **`fact_group(id, subject, source_id, kind)`** is a lock domain. Identities that share an invariant are members: price band `{low, high, final}`; structure `{fresh_amount, ofs_amount, total_amount}` per `amount_basis`; one financial period's figures per `(period_end, basis, restated)`.
- **Protocol:** `commit_batch` locks every touched group row `FOR UPDATE` (ascending id) **before** any member identity, evaluates the group's invariants on the **post-write heads** (existing heads plus the incoming observations of that group), and quarantines the group **as a unit** on violation. Two transactions touching the same group serialise on the group row, and every invariant depends only on members of one group, so the result equals some serial order of the two writers.
- **Backstop:** a `DEFERRABLE INITIALLY DEFERRED` constraint trigger re-checks the group invariants at commit, under the group lock already held.
- **Scope:** per `(subject, source)`. Invariants *across sources* cannot be protected by a lock (the sources write independently); they are evaluated at selection (4.4).
- Test K-16: concurrent low/high updates, seeded, 1,000 runs, plus a mixed-source case.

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

A grant is usable only as defined by the **single read predicate** (7.3), which also covers source approval, licence validity, embargo (`delay_seconds`), observation retention and revocation. `provider_claim` rows are informational and never usable. Time-based expiry is evaluated **at query time**, so a lapse needs no job to run.

### 7.3 The single read predicate

Revision 2 spread the rights checks over several places, so no single statement defined "may this be served". There is now **one predicate**, defined once and used by every path: write, selection, derivation, revision lists, statistics, pinned snapshots (12.6) and cache-expiry computation (7.4).

```text
readable(o, channel, now) :=
      source(o).status = 'approved'                                                      -- source approval
  AND licence(o).status = 'approved' AND now ∈ [licence.effective_from, licence.effective_to)   -- licence validity
  AND ∃ g ∈ rights_grant: g.source = o.source AND g.licence_version = o.licence_version
        AND field_match(g.field_pattern, o.field_id)
        AND g.channel = :channel AND g.representation = 'normalized_observation'
        AND g.effect = 'allow' AND g.status = 'approved'
        AND g.evidence_kind ∈ (executed_contract, written_confirmation)
        AND now ∈ [g.effective_from, g.effective_to)                                      -- permitted field/channel/representation
        AND now >= COALESCE(published_instant(o), o.ingested_at) + g.delay_seconds       -- embargo / delay
        AND now <  LEAST(o.retain_until, o.ingested_at + g.max_retention_days)           -- observation retention (NULL max => not granted)
        AND g.id NOT IN (SELECT grant_id FROM rights_revocation WHERE effective_at <= now) -- revocation
  AND NOT ∃ deny-grant d matching the same keys with now ∈ [d.effective_from, d.effective_to)
  AND NOT ∃ r ∈ rights_revocation: r.effective_at <= now AND r.covers(o.source, o.licence_version, o.field_id, channel)
```

Rules:
- **Default-deny:** any missing term makes the predicate false. A `NULL` retention or window is "not granted".
- **Revocation is monotone.** `rights_revocation` is append-only and durable; it is never edited or lifted. Re-granting creates a **new** grant row with a later approval, never an un-revoke. `rights_grant.status` is a convenience projection: if it and `rights_revocation` disagree, the predicate denies.
- **Embargo:** `published_instant` is the publication instant (date-only counts from the end of the date); if unknown, `ingested_at`. `delay_seconds` is per grant.
- **Retention:** `o.retain_until` is set at write; a later *shorter* `max_retention_days` takes effect immediately through the `LEAST`.
- **One implementation, one rule.** The SQL function `rights.readable` is the definition. The service's in-memory snapshot is generated from the same rule table, and an **equivalence property test** (R-15) compares both on random grants, observations, channels and times.
- **Derivation:** a derived value is readable only if `readable(...)` holds for **every input observation** with `channel = 'derivation'` **and** for the delivery channel.
- **Write path:** the write check uses the same predicate with `representation = normalized_observation` and without the embargo and retention terms.

`deliverUntil(response)` = `min` over every contributing observation of `LEAST(licence.effective_to, g.effective_to, retain_until, ingested_at + g.max_retention_days, earliest future r.effective_at)`, further capped by `now + T_MAX` (7.4). It is an **absolute instant**.

### 7.4 Absolute delivery expiry across caches, conditional responses and stale-if-error

**Principle:** the permitted lifetime of content is an absolute instant, `deliverUntil`, computed by the service from the read predicate. No cache layer may serve the content, or revalidate it, after that instant, and no layer may **extend** it by re-basing a relative TTL. A cache may only shorten it.

Why a relative TTL fails (modelled in `evidence/design_models.py` §5): an edge entry fetched 1 s before a revocation with `s-maxage = 300` and `stale-while-revalidate = 60` stays servable until 359 s. A web ISR cache that refills from the edge at 290 s and applies its own 300 s TTL serves until 590 s, and a `stale-if-error` of 600 s extends that to 1,190 s. Each layer is "within its own TTL" while the revoked content outlives the target.

| Layer | Rule |
| --- | --- |
| Service response | Header `Ipostat-Deliver-Until` and `meta.deliverUntil`. `Cache-Control: private, max-age = min(configured, deliverUntil − now), stale-while-revalidate=0, stale-if-error=0` for any response containing rights-governed data |
| Service in-memory caches | Entries store `deliverUntil` and `rights_epoch`; dropped when `now ≥ deliverUntil` or the epoch moved |
| `apps/web` data cache / ISR | `revalidate = min(configured, deliverUntil − now)`. The page's `deliverUntil` is the **minimum** over every upstream response used to render it. A regeneration that reads a still-cached upstream copy inherits that copy's **absolute** `deliverUntil`, never a fresh TTL |
| CDN / edge | `s-maxage = min over the page's responses of (deliverUntil − now)`; `stale-while-revalidate = 0`; `stale-if-error = 0`; `Expires = deliverUntil`; the CDN must not be configured to serve stale on origin error for these paths (origin error ⇒ an error page, not stale content) |
| Browser | `max-age ≤ min(60 s, deliverUntil − now)`; `no-store` for non-public routes |
| Age already spent | Computed from the absolute instant, so `Age` consumed in an inner layer cannot be re-spent in an outer one |

**Conditional requests.** `ETag` is the hash of the canonical content (12.6). A request with `If-None-Match` makes the service re-evaluate the read predicate for every contributing observation. It returns **304 only if** the ETag matches **and** every observation is still readable **and** `now < deliverUntil`. Otherwise it returns 200 with new content or a withheld response, never 304. A 304 carries a **fresh** `Ipostat-Deliver-Until` computed by the service. A downstream cache may not extend an entry on its own authority.

**Stale-if-error.** Forbidden for rights-governed responses at every layer (above). For non-governed content (synthetic mode) it may be used.

**Bound.** After a revocation commits, the database stops returning the data immediately; service replicas stop within **15 s**; every cache copy expires by its own absolute `deliverUntil`, and every governed response is issued with a remaining lifetime ≤ `T_MAX` (**proposed 300 s**). So the last copy anywhere dies within **15 s + T_MAX = 315 s of the commit**, whether or not any purge succeeds. Purge via the outbox only shortens this. (All numbers are proposals, **PENDING D10**.)

### 7.4a Race-safe revocation transaction

```text
set_rights(approval_id, change):
BEGIN
  SELECT epoch FROM rights_epoch FOR UPDATE      -- serialises all rights changes; waits for in-flight ingestion batches
  verify and consume the operator approval (7.7)
  INSERT rights_revocation (...)                 -- durable, append-only
  UPDATE rights_grant / source_licence / source status (projection)
  UPDATE rights_epoch SET epoch = epoch + 1
  INSERT purge_ledger (...); INSERT outbox (rights_changed)
COMMIT ;  then append to the external ledger (7.6)
```

- **Ingestion versus revocation.** Every `commit_batch` holds `rights_epoch` `FOR SHARE` from step 0 to `COMMIT`. A revocation's `FOR UPDATE` waits for in-flight batches, so everything they wrote is covered by the revocation's withhold/purge; a batch starting after the revocation commits sees it and rejects the revoked source. **No observation from a revoked source can be committed after the revocation commits** (test K-17).
- **Revocation versus revocation:** serialised by the same lock.
- **Readers.** A read statement that began before the commit may complete with pre-revocation data (bounded by statement duration, ≤ 3 s). Every later statement sees the revocation immediately.

### 7.5 Retention versus deletion

**Withholding is not deleting.** Withholding (7.3) is immediate and reversible. Deletion is an obligation that comes from the contract (`source_licence.on_termination`, `max_retention_days`) and is carried out by `purge_source(source, class, reason, approval_id)` (authorised inside the function, 7.7):

| Representation | Purge action | Notes |
| --- | --- | --- |
| `raw_payload` | Delete objects and rows | Normally never stored (7.2) |
| `quarantine_excerpt` | NULL the excerpt, keep rule and hash | Normally never stored |
| `normalized_observation` | Delete via the purge function (the only path that bypasses the immutability trigger), and delete the segment heads; keep a tombstone identity with no values | Whether this is **required** or merely **withholding** is a per-contract answer: **PENDING**. Default posture: if the contract does not clearly permit retention, purge on termination. |
| `derived_value` | Delete or recompute from remaining permitted inputs, found by `lineage` | Includes materialised aggregates; pinned comparison manifests (12.6) hold only observation ids and metadata, so they are not purged but their cells become withheld |
| `cache_entry` | Purge via outbox, plus the TTL cap | |
| `backup` | Not edited in place. Controlled by retention (backups expire after at most **35 days**, proposed) and by the restore procedure (7.6) | Whether providers allow backup copies at all is a licence question (new assumption U12) |

### 7.6 Durable revocation records, backups, restore watermarks and fail-closed startup

- **Durable records.** `rights_revocation`, `purge_ledger` and `operator_approval` are append-only and survive purges. **External ledger:** each revocation and purge entry is also appended to an **external append-only ledger in a separate failure domain**, acknowledged before the operator command reports success. If the append fails, the command reports `external_ledger_pending` and retries. Storage choice is a deployment decision (**PENDING**).
- **Restore watermark.** Every backup manifest records `(rights_epoch, last_revocation_id, purge_ledger_seq, commit_seq)`.
- **Startup is fail-closed.** The service starts in `rights-degraded` mode, answering every rights-governed route with 503 `rights-unavailable`, until **all** hold:
  1. The external ledger is reachable, and the database's `last_revocation_id` and `purge_ledger_seq` are ≥ the ledger's. If the database is behind (restored from an older backup), the missing entries are replayed idempotently first.
  2. `rights_epoch` is set to `max(db_epoch, ledger_epoch) + 1`. **The epoch never goes backwards across a restore**, because every cache key and ETag includes it.
  3. A startup scan finds no observation of a source with a pending purge obligation, and the read predicate evaluates for a sample of each source's observations without error.
  4. If the external ledger is unreachable, the service **stays degraded**. Overriding needs dual-control operator approval and is audited. The availability cost is accepted deliberately.
- Backups expire (proposed ≤ 35 days) and are never edited in place.

### 7.7 Operator authorisation enforced at the privileged database operation

The CLI is a convenience. **The database refuses unauthorised calls**, so psql, another client or a compromised worker host gets the same refusal.

```text
operator_approval(id, action, target_scope, decision_ref, requested_by, expires_at, consumed_at)
operator_approval_signature(approval_id, approver, signed_at)       -- written only by sign_approval (role app_approver)
```

Every privileged function (`set_rights`, `purge_source`, `resolve_conflict`, `resolve_lifecycle`, `start_backfill`) takes an `approval_id` and, **inside its own transaction**, requires that:
1. the caller's session role is a member of `app_operator`;
2. the approval exists, `action` and `target_scope` match the call, `now < expires_at`, and `consumed_at IS NULL` (locked `FOR UPDATE` and set to `now()` in the same transaction, so it is **single-use**);
3. it has signatures from **two distinct approvers**, neither of whom is `requested_by`;
4. `decision_ref` is non-empty and well-formed (the CLI additionally cross-checks it against `DECISIONS.md`; the database cannot read that file).
Otherwise the function raises and changes nothing. Each call, allowed or refused, writes `operator_audit_log`. Tests (Z-08, R-14) invoke every function **directly** with: no approval, a wrong action, a wrong target, an expired approval, a consumed approval, one signature, the same approver twice, and the requester signing their own approval. Each must raise with zero rows changed.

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
- **Final subscription** considers only `finality = final` observations (4.5); precedence among finals is by `source_authority`: `exchange` > `registrar` > `vendor_derived` > `aggregator`. With no final, the latest provisional figure is delivered and labelled provisional.
- Selection runs **after** the rights filter (7.3) for dynamic reads. Pinned reproductions do not re-run precedence (12.6). A higher-precedence source whose grant is missing is not a candidate, and the field falls through to the next usable source, or to `withheld_by_licence` if the top source is the only one **and** it is rights-blocked.
- Disagreements beyond tolerance create `data_conflict` rows (exact match for prices, lots and dates; a documented tolerance for subscription multiples, because of source rounding: **±0.005 at the source's displayed scale, PENDING D06**).
- A policy change is a new version. Old versions remain evaluable until their data cutoff is purged.

## 9. Lifecycle status (F07)

### 9.1 Statuses are mutually exclusive

One primary status, evaluated for an instant `t` (Asia/Kolkata) under `status-v3`:

`announced` | `upcoming` | `open` | `suspended` | `closed` | `postponed` | `withdrawn` | `listed` | `unknown`

A secondary `post_close_stage` is set only for `closed` or `listed`: `bidding_closed` → `allotment_finalised` → `refunds_and_credit_done` → `listing_scheduled` → `trading_confirmed` (only with `listed`).

### 9.2 Events: effective time, authority, precedence

Status is derived by **folding lifecycle events in order** (`lifecycle.event` observations, which have segments like any fact). Each event carries `event_kind`, an **effective time** (`valid_from`: an instant, or a date with date precision), `source_authority`, a reason, and optional references to schedule observations (`new_close_at`, new dates).

Events: `announced`, `dates_fixed`, `postponed`, `suspended`, `resumed`, `reopened`, `withdrawn`, `bidding_opened`, `bidding_closed`, `allotment_finalised`, `refunds_credit_done`, `listing_scheduled`, `trading_commenced`, `operator_resolution`.

**Event authority rank** (higher wins when events conflict or coincide):

| Rank | Authority |
| --- | --- |
| 1 | `regulator`, `exchange` (a notice or exchange data) |
| 2 | `issuer_filing`, `registrar`, and an `operator_resolution` backed by an official document reference (dual-control approval, 7.7) |
| 3 | `vendor_derived` |
| 4 | `aggregator` |

**Order of events:** by effective time; ties by (authority rank, then publication order, then `revision_no`).

**Simultaneous events** (same effective instant, or the same date with date precision and no times):
1. `withdrawn` beats `postponed`/`suspended`, which beat every other event. Showing an issue as open when a halt may apply is the worse error.
2. Otherwise the higher authority rank wins.
3. Equal rank and different resulting statuses ⇒ the status is `unknown` with a `data_conflict`; it is never ordered by accident.

**Operator resolution** (`resolve_lifecycle`, 7.7): resolves an `unknown` state or a conflict by asserting an event with `source_authority = operator_extract`, a mandatory evidence reference to an official document, an explicit effective time, and a `resolves_conflict_id`. It is rank 2. A later rank-1 event on the same matter overrides it, and the resolution is flagged `superseded_by_official`.

### 9.3 Allowed transitions

Any transition not listed gives `unknown` plus a conflict.

| From | To | Event and conditions |
| --- | --- | --- |
| (none) | `announced` | `announced` |
| `announced` | `upcoming` / `postponed` / `withdrawn` | `dates_fixed` / `postponed` / `withdrawn` |
| `upcoming` | `open` / `postponed` / `withdrawn` | `bidding_opened` or the scheduled open instant / `postponed` / `withdrawn` |
| `open` | `closed` | `bidding_closed` or the scheduled close cut-off (9.4) |
| `open` | `suspended` | `suspended` (a halt during bidding, rank ≤ 3) |
| `suspended` | `open` | `resumed` (may carry a new close time). Effective from the event's time |
| `suspended` | `withdrawn` | `withdrawn` |
| `postponed` | `upcoming` | `resumed` or `dates_fixed` with later effective time (the new schedule then decides `upcoming`/`open`) |
| `postponed` | `withdrawn` | `withdrawn` |
| `closed` | `open` | **`reopened`**: requires rank 1, or an `operator_resolution` (rank 2) with an official document and dual control. Must carry a new close time or date. Effective from the event's time; the earlier `closed` interval stays in history, so Q1/Q2 queries for the closed period still return `closed` |
| `closed` | `listed` | trading-commenced evidence (9.5); post-close stage only moves forward |
| `closed` | `withdrawn` | `withdrawn` (source-attested) |
| `withdrawn`, `listed` | terminal | A relaunch is a **new** `ipo` row with `relaunch_of` |

A close date *extended while open* is an update to the schedule observation (a new segment), not a transition.

### 9.4 Schedule, intervals and superseded-schedule suppression

- **Half-open intervals:** `open = [open_start, close_cutoff)`, `closed = [close_cutoff, …)`, so at exactly `close_cutoff` the status is `closed`, never both.
- With instants (`event.open_at`/`event.close_at`) they are used as given. With date-only data, `open_start` = 00:00 IST of the open date and `close_cutoff` = **24:00 IST of the close date**; the status carries `transitionUncertain = true`, `statusPrecision = 'date'`.
- An explicit `bidding_closed` event overrides the scheduled cut-off.
- **Superseded schedules are suppressed.** Scheduled transitions are taken only from the schedule **segment valid at `t`** (5.2/5.3). A superseded segment (an old close date replaced by a later one) is never consulted. A `postponed` or `suspended` event additionally **suppresses scheduled transitions** later than its effective time until a `resumed` or `dates_fixed` event with a later effective time exists. Example: close scheduled for 14 Jan, `suspended` on 13 Jan 11:00; at 14 Jan 24:00 the old schedule must **not** flip the status to `closed`. It stays `suspended` until `resumed` supplies the new close.

### 9.5 `listed` needs evidence of trading

`listed` requires a **trading-commenced fact**: a `trading_commenced` event or any `listing.*` observation with a trading-day datum. A scheduled listing date, even `confirmed`, only sets `post_close_stage = listing_scheduled`; if it passes without evidence the status stays `closed` and `listing_confirmation_overdue` is set after a grace period (**PENDING D06**, proposed 2 trading days).

### 9.6 Uncertainty

An illegal transition, contradictory same-rank events, or too little data gives `unknown` with `reasons[]`. It is excluded from status filters except an explicit `status=unknown`. The rule is versioned (`status-v3`) and stored with derived results.

## 10. Subscription categories (F08)

### 10.1 Schemes, and how an IPO is assigned to one

Categories differ by board and exchange and have changed over time, so a timeless enum is wrong. A **scheme** is data loaded from an authoritative notice:

```text
category_scheme(scheme_id, board, exchange, governing_date_kind, effective_from, effective_to NULL,
                authority_ref, status)
    -- governing_date_kind: what date the notice keys on (issue open date, RHP filing date, ...), as the notice says
    -- exclusion: no two schemes overlap for (board, exchange, governing_date_kind)
ipo_scheme_assignment(ipo_id, exchange, scheme_id, basis, evidence_ref, assigned_at, assigned_by)
    -- basis: effective_period | issue_specific | transitional_notice
```

**Selection order** (first that applies):
1. An explicit assignment with basis `issue_specific` or `transitional_notice` **and** an `evidence_ref` to the authoritative notice. A transitional notice can place an issue that opened before a rule's effective date under the new scheme, or the reverse.
2. Otherwise the scheme for the IPO's `(board, exchange)` whose period contains the IPO's value of the scheme's `governing_date_kind` (`effective_from ≤ date < effective_to`).
3. If the governing date is unknown, no scheme or more than one qualifies, the assignment is `unresolved`: subscription cells are `unavailable` with reason `scheme_unresolved`. **A scheme is never guessed.** The default basis is flagged `scheme_basis = date_default`.

The dual-listed case: each exchange has its own assignment, and the `consolidation_basis` dimension (10.3) ties observations to it.

Scheme content (dates, wording, composition) is loaded from the exchange circulars. One reported change is the exchange's revised SME categories, including an Individual Investor classification, effective **July 2025**. **That date and wording are Codex-reported and not independently verified by me**, and the load task must take them from the circular (**PENDING D06**).

### 10.2 Category tree, disjoint partitions, and what is summed

```text
category_definition(scheme_id, category_code, source_label, parent_code NULL, aggregation_role, investor_class,
                    composition)  -- composition: how a subtotal relates to its children, stated by the scheme
```

- A scheme's categories form a **tree**. `leaf` has no children; `subtotal` equals the composition of its children; the root is `grand_total`.
- **Aggregation uses a named partition: an antichain** (no member is an ancestor or descendant of another) of nodes whose offered quantities cover the root exactly once. Each scheme names its partitions (e.g. `top_level`, `leaf`), and the scheme loader **verifies** that each is an antichain and that offered quantities sum to the root within the stated tolerance.
- **NII with sub-categories.** When NII has bNII and sNII, `nii` is a `subtotal`. `{qib, nii, retail, …}` (top level) and `{qib, bnii, snii, retail, …}` (leaf) are both valid partitions; `{nii, bnii, snii}` is **rejected** (it counts NII twice). When a scheme has no NII split, `nii` is a `leaf`.
- **Anchor and QIB.** The scheme declares the relation. If the anchor portion is carved out of QIB, then `qib` is a subtotal of `anchor` + `qib_ex_anchor`, and `{qib, anchor}` is rejected. `qib_ex_anchor` is **asserted by a source**, or derived as `qib − anchor` **only** as a flagged derived metric whose composition the scheme states. A multiple's `offered_basis` says which it uses.
- **Retail versus Individual Investor** have separate codes (`retail_individual`, `individual_investor`). Cross-board comparison of them is "not directly comparable" until the owner approves a mapping (D06).
- Reported rows whose category is not in the assigned scheme are **quarantined**, not coerced.
- Subtotal and grand-total rows are used for display and consistency checks only; a sum mismatch raises `subscription_sum_mismatch` and is never silently corrected.

### 10.3 Denominators and consolidation

Every subscription observation records `offered_basis` (`category_allocation`, `category_ex_anchor`, `net_offer_to_public`, `total_issue`), `consolidation_basis` (`exchange_consolidated`, `nse_only`, `bse_only`, `vendor_combined`), the `cutoff` and `bid_day`, and the verbatim `source_category_label`. A consolidated figure is never added to per-exchange figures. A multiple whose offered quantity is zero is `not_applicable`. Cross-IPO statistics group by `category_code` within one scheme family and show `n`.

## 11. Money, units and serialisation (F09)

### 11.1 Units

| Quantity | Storage | Notes |
| --- | --- | --- |
| Per-share price | `BIGINT` paise, **signed** only where the registry says (GMP may be negative; prices are `> 0`) | |
| Amount (issue size, revenue, PAT, market cap) | `BIGINT` paise. Signed where legitimate (PAT may be a loss). | |
| Share counts | `BIGINT`, ≥ 0 | |
| Source-stated decimals (multiples, percentages) | unbounded `NUMERIC`, **exactly as the source states them** (with the source's scale recorded); never truncated at persistence | `18.25` means 18.25% |
| Derived values | **exact rationals** `(numerator, denominator)` of integers; never a rounded decimal (11.5) | |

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

### 11.5 Exact calculation state and a single rounding (F09)

Revision 2 stored derived values at six decimals and rounded again for display. That is **double rounding**: an exact 0.1250001 is stored as 0.125000 and then rounds half-even to 0.12 at two decimals, whereas the exact value rounds to 0.13.

- **Persistence precision is separated from display rounding.** Inputs are exact: integer paise and shares, and source decimals exactly as stated. A derived value is held as an **exact rational** `(num, den)` of integers. Stored (materialised) derived rows keep the rational and its unit, never a rounded decimal. Nothing is stored at a scale chosen for display.
- **Rounding happens once, at delivery**, from the exact state: `round_half_even(num × 10^s / den)` in integer arithmetic (SQL `NUMERIC`, JavaScript `BigInt`; never a float), where `s` is the metric's display scale. No intermediate step rounds. A displayed value is never an input to another calculation (a type-level rule).
- **Medians** are computed over exact rationals (comparison by cross-multiplication); an even-count median is the exact mean of the two middle values, rounded once.
- **Source-stated multiples** are exact decimals as given, and are not rounded again. A source-stated 123.46 is compared with the computed exact quotient with a tolerance of **half a unit at the source's scale** (±0.005), as an exact rational comparison.
- **Test (M-17):** exact 0.1250001 at two decimals must produce 0.13, and must give the same result whether or not any six-decimal intermediate was ever stored. A seeded property test compares the delivered value with an independent `Fraction` calculation for random inputs.
- The corrected INR/paise conversions (11.2, 11.4) are unchanged.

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

### 12.5 Offer-time instant and precedence against snapshot controls

`offer_instant(ipo)` = the instant bidding opens in the schedule segment valid at that time: `event.open_at` if available, else **00:00 IST of the `event.open` date** (conservative: anything published on the open date itself is excluded). It is recorded with its precision.

| `as_of_rule` | Effective valid-time and knowledge cutoff for that metric | Used for |
| --- | --- | --- |
| `offer_time` | `V_eff = min(V_request, offer_instant)`; `K_eff = min(K_request, offer_instant)`, basis `published` | P/E and market cap at upper band, issue structure |
| `latest_known` | `V_eff = V_request` (default now); `K_eff = K_request` if given | Listing results, final subscription |
| `at_listing` | `V_eff =` the listing trading day; `K_eff = K_request` if given | Listing gain |

**Precedence:** explicit snapshot controls can only **tighten** a metric's own rule (move it earlier), never extend it past `offer_instant`. A request with `knownAt` earlier than the offer instant computes an `offer_time` metric from what was knowable then. A later restatement never changes an `offer_time` metric.

### 12.6 Dynamic comparisons versus pinned reproductions (F10)

Revision 2 treated "a descriptor" as enough to reproduce. It is not: re-running selection after a source is revoked **silently substitutes the next source** (modelled in `evidence/design_models.py` §6: a revoked source A is replaced by B and the value changes from 20 to 21 with no indication).

| | **Dynamic current comparison** | **Pinned historical reproduction** |
| --- | --- | --- |
| Request | `GET /v1/compare?ids=…` | `GET /v1/compare/snapshots/{snapshotId}` |
| Selection | Re-run now: current rights, policy and data | **Not re-run.** Cells are read from a stored manifest |
| Guarantee | None. It can change as data and rights change. `meta.mode = "dynamic"` | Canonical content is reproducible while readable; never substituted |
| Created by | n/a | `POST /v1/compare/snapshots` (internal, `svc-web`, idempotent by descriptor hash), via `create_comparison_snapshot()` |

**Pin manifest** (`comparison_snapshot`). It stores **identities and selection-relevant metadata, never values**: for each cell, the selected observation(s) `(fact_identity_id, revision_no)`, `source_id`, `valid_from`, ordering key, `source_authority`, `assertion_class`, `finality`; each metric's input observation ids; and the descriptor (`selection_policy`, `metric_registry`, `dataCutoff`, effective `V/K` per metric, headline-exchange policy).

**Reproduction rule.**
1. Read each pinned observation by identity (observations are immutable, so the content is the same).
2. Apply the **current** read predicate (7.3) to every input. If any input is not readable now (revoked, expired, past retention, purged), the cell is **`withheld_by_licence`** with no hint of the value. **No other source or revision is substituted, and nothing is recomputed from different inputs.**
3. Metrics are recomputed **from the pinned inputs** (exact state, 11.5), not re-selected.
4. If the manifest itself has passed the shortest `retain_until` of its inputs, the snapshot is **410 `snapshot-unavailable`**.

**Canonical content versus mutable metadata.**
- **Canonical content** = the descriptor; per cell the observation identities, outcome, rounded value string, period, basis, comparable flag and reasons. `contentHash` = SHA-256 over its canonical JSON (sorted keys, no whitespace).
- **Mutable metadata** = `generatedAt`, `rightsEpoch`, `deliverUntil`, `lastVerifiedAt`, `stale`, attribution text, `requestId`, ETag. These are **excluded** from `contentHash`.
- **Reproducibility criterion (T-11):** for every cell that is still readable, the canonical content and `contentHash` are identical to the original; cells withheld by rights are listed (`withheldCells[]`) and excluded from the comparison. Timestamps and epochs may differ without failing the criterion.
- A dynamic response returns `contentHash` and the descriptor so a caller can pin it.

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
- **Median:** sort the included exact rationals (11.5). Odd `n`: the middle value. **Even `n`: the arithmetic mean of the two middle values, computed exactly, rounded once.** Ties need no special handling for a median.
- **Share above issue price:** `count(listing_gain > 0) / n_included`, with a gain of exactly 0 **not** counted as above.
- Aggregates are stored (if at all) as exact rationals with `lineage`, so rights revocation invalidates them (7.3).

### 12.9 Worked examples (invented numbers, exact)

| Calculation | Working | Result |
| --- | --- | --- |
| Minimum investment | 67 shares × 1 lot × 22,200 paise | 1,487,400 paise = **₹14,874.00** |
| Listing gain at open | (25,530 − 22,200) / 22,200 × 100 = 3,330 / 22,200 × 100 = 0.15 × 100 | **15.00 %** |
| Listing gain at close | (21,100 − 22,200) / 22,200 × 100 = −1,100 / 22,200 × 100 = −4.954954… | **−4.95 %** (half-even at 2 dp) |
| Market cap at upper band | 150,000,000 shares × 22,200 paise = 3,330,000,000,000 paise | **₹3,330 crore** |
| P/E at upper band | 22,200 / 1,110 paise EPS (₹11.10) | **20.00 ×** |
| Subscription multiple | 1,234,567,800 / 10,000,000 = 123.45678 (exact rational 6,172,839 / 50,000) | **123.46 ×** (2 dp, one rounding) |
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
| Final subscription, listing results, financials (`finality = final`) | **No class is ever "never stale".** While in the **correction window** (listing + 90 d): stale if `now > next_sweep_due + 7 d`. After it (`settled`): stale if `now − last_verified_at > 400 d`, with an annual sweep due at 365 d (13.5). Provisional values follow the live thresholds above. |
| GMP (if approved) | 24 h |

A provider outage does not advance `last_verified_at`, so staleness appears honestly. An outage also does not turn data into zero or blank.

### 13.2 What a provider response means (F11)

Revision 2 turned omitted fields into new `unavailable` facts and treated every short response alike. They are different situations. A response is classified **before** anything is written:

| Situation | How it is recognised | Action |
| --- | --- | --- |
| **Explicit replacement assertion** | The adapter capability declares documented replacement semantics for that field (explicit null means "now unknown/withdrawn") or full-record replacement | Write a new revision with the mapped state (`unavailable`, `not_disclosed`, `not_applicable`) |
| **Sparse response** | A field is absent; capability `omission_semantics = unchanged` (**the default**) | **Write nothing.** Do not touch `last_verified_at` for that fact; count `fields_omitted`. The prior value stays. Modelled in `design_models.py` §7 (revision 2 lost a real EPS) |
| **Temporary retrieval failure** | HTTP 5xx/429, timeout, TLS or schema error | No data change; retry with backoff; `provider_health` only; no verification touch |
| **Incomplete page** | Truncated or short page, cursor error, unresolved `hasMore`, count mismatch | Write the facts present; coverage manifest `partial`; **no watermark advance**; nothing inferred about absent records |
| **Confirmed retraction** | A documented provider retraction signal; **or** omission in **two consecutive verified-complete sweeps** *and* an operator `resolve_conflict` confirmation (7.7) | Write a `retraction` observation (segment or identity, 5.2) |

`absent_means_unavailable` is allowed **only** when the provider documents full-record replacement **and** the enumeration of that record's page set was verified complete (13.3); then an omission writes an explicit `unavailable` revision. Absence from a response never advances `last_verified_at` for what it omits and never retracts anything by itself.

### 13.3 Cursors, snapshot boundaries, late inserts, expired cursors and completion

**Provider snapshot boundary strategies**, in order of preference:
1. **Provider snapshot or as-of token** (if documented): the sweep records `provider_snapshot_id`. If it expires mid-sweep, the whole sweep restarts under a new token; no watermark moves.
2. **Keyset enumeration with overlap:** pages are keyed on a stable immutable `(sort_key, provider_id)` (never page-number OFFSET, which duplicated a record in the model when an insert landed behind the cursor). Each sweep **re-reads an overlap window** (the last page or `N` key units) of the previous sweep.
3. **Verification pass:** at the end, re-enumerate the key range from `watermark_low` (or the start) to the last key and compare ids with those seen. Any id first seen now means a **late insert behind the cursor**: the sweep is `incomplete`, restarts that range (at most 3 times, then an alert), and no watermark moves. The model (`design_models.py` §8) shows keyset *without* the verification pass missing such a record and *with* it catching it.
- **Expired or invalid cursor:** never reuse it. If the provider supports keyset parameters, resume from the checkpoint's `last_key`; if it supports only opaque cursors, restart the sweep from its start (idempotent). The watermark does not move.
- **Late inserts** are also caught by the next scheduled sweep, because the watermark is only advanced to the key boundary **verified by the pass, minus the overlap margin**.

**Completion check.** A sweep is `complete` only if **all** hold: (i) no error or partial page; (ii) if the provider gives a total, it equals the count of distinct ids enumerated; (iii) the verification pass found nothing new; (iv) the provider snapshot token (if any) stayed valid, or the overlap rule held; (v) every enumerated id was committed. Otherwise the manifest is `partial`; with no total and no possible verification pass it is `unknown`, **never assumed complete**.

**Checkpoint.** `ingestion_checkpoint(source_id, job_kind, scope_key, cursor, last_key, provider_snapshot_id, watermark_low, watermark_high, fencing_token, updated_at)`.
- `watermark_high`: everything ≤ this key was enumerated by a `complete` sweep. It moves only inside `commit_batch` (6.2) and only when the completion check holds.
- The checkpoint is written **only** inside `commit_batch`, under the fencing and lease checks, in the same transaction as the data. No other call can move it.
- Resuming re-processes at most one page, idempotently.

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
8. Revocation deadlines, `T_MAX`, lease and transaction bounds in 6.5 and 7.4 (D09/D10).
9. External-ledger storage and the startup-degraded override policy (7.6, deployment decision).
10. Per-provider `ordering_mode`, `omission_semantics` and cursor capabilities (known only from provider documentation and a trial).
11. Exchange circular content for category schemes and transitional notices (10.1).
