# Research MVP and Revision 4: reconciliation

**Status: PROPOSED. Documentation-only consistency review.** Prepared by Claude on 2026-11-20 (Asia/Kolkata), from the owner instruction "IPO STAT — RESEARCH MVP, Requirements and Revision 4 Reconciliation". It approves nothing. All owner decisions listed here remain **PENDING**. This document and the two drafts were committed for independent review in `b466009`; the commit records proposals and is not approval of any design or decision.

**Documents reconciled.** The corrections in section 3 are applied to both drafts below (committed with this document in `b466009`; still PROPOSED):

- `docs/stage-2/MVP_REQUIREMENTS_PROPOSAL.md` ("MVP")
- `docs/stage-2/REVISION_4_STAGE_2A2_FOCUSED_DESIGN.md` ("R4")

Also used as references:

- `docs/stage-2/PRODUCT_REQUIREMENTS.md` ("PR", Revision 3)
- `docs/stage-2/API_CONTRACTS.md` ("R3-API")
- `packages/contracts/src/{money,ipo}.ts` (frontend contracts, VERIFIED)
- governance: `docs/TASKS.md`, `docs/DECISIONS.md`

**Precedence.** Where this document and either draft disagree, this document's definitions (section 2) apply. The drafts were edited to agree with it.

---

## 1. Exact inconsistencies found

| # | Inconsistency | Where (before correction) | Resolution |
| --- | --- | --- | --- |
| I-01 | "Four" versus "five" availability states. R4 says four are stored; MVP says five; PR S2-PR-21 lists twelve labels that mix states with attributes; the frontend contract has two (`available`/`unavailable`) | R4 4.1, 4.3; MVP 1.2, 8.C; PR 5; `money.ts` `Observation`/`ValueOutcome` | One model (2.1): four **stored** states, five **delivered** states, and separate **attributes** |
| I-02 | R4's API `Reason` includes `input_rights`, but R4 4.9 says a derived value with unreadable inputs is `withheld_by_licence`. `unavailable/input_rights` would reveal that restricted inputs exist (a hint). | R4 5.1 versus 4.9 | Remove `input_rights`; such values are `withheld_by_licence` (2.1) |
| I-03 | `not_disclosed` versus `unavailable`: MVP says "`not_disclosed` before the issuer announces", but `not_disclosed` needs a stored source assertion; with no observation at all, R4 selection yields `unavailable/no_observation` | MVP 3 (dates, price band, lot, issue size) | `not_disclosed` only when a source asserts it; otherwise `unavailable/no_observation`, or `not_yet_valid` if a future segment exists (2.1) |
| I-04 | One "MVP" mixes synthetic engineering and licensed data; the releases A to D are not tied to MVP definitions | MVP 1.1, 8 | Two MVPs: **SE-MVP** = A + C1; **LR-MVP** = B + C2 (+ D for public launch) (2.2) |
| I-05 | GMP: MVP made only the "display slot" P0 and GMP values P1; R4 hard-codes `authority = aggregator`; R4's `gmp-not-available` rule keys on "the IPO's source" | MVP 1.2, 3, MVP-D-2; R4 4.8, 5.2 | GMP **capability** is P0 (model, API, UI including signed values); **real observations** are conditional on verified rights; authority comes from the source mapping; a system-level availability rule (2.3) |
| I-06 | Category-wise subscription has no defined behavior when a licensed source has no category-level data; an overall figure could be mistaken for, or mapped into, categories | MVP 1.2, 3; R4 4.7, 6 | Separate field `subscription.overall_times`; explicit unavailable behavior; never mapped to a category; never summed (2.4) |
| I-07 | MVP P0 fields missing from R4: exchanges, issue size (no amount value type, no `AmountPaise` in R4 5.1), listing date, overall subscription, page freshness. R4 has `shares_offered`/`shares_bid` in the DB but **not in the API**, while MVP lists them as P0. | R4 4.2, 5.1, 5.2 | Added to R4 (2.5, 3.1) |
| I-08 | Exchanges are "catalogue row source" in the MVP field table, but an "observation" in MVP section 5; R4 has no set-valued type | MVP 3 versus 5 | Catalogue column `ipo.exchanges` with a CHECK; delivered under the catalogue grant (2.5) |
| I-09 | Price minimum: MVP requires price-band `> 0` and lot `>= 1`; R4 DQ-03 allows any non-negative unsigned value | R4 4.10 | R4 DQ-03 tightened (3.1) |
| I-10 | **Fixture as-of defect.** R4 recommends correcting the fixtures, but the owner now forbids changing fixture data | R4 4.12, O-5; MVP T-03 | Clock-bounded selection: store as given, select only what is known at the dataset clock; no fixture change (2.6) |
| I-11 | Lifecycle: PR S2-PR-02 includes an allotment/listing-progress stage (`postCloseStage`); R4 and MVP P0 omit it without saying so | PR 4.1; R4 5.1; MVP 1.2 | Stated explicitly as P1 (owner decision, PENDING) |
| I-12 | R4 section 6 promises "pages unchanged", while MVP section 5 says release C needs new UI | R4 6; MVP 5 | R4 section 6 is limited to **existing-field** compatibility; new P0 UI belongs to release C1 (2.2) |
| I-13 | Real category schemes have leaves beyond qib/nii/retail (for example bNII, sNII, employee). R4's adapter fails closed for them, so in licensed mode the whole subscription section fails, and MVP release C does not require scheme-driven UI | R4 6 (difference 2); MVP 8.C | LR-MVP / C2 must render scheme-driven categories (2.4, 4) |
| I-14 | P0 acceptance says "every P0 field delivered with all its states", but the fixtures have no issue size, exchanges, listing date, `not_disclosed`, tentative or negative GMP | MVP 8.A | States not in the fixtures are proven with **test-only synthetic datasets** in integration tests; fixture-driven checks cover only fixture fields (4) |
| I-15 | Naming: R4 says "2A.2-F", "2A.4"; MVP says releases A, B, C, D | Both | Mapping fixed: 2A.2-F = A; 2A.4 (GB-entry) = C1; G3 to G4 = B; staging real-mode web = C2; G5 = D |
| I-16 | Licensed operation needs R4's `source.kind = 'synthetic'` and `data_mode = 'synthetic'` CHECKs removed, but no task or gate says so | R4 4.2; MVP 9 | An explicit release-B migration task (MVP T-17) |

---

## 2. Reconciled definitions (normative for both drafts)

### 2.1 Availability-state model (resolves I-01, I-02, I-03)

**Stored value state** (`observation.state`), exactly four:

| State | Meaning | Value | Requires |
| --- | --- | --- | --- |
| `available` | A real value, **including a real zero** | Present | A source observation |
| `not_disclosed` | The source asserts the issuer has not published it yet | Absent | A source observation saying so |
| `not_applicable` | The source asserts it does not apply (for example no employee reservation) | Absent | A source observation saying so |
| `unavailable` | The source asserts it does not have the value (a provider replacement or null) | Absent | A source observation, with `reason_code` |

**Delivered state** (`Field<V>.state`), exactly five: the four above, plus:

| State | Meaning | Hint |
| --- | --- | --- |
| `withheld_by_licence` | We hold it, or could derive it, but this channel and representation are not licensed; **never stored** | **None**: no value, provenance, timestamps, source ids or reason |

**Delivered `unavailable` without a stored observation.** The selection produces it with a `reason`:

| Reason | When |
| --- | --- |
| `no_observation` | Nothing stored for the identity |
| `not_yet_valid` | Only segments or series points after the evaluation instant exist (2.6) |
| `retracted_by_source` | The current segment was retracted |
| `scheme_unresolved` | Subscription without an assigned scheme |

`input_rights` is **removed**. A derived value whose inputs are unreadable is `withheld_by_licence` (I-02).

**Attributes, not states.** They travel with `available` (and, where noted, other) values and never replace a state:

| Attribute | Values |
| --- | --- |
| `class` | `official_disclosure`, `confirmed_result`, `third_party_observation`, `unofficial_indicator` |
| `certainty` | `confirmed`, `tentative`, `estimated`; required for date and instant values |
| `finality` | `provisional`, `final`; never inferred |
| `stale` | Boolean, from `lastVerifiedAt`; `false` in synthetic mode |

**Not part of P0.** `not_meaningful` is a derived-metric outcome (comparison/ratios, P1/P2). "Zero" is `available` with value 0.

**PR S2-PR-21 mapping.** Confirmed historical result, official issue disclosure, third-party observation and unofficial indicator are `class` values. Tentative/estimated is `certainty`. Unavailable, not disclosed yet, not applicable and withheld are delivered states. Zero is `available` with 0. Not meaningful is a P1/P2 outcome. Stale is the `stale` attribute.

**Frontend mapping** (existing two-state contracts `Observation<T>` / `ValueOutcome<T>`):

| Delivered | Frontend | Text |
| --- | --- | --- |
| `available` | `available` | — |
| `unavailable` | `unavailable(reason)` | The source note, else a fixed text per reason |
| `not_disclosed` | `unavailable` | "Not disclosed yet" |
| `not_applicable` | `unavailable` | "Not applicable" |
| `withheld_by_licence` | `unavailable` | "Not available" (identical for every withheld value: no hint) |

Zero is never substituted. **Release C1 adds a richer UI state model** so that `not_disclosed` and `not_applicable` are distinguishable without text matching (C1 acceptance in section 4).

### 2.2 Two MVPs (resolves I-04, I-12, I-15)

**Synthetic Engineering MVP (SE-MVP) = release A + release C1.**
- Proves the entire P0 product on synthetic data, end to end: database to API to web.
- No provider, credential or real data.
- `data_mode = synthetic` everywhere, with the synthetic banner.
- Not publicly deployable. Any deployment needs its own approval.

**Licensed Real-Data MVP (LR-MVP) = release B + release C2, then release D for a public launch.**
- The same P0 features, with data only from an authorized source under a recorded rights matrix.
- Staging first (G3/G4); public launch only at D (G5).
- Its prerequisites are listed in section 5.

**Mapping:**

| Name | Means |
| --- | --- |
| 2A.2-F | Release A |
| 2A.4 (GB-entry) | Release C1 (synthetic mode) |
| G3 (and G4 if a backfill is needed) | Release B |
| Real-mode web in staging | Release C2 |
| G5 | Release D |

**Scope of R4 section 6.** It is limited to existing-field compatibility. New P0 UI (issue size, exchanges, listing date, extended statuses, tentative labels, per-value attribution and freshness, the overall subscription label, signed GMP) is release C1 work.

### 2.3 GMP (resolves I-05)

**P0 capability, in both MVPs:**
- the `gmp.value` field: signed `BIGINT` paise, series by quote instant;
- the `/gmp` API, and the GMP highlight in `/v1/research/highlights`;
- UI for chart, table and homepage card, including **negative values**.

C1 needs a frontend signed-money type: owner decision O-8 (PENDING), now **required for C1**, not optional.

**Class and authority:**
- `class` is always `unofficial_indicator`.
- `authority` comes from the source's documented mapping (for example `aggregator` or `vendor_derived`). It is no longer hard-coded.
- GMP never feeds any other computed field, comparison or aggregate.

**Real GMP observations are conditional on verified usage rights.** They require an approved source with an `allow` grant for `gmp.value` on `public_web_display` with usable evidence (licensing item L-3), plus D06 methodology. **Neither MVP depends on them.**

**System-level availability rule** (replaces "the IPO's source"):

| Condition | `/gmp` | Highlights |
| --- | --- | --- |
| No approved source holds a usable grant for `gmp.value` on the channel | 404 `gmp-not-available` for every IPO; the UI shows "Not available from an authorized source" | `gmpAvailability: "not_available"`, `topLatestGmp: []` |
| A grant exists | 200, with a series that may be empty (points as delivered states) | `gmpAvailability: "available"` |

In synthetic mode the synthetic source's grant makes GMP available. Synthetic GMP is never shown in licensed mode (data-mode separation).

### 2.4 Category-wise subscription and overall figures (resolves I-06, I-13)

**P0 capability, in both MVPs:**
- an assigned category scheme per IPO;
- `subscription.times`, `subscription.shares_offered`, `subscription.shares_bid` by category (dimension) and cut-off (series);
- delivery of the scheme, categories, partitions and the matrix.

**Unavailable behavior when licensed category-level data does not exist:**

| Situation | Delivered | UI |
| --- | --- | --- |
| No scheme assigned to the IPO | Every category field `unavailable` / `scheme_unresolved`; `categories: []` | "Category-wise subscription not available" (no bars) |
| Scheme assigned, no category observations from an authorized source | Each category `unavailable` / `no_observation` | Each category shows "Not available" (no bars) |
| Category observations exist but are not licensed for display | Each category `withheld_by_licence` | "Not available" (no hint) |

**Overall (aggregate) figures are never category-wise equivalents:**
1. An overall multiple is stored only as the separate field `subscription.overall_times` (series by cut-off). It is never stored under a category dimension.
2. The API delivers it only as `overall: Field<Ratio>`, outside `latest` and `matrix`. It is never a member of any category record.
3. The runner computes no overall figure from categories in P0. A sum across categories is allowed only over a named partition, and P0 defines none for display.
4. The UI labels it "Overall subscription (all categories)", visually separate from category rows. It never fills a QIB, NII or Retail slot, and it never produces bars.
5. The adapter and contract tests must fail if `overall` would populate any category (acceptance in section 4).
6. Whether the UI shows `overall` when categories are unavailable is the MVP-D-3 fallback decision (PENDING). The capability is P0 either way.

**Scheme-driven UI.** Fixture mode keeps the fixed QIB/NII/Retail layout, because the synthetic scheme's leaves are exactly those three. **LR-MVP (C2) must render the assigned scheme's categories and labels** (for example bNII, sNII, employee). The fixed three-row layout is not acceptable for licensed data.

### 2.5 P0 field reconciliation with R4 (resolves I-07, I-08, I-09)

| P0 field (MVP 3) | R4 database (after correction) | R4 API (after correction) |
| --- | --- | --- |
| `ipo.display_name`, `board`, `issue_method` | `ipo` columns (catalogue grant) | List and detail (`issueMethod` in detail) |
| **`ipo.exchanges`** | **`ipo.exchanges text[] NOT NULL`**, CHECK subset of {NSE, BSE, NSE_EMERGE, BSE_SME}, consistent with board, at most 2 | **`exchanges: string[]`** in list and detail |
| `schedule.open_date`, `schedule.close_date` | Observations (date) | `openDate`, `closeDate` |
| **`schedule.listing_date`** | **Observation (date)** | **`listingDate: Field<IstDate>`** in detail |
| Lifecycle | `lifecycle_event` | `status: IpoStatus` |
| `price_band.low`/`high` | Observations (`price_paise`, `> 0`) | `priceBand`, `/price-bands` |
| `lot.shares` | Observation (count, `>= 1`) | `lot.shares` |
| **`issue.total_amount`** | **Observation, new value type `amount_paise`** (`BIGINT`, `> 0`, `<= 10^17`) | **`issueSize: Field<AmountPaise>`** in list and detail; `AmountPaise = { paise: string; display: string }` |
| `subscription.times`, **`shares_offered`, `shares_bid`** | Observations (ratio, count) | `matrix[].times`, **`matrix[].sharesOffered`, `matrix[].sharesBid`** |
| **`subscription.overall_times`** | **Observation (ratio), series by cut-off, no dimension** | **`overall: Field<Ratio>`** (2.4) |
| `gmp.value` | Observation (signed `price_paise`) | `/gmp`, highlights with **`gmpAvailability`** |
| Attribution | `source.attribution_text` | `meta.sources[*].attribution`, `/v1/sources` |
| **Page freshness** (S2-PR-22) | Batch `recorded_at` per segment | **`meta.freshness: { oldestVerifiedAt, newestVerifiedAt }`** over the fields in the response |

### 2.6 Fixture as-of issue, without changing fixture data (resolves I-10)

**Facts (VERIFIED 2026-11-20).** At the fixture dataset clock `2026-11-12T09:00:00+05:30`, these fixture items are dated later:

- 10 available subscription observations (open IPOs);
- 5 GMP points (4 on draft IPOs, 1 on an open IPO);
- 4 price-band revisions (draft IPOs).

All 20 fixture statuses agree with their dates at the clock.

**Resolution, proposed: clock-bounded selection.** The fixture data is not changed.

1. **Load as given.** The loader stores every fixture value with its original timestamps; nothing is quarantined for being after the dataset clock. **DQ-08 is redefined:**
   - *Licensed mode:* `published_at` or a series key later than the **load time** is a source error, and is quarantined.
   - *Synthetic mode:* values after the **dataset clock** are stored, and the selection treats them as not yet known.
2. **Select at the clock.** The evaluation instant E is the dataset clock (R4 4.5, unchanged). A value whose series key, valid-from or publication time is after E is not selected. Its field is delivered as `unavailable / not_yet_valid` (2.1). Statuses are unaffected, since they already agree with the clock.
3. **Consequence in API mode only.** Exactly these 19 values (by fixture id and field) render as "Not yet available" instead of their fixture values, which is semantically correct at 09:00 on 12 November: a 12:00 close-day subscription, or a future announcement, is not yet knowable. **Fixture mode (the default, and all existing frontend tests) is unchanged.**
4. **Tests.** The adapter-equality tests (R4 A2-C-01..04) use a fixed, enumerated **exception list** of those 19 values, generated from the fixtures by the rule (not hand-written). Any other difference fails. A2-DQ-13 becomes "the fixtures load with zero quarantine and exactly the 19 expected `not_yet_valid` deliveries".
5. **Residual risk, recorded rather than fixed.** Fixture mode still shows those 19 values as known at the as-of time. This is a pre-existing semantic flaw of the fixtures, documented and left unchanged by instruction.

**Alternatives considered and rejected:**
- Moving the clock to the latest fixture timestamp: open IPOs past their close date would then fold to `closed` and contradict the fixture statuses.
- Exempting synthetic data from the time check: hides the defect class.
- Rewriting timestamps in the loader: changes the presented data in effect.

Owner decision O-5 (PENDING) now chooses between this resolution and a later, separately authorized fixture correction.

### 2.7 P0 requirements missing from the R4 design (resolves item 8 of the instruction)

Missing before this reconciliation, now added to R4 by section 3:

- exchanges;
- issue size (value type, API type, list and detail fields);
- listing date;
- subscription `sharesOffered`/`sharesBid` in the API;
- overall subscription field;
- GMP system-level availability flag;
- page freshness in `meta`;
- price `> 0` and lot `>= 1` constraints.

**Still missing after this reconciliation:** none in the API or database design for the P0 list.

**Deliberately not P0:** `postCloseStage` (I-11) is stated as P1, which narrows S2-PR-02. That narrowing is listed as an owner decision (PENDING).

---

## 3. Documentation corrections applied (committed in `b466009`; PROPOSED, not accepted)

### 3.1 `REVISION_4_STAGE_2A2_FOCUSED_DESIGN.md`

- **New section 0, "Reconciliation amendments":** points to this document and lists the changes below.
- **4.2:**
  - `field_definition.value_type` adds `amount_paise`;
  - `ipo` adds `exchanges`;
  - fields `schedule.listing_date`, `issue.total_amount` and `subscription.overall_times` are named.
- **4.8:** authority comes from the source mapping; the system-level GMP availability rule.
- **4.10:**
  - DQ-03 adds price `> 0`, lot `>= 1` and the amount bound;
  - DQ-08 is redefined per mode (2.6).
- **4.12:** the fixture resolution is replaced by 2.6. Option (a), correcting the fixtures, is now outside the current instruction and remains only as a later, separately authorized alternative.
- **5.1:**
  - `Reason` drops `input_rights`;
  - adds `AmountPaise`;
  - `Meta` adds `freshness`.
- **5.2:**
  - list and detail add `exchanges`, `issueSize`, `listingDate`;
  - subscription adds `sharesOffered`/`sharesBid` and `overall`;
  - highlights add `gmpAvailability`.
- **6:**
  - limited to existing-field compatibility;
  - `overall` is never mapped to a category;
  - the scheme-driven UI is required for C2;
  - an exception list for the 19 clock-bounded values.
- **8:** A2-C-01 and A2-DQ-13 are restated; new tests A2-U-09, A2-API-06, A2-API-07 and A2-I-09 are added.
- **9:** O-5 restated; O-8 marked as required for C1. All remain PENDING.

### 3.2 `MVP_REQUIREMENTS_PROPOSAL.md`

- **New section 0:** the reconciliation notice, and the SE-MVP / LR-MVP split.
- **1.2:**
  - GMP rows restated: capability P0, real observations conditional;
  - the subscription row refers to 2.4;
  - the lifecycle row states that `postCloseStage` is P1;
  - the availability cross-cutting row refers to 2.1.
- **3:**
  - the exchanges row is a catalogue column;
  - the `not_disclosed` wording follows 2.1;
  - the GMP row is restated;
  - an `subscription.overall_times` row is added.
- **5:** the exchanges row says catalogue column.
- **8:** acceptance is restructured per MVP (section 4 of this document).
- **9:** T-03 is replaced by clock-bounded selection, with no fixture change; T-17 includes removing the synthetic-only CHECKs (I-16).
- **10:** MVP-D-2 is restated; MVP-D-9 to MVP-D-12 are added. All PENDING.

---

## 4. Updated P0 acceptance criteria

### 4.1 SE-MVP, release A (synthetic backend)

1. All R4 section 8 tests pass on PostgreSQL 17, with the reconciled IDs in 3.1.
2. **Delivered states.** For every P0 field, each delivered state that applies to it is produced and validated against the real response schema:
   - `available` (including zero where the type allows), `not_disclosed`, `not_applicable`, `unavailable` with each applicable reason, `withheld_by_licence`;
   - the `tentative` and `estimated` certainty attributes for date fields.

   States absent from the fixtures are produced by **test-only synthetic datasets** loaded in integration tests, never by changing fixtures.
3. **Withheld values give no hint.** A withheld value is byte-identical across different underlying values, sources and timestamps (A2-R-09 extended to every P0 field).
4. **Overall never appears as a category.** No response ever places `overall` inside `latest`, `matrix` or `categories`. A test with a dataset that holds only an overall figure yields every category `unavailable / no_observation` and `overall` available (A2-API-06).
5. **GMP availability switches with the grant.** With the GMP grant removed, `/gmp` returns 404 `gmp-not-available` for every IPO and highlights return `gmpAvailability: "not_available"`. With it present, signed values round-trip, `-1200` included (A2-API-07, A2-M-02).
6. **Fixtures load with zero quarantine and exactly the 19 rule-generated `not_yet_valid` deliveries.** Folded statuses equal all 20 fixture statuses. Adapter equality holds except for the enumerated 19 (A2-DQ-13, A2-C-01).
7. **Mutation evidence** for the rights, history, contract, overall-separation and GMP-switch tests.
8. Full workspace checks pass. Codex review approves. Owner acceptance is recorded.

### 4.2 SE-MVP, release C1 (web on the API, synthetic mode)

1. A configuration switch selects fixtures (default) or API. There is no silent fixture fallback in API mode.
2. All five delivered states render distinctly per 2.1:
   - not disclosed, not applicable, unavailable with the reason text, and withheld as "Not available";
   - zero rendered as 0, never as missing.
3. New P0 UI:
   - issue size, exchanges, listing date;
   - extended statuses `suspended`, `withdrawn`, `unknown` (O-7);
   - tentative and estimated labels;
   - per-value source and as-of, and page freshness from `meta.freshness`;
   - the overall subscription shown separately and labelled;
   - signed GMP, including negative values (O-8);
   - "Not available from an authorized source" when `gmpAvailability = "not_available"`.
4. The existing unit, component and Playwright suites pass in fixture mode **unchanged**. In API mode, page tests assert the 19 clock-bounded values render as "Not yet available".
5. WCAG 2.2 AA and responsive checks pass. Codex review is done. Owner visual acceptance is recorded.

### 4.3 LR-MVP, release B (authorized real data, staging)

1. An executed licence or written confirmation and a **complete field-by-field rights matrix** for every P0 field it supplies (L-1). D05 is approved. G3 is approved.
2. Category-wise subscription is licensed (L-2), **or** the owner has recorded the fallback (MVP-D-3). Either way, 4.1 item 4 holds on real data.
3. GMP is shown only if L-3 rights are verified. Otherwise the system-level rule yields "Not available" (4.1 item 5 on real data).
4. Purge, revocation and restore (F03.1/L-5) and cache-rights (F03.2) are designed, reviewed and drill-tested. The synthetic-only CHECKs are removed only in this release's reviewed migration (I-16).
5. Every displayed value traces to an allow grant with usable evidence. Withheld values give no hint. Synthetic and licensed data are never mixed.
6. Codex security and licensing review; owner acceptance.

### 4.4 LR-MVP, release C2 (web in real mode, staging)

1. The 4.2 items apply on licensed data.
2. **Scheme-driven category rendering** (2.4).
3. Real attribution text and freshness. The `stale` attribute renders.
4. Codex review; owner visual acceptance.

### 4.5 Release D (public launch)

Unchanged from MVP section 8.D: legal review, CI, least-privilege roles, secrets, backups that respect retention, monitoring, capacity evidence (no 10,000 RPS claim without it), and a specific deployment approval.

---

## 5. Remaining blockers

| Blocks | Blocker |
| --- | --- |
| **SE-MVP release A** | Owner decisions O-1 to O-4, O-6, O-9 (R4) and O-5 (2.6, PENDING); G0 and GA-entry; Codex design review of all three documents (committed in `b466009`; review pending) |
| **SE-MVP release C1** | GB-entry (SD-17); O-7 (extended statuses); **O-8 (signed money and strict dates in `packages/contracts`, now required)** |
| **LR-MVP** | L-1 (no executed licence); L-2 (category-wise licensing, or the MVP-D-3 fallback); L-4 (listing-evidence rule); L-5 (purge, revocation, restore design); G3. L-3 blocks only real GMP values. |
| **Release D** | L-6 (legal review); production operations items |
| **Not blocking, but carried** | 2A.1 acceptance items (Codex review of `386c202..HEAD`, runtime approval record, R2, behavior choices); SD-02 (redesign visual acceptance) |

---

## 6. Recommended owner decision list (all PENDING; none recorded as approved)

| ID | Decision | Recommendation |
| --- | --- | --- |
| MVP-D-1 | Freeze the P0 scope, as reconciled | Approve |
| MVP-D-2 | GMP: capability P0 in both MVPs; real observations conditional on verified rights (L-3); system-level availability rule (2.3) | Approve |
| MVP-D-3 | Fallback if licensed category-wise data is unavailable: show `overall` separately labelled, or show nothing | Decide at G3; the capability is P0 either way |
| MVP-D-4 | Accept the R4 amendments in section 3.1 | Approve |
| MVP-D-5 | C1 (synthetic) may precede B | Approve |
| MVP-D-6 | Refresh and staleness targets are proposals for D06/SD-10 | Approve as proposals |
| MVP-D-7 | Listing-evidence rule without exchange data (L-4) | Decide with Codex at G3 |
| MVP-D-8 | Start the licensing track now | Approve |
| **MVP-D-9** | Availability model in 2.1, including the removal of `input_rights` | Approve |
| **MVP-D-10** | Fixture as-of resolution: clock-bounded selection with no fixture change (2.6), versus a later, separately authorized fixture correction (O-5) | Clock-bounded selection |
| **MVP-D-11** | `postCloseStage` is P1, narrowing S2-PR-02 for the MVP | Approve |
| **MVP-D-12** | Two MVP definitions (SE-MVP, LR-MVP) and their release mapping (2.2) | Approve |
| Carried | R4 O-1 to O-10; 2A.1 items; SD-02 | PENDING |

---

## 7. Readiness for independent design review

**Ready for Codex design review.** The three documents are committed in `b466009` as PROPOSED: a review baseline, not an approved design.

- The three documents (R4, MVP and this reconciliation) are now mutually consistent on: the state model, the MVP split, GMP, subscription and overall separation, P0 field coverage, and the fixture resolution.
- Every unresolved decision is listed as PENDING.
- The review target is commit `b466009` plus the documentation-consistency commit that follows it. Committing approved no document or decision and authorizes no implementation.

**Questions for the reviewer** (in addition to R4 section 10):

1. Is the clock-bounded selection (2.6) correct at both evaluation instants (synthetic clock, load time), and is the exception list complete and rule-generated?
2. Is the overall-versus-category separation enforceable in the database (separate field), the API (separate member) and the adapter (no mapping) without exceptions?
3. Does the system-level GMP rule leak anything per IPO (for example, distinguishing an unlicensed IPO from one without data)?
4. Is any P0 field still unrepresentable in the corrected database or API?
