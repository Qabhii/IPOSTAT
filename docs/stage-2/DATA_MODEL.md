# Stage 2 — data model (PROPOSED)

**Status:** PROPOSED design for review. This is not a migration: no schema has been created and no database is authorized (D04). PostgreSQL is the approved canonical store in principle (D14), but no runtime exists.

## 1. Principles

1. **Observations, not overwrites.** A fact received from a source is stored as an immutable observation row. A correction is a new row that **supersedes** the old one. Nothing is updated in place except bookkeeping columns (`superseded_by`, `status`).
2. **Two clocks per value.** *Source time* is when the source says the value was true or published. *Recorded time* is when we ingested it. This lets us answer both "what was the subscription at 17:00 on day 3?" and "what did IPO STAT show on 5 Nov?".
3. **Provenance on every row:** source, source record reference, ingestion run, and licence version in force.
4. **Explicit value state.** A value is never `NULL`-means-something. Each fact carries a `value_state` (section 3), so *unavailable*, *not applicable* and *zero* can't be confused.
5. **Exact units.**
   - Money is `BIGINT` paise. Share counts are `BIGINT`.
   - Multiples and percentages are `NUMERIC` with stated scale, never float.
   - Market dates are `DATE` (Asia/Kolkata calendar dates). Instants are `TIMESTAMPTZ` (stored UTC).
6. **Current view is derived.** "What we show now" is computed from the observations by source precedence (section 5), in SQL views or materialized tables, so it can always be rebuilt.
7. **Existing contracts are untouched.** `packages/contracts` (synthetic, Stage 1) is unchanged. Stage 2 contracts are new and versioned (`API_CONTRACTS.md` section 1).

## 2. Entities

```mermaid
erDiagram
    SOURCE ||--o{ SOURCE_LICENCE : "terms versions"
    SOURCE ||--o{ INGESTION_RUN : runs
    INGESTION_RUN ||--o{ RAW_PAYLOAD : "fetched (if licence allows)"
    INGESTION_RUN ||--o{ OBSERVATION_ROWS : produced
    ISSUER ||--o{ IPO : issues
    IPO ||--o{ IPO_IDENTIFIER : "symbols, ISIN, vendor ids"
    IPO ||--o{ IPO_EVENT_DATE : dates
    IPO ||--o{ PRICE_BAND_OBS : "price band and final price"
    IPO ||--o{ ISSUE_STRUCTURE_OBS : "size, fresh/OFS, reservations"
    IPO ||--o{ LOT_SIZE_OBS : lot
    IPO ||--o{ SUBSCRIPTION_OBS : "by category and day"
    IPO ||--o{ GMP_OBS : "unofficial (if approved)"
    IPO ||--o{ LISTING_RESULT_OBS : "per exchange"
    IPO ||--o{ OFFER_DOCUMENT : "DRHP, RHP, prospectus, BoA"
    ISSUER ||--o{ FINANCIAL_PERIOD_OBS : "restated financials"
    OBSERVATION_ROWS ||--o{ DATA_CONFLICT : "disagreements"
    INGESTION_RUN ||--o{ QUARANTINE_RECORD : "rejected input"
```

`OBSERVATION_ROWS` stands for every `*_OBS` table; each carries the common columns in section 4.

### 2.1 Reference and catalogue tables

| Table | Key columns | Notes |
| --- | --- | --- |
| `source` | `id`, `code`, `name`, `kind` (`official_regulator`, `official_exchange`, `licensed_vendor`, `aggregator`, `manual_official_extract`), `status` (`proposed`, `approved`, `suspended`, `retired`), `approval_ref` | One row per approved source in the D05 register. Adapters refuse to run for a source not in `approved`. |
| `source_licence` | `source_id`, `version`, `effective_from/to`, `terms_ref` (document location, not content), `permits_display`, `permits_storage`, `retention_days`, `permits_derived_stats`, `attribution_text`, `approved_by_ref` | Rights are data. The display and API layers check them, e.g. hiding a source's values if `permits_display` is false. |
| `issuer` | `id`, `legal_name`, `former_names[]`, `cin` (if available), `sector_code`, `sector_scheme` | Sector scheme to be chosen (exchange industry classification, if licensed). |
| `ipo` | `id` (UUID), `slug`, `issuer_id`, `board` (`mainboard`, `sme`), `issue_method` (`book_built`, `fixed_price`), `created_at` | Stable internal identity. Status is **not** stored here; it is derived (section 6). |
| `ipo_identifier` | `ipo_id`, `scheme` (`nse_symbol`, `bse_scrip_code`, `isin`, `vendor:<code>`), `value`, `valid_from/to`, `source_id` | Cross-source matching. Uniqueness is per (scheme, value, validity range). |
| `offer_document` | `ipo_id`, `kind` (`drhp`, `rhp`, `prospectus`, `addendum`, `basis_of_allotment`, `anchor_allocation`), `url`, `published_on`, `source_id`, `content_hash` (if fetched under licence) | We link to official URLs; no rehosting by default. |

### 2.2 Observation tables (all carry the section 4 columns)

| Table | Value columns |
| --- | --- |
| `ipo_event_date_obs` | `event` (`drhp_filed`, `rhp_filed`, `anchor_bid`, `open`, `close`, `allotment`, `refund`, `demat_credit`, `listing`), `event_date DATE`, `date_certainty` (`confirmed`, `tentative`, `estimated`) |
| `price_band_obs` | `price_low_paise`, `price_high_paise`, `final_issue_price_paise` (nullable with state), `face_value_paise`, `employee_discount_paise`, `retail_discount_paise` |
| `issue_structure_obs` | `fresh_shares`, `fresh_amount_paise`, `ofs_shares`, `ofs_amount_paise`, `total_shares`, `total_amount_paise`, `amount_basis` (`upper_band`, `final_price`), and reservation percentages per category (`NUMERIC(6,3)`) |
| `lot_size_obs` | `lot_shares`, `min_lots`, `max_retail_lots` (where disclosed) |
| `subscription_obs` | `category` (`qib`, `qib_ex_anchor`, `nii`, `bnii`, `snii`, `retail`, `employee`, `shareholder`, `policyholder`, `other`, `total`), `bid_day` (1..n, nullable for final), `is_final`, `shares_offered`, `shares_bid`, `times NUMERIC(14,4)`, `basis` (`exchange_consolidated`, `nse_only`, `bse_only`) |
| `gmp_obs` | `gmp_paise` (signed), `observed_at`; plus a fixed `indicator_class = 'unofficial'`. Created only if a GMP source is approved. |
| `listing_result_obs` | `exchange`, `listing_date`, `issue_price_paise`, `open_paise`, `high_paise`, `low_paise`, `close_paise`, `volume_shares` (if licensed) |
| `financial_period_obs` | `issuer_id`, `period_end DATE`, `period_kind` (`fy`, `h1`, `9m`, `q`, `stub`), `months`, `basis` (`consolidated`, `standalone`), `restated BOOL`, `revenue_paise`, `total_income_paise`, `pat_paise`, `eps_basic_paise`, `eps_diluted_paise`, `net_worth_paise`, `ronw_pct`, `total_borrowings_paise`, `document_id` |

**Overflow note.** The largest Indian IPOs are in the tens of thousands of crore (e.g. ₹30,000 crore = 3 × 10^14 paise). That fits `BIGINT`, and is below JavaScript's `Number.MAX_SAFE_INTEGER` (≈ 9 × 10^15) but too close for comfort. API contracts therefore send **amounts** as decimal-integer strings, while per-share **prices** may remain numbers (`API_CONTRACTS.md` section 3).

### 2.3 Operations tables

| Table | Purpose |
| --- | --- |
| `ingestion_run` | One per job execution: `source_id`, `job_kind` (`refresh_upcoming`, `refresh_open`, `backfill_range`, …), `params` (bounded, no secrets), `started_at`, `finished_at`, `status`, counts (fetched, accepted, unchanged, superseded, quarantined), `error_class` (no payloads) |
| `raw_payload` | **Only if `permits_storage`**: `run_id`, `endpoint_template`, `fetched_at`, `http_status`, `content_hash`, `storage_ref`, `retention_until`. Otherwise only the hash and size are kept, for idempotency. |
| `quarantine_record` | Input that failed validation: `run_id`, `source_record_ref`, `rule_failed`, `field`, `redacted_excerpt` (operator-only), `resolved_at`, `resolution` |
| `data_conflict` | Two active observations for the same fact that disagree beyond tolerance: `fact_key`, `obs_a`, `obs_b`, `difference`, `detected_at`, `resolution` (`precedence_applied`, `manual_review`, `source_corrected`) |
| `provider_health` | Rolling per-source status: last success, consecutive failures, rate-limit headroom, circuit state |
| `job` / `outbox` | Postgres-backed job queue and outbox (D16); the engine choice is a pending decision (`ARCHITECTURE.md` section 7) |

## 3. Value state

Every observation row has `value_state` with one of:

| State | Meaning | Value columns |
| --- | --- | --- |
| `available` | A real value, including a real **zero** | populated |
| `not_disclosed` | The source says it isn't published yet (e.g. final price before pricing) | NULL |
| `not_applicable` | Doesn't apply (no employee quota) | NULL |
| `unavailable` | We tried and couldn't obtain it (source gap or error) | NULL, with `reason` |
| `withheld_by_licence` | We have it but aren't permitted to show it | NULL in API output; the stored value is governed by the licence |

A check constraint enforces "value columns non-NULL if and only if `available`". **Stale** is not stored: it is computed at read time from `source_time` and the freshness policy (section 9).

Each row also has an **`assertion_class`** (`official_disclosure`, `confirmed_result`, `third_party_observation`, `unofficial_indicator`), mapping to the product classes in `PRODUCT_REQUIREMENTS.md` section 5. Date certainty (`tentative`, `estimated`) lives on the date tables.

## 4. Common observation columns and revision rules

```text
id                  UUID primary key
ipo_id              FK (or issuer_id for financials)
source_id           FK source
source_record_ref   text: the source's own id or URL for this record (bounded length)
source_time         timestamptz: when the source says the value was true or published (NOT NULL;
                    when the source only gives a date, it is stored as 00:00 IST and flagged
                    source_time_precision = 'date')
recorded_at         timestamptz default now(): our ingestion time
ingestion_run_id    FK ingestion_run
licence_version     FK source_licence version in force
value_state         enum (section 3)
assertion_class     enum (section 3)
content_hash        hash of the normalized value columns, for idempotency
status              'active' | 'superseded' | 'retracted'
superseded_by       UUID, nullable
supersedes          UUID, nullable
quality_flags       text[] (e.g. 'manually_reviewed', 'reconciled_with_official')
```

**Idempotency key:** `(source_id, fact_key, source_time, content_hash)`, with a unique index. Here `fact_key` is the logical identity of the fact, for example `(ipo_id, 'subscription', category, bid_day, basis)`. Re-ingesting the same payload is a no-op.

**Revision rule.** A new observation with the same `(source_id, fact_key)` and a different `content_hash`:
- with a newer `source_time`, it becomes active and supersedes the previous one;
- with an older `source_time`, it is stored as historical and does not supersede.

Retractions (the source deletes a record) set `status = 'retracted'`; nothing is deleted.

## 5. Source precedence and conflicts

For each fact family, a precedence list chooses the displayed value among active observations:

| Fact family | Precedence (highest first) |
| --- | --- |
| Offer terms (price band, lot, structure, dates) | official exchange notice or offer document (official source, or manual official extract) → licensed vendor → aggregator |
| Final subscription | exchange-published final figures → licensed vendor |
| Intraday / day-wise subscription | exchange (if licensed) → licensed vendor; the newest `source_time` wins within the same source |
| Listing results | exchange data (if licensed) → licensed vendor |
| Financials | offer document (restated) → licensed vendor |
| GMP | only approved GMP sources; never mixed with official data |

Disagreements beyond a tolerance (exact match for prices, lots and dates; a documented tolerance for subscription multiples, because of rounding) create a `data_conflict` row. The displayed value follows precedence; the conflict is visible to operators and optionally flagged on the page.

## 6. Derived lifecycle status

The status is computed from the active, highest-precedence observations, evaluated against today's date in Asia/Kolkata:

| Status | Rule |
| --- | --- |
| `withdrawn` / `postponed` | An official notice of withdrawal or postponement is active |
| `listed` | A `listing` date ≤ today with `date_certainty = confirmed`, or a listing result exists |
| `closed` | `close` ≤ today < listing (or listing unknown) |
| `open` | `open` ≤ today ≤ `close` |
| `upcoming` | `open` is known (confirmed or tentative) and > today |
| `announced` | Only a filing (DRHP/RHP) or an announcement exists, with no open date |

The rule is versioned and unit-tested with table-driven cases, including market holidays and same-day transitions.

## 7. Derived metrics (documented formulas)

All are computed in integer or `NUMERIC` arithmetic. The rounding mode (half-even) and display precision are stated in the API field registry.

| Metric | Formula | Undefined when |
| --- | --- | --- |
| Minimum investment | `lot_shares × min_lots × price_high_paise` (or final price once known; the basis is labelled) | lot or price not `available` |
| Listing gain at open (%) | `(open − issue_price) / issue_price × 100` | either missing; issue price must be the **final** issue price |
| Listing gain at close (%) | `(close − issue_price) / issue_price × 100` | same |
| Market cap at upper band | `post_issue_shares × price_high` | post-issue shares not disclosed |
| P/E at upper band | `price_high / eps_diluted` of the latest full financial year (restated, same basis as shown) | EPS ≤ 0 → "Not meaningful"; no full-year EPS → "Not available" |
| Subscription multiple | from the source: `shares_bid / shares_offered` by category. We store the source's figure and check it against the raw counts when both exist (tolerance documented). | |

The employee or retail discount is **not** applied to the listing-gain issue price; that convention must be stated on the page.

## 8. Comparison field registry

The comparison engine uses a registry (data, not code branches). Each entry has:

```text
field_id, group, label, unit, definition (plain text shown in UI),
source_fact (table + selector), period_rule (e.g. "latest full FY, restated"),
comparability_rule (e.g. "same basis; same period length; EPS > 0"),
precision, assertion_classes_allowed, disclaimer_id (e.g. GMP)
```

When the selected IPOs can't satisfy a comparability rule, for example one has consolidated FY2025 and another standalone FY2024, each cell shows its own value with its period and basis. The row is then marked **"Not directly comparable"** with the reason. Nothing is normalized or extrapolated to force a match.

## 9. Freshness policy (proposed thresholds; owner approval needed, D06)

| Fact | Stale after | Rationale |
| --- | --- | --- |
| Subscription while the issue is open | 1 trading hour, or the source's documented update interval if longer | Updates during bidding |
| Upcoming or announced issue details | 24 h | Changes occasionally |
| Listing results, financials, final subscription | Never stale once `confirmed_result` or `official_disclosure` and final | Historical facts |
| GMP (if approved) | 24 h | Unofficial; daily cadence typical |

## 10. Retention and history

- Observations are kept indefinitely **unless** a source licence limits retention (`source_licence.retention_days`). A licence-expiry job then removes or withholds that source's values and records the action. Retention policy needs owner approval (D10).
- `raw_payload` is kept only where permitted, and never longer than the licence allows.
- Backups follow the same licence constraints (to be specified with D10).

## 11. Open questions

1. Sector classification scheme and whether it is licensed (exchange industry classification vs vendor taxonomy).
2. Whether manual extraction from offer documents (by an operator, with a review step) is an approved source type, given that DRHP/RHP are public regulatory filings. This needs legal confirmation of reuse rights (`SECURITY_AND_LICENSING.md` section 4).
3. Exact tolerance for subscription-multiple conflicts.
4. Whether to model SME and Mainboard reservation categories in one enum (proposed) or separately.
