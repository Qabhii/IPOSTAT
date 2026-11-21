# IPO STAT research MVP: requirements freeze proposal

**Status: PROPOSED. Not frozen until the owner approves.** Prepared by Claude on 2026-11-20 (Asia/Kolkata), from the owner instruction "IPO STAT — RESEARCH MVP REQUIREMENTS FREEZE" (requirements consolidation and planning only).

**Baseline:** commit `32e30be`, plus the Revision 4 proposal `docs/stage-2/REVISION_4_STAGE_2A2_FOCUSED_DESIGN.md`. Both documents and the reconciliation were committed for independent review in `b466009`; committed means recorded as a proposal, not approved.

This document approves nothing. In particular it does not:

- accept Stage 2A.1;
- approve Revision 4;
- authorize any implementation, migration, provider or deployment;
- assert that any data rights exist.

The word "freeze" below means **"proposed for the owner to freeze"**.

**Inputs:**

- `docs/PRODUCT_SPEC.md` (P01–P11).
- `docs/stage-2/PRODUCT_REQUIREMENTS.md` (S2-PR-01..32).
- The Revision 3 design and its Codex review.
- The Revision 4 focused proposal.
- The frontend inventory: every value comes from `packages/contracts/src/fixtures.ts`; no fetch path exists (VERIFIED 2026-11-20).
- The backend: `apps/api` has health routes only and an empty `ipostat` schema (VERIFIED).

---

## 0. Reconciliation notice (2026-11-21, PROPOSED)

This document was amended to agree with `docs/stage-2/MVP_REVISION4_RECONCILIATION.md`. Where they differ, the reconciliation applies. In particular:

- **Two MVPs.** The **Synthetic Engineering MVP (SE-MVP)** is release A plus release C1. The **Licensed Real-Data MVP (LR-MVP)** is release B plus release C2, then release D for a public launch.
- **The authoritative acceptance criteria** are in reconciliation section 4.
- **The availability-state model** is reconciliation section 2.1.

Every owner decision remains PENDING.

## 1. Frozen P0 scope proposal

### 1.1 Definition of the MVP

The MVP is a public, read-only Indian IPO research site for Mainboard and SME issues. It:

1. lists IPOs and their lifecycle status;
2. shows one IPO's core issue facts (price band with its revisions, lot size, issue size, dates, exchanges);
3. shows category-wise subscription;

with **every value carrying its source, as-of time and availability state**. It runs first on synthetic data and later on data from an authorized source, with **no change to its features**, only to the data mode.

The product boundaries in `PRODUCT_REQUIREMENTS.md` section 6 apply unchanged. There are no applications, trading, payments, advice, rankings or predictions.

### 1.2 Feature classification

P0 = required for MVP; P1 = next release; P2 = future. The **Basis** column gives the reason.

| Feature | Class | Basis |
| --- | --- | --- |
| **IPO catalogue** (name, board, exchanges, issue method) | **P0** | The core entity; every page depends on it |
| **IPO lifecycle** (9 derived statuses; tentative dates labelled) | **P0** | S2-PR-02/04 (M). The frontend shows status today. The allotment/listing-progress stage (`postCloseStage`) is **P1** (reconciliation I-11; decision MVP-D-11, PENDING). |
| **IPO Explorer** (board and status filters, name search, sort by name/open/close date, pagination) | **P0** | It exists in the frontend; S2-PR-01 (M) |
| Explorer filters for year, exchange, sector, issue-size range; `/upcoming` and `/history` views | P1 | S2-PR-01/03 extras. Not needed for a usable first release. |
| **IPO Detail** (issue facts, status, dates, sources and freshness) | **P0** | It exists in the frontend; S2-PR-05/12 (M) |
| **Price bands** (current band plus revision history) | **P0** | It exists in the frontend; S2-PR-05/13 |
| **Lot sizes** | **P0** | It exists in the frontend; S2-PR-05 |
| Minimum investment (lot × upper band, derived and labelled) | P1 | Needs a `derived_value` grant and a methodology entry |
| **Issue size** (total issue amount) | **P0** | S2-PR-05/06 (M). The basic fact researchers look for. **Not in the current frontend.** |
| Issue structure (fresh/OFS split, reservations, anchor portion, employee discount) | P1 | S2-PR-06 remainder. More fields and more rights. |
| **Subscription by category** | **P0 capability, in both MVPs** | It exists in the frontend; S2-PR-07. Licensed category-level data is conditional on L-2. The unavailable behavior is defined, and an **overall figure is never presented as a category** (reconciliation 2.4). The fallback is decision MVP-D-3 (PENDING). |
| **GMP capability**: data model, API, UI including signed values, unofficial labelling, system-level availability | **P0, in both MVPs** | The frontend shows GMP today (reconciliation 2.3) |
| Real GMP observations | **Conditional on verified usage rights (L-3)**; not a dependency of either MVP | S2-PR-08 (S). **No acceptable source has been found** (`DATA_SOURCE_EVALUATION.md`). Synthetic GMP stays in synthetic mode only. |
| Listing performance (listing-day open/close/high/low, listing gain) | P1 | S2-PR-09 (M in Revision 3), but it needs exchange trading-data rights. Not needed for current or upcoming research. |
| Official offer-document links (DRHP/RHP/prospectus) | P1 | S2-PR-11. Linking is permitted by SEBI's terms (`DATA_SOURCE_EVALUATION.md`), but it is new UI and data. |
| Revision-history view (all fields) | P1 | S2-PR-13. The P0 slice covers price-band history only. |
| IPO comparison (dynamic, 2–4 IPOs) | P1 | S2-PR-14..17. Needs a metric registry. |
| Pinned or reproducible comparisons | P2 | S2-PR-31. F10 is unresolved. |
| Company financial information (revenue, PAT, EPS, P/E) | P2 | S2-PR-10 (S). Needs a financials licence or SEBI permission (U7), signed money for EPS, and "not meaningful" handling. |
| Historical analytics (subscription distributions, listing trends) | P2 | S2-PR-18..20. Needs historical rights, backfill completeness (F11) and D06 methodology. |
| Alerts and watchlists | P2 | P09. Needs identity (D07), notifications (D08) and personal data governance (D10). |

**Cross-cutting P0 requirements (all releases):**

- **Availability states:** exactly the model in reconciliation 2.1: four stored states, five delivered states, attributes kept separate. Zero is never used for missing.
- **Per-value source and as-of time,** and page-level freshness (S2-PR-12, S2-PR-22).
- **Rights fail closed** (S2-PR-30), **synthetic data never mixed with real** (S2-PR-26), **existing visual identity and accessibility kept** (S2-PR-25).
- **Methodology and disclaimers page or section:** GMP is unofficial; no advice; synthetic labelling.

---

## 2. P1 / P2 backlog

| ID | Item | Class | Main dependency |
| --- | --- | --- | --- |
| BL-01 | Explorer filters: year, exchange, sector, issue-size range | P1 | Sector taxonomy rights; P0 issue size |
| BL-02 | `/ipos/upcoming` and `/ipos/history` views | P1 | P0 lifecycle |
| BL-03 | Minimum investment (derived) | P1 | `derived_value` grant; metric registry entry |
| BL-04 | Issue structure (fresh/OFS, reservations, anchor, employee discount) | P1 | Field rights; offer-document extraction policy |
| BL-05 | Real GMP observations from a licensed source (the capability is already P0) | Conditional | An approved GMP source with verified display rights (L-3); D06 methodology |
| BL-06 | Listing performance (per exchange) | P1 | Exchange trading-data rights; `trading_confirmed` evidence |
| BL-07 | Offer-document links | P1 | Allow-listed official domains; link only |
| BL-08 | General revision history view | P1 | P0 observation model (already supports it) |
| BL-09 | Dynamic comparison (2–4 IPOs) with a metric registry | P1 | SD-13; comparability rules |
| BL-10 | Day-wise subscription matrix (all cut-offs) | P1 | Source supplies day-wise data; P0 stores it already |
| BL-11 | Pinned comparisons | P2 | F10 resolution |
| BL-12 | Company financials and ratios | P2 | Financials licence or SEBI permission; signed money for EPS (F12) |
| BL-13 | Historical subscription and listing analytics with coverage | P2 | Historical rights, backfill (F11), D06 |
| BL-14 | Watchlists, saved filters, alerts | P2 | D07, D08, D10, identity milestone |
| BL-15 | Listed-stock research and dividends (P05) | P2 | Separate product approval |

---

## 3. Data field inventory (P0)

**Conventions for every field:**

- Stored as an append-only observation with provenance: source, authority, class, certainty for dates, published and recorded times (Revision 4, 4.3).
- Delivered in the `Field<V>` envelope.
- Retained in synthetic mode for the life of the dataset. In licensed mode, retention is **bounded by the licence's `retention_days`**: no grant means no retention, and purge is required. That purge capability is a **release B blocker** (section 6).
- Refresh targets are **PROPOSED, PENDING D06/SD-10**.

Missing-data behavior below follows reconciliation 2.1: `not_disclosed` only when a source asserts it; otherwise `unavailable / no_observation` (or `not_yet_valid`).

| Field id | Feature | Type (DB / API) | Validation | Source requirement | Refresh (licensed, proposed) | Missing-data behavior | Provenance | Licensing dependency |
| --- | --- | --- | --- | --- | --- | --- | --- | --- |
| `ipo.display_name` | Catalogue | text / string | 1..200 characters; NFC; synthetic names end "(synthetic)" | Catalogue grant (`catalogue_entry`) | Daily; on announcement | No catalogue grant: IPO absent (404, no hint) | Catalogue row source | L-1 |
| `ipo.board` | Catalogue | enum / `"mainboard"\|"sme"` | Enum | Same | Daily | Required; a record without it is quarantined | Same | L-1 |
| `ipo.issue_method` | Catalogue | enum / `"book_built"\|"fixed_price"` | Enum | Same | Daily | `unavailable` | Same | L-1 |
| `ipo.exchanges` (catalogue column) | Catalogue | text[] / string[] | Subset of {NSE, BSE, NSE_EMERGE, BSE_SME}; consistent with board | Same | Daily | Empty list = unavailable (labelled) | Same | L-1 |
| `schedule.open_date`, `schedule.close_date` | Lifecycle, Explorer, Detail | date / `Field<IstDate>` | Real calendar date; close ≥ open; `certainty` required (confirmed/tentative/estimated) | Issue calendar | Daily; on revision | `not_disclosed` before the issuer announces; tentative values labelled | Per observation | L-1 |
| `schedule.listing_date` | Lifecycle, Detail | date / `Field<IstDate>` | As above; ≥ close | Issue calendar | Daily | `not_disclosed`; tentative labelled | Per observation | L-1 |
| Lifecycle events (`announced` … `trading_confirmed`) | Lifecycle | event rows / `IpoStatus` | Fold rules (Revision 4, 4.6); `listed` needs trading evidence | Exchange or vendor notices | On event; daily sweep | No events: status `unknown` with a reason | Event source and authority rank | L-1; `trading_confirmed` may need exchange rights (L-4) |
| `price_band.low`, `price_band.high` | Price bands | BIGINT paise / `PricePaise` | Exact decimal-to-paise; > 0; low ≤ high; both or neither | Issue announcement | On announcement and revision; hourly while upcoming (target) | `not_disclosed` before pricing; never 0 | Per segment revision | L-1 |
| `lot.shares` | Lot sizes | BIGINT / `Count` | Integer ≥ 1 | Issue announcement | On announcement | `not_disclosed` | Per observation | L-1 |
| `issue.total_amount` | Issue size | BIGINT paise / `AmountPaise` (string) | Exact; > 0; ≤ 10^17; INR only | Issue announcement or offer document | On announcement; on final pricing | `not_disclosed` before pricing (a size may be shown as an upper-band figure only if the source says so, labelled `tentative`) | Per observation; certainty | L-1 |
| `subscription.times` (dimension: category; series: cut-off) | Subscription | NUMERIC / `Ratio` (string, scale 2) | ≥ 0, finite; category in the IPO's assigned scheme; cut-off date or instant ≤ now | Exchange-consolidated category data | Every 30–60 min while open (target; 1 trading-hour staleness); final after close | `unavailable` / `not_yet_valid` before bidding; withheld if not licensed; never 0 | Per observation; `finality` set only by explicit source assertion | **L-2** |
| `subscription.shares_offered`, `subscription.shares_bid` | Subscription | BIGINT / `Count` | Integer ≥ 0 | Same | Same | `unavailable` | Same | L-2 |
| `subscription.overall_times` | Subscription (overall) | NUMERIC / `Ratio`, delivered only as `overall` | ≥ 0; series by cut-off; **no category dimension** | Exchange-consolidated or vendor overall | As subscription | `unavailable`; **never shown in a category slot; never derived from categories in P0** | Per observation | L-2 |
| `gmp.value` (P0 capability; real values conditional on L-3) | GMP | BIGINT paise signed / `SignedPricePaise` | Exact; signed | **None authorized** | n/a | **Real mode:** the section shows "Not available from an authorized source"; API 404 `gmp-not-available`. **Synthetic mode:** synthetic values, labelled. | n/a | **L-3** (blocks values, not the MVP) |
| `meta.sources[*].attribution` | Cross-cutting | text / string | Licence attribution text | Licence terms | On licence change | Attribution required by licence and missing: the source's data is withheld | Licence row | L-1 |

**Explicit non-P0 fields:** fresh/OFS, reservations, anchor, financials, listing prices, documents, GMP values in real mode. These are not stored and not displayed in the MVP.

---

## 4. API inventory

All routes are internal (`svc-web`, loopback or private), GET only, `no-store` until the cache-rights design exists. Errors follow the Revision 4 catalogue.

| Endpoint | Class | Serves | Delta versus Revision 4 |
| --- | --- | --- | --- |
| `GET /v1/ipos` | P0 | Explorer, homepage counts | **Adds `exchanges` and `issueSize: Field<AmountPaise>` to list items** |
| `GET /v1/ipos/{idOrSlug}` | P0 | Detail | **Adds `exchanges`, `issueMethod` (already present), `issueSize`, `dates.listing`, `certainty` labelling** |
| `GET /v1/ipos/{idOrSlug}/price-bands` | P0 | Detail band history | None |
| `GET /v1/ipos/{idOrSlug}/subscription` | P0 | Detail subscription | **Adds `sharesOffered`/`sharesBid` to the matrix and a separate `overall`** |
| `GET /v1/ipos/{idOrSlug}/gmp` | P0 | Detail GMP section | **System-level availability rule** (reconciliation 2.3) |
| `GET /v1/research/highlights` | P0 | Homepage cards | **Adds `gmpAvailability`. With no GMP rights, the frontend renders "Not available from an authorized source".** |
| `GET /v1/sources` | P0 | Methodology and attribution | None |
| `GET /v1/health/*` | Existing | Operations | None |
| `GET /v1/ipos/upcoming`, `/history`; extra list filters | P1 | BL-01/02 | — |
| `GET /v1/ipos/{id}/revisions`, `/documents`, `/listing` | P1 | BL-06/07/08 | — |
| `GET /v1/compare`, `/v1/compare/fields` | P1 | BL-09 | — |
| `POST /v1/compare/snapshots`, `GET /v1/compare/snapshots/{id}` | P2 | BL-11 | — |
| `GET /v1/ipos/{id}/financials`, `/v1/stats/*` | P2 | BL-12/13 | — |

**Revision 4 has been amended** for these deltas (reconciliation 3.1; committed in `b466009` as a proposal, not accepted). Accepting the amendment is decision MVP-D-4 (PENDING).

---

## 5. Current implementation mapping (P0)

Status of the frontend and backend columns: VERIFIED against the repository on 2026-11-20.

| P0 requirement | Existing frontend | Existing backend | Missing database entity | Missing API | Missing analytics | Required tests (Revision 4 IDs or new) |
| --- | --- | --- | --- | --- | --- | --- |
| Catalogue | `IpoSummary` fixtures; name, type chip | None (`ipostat` schema empty) | `source`, `source_licence`, `rights_grant`, `ipo`, `field_definition` | `/v1/ipos`, `/v1/ipos/{id}` | None | A2-I-02/08, A2-R-01..11, A2-API-01..03 |
| Exchanges | **Not displayed** | None | `ipo.exchanges` catalogue column | Field on list and detail | None | New: board/exchange consistency DQ; UI test in release C |
| Lifecycle (9 statuses, tentative) | 4 stored statuses; no tentative label | None | `lifecycle_event`; schedule observations | `status` object | Status fold | A2-U-05, A2-DQ-09/13; new: tentative-label rendering (C) |
| Explorer | `/ipos` with filters, search, sort, pagination (in memory) | None | (as catalogue) | `/v1/ipos` query | Sort, filter, paginate in SQL | A2-API-03, A2-C-04 |
| Detail | `/ipos/[id]`, `IpoDetailSummary` | None | (as above) | `/v1/ipos/{id}` | Current band, latest values | A2-C-01, A2-H-08 |
| Price bands | `selectLatestPriceBand`, "As of" | None | `observation` (segments and revisions) | `/price-bands` | Current-band selection | A2-H-01..05, A2-C-02, A2-M-01 |
| Lot size | Displayed | None | `lot.shares` observation | Detail field | None | A2-DQ-02 |
| **Issue size** | **Not displayed** | None | `issue.total_amount` observation | List and detail field | None | New: AmountPaise exact-conversion vectors (27,870 crore = `"27870000000000"`); missing ≠ 0 |
| Subscription by category | `SubscriptionBreakdown` (flat retail/NII/QIB) | None | Scheme, category, partition, assignment; subscription observations | `/subscription` | Latest per category | A2-DQ-10, A2-U-04, A2-C-03 |
| GMP slot | Chart, table, homepage card (synthetic values) | None | `gmp.value` observation (synthetic only) | `/gmp`, highlights | Latest available; top-N | A2-M-02, A2-U-07; new: real-mode "Not available" rendering (C) |
| Per-value source and as-of | **Only a synthetic badge**; "As of" on band and subscription | None | Provenance columns; `ingest_batch` | `Field<V>` provenance, `meta.sources` | Freshness (stale) | A2-API-02; new: attribution and freshness UI (C) |
| Rights fail closed | n/a | Service auth only (VERIFIED) | Rights tables, `readable()` | All routes | n/a | A2-R-01..11 |
| Methodology and disclaimers | Static text in several places | None | `source.attribution_text` | `/v1/sources` | None | New: disclaimer presence on every page (C) |

**Implication.** Release C (frontend integration) is **more than a data-source switch**. Issue size, exchanges, the extended statuses, tentative labels and per-value attribution and freshness are new UI. Revision 4's "pages unchanged" adapter covers only the fields the frontend already shows.

---

## 6. Licensing blockers

No provider has granted anything. Every rights cell is NOT GRANTED (`DATA_SOURCE_EVALUATION.md`).

| ID | Blocker | Blocks | Unblocked by |
| --- | --- | --- | --- |
| L-1 | No executed licence for catalogue, calendar, price band, lot and issue size, with display, storage, retention and termination terms and upstream authority | Release B for all P0 fields | 2.L track: vendor quotes, a completed field-by-field rights matrix, executed terms or written confirmation; D05 entry; G3 |
| L-2 | **Category-wise subscription may not be licensable from the shortlisted vendors.** CMOTS's listed fields and ipoalerts' documentation show no category-wise subscription (`DATA_SOURCE_EVALUATION.md:127`, `:149`). IPO Guru publishes a category schema, but its API and site terms conflict and it is not recommended as primary (`:7`, section on IPO Guru). | P0 subscription in release B | An exchange licence (NSE/BSE data products) or a vendor that has it; **otherwise an owner scope change** (overall-only, or "Not available") |
| L-3 | **No acceptable GMP source** (GMP sites and scrapers excluded) | GMP values in real mode (P1) | A source with explicit commercial display rights plus D06 methodology. **Not an MVP blocker**: the P0 behavior is "Not available". |
| L-4 | Trading-commencement evidence for `listed` may need exchange data | Correct `listed` status in release B | Exchange data rights, or an approved alternative evidence rule (owner and Codex decision) |
| L-5 | Purge and retention enforcement (F03.1, revocation durability and restore) is deferred in Revision 4 | Release B (any licensed data held with limited retention) | Design, review and implementation of purge, revocation and restore before G3 |
| L-6 | Legal review of disclaimers and of SEBI research-analyst / investment-adviser boundaries | Release D | Qualified legal review (`PRODUCT_REQUIREMENTS.md` section 6) |

---

## 7. Dependency map

```mermaid
flowchart TD
  A1[2A.1 accepted: Codex review + owner] --> G0[G0 synthetic baseline: SD-01/02/03/08/15]
  R4[Revision 4 + P0 amendment: Codex design review] --> G0
  G0 --> GA[GA-entry: SD-04..07, 09, 11..14 for 2A.2-F]
  GA --> RA[Release A: synthetic backend MVP]
  RA --> GB[GB-entry: SD-17 frontend integration]
  FC[Shared-contract changes: strict dates, signed money, statuses - O-7/O-8] --> GB
  GB --> RC1[Release C1: frontend on API, synthetic mode]
  LT[2.L licensing track: L-1, L-2 - can start now] --> G3[G3 bounded staging import]
  PUR[Purge, revocation, restore design: L-5] --> G3
  RA --> G3
  G3 --> RB[Release B: authorized real data, staging only]
  RB --> G4[G4 backfill if needed]
  RB --> RC2[Release C2: frontend real mode, staging]
  RC1 --> RC2
  RC2 --> RD[Release D: production launch - G5]
  LEG[Legal review L-6] --> RD
  OPS[CI, secrets, backups, least-privilege roles, capacity evidence, deployment approval] --> RD
```

---

## 8. Release boundaries and acceptance criteria

**Superseded.** The authoritative criteria are reconciliation section 4: SE-MVP = A + C1; LR-MVP = B + C2; D is the public launch. The text below is kept for history.

### A. Synthetic backend MVP

- **Contents:** Revision 4 (2A.2-F) plus the P0 amendment: issue size, exchanges, listing date and certainty. Synthetic data only; no frontend change.
- **Acceptance:**
  - (1) Every Revision 4 section-8 test passes on PostgreSQL 17, plus the new tests in section 5 above.
  - (2) Every P0 field in section 3 is loadable, selectable and delivered with all its states, including `not_disclosed` and tentative.
  - (3) The fixtures load with zero quarantine (after the O-5 decision).
  - (4) Mutation evidence for the rights, history and contract tests.
  - (5) Full workspace checks pass.
  - (6) Codex review approves.
  - (7) Owner acceptance is recorded.

### B. Authorized real-data integration (staging only)

- **Contents:** one licensed source adapter; a bounded staging import (G3); purge, revocation and restore (L-5); real attribution and retention.
- **Acceptance:**
  - (1) An executed licence and a completed rights matrix for every P0 field in section 3; D05 entry approved.
  - (2) Every imported field is traceable to an allow grant with usable evidence.
  - (3) Fields without rights are withheld, with no hint (live tests).
  - (4) The revocation, purge and restore drill passes within the approved deadlines.
  - (5) No synthetic data in licensed mode and vice versa.
  - (6) Credentials are server-side only and placed by the owner.
  - (7) The import stays within its written bounds.
  - (8) Codex security and licensing review; owner acceptance.
  - L-2 resolved or scope-changed.

### C. Frontend integration

- **C1 (synthetic mode)** and **C2 (real mode, staging)** are separate approvals.
- **Acceptance:**
  - (1) A configuration switch selects fixtures or API; the fixtures remain the default for tests.
  - (2) Every page renders every P0 field with all five availability states and tentative labels.
  - (3) Per-value source and as-of times, and page-level freshness.
  - (4) The extended statuses `suspended`, `withdrawn` and `unknown` render (O-7).
  - (5) Real-mode GMP renders "Not available from an authorized source".
  - (6) There is no silent fixture fallback in API mode.
  - (7) The existing unit, component and Playwright suites pass, with updated expectations only where O-5 or new fields require it.
  - (8) Accessibility (WCAG 2.2 AA as in Stage 1) and responsive checks pass.
  - (9) Codex review; owner visual acceptance.

### D. Production launch (G5)

- **Acceptance:**
  - (1) B and C2 accepted.
  - (2) Legal review completed (L-6).
  - (3) CI enforcing all checks.
  - (4) Least-privilege database roles for runtime and migrations (closes R2 for production).
  - (5) Secrets management and rotation.
  - (6) Backups whose retention matches the licence.
  - (7) Monitoring and incident ownership (D10).
  - (8) Capacity targets per route class with load-test evidence. **No 10,000 RPS claim without it.**
  - (9) A separate owner approval for the specific deployment.

---

## 9. Concrete development tasks (each requires its own authorization; none is authorized here)

| ID | Task | Release | Depends on |
| --- | --- | --- | --- |
| T-01 | Commit the Revision 4 proposal and this document; Codex design review of both | Pre-A | Owner go-ahead to commit |
| T-02 | Amend Revision 4 with the P0 deltas (issue size, exchanges, listing date, certainty) and their tests | Pre-A | MVP-D-4 |
| T-03 | Implement clock-bounded selection and the rule-generated 19-value exception list; **no fixture change** (reconciliation 2.6) | A | O-5 / MVP-D-10 (PENDING) |
| T-04 | Migration `0002`: source, licence, grant, field definition, ipo, lifecycle event, scheme tables, `ingest_batch`, `ingest_clock`, observation, quarantine; append-only triggers; `readable()`; `ipostat_read` views | A | GA-entry |
| T-05 | Database roles `ipostat_api` and `ipostat_loader` and grants, with grant-enumeration tests | A | O-3 |
| T-06 | `record_batch` write function and DQ-01..12 checks | A | T-04 |
| T-07 | Synthetic loader CLI (strict parsers, fixture mapping, advisory lock, idempotent `batch_key`) | A | T-03, T-06 |
| T-08 | `research-domain`: selection, lifecycle fold, money and ratio delivery, analytics (pure, unit-tested) | A | — |
| T-09 | `packages/research-contracts`: Zod response schemas and adapter mapping functions | A | O-4 |
| T-10 | `modules/research` routes (7 GET endpoints), query bounds, errors, `no-store` | A | T-04, T-08, T-09 |
| T-11 | Test suites A2-U, A2-I, A2-DQ, A2-M, A2-H, A2-R, A2-API, A2-C, A2-X, plus mutation evidence | A | T-04..T-10 |
| T-12 | Shared contracts: strict `parseInstant` (MT-01), signed money type, extended `IpoStatus` | C1 | O-8, SD-09 |
| T-13 | Web data-access switch and adapter (fixtures stay default); no silent fallback | C1 | GB-entry, T-12 |
| T-14 | New UI: issue size, exchanges, extended statuses, tentative labels, per-value attribution and freshness, real-mode GMP "Not available" | C1 | T-13, owner visual review |
| T-15 | 2.L licensing: vendor quotes, rights matrix, executed terms (owner-led; no code) | B | Owner (can start now) |
| T-16 | Design and review purge, revocation and restore (F03.1), cache-rights (F03.2) | B | Codex review |
| T-17 | Licensed source adapter and staging import (G3), including a reviewed migration that removes the synthetic-only `CHECK`s (reconciliation I-16) | B | T-15, T-16, G3 |
| T-18 | CI pipeline, secrets, backups, production roles, load tests, legal review | D | Separate approvals |

---

## 10. Owner decisions (none taken here)

| ID | Decision | Recommendation |
| --- | --- | --- |
| MVP-D-1 | Freeze the P0 scope in section 1.2 (including issue size and exchanges as P0, GMP values as P1, listing performance as P1) | Approve |
| MVP-D-2 | GMP capability is P0 in both MVPs; real observations are conditional on verified rights (L-3); the system-level availability rule applies (reconciliation 2.3) | Approve |
| MVP-D-3 | Category-wise subscription: keep P0 conditional on L-2, and pre-decide the fallback (overall-only, or "Not available") if no licence is found | Keep P0 conditional; decide the fallback at G3 |
| MVP-D-4 | Amend Revision 4 with the P0 deltas (T-02) before Codex design review | Approve |
| MVP-D-5 | Release order: A → C1 (synthetic) can proceed before B; real mode (C2) only after B | Approve |
| MVP-D-6 | Proposed refresh targets and staleness thresholds (section 3) as inputs to D06/SD-10, not commitments | Approve as proposals |
| MVP-D-7 | The listing-status evidence rule if exchange trading data is not licensed (L-4) | Decide with Codex at G3 |
| MVP-D-8 | Start the 2.L licensing track now (T-15) | Approve |
| MVP-D-9 | Availability model (reconciliation 2.1), including the removal of `input_rights` | Approve |
| MVP-D-10 | Fixture as-of resolution: clock-bounded selection with no fixture change (reconciliation 2.6) | Approve |
| MVP-D-11 | `postCloseStage` is P1, narrowing S2-PR-02 | Approve |
| MVP-D-12 | Two MVP definitions and their release mapping (reconciliation 2.2) | Approve |
| Carried | Revision 4 decisions O-1..O-10, 2A.1 decisions (Codex review, runtime record, R2, behavior choices), SD-02 visual acceptance | Pending as listed in their documents |
