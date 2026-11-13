# Stage 2 — product requirements (PROPOSED, revision 3)

| | |
| --- | --- |
| Status | **PROPOSED — planning only.** Nothing here is approved for implementation. |
| Authority | Owner instruction "IPO STAT — STAGE 2: Real IPO data, historical intelligence and comparison platform" (2026-11-12): architecture, provider research and planning only. |
| Baseline | Code at `83c66d1`: **Codex approved the redesign remediation** (as reported by the owner; the Codex report is not stored in this repository). **Owner visual acceptance is still pending** (SD-02). Stage 1 engineering approval is not the same as formal owner visual acceptance. |
| Review state | Revision 1 (`b2d1777`) was independently reviewed by Codex: **REQUEST CHANGES** (1 BLOCKER, 12 MAJOR). Revision 2 (`6a272cc`) was reviewed again: **REQUEST CHANGES** (F01 and F03 to F13 partially fixed, F02 and F04 fixed at design level, plus N01 and N02). This is revision 3, the targeted remediation (`CODEX_REMEDIATION_REPORT.md` Part B). It awaits Codex re-review. It is not an approval. |
| Not authorized | Buying API plans, creating paid resources, importing real datasets, changing existing contracts, connecting a live provider, application code, deployment. |
| Companion docs | `CODEX_REMEDIATION_REPORT.md`, `DATA_SOURCE_EVALUATION.md`, `ARCHITECTURE.md`, `DATA_MODEL.md`, `API_CONTRACTS.md`, `SECURITY_AND_LICENSING.md`, `IMPLEMENTATION_PLAN.md`, `ACCEPTANCE_CRITERIA.md` |

## 1. Goal

Turn IPO STAT into an Indian IPO **research and comparison** platform built on real, verifiable data from **authorized** sources, for both Mainboard and SME issues. Each displayed value carries its source and time, and the page states how fresh it is. Missing data is shown as missing, never invented.

IPO STAT remains information software. It does not give investment advice, process applications or transactions, or hold accounts (see section 6).

## 2. Governance context the owner should resolve

1. **Stage numbering conflict.** `docs/TASKS.md` defines Stage 2 (D20, Approval A01) as backend foundation plus identity, authorization and employee-module design. This brief defines Stage 2 as a real-data research and comparison platform with no identity work. The proposal assumes the brief **replaces** the old Stage 2 content and that identity and employee design move to a later stage. That needs an owner decision, recorded in `DECISIONS.md` (proposed SD-01, `IMPLEMENTATION_PLAN.md` section 6).
2. **Stage 1 has not formally exited.** The premium redesign is Codex-approved (`83c66d1`) but **not owner-visually-accepted**. Stage 1 UI shells S1-UI-04/05/07/08/09 and the S1-UI-06 evidence pass are unscheduled. The owner should decide whether they are deferred, dropped or completed before Stage 2 implementation (SD-02).
3. **Real data needs approvals not yet given.** D05 (source register), D06 (methodologies) and D10 (data governance) are still PROPOSED, and `AGENTS.md` requires owner approval before connecting any financial source. Section 8 lists which requirements depend on which approval.
4. **No executed licence covers the complete product (F01, BLOCKER).** Until the owner holds executed agreements or written confirmations whose field-level rights cover each required field, channel and representation (`DATA_SOURCE_EVALUATION.md` section 9), **no real data may be accessed, stored or displayed**. This blocks real-data integration and live acceptance. It does **not** block fully synthetic engineering.

## 3. Users and use cases

| User | Primary needs |
| --- | --- |
| Public visitor / retail researcher | Find current and upcoming IPOs; read one IPO's facts with sources; compare up to 4 IPOs; look back at how past IPOs were subscribed and listed |
| Returning researcher | Check what changed since the last visit (revisions, new subscription data, listing outcome) and how fresh each value is |
| Internal data operator (later; needs P10/RBAC approval) | See provider health, quarantined records and conflicts; trigger approved backfills. **Read-only tooling and a CLI in Stage 2; no employee web UI** |

Out of scope: accounts, watchlists and alerts (later stages, D07/D08); listed-stock and dividend research (P05).

## 4. Functional requirements

IDs are `S2-PR-nn`. Priority: **M** = must for the Stage 2 exit, **S** = should, **C** = could. All are PROPOSED.

### 4.1 Explorer and tracking

| ID | Requirement | Pri |
| --- | --- | --- |
| S2-PR-01 | A **historical explorer** of Mainboard and SME IPOs, filterable by board, exchange (NSE / BSE / NSE Emerge / BSE SME), listing year, status, sector and issue-size range, with search by name or symbol. The coverage depth (start year) is set by the licensed source (see `DATA_SOURCE_EVALUATION.md`) and is shown on the page; the explorer never implies completeness it doesn't have. | M |
| S2-PR-02 | **Lifecycle tracking** with **mutually exclusive** statuses `announced`, `upcoming`, `open`, `suspended`, `closed` (with an allotment/listing-progress stage), `postponed`, `withdrawn`, `listed` and `unknown` (uncertain or contradictory data). Status is **derived by folding dated events** under a versioned rule (`status-v3`, `DATA_MODEL.md` section 9), which defines reopening, resumption, operator resolution, event authority and simultaneous-event precedence. `listed` requires **evidence that trading commenced**, never just a scheduled date. When only a close *date* is known, the status stays `open` through that date and is flagged "transition time not confirmed". | M |
| S2-PR-03 | Dedicated **upcoming** and **history** views (`/ipos/upcoming`, `/ipos/history`); `/ipos` remains the combined explorer. | M |
| S2-PR-04 | Tentative or estimated dates (e.g. listing date before allotment) are shown and labelled as **tentative**, separately from confirmed dates. | M |

### 4.2 IPO research page (`/ipos/[id]`)

| ID | Requirement | Pri |
| --- | --- | --- |
| S2-PR-05 | Issue facts: issuer, board, exchanges, issue type (book-built / fixed price), price band and final issue price, lot size, minimum investment (derived and labelled), and key dates (open, close, allotment, refund, demat credit, listing). | M |
| S2-PR-06 | Issue structure: fresh issue vs offer for sale (shares and amount), total issue size, category reservations (QIB / NII (bNII, sNII) / retail / employee / shareholder, where applicable), anchor portion, and employee discount where disclosed. | M |
| S2-PR-07 | **Category-wise subscription**: day-wise where the source provides it, with the final consolidated figure marked as such. Shares offered, shares bid and the multiple are shown, each with its as-of time, **using the category scheme that applied to that IPO's board and date**, with the source's original category labels. **Conditional on licensing (F01):** if no source can license category-wise subscription, the owner records a scope change (`DATA_SOURCE_EVALUATION.md` 9.3) and the page states what it does not have. | M (conditional) |
| S2-PR-08 | **Unofficial GMP history** only if a source with documented rights is approved, always labelled "Unofficial grey-market premium: not an exchange price, not a prediction". Otherwise the section reads "Not available from an authorized source" (section 7). | S |
| S2-PR-09 | **Listing outcome**: listing date, exchange, issue price, listing-day open, close, high and low, plus listing gain or loss computed by the documented formula (`DATA_MODEL.md` section 7). | M |
| S2-PR-10 | **Financial metrics** from the offer document's restated financials (revenue, PAT, EPS, net worth, and RoNW where disclosed), with period, basis (consolidated or standalone) and units stated. Derived ratios (P/E at upper band, market capitalisation at upper band) use the documented calculation. | S |
| S2-PR-11 | **Official documents**: links to the DRHP, RHP, prospectus, addenda and basis of allotment on the regulator's or exchange's own site, with publication dates. IPO STAT links to the original and does not rehost it unless the licence allows. | M |
| S2-PR-12 | Every value shows its **source attribution and as-of time** (on hover or inline), with a page-level "Sources and freshness" section. | M |
| S2-PR-13 | A **revision history** for revised values (price band, dates, subscription corrections) shows previous values and revision times, **distinguishing observation time, publication time and correction time** (`DATA_MODEL.md` section 3). Historical views answer two questions: what was true at a time, and what was publicly knowable at a time. | S |

### 4.3 Comparison (`/compare`)

| ID | Requirement | Pri |
| --- | --- | --- |
| S2-PR-14 | Side-by-side comparison of **2–4 IPOs**, selected by search, with the selection kept in the URL (`/compare?ids=…`) so it is shareable. | M |
| S2-PR-15 | Compared fields come from a **field registry**: each field has a definition, unit, period rule and comparability rule (`DATA_MODEL.md` section 8). Values that can't fairly be compared (different fiscal periods, consolidated vs standalone, negative EPS for P/E) are shown as **"Not comparable"** with the reason, not silently juxtaposed. | M |
| S2-PR-16 | Field groups: issue structure and size; price band and final price; lot size and minimum investment; sector and board; revenue, PAT, EPS and P/E; category-wise subscription; GMP (unofficial, with disclaimer, only where approved); listing price and listing performance; offer-document links. | M |
| S2-PR-17 | No rankings, scores, "best IPO", buy/avoid signals, colour coding that implies good or bad, or predicted listing gains. | M |

### 4.4 Historical analysis

| ID | Requirement | Pri |
| --- | --- | --- |
| S2-PR-18 | **Historical subscription analysis**: distributions by board, year and category (e.g. median QIB multiple by year), each computed only over issues that have the data, with the count (n) shown. | S |
| S2-PR-19 | **Listing performance trends**: e.g. the share of issues listing above issue price by year and board, and the median listing gain. Descriptive statistics of past events only, with n, period and formula shown, and a "past performance does not indicate future results" notice. | S |
| S2-PR-20 | Every aggregate states its **coverage**, e.g. "based on 312 of 340 Mainboard IPOs listed 2019–2025 that have listing data from source X". | M |

### 4.5 Data quality, freshness and states

| ID | Requirement | Pri |
| --- | --- | --- |
| S2-PR-21 | The UI and API distinguish, with consistent labels: **confirmed historical result**, **official issue disclosure**, **third-party observation**, **unofficial indicator (GMP)**, **tentative/estimated**, **unavailable**, **not disclosed yet**, **not applicable**, **withheld (not licensed for this display)**, **zero (a real reported 0)**, **not meaningful** and **stale** (section 5). Partial records show each field's own state. | M |
| S2-PR-22 | Freshness: each page shows the newest and oldest **last-verified** time of its data (not just publication time). Values past their freshness threshold (`DATA_MODEL.md` section 13) are marked **stale** and never presented as current. No fact class is "never stale"; final data is re-verified on a schedule. | M |
| S2-PR-23 | Reliable error states: when the source or our API is unavailable, the page shows the last good data, labelled with its as-of time, or a clear error. It never shows a blank where a zero might be inferred. | M |
| S2-PR-24 | When two sources disagree on a value, the shown value follows the documented source precedence, and the conflict is recorded for operators (and optionally shown as "sources differ"). | S |

### 4.6 Non-functional requirements

| ID | Requirement | Pri |
| --- | --- | --- |
| S2-PR-25 | The existing Stage 1 visual identity (navy/emerald, editorial type), accessibility level (WCAG 2.2 AA as tested in Stage 1) and responsive behaviour are preserved. | M |
| S2-PR-26 | The existing synthetic regression tests keep passing. Synthetic fixtures remain available for tests and are **never** mixed into real-data views. | M |
| S2-PR-27 | Provider API keys live only on the server (`SECURITY_AND_LICENSING.md`). | M |
| S2-PR-28 | Performance targets are set per route class before any benchmark (D09/D19). No 10,000 RPS claim. PostgreSQL capacity (including the serialised commit clock) requires benchmarking. | S |
| S2-PR-29 | **Channel and access boundaries:** the research service is internal; browsers reach only `apps/web`; **no third-party API, bulk export, CSV or data feed**; rate limits, caps and enumeration alerts **slow and expose** scraping; they do not prevent it, and residual risk is a licensing question (`API_CONTRACTS.md` section 1). | M |
| S2-PR-30 | **Rights fail closed:** a value is shown only if a usable grant covers its field, channel and representation; revocation takes effect within owner-approved deadlines (proposed: replicas ≤ 15 s, last cached copy anywhere ≤ 15 s + `T_MAX` = 315 s), enforced by an absolute `deliverUntil` that no cache layer may extend; withheld values leave no hint of what they were. | M |
| S2-PR-31 | **Reproducible history:** a **pinned** comparison can be reproduced from its stored manifest of observation identities: still-readable cells have identical canonical content, cells whose inputs are no longer readable are withheld, and **no other source is ever substituted**. A *dynamic* comparison makes no such promise. | M |
| S2-PR-32 | **Comparisons and aggregates follow a metric registry** with defined periods, accounting basis, price basis, rounding, undefined-value outcomes, cohorts and coverage denominators (`DATA_MODEL.md` section 12). | M |

## 5. Value classification (product language)

| Class | Meaning | Example label in UI |
| --- | --- | --- |
| Official disclosure | Stated in a regulator- or exchange-published document or notice | "Per RHP dated 3 Nov 2026" |
| Confirmed result | A final, published outcome | "Final subscription (exchange data)", "Listing-day close" |
| Third-party observation | From a licensed aggregator, not yet matched to an official source | "Source: <vendor>, as of 10:30 IST" |
| Unofficial indicator | GMP or other grey-market figures | "Unofficial GMP: not an exchange price" |
| Tentative / estimated | A date or figure the source marks as not final | "Tentative" |
| Unavailable | We don't have it (not published, or not licensed) | "Not available" |
| Not applicable | Doesn't apply (e.g. no employee reservation) | "Not applicable" |
| Not disclosed yet | The issuer has not published it (e.g. final price before pricing) | "Not disclosed yet" |
| Withheld | We hold it but are not licensed to show it on this channel | "Not available" (no hint of the value) |
| Not meaningful | Inputs exist but the ratio has no meaning (P/E with EPS ≤ 0) | "Not meaningful" |
| Zero | A real, reported 0 | "0" (never used for missing) |
| Stale | Was valid, but is past its freshness threshold | "Last updated 3 days ago" badge |

## 6. Product boundaries (unchanged owner prohibitions)

- No IPO applications, bids or UPI mandates; no broker orders or trading; no payments; no lending; no PAN collection; no personal investment-account data.
- No investment recommendations, ratings, target prices, guaranteed returns or listing-gain predictions. Descriptive history is allowed, with disclosures.
- No scraping of restricted endpoints, no bypassing access controls, and no use of publicly visible data without confirmed rights.
- No synthetic or invented values presented as real.
- Qualified legal review of disclaimers and of whether any feature falls under SEBI research-analyst or investment-adviser regulation before public launch. No compliance claim is made here.

## 7. GMP position

GMP is unofficial, unregulated grey-market information. It is included **only if** a source is approved whose terms explicitly permit commercial display, with its methodology documented. Until then, S2-PR-08 renders "Not available from an authorized source". GMP is never used in a computed field, a comparison ranking or an aggregate claim.

## 8. Requirement dependencies on approvals

| Requirements | Blocked until |
| --- | --- |
| All real-data display (S2-PR-01 to S2-PR-24 with live data) | D05 register entry approved, an **executed licence with a completed field-by-field rights matrix**, and the gates G3 (bounded staging import), G4 (historical backfill) and G5 (public launch) in `IMPLEMENTATION_PLAN.md` section 1.1 |
| Synthetic backend engineering (Phase 2A/2B) | Codex re-review passed, then GA-entry (SD-04 to SD-07, SD-11 to SD-14). **Not blocked by F01.** |
| S2-PR-08 GMP | A GMP source with documented display rights, plus GMP methodology approval (D06) |
| S2-PR-10 financials | A source licensed for issuer financials, or a documented manual-extraction process from offer documents (owner decision, SEBI permission, U7) |
| S2-PR-18 to S2-PR-20 aggregates | D06 methodology approval for each published statistic |
| Any public launch | D10, legal review and deployment approval |
