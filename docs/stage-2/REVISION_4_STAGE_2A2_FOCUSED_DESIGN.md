# Stage 2A.2: focused backend design proposal (Revision 4)

**Status: PROPOSED. Design only. Not approved.** Prepared by Claude on 2026-11-20 (Asia/Kolkata), baseline commit `32e30be`.

**Authority.** This document comes from the owner instruction "IPO STAT — STAGE 2A.2, Revision 4 — Focused Backend Design Proposal" (2026-11-20). That instruction authorizes design work only. It does not:

- authorize Stage 2A.2 implementation;
- accept Stage 2A.1;
- approve any SD decision, gate (G0, GA-entry, GB-entry) or provider;
- grant real-data rights.

No owner approval is recorded here or implied.

**Relationship to Revision 3.** Revision 3 (`43489db`, Codex REQUEST CHANGES 2026-11-17) designs the whole Stage 2 platform. This revision proposes a smaller first implementation slice, called **2A.2-F** ("focused"), that supports the existing synthetic frontend.

- Revision 3 stays the long-term reference. Where this document is silent, Revision 3 applies as a design target, not as an approved baseline.
- Where this document deliberately differs from Revision 3, it says so (section 7).
- Every Revision 3 finding is given a disposition in section 7. None is dropped.

**Evidence labels.** VERIFIED means checked against the repository on 2026-11-20. Everything else is a proposal.

---

## 0. Reconciliation amendments (2026-11-21, PROPOSED)

This document was amended to agree with `docs/stage-2/MVP_REVISION4_RECONCILIATION.md`. Where they differ, the reconciliation's section 2 definitions apply.

Amendments:

- **Availability model** (2.1): four stored states, five delivered states; `input_rights` is removed.
- **P0 fields added:**
  - `ipo.exchanges` (catalogue column);
  - `schedule.listing_date`;
  - `issue.total_amount` (new value type `amount_paise`);
  - `subscription.overall_times` (separate from categories);
  - `sharesOffered`/`sharesBid` in the API;
  - `meta.freshness`.
- **GMP:** authority comes from the source mapping; a system-level availability rule and `gmpAvailability`.
- **Data quality:** DQ-03 tightened; DQ-08 redefined per data mode.
- **Fixtures:** the as-of issue is resolved by clock-bounded selection **without changing fixture data** (4.12).
- **Scope:** section 6 is limited to existing-field compatibility; new UI is release C1.

All owner decisions remain PENDING.

**Amendment B (2026-11-21, PROPOSED): database privilege model.** It closes four gaps found before independent review, and changes nothing else:

1. the execution context of the rights check `readable()` (3.3, 4.9);
2. `SECURITY DEFINER` ownership and hardening (3.3);
3. runtime-role and credential provisioning (3.3);
4. the missing `dataset_clock` definition (4.2).

Tests A2-I-02, A2-I-03 and A2-R-10 are restated, A2-I-10 to A2-I-12 are added, and O-3 is restated. All decisions remain PENDING.

## 1. Proposed Stage 2A.2-F scope

The minimum IPO backend that can serve everything the current frontend displays, from PostgreSQL, using **synthetic data only**.

| # | Capability | In 2A.2-F |
| --- | --- | --- |
| 1 | IPO catalogue entity (identity, slug, board, issue method, display name, source) | Yes |
| 2 | Lifecycle events and a deterministic status fold (9 statuses, including `withdrawn` from every nonterminal state) | Yes |
| 3 | Price-band revisions as append-only observations with validity segments and corrections | Yes |
| 4 | Subscription observations under one synthetic category scheme, keyed by category and cut-off | Yes |
| 5 | GMP observations: signed paise, keyed by quote instant, class always `unofficial_indicator`, synthetic only | Yes |
| 6 | Provenance on every observation (source, authority, class, certainty, finality, published and recorded times) | Yes |
| 7 | Availability states `available`, `not_disclosed`, `not_applicable`, `unavailable`; plus `withheld_by_licence` computed at delivery | Yes |
| 8 | Data-quality validation and quarantine at load | Yes |
| 9 | Deterministic analytics computed at read time, never stored: current price band, latest available GMP, homepage highlights | Yes |
| 10 | Read-only research API (GET only) behind the existing `svc-web` service authentication | Yes |
| 11 | A default-deny rights model with one approved synthetic source, enforced by one read predicate | Yes |
| 12 | A synthetic loader (the "fake adapter") that loads the existing fixtures through one write function | Yes |
| 13 | A frontend compatibility contract, so that 2A.4 can switch the web app to the API without changing its pages | Yes, as design (section 6); the web switch itself is 2A.4 |

---

## 2. Explicit exclusions and prohibited workflows

### 2.1 Excluded from 2A.2-F

- Real or licensed data, providers, credentials, network egress, scraping. `data_mode = 'synthetic'` and `source.kind = 'synthetic'` are enforced by database `CHECK` constraints.
- Financials (revenue, PAT, EPS), issue structure (fresh/OFS/anchor/reservations, S2-PR-06), offer documents, issuer identifiers (ISIN/CIN; therefore no `btree_gist` exclusion constraint), listing prices and gains.
- Comparison (`/v1/compare`), pinned snapshots, statistics endpoints, `/revisions`, `/upcoming` and `/history` as separate routes.
- Workers, job queues, outbox, leases, scheduled ingestion, Redis, caches.
- Operator workflows: rights changes through an operator path, revocation, purge, conflict and lifecycle resolution, two-person approval.
- Point-in-time reconstruction ("what was knowable at K", "what IPO STAT showed at K"), backfill and coverage completeness.
- User accounts, personalization, admin endpoints, any write API.
- Frontend changes (2A.4), deployment, staging.

### 2.2 Prohibited until the deferred capability is designed, reviewed and authorized

Required by the owner instruction: each deferral comes with an explicit prohibition.

| Deferred capability (finding) | Prohibition while deferred |
| --- | --- |
| **Revocation durability, restore and recovery** (F03.1) | No licensed source, no real data, no revocation or purge workflow. Rights rows change only through reviewed migrations or tests. No backup or restore of a database holding non-synthetic data. |
| **Representation-specific enforcement for cache and backup** (F03.2) | Every research response is `Cache-Control: no-store`. No CDN, ISR, edge or browser caching of research data. No `ETag` or `304`. No derived values are stored. |
| **Worker leases, fencing and batch replay across workers** (F06) | No concurrent or scheduled ingestion. Only the single-shot loader may write, serialized by an advisory lock. No job runner, no outbox, no checkpoint-based paging. |
| **Snapshot consistency** (F10) | No compare, pin or snapshot endpoint. No response may be presented as reproducible or pinned. No content hashes are offered. |
| **Backfill and enumeration completeness** (F11.2, F11.3) | No coverage or completeness claim. `/v1/sources` reports `completeness: "unknown"` only. No backfill. |
| **Point-in-time knowledge queries** (F05 Q3) | No `knownAt` or `knowledgeBasis` parameter. No "as shown at" view. |
| **Cross-generation ordering** (F05.2) | `ordering_generation` is in the identity, but only generation `1` may be written. An ordering-mode change is rejected by the loader. |
| **Privileged operator functions and auditing of refused calls** (F12, privilege part) | No operator functions. Nothing raises-and-audits. |

---

## 3. Architecture

### 3.1 Diagram

```mermaid
flowchart LR
  subgraph Browser
    U[Visitor]
  end
  subgraph apps_web["apps/web (Next.js) - unchanged in 2A.2"]
    P[Pages: /, /ipos, /ipos/id]
    FX[(packages/contracts fixtures - stays default)]
    AD[2A.4 adapter: API to frontend contracts - designed here, built in 2A.4]
  end
  subgraph apps_api["apps/api (Fastify, loopback only)"]
    AUTH[Service auth svc-web: existing, default deny]
    R[modules/research: GET routes, Zod contracts]
    SEL[Selection and analytics: pure TypeScript, exact arithmetic]
  end
  subgraph pg["PostgreSQL 17 (local, synthetic only)"]
    V[ipostat_read views: readable predicate applied]
    T[(ipostat base tables: append-only observations, events)]
    W[ipostat.record_batch: SECURITY DEFINER write function]
    RG[(source, source_licence, rights_grant)]
  end
  L[db:load-synthetic CLI: single shot, advisory lock] -->|role ipostat_loader: EXECUTE only| W
  W --> T
  U --> P
  P --> FX
  P -.2A.4 only.-> AD
  AD -.-> AUTH
  AUTH --> R --> SEL
  SEL -->|role ipostat_api: SELECT on views only| V
  V --> T
  V --> RG
```

### 3.2 Module boundaries (existing boundary rules, D13)

| Unit | Responsibility | May depend on |
| --- | --- | --- |
| `apps/api/src/modules/research/` (new) | Route handlers, query parsing (Zod, strict), response assembly | `db/` (read pool), `research-domain` |
| `apps/api/src/modules/research-domain/` (new, pure) | Selection policy, lifecycle fold, availability mapping, money and ratio arithmetic, analytics. No I/O. | `packages/research-contracts` |
| `apps/api/src/db/` (existing) | Pool, migrations; plus the loader CLI (new) | — |
| `packages/research-contracts` (new, proposed in Revision 3) | Response types and Zod schemas, shared by API tests and the 2A.4 adapter | `zod` only |
| `packages/contracts` (existing) | **Unchanged in 2A.2-F.** It still drives the synthetic frontend. Changes are SD-09-type decisions (section 9). | — |

The existing boundary tests are extended so that `research-domain` cannot import `db/`, `fastify` or `pg`.

### 3.3 Authorization (centralized)

- **HTTP.** The existing `onRequest` service-auth hook applies unchanged. Every research route is authenticated (`svc-web`); there is no `public` opt-out. Only `GET` routes are registered. The existing `Origin` rejection, body limit, query bounds and problem+json remain.
- **Database roles (amendment B; owner decision O-3).** Roles are cluster-level. **Provisioning** (who exists and who can log in) is kept separate from **ownership and grants** (what each role may do in this database).

  | Role | Purpose | Attributes | Membership |
  | --- | --- | --- | --- |
  | `ipostat_owner` | Owns every object in `ipostat` and `ipostat_read` | `NOLOGIN NOSUPERUSER NOCREATEDB NOCREATEROLE NOINHERIT NOREPLICATION NOBYPASSRLS` | None, ever |
  | `ipostat_api` | Privilege group for the API | `NOLOGIN`, same `NO...` attributes | None |
  | `ipostat_loader` | Privilege group for the loader | `NOLOGIN`, same `NO...` attributes | None |
  | `ipostat_api_rt` | API login identity | `LOGIN`, same `NO...` attributes, `CONNECTION LIMIT 20` (the `DB_POOL_MAX` ceiling) | Member of `ipostat_api` only, `WITH INHERIT TRUE, SET FALSE, ADMIN FALSE` |
  | `ipostat_loader_rt` | Loader login identity | `LOGIN`, same `NO...` attributes, `CONNECTION LIMIT 2` | Member of `ipostat_loader` only, same options |

  - **Provisioning (an operator step, not a migration).** `pnpm --filter @ipo-stat/api db:provision-roles` is idempotent and runs with the migration connection (`DATABASE_URL`, R2). It creates the five roles and two memberships above.
    - The passwords are the password parts of `API_DATABASE_URL` and `LOADER_DATABASE_URL` in the untracked `.env.local`.
    - The script sends a client-computed SCRAM-SHA-256 verifier, never the plaintext, and logs neither.
    - A pre-existing role with other attributes or memberships stops the script with an error. It never adopts or alters an unexpected role.
    - The integration-test global setup runs the same step.
  - **Ownership and grants (in the migration).**
    - The migration first asserts that the three `NOLOGIN` roles exist with exactly these attributes, and that `ipostat_owner` has no members. Otherwise it fails.
    - It then transfers `ipostat` to `ipostat_owner` and creates `ipostat_read` with `AUTHORIZATION ipostat_owner`. Every table, view, sequence and function goes to `ipostat_owner` via `ALTER ... OWNER TO`.
    - It revokes from `PUBLIC`: `ALL` on both schemas; `ALL` on every function (PostgreSQL grants `EXECUTE` to `PUBLIC` by default); and `TEMPORARY` on the current database.
    - Grants, and nothing else:
      - `ipostat_api`: `USAGE` on `ipostat_read`; `SELECT` on its views; `EXECUTE` on `ipostat.readable(...)`. The `EXECUTE` is required because a function called inside a view is checked against the querying role.
      - `ipostat_loader`: `USAGE` on `ipostat`; `EXECUTE` on `ipostat.record_batch(jsonb)`.
  - **`SECURITY DEFINER`.** Only `ipostat.readable(...)` and `ipostat.record_batch(jsonb)` use it.
    - Both are owned by `ipostat_owner`, never by the migration superuser, so neither runs with superuser rights.
    - Both use `SET search_path = pg_catalog, pg_temp`, and every object reference in them is schema-qualified.
    - Trigger functions are not `SECURITY DEFINER`. Views are created `WITH (security_barrier = true)`.
  - **Runtime identities.**
    - The API connects only as `ipostat_api_rt` (`API_DATABASE_URL`), and the loader only as `ipostat_loader_rt` (`LOADER_DATABASE_URL`).
    - `DATABASE_URL` (superuser) is used only by the migration CLI, provisioning and the integration-test harness.
    - At startup, the API and the loader each check their own identity: not superuser; no `CREATEROLE`, `CREATEDB`, `REPLICATION` or `BYPASSRLS`; exactly the one expected membership; and no path to `ipostat_owner` or to the other group (`pg_has_role`). Otherwise they refuse to start.
  - **Migrations** still run as the existing migration role. R2 is unchanged for migrations.
  - **Prototype check (2026-11-21).** This model was run on PostgreSQL 17.11 (the pinned image), in a throwaway container with no network, outside the repository. All 41 checks passed:
    - allowed and forbidden operations for each identity;
    - ownership, ACL and membership enumeration;
    - three mutation checks: with `readable()` as `SECURITY INVOKER`, or without the API's `EXECUTE` grant, the API's view read fails; with the grant revoked, the view returns zero rows.

    This is design evidence, not M1 acceptance evidence.
- **Default deny.** Rights are enforced in exactly one place, the `ipostat_read` views, which filter by `ipostat.readable(...)` (section 4.9). The API cannot read base tables, so it cannot bypass the predicate.

### 3.4 Runtime and limits (one table; resolves Revision 3 inconsistency #9 for this slice)

| Setting | Value |
| --- | --- |
| PostgreSQL | 17 (pinned under A06; needed for `transaction_timeout`) |
| API statement timeout / lock timeout | 3 s / 2 s |
| API request timeout | 15 s (existing) |
| Loader whole-transaction bound | `transaction_timeout = 60 s` (synthetic load is about 200 rows) |
| Loader lock wait | `pg_try_advisory_lock` on a loader key, 10 s deadline |
| Response size cap | 256 KiB; above it, 500 `response-too-large` |
| Data mode | `IPOSTAT_DATA_MODE=synthetic` only; any other value refuses startup |

---

## 4. Data model proposal (PostgreSQL schema `ipostat`)

Everything here is a proposal for a future, separately authorized migration. All DDL must fit the existing restrictive migration format: ASCII only, no backslash (regular expressions use `[0-9]`, not `\d`), no `BEGIN ATOMIC`, no `CREATE INDEX CONCURRENTLY`.

### 4.1 Principles carried from Revision 3

- **Atomic facts.** One field per observation (F04).
- **Append-only.** Observations and lifecycle events are never updated or deleted. A trigger blocks `UPDATE` and `DELETE` for every role.
- **Exact units.** Integer paise as `BIGINT` (signed only where the field definition says so), ratios as `NUMERIC`, never floats (F09).
- **Value states are stored; `withheld_by_licence` is computed at delivery, never stored** (F04, N01).
- **Source observations and derived values are separate.** Analytics are computed at read time from selected observations and are never stored.

### 4.2 Tables

| Table | Key columns and constraints (abridged) |
| --- | --- |
| `source` | `source_id text PK` (`^src_[a-z0-9_]{1,40}$`); `kind text CHECK (kind = 'synthetic')` (**2A.2-F constraint**); `name`, `attribution_text NULL`, `status CHECK IN ('approved','suspended')`, `approval_ref text NOT NULL` |
| `source_licence` | PK `(source_id, version)`; `status CHECK IN ('approved','suspended')`; `effective_from timestamptz NOT NULL`, `effective_to timestamptz NULL` (NULL = open-ended; explicit); `terms_ref text NOT NULL` |
| `rights_grant` | `grant_id bigint PK` (a **grant generation**); `source_id`, `licence_version`; `field_pattern text` (exact id or `family.*`); `channel CHECK IN ('public_web_display','internal_delivery')`; `representation CHECK IN ('normalized_observation','derived_value','catalogue_entry')`; `effect CHECK IN ('allow','deny')`; `evidence_kind CHECK IN ('synthetic_internal','executed_contract','written_confirmation','provider_claim')`; `status CHECK IN ('active','revoked')`; `effective_from timestamptz NOT NULL`, `effective_to NULL`; `retention_kind CHECK IN ('unbounded','days')` plus `retention_days int`, with `CHECK ((retention_kind = 'days') = (retention_days IS NOT NULL))` |
| `field_definition` | `field_id text PK`; `family`; `value_type CHECK IN ('price_paise','amount_paise','count','ratio','date')` (`amount_paise`: `BIGINT`, unsigned, `<= 10^17`, delivered as a string); `signed boolean NOT NULL`; `identity_kind CHECK IN ('state','series')`; `series_key_type CHECK IN ('none','instant','date_or_instant')`; `has_finality boolean`; `scale int` (ratios) |
| `ipo` | `ipo_id uuid PK` (UUIDv5, synthetic namespace); `slug text UNIQUE CHECK (slug ~ '^synthetic-[a-z0-9-]{1,90}$')`; `data_mode CHECK (data_mode = 'synthetic')`; `board CHECK IN ('mainboard','sme')`; `issue_method CHECK IN ('book_built','fixed_price')`; `display_name text NOT NULL`; `exchanges text[] NOT NULL` (CHECK: a subset of {NSE, BSE, NSE_EMERGE, BSE_SME}, at most 2, consistent with `board`); `source_id FK`; `created_batch FK` |
| `lifecycle_event` | `event_id bigint PK`; `ipo_id FK`; `event_kind CHECK IN (...)` (section 4.6); `effective_date date NULL`, `effective_at timestamptz NULL`, `effective_precision CHECK IN ('date','instant')`, with a check that exactly the matching column is set; `published_at timestamptz NULL`; `authority`; `source_id`; `batch_id`; `idempotency_hash bytea UNIQUE` |
| `subscription_scheme`, `subscription_category`, `scheme_partition`, `ipo_scheme_assignment` | One synthetic scheme `synthetic-3cat-v1`: categories `qib`, `nii`, `retail`, all `leaf`, no parent; one partition `all_leaves = {qib, nii, retail}`; assignment basis `issue_specific`. Unknown category codes are quarantined (F08). |
| `ingest_clock` | Single row, `seq bigint`. `record_batch` updates it as its **last** statement. |
| `dataset_clock` | Single row: `singleton boolean PK DEFAULT true CHECK (singleton)`; `synthetic_as_of timestamptz NOT NULL`; `set_by_batch bigint NOT NULL` FK to `ingest_batch`. Written only by `record_batch` from the loader's input. A later batch carrying a different value is rejected: one clock per dataset in 2A.2-F. Exposed read-only as `ipostat_read.dataset_clock` (dataset metadata, not a licensed field, so the rights predicate does not apply). Source of E (4.5) and `meta.dataAsOf`. **(Amendment B.)** |
| `ingest_batch` | `batch_id bigint PK`; `batch_key text UNIQUE` (the idempotency key of the whole load: SHA-256 of canonical input plus loader version); `source_id`; `txid xid8 UNIQUE`; `commit_seq bigint UNIQUE`; `recorded_at timestamptz`; row counts |
| `observation` | See 4.3 |
| `quarantine_record` | `batch_id`, `rule_id`, `field_id NULL`, `ipo_ref text NULL`, `excerpt text NULL` (synthetic only), `recorded_at` |

**P0 field ids (reconciled):**

| Field | Value type |
| --- | --- |
| `schedule.open_date`, `schedule.close_date`, `schedule.listing_date` | date |
| `lot.shares` | count, `>= 1` |
| `price_band.low`, `price_band.high` | `price_paise`, `> 0` |
| `issue.total_amount` | `amount_paise`, `> 0` |
| `subscription.times` | ratio; dimension = category |
| `subscription.shares_offered`, `subscription.shares_bid` | count; dimension = category |
| `subscription.overall_times` | ratio; **no category dimension, never stored under a category** |
| `gmp.value` | signed `price_paise` |

### 4.3 `observation`: identity, segments, revisions

**Columns:**

| Group | Columns |
| --- | --- |
| Identity | `ipo_id`, `field_id`, `dimension_key text NOT NULL DEFAULT ''` (for example the category code), `series_key text NOT NULL DEFAULT ''` (canonical cut-off or quote time), `source_id`, `ordering_generation int NOT NULL` |
| Segment | `valid_from_date date NULL` or `valid_from_at timestamptz NULL`, plus `valid_precision`; exactly one is set (`CHECK`). Optional `valid_to_*` follows the same rule. |
| Revision | `revision_no int NOT NULL CHECK (revision_no >= 1)`; `change_kind CHECK IN ('initial','update','correction','retraction')`; `corrects_valid_from_*` (same union, NULL unless this is a start correction) |
| Value | `state CHECK IN ('available','not_disclosed','not_applicable','unavailable')`; `value_paise bigint`, `value_count bigint`, `value_ratio numeric`, `value_date date`. A trigger checks that exactly one value column is set iff `state = 'available'` and that it matches `field_definition.value_type`. Negative paise only if `field_definition.signed`; count `>= 0`. |
| Unavailable | `reason_code CHECK IN ('no_observation','not_yet_valid','retracted_by_source','scheme_unresolved')` (NULL unless `state = 'unavailable'`); `note text NULL` (at most 200 characters) |
| Provenance (N01) | `authority`, `assertion_class`, `certainty` (NOT NULL for date and instant values), `finality` (NULL unless the field has finality; never inferred), `published_at timestamptz NULL`, `batch_id FK` (gives `recorded_at` and `commit_seq`) |
| Idempotency | `idempotency_hash bytea NOT NULL` (4.4) |

**Uniqueness.**

- `UNIQUE (ipo_id, field_id, dimension_key, series_key, source_id, ordering_generation, segment_start, revision_no)`, where `segment_start` is a generated column normalizing the date-or-instant start.
- `ordering_generation` is part of the identity (fixes the F05.2 uniqueness defect). Only generation `1` is writable (2.2).

**Segments.** A state identity has one or more segments, one per `valid_from`. The segment head is the observation with the highest `revision_no` in that segment.

- A new price band announced on a new date is a **new segment** (`change_kind = 'initial'`).
- A correction of a band's figures is a **new revision of the same segment** (`correction`).
- A correction of the start date is a retraction of the old segment plus a new segment carrying `corrects_valid_from`. Both are written in one batch.
- Series identities (subscription by cut-off, GMP by quote instant) have exactly one segment each.

### 4.4 Idempotency (fixes F05.1 for this slice)

`idempotency_hash` = SHA-256 over a canonical encoding of:

- the identity, including generation;
- the **target segment start**;
- `change_kind` and `corrects_valid_from`;
- `state`, value, `reason_code` and `note`;
- `authority`, `assertion_class`, `certainty`, `finality` and `published_at`.

A candidate is a **no-op only if its hash equals the hash of the current head of its own target segment.** Consequences:

- A start correction with an unchanged value is **not** a no-op: its target segment and `corrects_valid_from` differ.
- A correction of an older segment is compared with that segment's head, never with another segment that happens to hold the same content.

Batch idempotency: `ingest_batch.batch_key` is unique. Re-running the loader with the same input is a no-op batch, so nothing is written.

### 4.5 Selection policy `sel-2a2f-1` (versioned, pure, in `research-domain`)

**Evaluation instant E.**

- Synthetic mode: the fixed **dataset clock** `synthetic_as_of`, stored once in `ipostat.dataset_clock` and stamped in every response as `meta.dataAsOf`. For the current fixtures this is `2026-11-12T09:00:00+05:30` (VERIFIED, `fixtures.ts:23`).
- Licensed mode: request time. Licensed mode is not reachable in 2A.2-F.

**Steps:**

1. **Readable filter.** Only rows from the `ipostat_read` views.
2. **Group** by identity, then by segment. Take each segment's head. A segment whose head is a `retraction` no longer exists.
3. **State fields:** the current value is the head of the segment with the greatest start that satisfies all of these:
   - `segment_start <= E` (a date start means 00:00 IST that day);
   - not ended by `valid_to <= E`;
   - `published_at` is NULL or `<= E`. A segment published after E is not yet known.

   If no segment qualifies, the field is `unavailable` with reason `not_yet_valid` if a future segment exists, otherwise `no_observation`.
4. **Series fields:** every series key `<= E` whose observation was published at or before E, ordered by series key.
   - Ties on equal instants are impossible: the series key is the identity.
5. **Generation:** only generation `1` exists in 2A.2-F, so there is no cross-generation rule.
6. **Determinism:** all orderings are total. Ties break on `(segment_start, revision_no, observation_id)`. Text order uses `COLLATE "C"`, or code-unit order in TypeScript.

### 4.6 Lifecycle (fixes F07 for this slice)

**Events:** `announced`, `dates_fixed`, `bidding_opened`, `bidding_closed`, `postponed`, `suspended`, `resumed`, `withdrawn`, `trading_confirmed`.

Scheduled transitions use the `schedule.open_date` and `schedule.close_date` observations:

- open at 00:00 IST on the open date;
- close at 24:00 IST on the close date, with `transitionUncertain = true` for both because they are date-only.

**Statuses:** `announced`, `upcoming`, `open`, `suspended`, `closed`, `postponed`, `withdrawn`, `listed`, `unknown`.

**The fold.** Events up to E are applied in order of effective time, then authority rank (exchange or regulator 1, issuer filing 2, vendor 3, aggregator 4), then event id.

- An event that is not allowed from the current status sets `unknown`, with the reason recorded.
- Simultaneous events: `withdrawn` beats `postponed` or `suspended`, which beat everything else (Revision 3 rule). Equal rank with conflicting outcomes gives `unknown`.

| From | Allowed transitions (event or scheduled time) |
| --- | --- |
| (none) | `announced` (announced) |
| `announced` | `upcoming` (dates_fixed); `postponed`; `withdrawn` |
| `upcoming` | `open` (bidding_opened or scheduled open); `postponed`; `suspended`; `withdrawn` |
| `open` | `closed` (bidding_closed or scheduled close); `suspended`; `postponed`; **`withdrawn`** |
| `suspended` | `open` (resumed, if before scheduled close); `closed` (resumed after the scheduled close); `postponed`; `withdrawn` |
| `postponed` | `upcoming` (dates_fixed); `withdrawn` |
| `closed` | `listed` (trading_confirmed); **`withdrawn`** |
| `unknown` | Any target reachable from **any** status that is compatible with a **later** event of authority rank 1. Rank-1 events resolve `unknown`; lower ranks do not. |
| `withdrawn`, `listed` | Terminal. A relaunch is a new `ipo` row. |

- `withdrawn` is reachable from every nonterminal status, `open` included (closes F07 / L-05).
- No operator resolution exists in 2A.2-F. `unknown` is resolved only by a later rank-1 event (excluded workflow, 2.2).
- **Translating fixtures (VERIFIED: consistent).** A fixture's stored status becomes events:
  - `draft`: `announced` + `dates_fixed`;
  - `open`: the above + `bidding_opened`;
  - `closed`: + `bidding_closed`;
  - `listed`: + `trading_confirmed`.

  All 20 fixture statuses agree with their dates at the dataset clock (checked 2026-11-20), so the fold reproduces every fixture status.

### 4.7 Subscription (F08 retained)

- Field `subscription.times`: a ratio (`NUMERIC`, stored exactly as given; scale 2 at delivery, `ROUND_HALF_EVEN`), dimension = category code, series key = cut-off.
- **The cut-off is a date-or-instant union:** `{"value", "precision"}`. This fixes the F12 instant-only defect.
- Fields `subscription.shares_offered` and `subscription.shares_bid` are defined but carry no fixture data. They are `unavailable / no_observation`.
- A total is never computed across a set that is not a named partition. `all_leaves` is the only partition, and 2A.2-F computes no total because the frontend shows none.

### 4.8 GMP

- Field `gmp.value`: `price_paise`, **`signed = true`**, series key = quote instant.
- Class is always `unofficial_indicator`. Authority comes from the source's documented mapping (for example `aggregator`, `vendor_derived`); it is no longer hard-coded (reconciliation 2.3).
- **System-level availability rule** (reconciliation 2.3):
  - If no approved source holds a usable `allow` grant for `gmp.value` on the channel, `/gmp` returns 404 `gmp-not-available` for **every** IPO, and highlights return `gmpAvailability: "not_available"`.
  - Otherwise `/gmp` returns 200 with a series that may be empty.
  - In 2A.2-F only the synthetic source exists. Real GMP observations are conditional on verified rights (L-3).
- GMP never enters any other computed field or aggregate, except the homepage "latest GMP" highlight. That highlight is a selection, not arithmetic.

### 4.9 Rights predicate (fail closed; F03 parts in scope)

`ipostat.readable(source_id, field_id, channel, representation, at)` is a SQL `STABLE` function. It returns true **only if every condition holds**, each written as an explicit `IS NOT NULL AND ...` condition. There are no `LEAST` or `GREATEST` shortcuts, which addresses F03.4.

1. `source.status = 'approved'`.
2. An approved licence covers `at`: `effective_from <= at AND (effective_to IS NULL OR at < effective_to)`.
3. At least one `allow` grant matches **this channel and this representation** (F03.2, parameterized). It must be `active`, in its effective window, with `evidence_kind` in (`synthetic_internal`, `executed_contract`, `written_confirmation`).
   - `provider_claim` never counts.
   - Retention: `retention_kind = 'unbounded'`, or `recorded_at + retention_days > at`.
4. No active `deny` grant matches.

**Execution context (amendment B).**

- `readable()` is `SECURITY DEFINER`, owned by `ipostat_owner`, with a pinned `search_path` (3.3).
- The `ipostat_read` views call it. `ipostat_api` holds `EXECUTE` on it, but has neither `USAGE` on schema `ipostat` nor any access to the rights tables. It therefore cannot call `readable()` directly, nor read the tables it reads.
- If evaluation fails, the view query fails. It never returns unfiltered rows.

Rules:

- **Revocation targets one grant generation** (`grant_id`). A later grant with the same scope is a new row and is readable. This resolves the F03.3 contradiction by choice. There is no revocation workflow in 2A.2-F (2.2).
- **Derived values** (the analytics in 4.11) need `derived_value` on the delivery channel **and** `normalized_observation` for every input. Otherwise the derived field is `withheld_by_licence`.
- **Catalogue rows** (`ipo.display_name`, `board`, slug) need a `catalogue_entry` grant for the IPO's source (F03.5). An IPO without one is excluded from lists and returns 404, so its existence is not revealed.
- **Seed grants:** `src_synthetic_fixture_v1` gets `allow` grants for `*` on `public_web_display` for all three representations, with `evidence_kind = 'synthetic_internal'`. No other source can exist (4.2 `CHECK`).

### 4.10 Data-quality invariants (enforced at load: database constraints, triggers, `record_batch` checks)

| ID | Invariant | Enforcement |
| --- | --- | --- |
| DQ-01 | Every observation's identity resolves (IPO, field, source, scheme or category) | FK plus function |
| DQ-02 | Value present iff `available`; the column matches the field type | CHECK plus trigger |
| DQ-03 | Paise is an exact integer from an exact decimal parse; non-integral paise go to quarantine; `\|paise\| <= 10^15` for per-share prices; negative only if `signed`. **Price-band values `> 0`; `lot.shares >= 1`; `issue.total_amount` `> 0` and `<= 10^17`.** | Function plus CHECK |
| DQ-04 | `price_band.low <= price_band.high` within the same segment and revision batch; both available, or both not | Function (cross-field) |
| DQ-05 | Ratio `>= 0`, finite, at most 6 fractional digits as supplied | CHECK |
| DQ-06 | Dates are real calendar dates; instants carry an offset; no impossible dates (fixes MT-01 on the backend) | Strict parser in the loader plus SQL types |
| DQ-07 | `close_date >= open_date` | Function |
| DQ-08 | **Time bound, per mode** (reconciliation 2.6). *Licensed:* `published_at` or a series key later than the load time is a source error and is quarantined. *Synthetic:* values after the dataset clock are **stored as given**; the selection (4.5) treats them as not yet known (`unavailable / not_yet_valid`). | Function (licensed); selection (synthetic) |
| DQ-09 | Lifecycle events fold without `unknown` for synthetic data; the derived status equals the fixture status | Loader post-check (fails the batch) |
| DQ-10 | Unknown category codes and unmapped fields are quarantined, never guessed | Function |
| DQ-11 | No observation or event `UPDATE`/`DELETE` | Trigger plus privileges |
| DQ-12 | One `record_batch` call per transaction; `ingest_clock` is the last statement | Function (txid uniqueness) |

### 4.11 Analytics (deterministic; computed at read time and never stored)

| Analytic | Definition | Arithmetic |
| --- | --- | --- |
| Current price band | The state selection (4.5) of `price_band.low` and `price_band.high` | Integer paise |
| Latest available GMP | The latest series point `<= E` with `state = 'available'` | Integer paise |
| GMP highlight ranking (homepage) | IPOs with a latest available GMP, ordered by paise descending, then `ipo_id` ascending; top N (N 1..10, default 3) | Integer comparison |
| Upcoming highlight | Status in {`announced`, `upcoming`}, ordered by open date ascending, then `ipo_id`; top N | Date comparison |
| Subscription highlight | IPOs with at least one available category observation, ordered by open date descending, then `ipo_id`; per category the latest available point `<= E` | Exact ratios |
| List counts by board | Count of readable IPOs | Integer |

There is no GMP percentage, implied listing price, total subscription or gain in 2A.2-F, because the frontend shows none (VERIFIED by the frontend inventory). Adding any of them later requires a metric-registry entry and its rights.

### 4.12 Synthetic loader and the fixture as-of issue (VERIFIED; resolved in design, decision PENDING)

`pnpm --filter @ipo-stat/api db:load-synthetic`:

1. Reads `packages/contracts` fixtures and maps them as in section 6.
2. Writes one batch through `record_batch` in one transaction, as role `ipostat_loader`, serialized by an advisory lock.

**Defect found while designing (VERIFIED, 2026-11-20).** At the fixture dataset clock `2026-11-12T09:00:00+05:30`, these fixture observations are dated **after** the clock:

- 10 available subscription observations (all on `open` IPOs; `observedAt` = close date 12:00 IST);
- 5 GMP observations (4 on `draft` IPOs, 1 on an `open` IPO);
- 4 price-band revisions (all on `draft` IPOs; `revisedAt` = open date minus 2 days).

**Resolution (amended 2026-11-21; reconciliation 2.6): clock-bounded selection, with no change to fixture data.**

1. **Load as given.** The loader stores all 19 values with their original timestamps. Nothing is quarantined for being after the clock: DQ-08 is per mode.
2. **Select at the clock.** At evaluation instant E = the dataset clock, the selection (4.5) treats them as not yet known, so they are delivered as `unavailable / not_yet_valid`. Statuses are unaffected (all 20 agree with the clock).
3. **Exception list.** In API mode exactly these 19 values render as "Not yet available". The list is generated from the fixtures by the rule and used by A2-C-01, A2-C-03 and A2-DQ-13. Fixture mode and every existing frontend test are unchanged.
4. **Residual, recorded rather than fixed.** Fixture mode still shows those values as known at the as-of time. This is a pre-existing semantic flaw of the fixtures.

**Alternatives:**

- **(a) Correct the fixtures.** Outside the current instruction. It remains available only as a later, separately authorized option.
- **(b) Move the clock.** Rejected: the fixture `open` statuses would contradict their close dates.
- **(c) Exempt synthetic data from the time check.** Rejected: it hides the defect class.
- **(d) Rewrite timestamps in the loader.** Rejected: it changes the presented data in effect.

The choice is owner decision O-5 / MVP-D-10 (PENDING).

---

## 5. API contract proposal

Revision 3 conventions apply: `/v1`, camelCase, RFC 9457 errors, strict query parsing, unknown or duplicate parameters rejected with 400, `Field<V>` envelope.

Differences from Revision 3, all deliberate:

- **No caching:** `Cache-Control: no-store`, no `ETag` (2.2).
- **No `deliverUntil` or `rightsEpoch`** in `meta`. Nothing is cached, so the revocation-propagation machinery is out of scope.
- **`meta.dataAsOf`** added.
- **Out-of-range pages** return 200 with empty `data` and the true `total`, rather than an error, so that clients can clamp deterministically.

### 5.1 Types (changes from Revision 3 marked)

```ts
type IstDate = string;   // YYYY-MM-DD, strict calendar validation (MT-01 rules)
type Instant = string;   // RFC 3339 with offset, strict
type DateOrInstant = { value: IstDate | Instant; precision: "date" | "instant" };   // CHANGED: used for cut-offs and segment bounds (F12)
type PricePaise = { paise: number; display: string };          // integer; >= 0 except where the field is signed
type SignedPricePaise = { paise: number; display: string };    // NEW name for signed per-share values (GMP); display "-₹12.00"
type Ratio = { value: string; scale: 2; unit: "times" };
type Reason = "no_observation" | "not_yet_valid" | "retracted_by_source" | "scheme_unresolved";   // CHANGED: input_rights removed; unreadable inputs give withheld_by_licence (reconciliation 2.1)
type AmountPaise = { paise: string; display: string };        // NEW: /^(0|[1-9][0-9]*)$/, <= 10^17; display e.g. "₹1,250 crore"
// Provenance and Field<V> exactly as Revision 3 section 3.1, except valid.from/to use DateOrInstant (CHANGED),
// and lastVerifiedAt = recorded_at of the batch that wrote the selected segment head (per segment; F11.1), stale = false in synthetic mode.
interface Meta {
  dataMode: "synthetic"; generatedAt: Instant; dataAsOf: Instant;          // NEW dataAsOf
  selectionPolicy: "sel-2a2f-1";
  freshness: { oldestVerifiedAt: Instant | null; newestVerifiedAt: Instant | null };   // NEW (S2-PR-22): over the fields in this response
  sources: Record<string, { name: string; kind: "synthetic"; attribution: string | null; url: null }>;
  disclaimers: Array<"synthetic_data" | "gmp_unofficial" | "not_investment_advice">;
}
type ListMeta = Meta & { page: number; pageSize: number; total: number; sort: "name" | "openDate" | "closeDate"; dir: "asc" | "desc" };
type IpoStatus = { value: "announced"|"upcoming"|"open"|"suspended"|"closed"|"postponed"|"withdrawn"|"listed"|"unknown";
                   transitionUncertain: boolean; reasons: string[] };
```

### 5.2 Endpoints (all `GET`, all `svc-web`-authenticated, all `no-store`)

| Endpoint | Query (strict) | Response `data` |
| --- | --- | --- |
| `GET /v1/ipos` | `board` (repeatable, at most 2 distinct: `mainboard`, `sme`); `status` (repeatable, at most 9 distinct statuses); `q` (1..100 characters after NFC normalization and whitespace collapsing; an empty value is 400); `sort` `name` \| `openDate` \| `closeDate` (default `openDate`); `dir` (default `desc`); `page` (1..100000, default 1); `pageSize` (1..50, default 20) | `IpoListItem[]`: `{ id, slug, name, board, exchanges: string[], status: IpoStatus, openDate: Field<IstDate>, closeDate: Field<IstDate>, priceBand: { low: Field<PricePaise>, high: Field<PricePaise> }, issueSize: Field<AmountPaise> }`. Missing dates sort last (both directions); ties break on `id`. |
| `GET /v1/ipos/{idOrSlug}` | none (an empty query only) | `IpoDetail`: list item fields plus `issueMethod`, `listingDate: Field<IstDate>`, `lot: { shares: Field<Count> }`, `priceBand: { low, high, revisionPublishedAt: Instant \| null, segmentValidFrom: DateOrInstant \| null }` |
| `GET /v1/ipos/{idOrSlug}/price-bands` | none | `{ segments: Array<{ validFrom: DateOrInstant; validTo: DateOrInstant \| null; low: Field<PricePaise>; high: Field<PricePaise>; revisionNo: number; changeKind; publishedAt: Instant \| null }> }`, oldest first |
| `GET /v1/ipos/{idOrSlug}/subscription` | none | `{ scheme: { schemeId, label }, partitions: { all_leaves: ["qib","nii","retail"] }, categories: [{ code, sourceLabel, aggregationRole: "leaf", parentCode: null }], matrix: Array<{ categoryCode; cutoff: DateOrInstant; times: Field<Ratio>; sharesOffered: Field<Count>; sharesBid: Field<Count> }>, latest: Record<"qib"\|"nii"\|"retail", Field<Ratio>>, overall: Field<Ratio> }`. `overall` is **never** inside `latest`, `matrix` or `categories` (reconciliation 2.4) |
| `GET /v1/ipos/{idOrSlug}/gmp` | `limit` (1..200, default 200); `cursor` (opaque; a bad or foreign cursor is 400 `invalid-cursor`; **no expiry and no 410**, F12) | `{ series: Array<{ effectiveAt: Instant; gmp: Field<SignedPricePaise> }> }`, oldest first; `meta.nextCursor` |
| `GET /v1/research/highlights` | `n` (1..10, default 3) | `{ gmpAvailability: "available" \| "not_available", topLatestGmp: Array<{ ipo: Ref; latestGmp: Field<SignedPricePaise>; observedAt: Instant; priceBand }>, upcoming: Array<{ ipo: Ref; openDate: Field<IstDate>; priceBand }>, recentSubscription: Array<{ ipo: Ref; latest: Record<cat, Field<Ratio>> }>, counts: { mainboard: number; sme: number } }` |
| `GET /v1/sources` | none | `[{ sourceId, name, kind: "synthetic", attribution, completeness: "unknown" }]` |
| `GET /v1/health/live`, `/ready` | Existing, unchanged | Existing |

**Errors (problem+json).** Existing slugs: `invalid-query`, `not-found`, `service-auth-required`, `forbidden-service`, `origin-not-allowed`, `uri-too-long`, `internal`, `unavailable`. New slugs proposed:

| Slug | Status | When |
| --- | --- | --- |
| `invalid-cursor` | 400 | A bad or foreign cursor |
| `gmp-not-available` | 404 | No readable GMP grant for the IPO's source |
| `rights-unavailable` | 503 | The rights tables cannot be read; fail closed |
| `response-too-large` | 500 | A response would exceed the 256 KiB cap |

**Unavailable-data semantics.**

- A withheld field carries **no hint**: no value, no provenance, `sourceIds = []` (Revision 3 rule).
- An IPO that is not readable as a catalogue entry is a 404, the same response as one that doesn't exist.

---

## 6. Frontend compatibility plan

The 2A.4 adapter (in `apps/web`, designed here, not built) converts API responses into the **existing** `packages/contracts` types. **This section covers existing-field compatibility only.** New P0 UI is release C1 work (reconciliation 2.2): issue size, exchanges, listing date, extended statuses, tentative labels, attribution and freshness, the overall subscription, and signed GMP. Fixtures remain the default data source behind a configuration switch.

Exhaustive fixture-to-design mapping:

| Fixture (VERIFIED counts) | Database representation | API | Adapter transformation | Availability behavior | Error behavior |
| --- | --- | --- | --- | --- | --- |
| `SYNTHETIC_IPOS` (20): `id`, `name`, `offeringType`, `lotSize`, `openDate`, `closeDate`, `status`, `asOf`, `isSynthetic` | `ipo` (slug `synthetic-<fixture id>`, `display_name`, `board`); observations `schedule.open_date`, `schedule.close_date` (date), `lot.shares` (count); lifecycle events (4.6) | `/v1/ipos`, `/v1/ipos/{slug}` | `id` = slug with `synthetic-` removed (decision O-6); `offeringType` = `board`; `status` per the table below; `asOf` = `meta.dataAsOf`; `isSynthetic` = `meta.dataMode === "synthetic"` | Dates or lot `unavailable`: the adapter **fails** the record (the frontend type has no missing state for these) and logs; the page shows its error state | API 404: `notFound()`; 401/403/5xx: the existing error boundary; never fall back silently to fixtures in API mode |
| `SYNTHETIC_PRICE_BANDS` (20; 4 after the clock) | Observations `price_band.low` and `price_band.high`; segment = announcement, revision = correction | `/price-bands` (detail carries the current band) | One `PriceBandRevision` per segment head: `revisionId` = `<slug>-seg-<n>-r<revisionNo>`, `revisedAt` = `publishedAt` (or the segment start as 12:00 IST if the date is NULL; to be decided under O-5), `priceLow`/`priceHigh` = paise | Both unavailable: no revision emitted, so the UI shows "Not yet announced" (existing behavior) | As above |
| `SYNTHETIC_SUBSCRIPTIONS` (60; 21 unavailable; 10 after the clock) | `subscription.times` by category and cut-off | `/subscription` (`latest` per category) | `latest[cat]` available: `availableAt(multiple(Number(value)), cutoffInstant)`; unavailable: `unavailable(note ?? reason)` | `unavailable` maps to the existing unavailable state. `not_disclosed`/`not_applicable` map to unavailable with a fixed text. `withheld_by_licence` maps to unavailable "Not available" (no hint). | As above |
| `SYNTHETIC_GMP` (81; 6 unavailable; 5 after the clock) | `gmp.value` signed paise by quote instant | `/gmp` | Each point becomes a `GmpObservation`: `observedAt` = `effectiveAt`, `gmp` = available or unavailable, `methodologyNote` = fixed text | As subscription | Licensed-mode 404 `gmp-not-available`: the section shows the existing empty-state text |
| Homepage cards (`snapshotData.ts`) | none (computed) | `/v1/research/highlights` | Direct field mapping; replaces three client-side computations | Unavailable states as above | As above |

**The six required differences, resolved:**

1. **IPO status.** The API returns 9 statuses; the frontend has 4.
   - The adapter maps `announced`, `upcoming` and `postponed` to `draft` (shown as "Upcoming"); `open` to `open`; `closed` to `closed`; `listed` to `listed`.
   - `suspended`, `withdrawn` and `unknown` have **no faithful 4-state mapping**. The adapter rejects such records (error state), and **2A.4 must not ship until the frontend gains these statuses** (decision O-7).
   - Synthetic fixtures produce none of the three (VERIFIED: the fold reproduces the 4 stored statuses).
2. **Subscription category structure.** The scheme tree is reduced to the frontend's flat `retail`/`nii`/`qib` only for the synthetic scheme, whose leaves are exactly those three. A scheme with other leaves is not mappable, and the adapter fails closed. **`overall` is never mapped to any category** (reconciliation 2.4). **Release C2 must render scheme-driven categories**: the fixed three-row layout is not acceptable for licensed data.
3. **Signed GMP.**
   - The database and API carry signed paise.
   - The frontend's `Paise` (`money.ts:13`, `isValidPaise` requires `>= 0`, VERIFIED) cannot represent a negative value.
   - The adapter therefore maps a negative GMP to **`unavailable("Negative GMP is not yet displayable")`**, never to zero or its absolute value, until a frontend signed-money type is approved (decision O-8, an SD-09-type shared contract change). **O-8 is required for release C1** (reconciliation 2.3).
   - Synthetic fixtures contain no negative GMP. 2A.2-F tests negative values at the database and API levels.
4. **Missing-value states.** Four stored states plus withheld collapse to the frontend's two-state `Observation`/`ValueOutcome`, as in the table. Zero is never substituted.
5. **Pagination.** The API defaults to page size 20; the frontend uses 10 and always sends `pageSize` explicitly. Parameter names map:

   | Frontend | API |
   | --- | --- |
   | `offeringType` | `board` |
   | `search` | `q` (omitted when empty) |
   | `sortBy` | `sort` |
   | `sortDirection` | `dir` |

   An out-of-range page returns 200 with empty `data` and `total`. The adapter then re-requests the last page, reproducing the frontend's clamping (`query.ts:175-187`).
   - Search semantics match the frontend: case-insensitive substring on the name, whitespace collapsed, at most 100 characters.
6. **Price-band revisions.** The frontend picks the latest band client-side (`selectLatestPriceBand`). The API's current band (4.5) and the adapter's per-segment revisions keep that function's output identical for the fixtures. A test pins this (A2-C-04).

---

**Clock-bounded exception list** (reconciliation 2.6). In API mode, exactly the 19 fixture values dated after the dataset clock are delivered as `unavailable / not_yet_valid`:

- 10 subscription observations;
- 5 GMP points;
- 4 price-band revisions.

The list is generated from the fixtures by the rule, never hand-written. Fixture mode is unchanged.

## 7. Per-finding disposition

### 7.1 Revision 3 Codex findings (`docs/reviews/stage-2/revision-3-codex-review.md`)

Classification: **Required** (resolved in this design for 2A.2-F), **Deferred** (with the prohibition in 2.2), **Blocking** (blocks 2A.2-F).

| Finding | Classification | Disposition in 2A.2-F |
| --- | --- | --- |
| F01: source rights, redistribution (BLOCKER for real data only) | **Deferred**, not blocking | Synthetic only, enforced by `CHECK`. No provider, credential or real data. G3/G4/launch conditions unchanged. |
| F02: internal service boundary (FIXED) | **Required**, retained | Unchanged boundary: `svc-web`, loopback, no CORS, no public ingress. GET only, so the read-only claim is now literally true (fixes the F12/inconsistency #10 tension for this slice). |
| F03.1: revocation durability and restore | **Deferred** | No revocation workflow, no licensed data, no restore of rights-bearing data (2.2). |
| F03.2: representation enforcement | **Required in part / Deferred in part** | Predicate parameterized by representation for delivery, derivation and catalogue (4.9). Cache and backup representations deferred; `no-store` everywhere. |
| F03.3: revocation versus re-grant | **Required** (design decision) | Revocation targets one grant generation; a re-grant is a new row (4.9). |
| F03.4: NULL semantics | **Required** | Explicit non-null preconditions and a retention kind; no `LEAST` (4.2, 4.9). |
| F03.5: catalogue and document metadata rights | **Required** for catalogue; documents excluded | `catalogue_entry` representation (4.9); offer documents are not in scope. |
| F04: atomic fields (FIXED) | **Required**, retained | One field per observation; sparse omission writes nothing. |
| F05.1: segment-scoped no-op | **Required** | Idempotency hash over identity, generation, target segment and semantic metadata; no-op only against the target segment head (4.4); tests A2-H-03, A2-H-04. |
| F05.2: generation in identity | **Required** (identity) / **Deferred** (cross-generation selection) | Generation in the unique identity; only generation 1 writable (2.2). |
| F05.3: Q3 "what was shown" | **Deferred** | No `knownAt` or "as shown" API (2.2). The selection uses commit-recorded batches only. |
| F06: transaction and commit protocol, leases, replay | **Required** for the loader protocol / **Deferred** for workers | The loader opens the transaction, calls `record_batch` exactly once (txid-unique `ingest_batch`), `ingest_clock` last, then commits. A second call in the same transaction fails. `transaction_timeout` on PostgreSQL 17. Batch replay is idempotent via `batch_key`. No leases or workers (2.2). |
| F07: lifecycle `open → withdrawn`; resolving `unknown` | **Required** | Full transition table with withdrawal from every nonterminal; rank-1 resolution of `unknown`; no operator resolution (4.6). |
| F08: subscription categories (FIXED) | **Required**, retained | Scheme, category, partition and assignment tables; one synthetic scheme; unknown codes quarantined. |
| F09: monetary precision (FIXED) | **Required**, retained | `BIGINT` paise, exact parse, `NUMERIC` ratios, half-even rounding once at delivery. Rationals are needed only if a derived ratio is added; none is in 2A.2-F. |
| F10: pinned comparisons | **Deferred** | No compare or snapshot (2.2). |
| F11.1: per-segment verification | **Required** (as defined) | `lastVerifiedAt` comes from the batch that wrote the selected segment head, per segment, immutable. No identity-level timestamp. |
| F11.2, F11.3: completeness and totals | **Deferred** | Completeness always `unknown`; no backfill (2.2). |
| F12, contract part: signed money, precision unions, one cursor error, `knowledgeBasis`, bounds, S2-PR-06 | **Required** for endpoints in scope; **Deferred** with exclusion for the rest | `SignedPricePaise` for GMP; `DateOrInstant` for cut-offs and segments; `invalid-cursor` 400 only; no `knowledgeBasis`; every parameter bounded. EPS and S2-PR-06 fields excluded with financials and structure (2.1); no claim that S2-PR-06 is met. |
| F12, evidence overclaim | **Required** | Real Zod response validators run against **actual** API responses in integration tests, plus mutation-negative tests (A2-API-02). No example-script evidence is claimed. |
| F12, privileged operations and audit | **Deferred** | No operator functions (2.2). |
| F13: gates and normative acceptance | **Required** | This document's section 8 is the normative acceptance set for 2A.2-F. Revision 3 phase exits do not apply to this slice. SD-07 would name this document's commit (O-1). |
| N01: persisted assertion metadata (FIXED) | **Required**, retained | `authority`, `assertion_class`, `certainty`, `finality`, never inferred. |
| N02: governance stale paragraph | **Resolved earlier** | `AGENTS.md`'s current-next-action paragraph was updated and the redesign-review text marked historical (commit `6d3e6d1`, VERIFIED with `git log -S`). Re-checking it is part of Codex review. |

### 7.2 Revision 3 internal inconsistencies relevant to this slice

| Revision 3 inconsistency | Resolution in 2A.2-F |
| --- | --- |
| Cursor 400 versus 410 | `invalid-cursor` 400 only |
| Cut-off and price-band precision | `DateOrInstant` |
| Negative EPS | Financials excluded |
| `knowledgeBasis` | Removed |
| `stale-if-error` | `no-store` |
| Timeouts | One table (3.4) |
| "Read-only" versus POST | GET only |
| Generation identity | 4.3 |
| Q3 visibility | Deferred |
| Verification per identity | Per segment |
| Heads per identity or segment | Per segment |
| S-04 subtotals | One leaf partition, no totals |
| `/upcoming`, `/history` missing statuses | One list with a `status` filter |

The remaining inconsistencies concern excluded capabilities and stay open for the full design.

### 7.3 Related open items outside Revision 3

| Item | Disposition |
| --- | --- |
| MT-01 / M2-R1 (`parseInstant` accepts impossible dates) | **Required** on the backend (DQ-06, strict parser). The shared `packages/contracts` fix is required **before 2A.4**, and is an SD-09 decision (O-8). |
| R2 (privileged migrations, 2A.1) | **Pending owner decision**; unchanged for migrations. 2A.2-F narrows **runtime** privilege: the API and loader run without table or superuser privileges (3.3, O-3). |
| F-D (subtransactions invisible to the transaction-id guard), F-F (dollar-quote tokenization) from 2A.1 | Unchanged. 2A.2-F migrations must not use `SAVEPOINT` (already statically rejected). |
| Migration runner (keep and freeze) | Its format limits are respected by section 4 (no backslash, ASCII, no `BEGIN ATOMIC`, no concurrent index). |
| Fixture future-dating defect (new, VERIFIED) | **Resolved in design without changing fixture data:** clock-bounded selection (4.12, reconciliation 2.6). The choice remains owner decision O-5 (PENDING). |

**Blocking findings.** Only the fixture defect (O-5) blocks 2A.2-F, and only until decided. No Revision 3 finding blocks this slice once its prohibitions (2.2) are accepted.

---

## 8. Test and acceptance plan (normative for 2A.2-F)

Every item must pass on PostgreSQL 17 where marked [DB]. All are proposals for a future authorized implementation.

### 8.1 Unit (pure, `research-domain` and parsers)

| ID | Requirement |
| --- | --- |
| A2-U-01 | Strict date and instant parsing rejects `2026-02-30`, `2026-04-31T12:00:00Z`, missing offsets, hour 24, offset beyond ±14:00 (MT-01 vectors) |
| A2-U-02 | INR decimal to paise: Revision 3 vectors (27,870 crore = `27870000000000`; non-integral paise rejected; signed only for GMP); `display` formatting including `-₹12.00` |
| A2-U-03 | Ratio delivery: half-even at scale 2 (2.345 → 2.34, 2.355 → 2.36); never a binary float in JSON |
| A2-U-04 | Selection (4.5): segment heads; retraction removes a segment; a future segment gives `not_yet_valid`; series cut by E; total, deterministic ordering |
| A2-U-05 | Lifecycle fold: every row of 4.6 including `open → withdrawn` and `closed → withdrawn`; an illegal transition gives `unknown`; rank-1 resolution of `unknown`; simultaneous precedence; scheduled date-only transitions with `transitionUncertain` |
| A2-U-06 | Idempotency hash: equal inputs give equal hashes; a change in any semantic field gives a different hash; key order is irrelevant |
| A2-U-07 | Analytics (4.11): top-N GMP with ties broken by `ipo_id`; upcoming order; subscription latest per category; counts |
| A2-U-09 | Availability model (reconciliation 2.1): exactly 4 stored and 5 delivered states; no `input_rights`; `not_disclosed` only from a stored assertion; frontend mapping table; zero never substituted |
| A2-U-08 | Adapter mapping (2A.4 design, tested in 2A.2 as pure functions in `research-contracts`): status table; negative GMP gives unavailable, never zero; withheld gives unavailable with no hint |

### 8.2 Database integration [DB]

| ID | Requirement |
| --- | --- |
| A2-I-01 | Migrations apply on an empty database; checksums recorded; re-run is a no-op (existing runner) |
| A2-I-02 | `ipostat_api_rt` can `SELECT` only `ipostat_read` views. Denied (attempted access): base tables, the rights tables, a direct call of `readable()` or `record_batch`, `ipostat_meta`, DDL, temporary tables, `SET ROLE` or `SET SESSION AUTHORIZATION` to any role, and granting any role |
| A2-I-03 | `ipostat_loader_rt` can only `EXECUTE record_batch`. Denied: direct `SELECT`/`INSERT`/`UPDATE`/`DELETE` on base tables, the `ipostat_read` views, `readable()`, DDL, temporary tables and `SET ROLE` |
| A2-I-04 | `UPDATE`/`DELETE` on `observation` and `lifecycle_event` fail for every role, including the owner (trigger) |
| A2-I-05 | A second `record_batch` call in one transaction fails; `ingest_clock` advances once per committed batch; an aborted batch leaves no rows and no clock change |
| A2-I-06 | Two concurrent loaders: one waits or fails at its lock deadline; never interleaved batches |
| A2-I-07 | Loader replay with the same input: a no-op batch; zero new observations |
| A2-I-09 | `ipo.exchanges` CHECK (subset, at most 2, board-consistent); `amount_paise` bounds; price `> 0`; lot `>= 1`; `schedule.listing_date >= close_date` |
| A2-I-08 | `CHECK` rejects `data_mode <> 'synthetic'` and `kind <> 'synthetic'` |
| A2-I-10 | Catalogue enumeration matches 3.3 exactly: <ul><li>role attributes and memberships, including the inherit, set and admin options;</li><li>every object in `ipostat` and `ipostat_read` is owned by `ipostat_owner`;</li><li>no function is executable by `PUBLIC`;</li><li>exactly two `SECURITY DEFINER` functions, each with `search_path=pg_catalog, pg_temp`;</li><li>the complete grant list equals a checked-in allowlist;</li><li>neither login identity holds `TEMPORARY`.</li></ul> |
| A2-I-11 | Fail closed on setup: <ul><li>provisioning stops on a pre-existing role with unexpected attributes or memberships;</li><li>the migration fails if a required role is missing or `ipostat_owner` has a member;</li><li>the API and the loader refuse to start as the superuser or as each other's identity.</li></ul> |
| A2-I-12 | Mutation: with `readable()` redefined as `SECURITY INVOKER`, or with the API's `EXECUTE` on it revoked, the API's view read fails and returns no rows |

### 8.3 Data-quality invariants [DB]

| ID | Requirement |
| --- | --- |
| A2-DQ-01..12 | One test per DQ-01..DQ-12 (4.10): each violating input is rejected or quarantined with the documented rule id, and the batch outcome is as specified |
| A2-DQ-13 | Loading the **unchanged** fixtures gives zero quarantine records and **exactly the 19 rule-generated `not_yet_valid` deliveries**; the folded statuses equal the 20 fixture statuses |

### 8.4 Financial arithmetic

| ID | Requirement |
| --- | --- |
| A2-M-01 | Paise round-trip: the loader's exact parse, the database `BIGINT` and the API integer agree for all fixture prices; no float conversion anywhere on the path (lint rule plus test) |
| A2-M-02 | Signed GMP: `-1200` paise is stored, delivered as `{paise: -1200, display: "-₹12.00"}`, and rejected for any unsigned field [DB] |
| A2-M-03 | Bound checks: `\|paise\| > 10^15` per share is rejected; a count beyond `2^53 − 1` is rejected |

### 8.5 Historical consistency [DB]

| ID | Requirement |
| --- | --- |
| A2-H-01 | A new price-band segment keeps the old segment visible in `/price-bands` with its validity |
| A2-H-02 | A same-segment correction gives a new `revision_no`; the head changes; the previous revision is still stored |
| A2-H-03 | **A start correction with an unchanged value** is not a no-op: the old segment is retracted and the new segment covers the earlier start (F05.1 counterexample) |
| A2-H-04 | **An older-segment correction** whose content equals a *different* segment's head is still written (F05.1) |
| A2-H-05 | A retraction removes the segment from selection; the observation rows remain |
| A2-H-06 | A loader attempt with `ordering_generation <> 1` is rejected |
| A2-H-07 | `lastVerifiedAt` for two segments of one identity reflects each segment's own batch (F11.1) |
| A2-H-08 | Determinism: two identical requests give byte-identical `data` (excluding `generatedAt`) |

### 8.6 Rights denial (fail closed) [DB]

| ID | Requirement |
| --- | --- |
| A2-R-01 | Source `suspended`: every observation from it is `withheld_by_licence`; its IPOs disappear from lists and return 404 |
| A2-R-02 | Licence outside its effective window: the same |
| A2-R-03 | No `allow` grant for the channel: withheld; grant only for a different channel: withheld |
| A2-R-04 | Grant only for `normalized_observation`: derived highlights are withheld; raw fields are visible (representation enforcement) |
| A2-R-05 | Active `deny` overrides `allow` |
| A2-R-06 | `evidence_kind = 'provider_claim'`: withheld |
| A2-R-07 | `retention_kind = 'days'` expired: withheld; `retention_days` NULL with `days` kind: rejected by `CHECK` |
| A2-R-08 | Revoked grant generation, then a new identical grant: readable again (4.9 decision) |
| A2-R-09 | Withheld fields carry no hint: no value, provenance, timestamps or source ids; `total` excludes withheld catalogue rows |
| A2-R-10 | Rights evaluation is impossible (in the test, the API's `EXECUTE` on `readable()` is removed): 503 `rights-unavailable`, never data |
| A2-R-11 | No catalogue grant: the IPO is 404 and identical to a nonexistent id (same body apart from the request id) |

### 8.7 API contract

| ID | Requirement |
| --- | --- |
| A2-API-01 | Every endpoint: unauthenticated 401; wrong identity 403; `Origin` 403; only GET (other methods 404 per existing default deny); `Cache-Control: no-store` |
| A2-API-02 | Real Zod validators from `packages/research-contracts` validate **actual** responses for every endpoint and fixture IPO. Mutation-negative tests: dropping a required field, an impossible date, a negative unsigned price, a float ratio or a wrong `display` each fail validation |
| A2-API-03 | Query bounds: every parameter's limits, unknown or duplicate parameters 400, `q` empty 400, `pageSize` 51 400, out-of-range page 200 empty with the true `total` |
| A2-API-04 | `invalid-cursor` for malformed and foreign cursors; cursor pagination over GMP is complete and gap-free |
| A2-API-06 | **Overall separation:** a dataset with only `subscription.overall_times` gives every category `unavailable / no_observation` and `overall` available; no response places `overall` inside `latest`, `matrix` or `categories` |
| A2-API-07 | **GMP switch:** with no usable GMP grant, `/gmp` is 404 `gmp-not-available` for every IPO and highlights return `gmpAvailability: "not_available"`; with the grant, signed values round-trip |
| A2-API-05 | Response cap: a synthetic oversized response gives 500 `response-too-large` |

### 8.8 Frontend compatibility (pure adapter tests; no web change in 2A.2)

| ID | Requirement |
| --- | --- |
| A2-C-01 | For every fixture IPO, adapter(API) yields data equal to the fixture, apart from `asOf` and the enumerated 19 clock-bounded values (rendered as unavailable). Any other difference fails. |
| A2-C-02 | `selectLatestPriceBand(adapter revisions)` equals the API's current band for all 20 IPOs |
| A2-C-03 | Homepage highlights equal the existing `snapshotData.ts` outputs for the fixtures, apart from the enumerated clock-bounded values |
| A2-C-04 | Explorer: for a grid of filter, search, sort and page combinations, adapter results equal `filterIpos → sortIpos → paginate` on the fixtures |

### 8.9 Exclusions are real

| ID | Requirement |
| --- | --- |
| A2-X-01 | No route other than those in 5.2; no non-GET method; no network egress code; no non-synthetic data mode accepted at startup |

### 8.10 Acceptance criteria for 2A.2-F

1. Every item in 8.1 to 8.9 passes, with evidence (commands, counts, PostgreSQL 17 version).
2. Mutation checks show that the A2-H, A2-R and A2-API-02 tests fail when the protection they test is removed.
3. Full-workspace checks pass: typecheck, lint, unit, integration, builds, audit, boundaries.
4. Independent Codex review approves; owner acceptance is recorded.

---

## 9. Outstanding owner decisions (none is taken here)

| ID | Decision | Recommendation |
| --- | --- | --- |
| O-1 | Adopt 2A.2-F as the Stage 2A.2 scope (a scope change against Revision 3; SD-01/SD-07 equivalents name this document's commit as the baseline) | Approve after Codex review |
| O-2 | G0 for the synthetic slice: SD-01, SD-02 (your redesign visual acceptance is still pending), SD-03, SD-08 (in principle), SD-15 | Decide |
| O-3 | Provision the cluster-level roles in 3.3 (three `NOLOGIN` roles and two login identities; local only), and adopt its ownership, `SECURITY DEFINER` and runtime-identity rules (amendment B) | Approve; it removes the superuser from every runtime path |
| O-4 | New package `packages/research-contracts`, and dependencies (SD-04/SD-06): no new runtime dependency beyond existing `zod`, `pg`, `fastify` is expected; any addition is reported first | Approve the package; no new dependencies |
| O-5 | **Fixture as-of issue:** clock-bounded selection with no fixture change (reconciliation 2.6), or a later, separately authorized fixture correction | Clock-bounded selection (fixtures unchanged, per the current instruction) |
| O-6 | Synthetic slugs: `synthetic-<fixture id>` in the API, with the web keeping `/ipos/<fixture id>` URLs via the adapter | Approve |
| O-7 | 2A.4 gate condition: the frontend must gain `suspended`, `withdrawn` and `unknown` before any non-fixture data can reach it | Approve as a GB-entry condition |
| O-8 | Shared contract changes before 2A.4 (SD-09-type): strict `parseInstant` (MT-01) and a signed money type for GMP in `packages/contracts` | Approve; **required for release C1 (2A.4)**, not for 2A.2 |
| O-9 | Accept the prohibitions in section 2.2 as binding until each deferred capability is separately designed and approved | Approve |
| O-10 | R2 remains a pending 2A.1 decision and is not changed by this proposal | Decide separately |

---

## 10. Codex design-review handoff

**Review target.** This file at the commit that adds it, with baseline `32e30be`. Read with Revision 3 and the Revision 3 review.

**Please verify:**

1. The deferral prohibitions (2.2) cover every workflow that would need F03.1, F03.2 (cache and backup), F06 (workers), F10, F11.2/F11.3 and F05 Q3, and the API surface (5.2) exposes none of them.
2. The lifecycle transition table (4.6) is complete, has no ambiguous row, and the `unknown` resolution rule is sound.
3. The idempotency definition (4.4) defeats the Revision 3 F05.1 counterexamples, and the tests A2-H-03/A2-H-04 are sufficient.
4. The rights predicate (4.9) is fail-closed, has no NULL loophole, and gives representation-correct outcomes for derived highlights and catalogue rows.
5. The loader transaction protocol (F06 row in 7.1) is realizable in PostgreSQL 17 as specified: caller-owned transaction, single call, clock last.
6. The frontend mapping (section 6) is lossless for the fixtures and fails closed for every state the frontend cannot represent.
7. The fixture defect (4.12) is correctly characterized, and the recommended remedy is acceptable.
8. The acceptance set (section 8) is sufficient as the normative 2A.2-F exit (F13).

**Expected outputs:** APPROVE or REQUEST CHANGES for 2A.2-F as a design baseline; findings by severity. Approval of the design would still need the owner decisions in section 9 and a separate GA-entry implementation authorization.
