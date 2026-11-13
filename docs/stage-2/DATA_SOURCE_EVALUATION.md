# Stage 2 — data source evaluation (PROPOSED, revision 3)

> **Revision 2 (after Codex's REQUEST CHANGES review of `b2d1777`; see `CODEX_REMEDIATION_REPORT.md`).**
> - **F01 (BLOCKER):** no executed licence establishes rights for the complete IPO STAT product. Section 9 adds the required **field-by-field rights matrix**, in which every entry is currently *not granted*, and a scope-change record template.
> - Codex's additional source corrections are reconciled in section 10, with disagreements between Codex's statements and Claude's 2026-11-12 reading shown openly, not overwritten.
> - Unverified assumptions U1 to U10 were reconciled and extended (U11 to U14) in section 7.2, with a three-way split: **provider claim**, **legally confirmed**, **runtime tested**. Today nothing is in the last two columns.
> - **Corrected bottom line:** the earlier summary said no vendor documents category-wise subscription. Codex reports that IPO Guru publishes a category/subcategory subscription schema; Claude's reading found the endpoint but no schema (section 10). That is an unresolved discrepancy, not a settled gap.
> - **An API key does not grant redistribution rights, and a missing licence is never authorisation to access, store or display live data.**
> - **Revision 3 (review of `6a272cc`):** default-deny is preserved; **no vendor licence is granted or implied anywhere in this document**; section 9.4 separates outstanding commercial requirements from blockers to synthetic engineering and points to the exact G3 and G4 requirements in `IMPLEMENTATION_PLAN.md` section 1.2.

| | |
| --- | --- |
| Research date | 2026-11-12 |
| Method | Reading public documentation, pricing and terms pages only. No sign-ups, no API calls (including free or keyless ones), no scraping, no attempt around blocks. |
| Status | Findings for owner and Codex review. **No source is selected or approved.** Licence readings are not legal advice; every source needs written confirmation before use (`SECURITY_AND_LICENSING.md` section 5). |

**Evidence labels used throughout:**
- **VERIFIED:** stated on a page we actually loaded (URL given).
- **CLAIMED:** marketing claims, search snippets or third-party reports not confirmed on the primary page.
- **UNKNOWN:** could not be established.

**Access limits during research:**
- Every `nseindia.com` / `nsearchives.nseindia.com` URL timed out.
- `bseindia.com` returned HTTP 403.
- `cmots.com` and `capitaline.com` rendered no content.
- The IPO Central terms page returned 403.

Statements about those sites are therefore CLAIMED or UNKNOWN, not VERIFIED.

## 1. Summary

| Source | Type | IPO API / feed | Category-wise subscription | SME | History | Public display rights | Price |
| --- | --- | --- | --- | --- | --- | --- | --- |
| SEBI | Regulator | **No** (HTML listing + PDFs) | No (in PDFs, if at all) | Offer documents for both | 2,283 draft-document records listed | Reproduction with **emailed permission** + prominent acknowledgement; no framing (VERIFIED) | Free |
| NSE / NSE Emerge (NSE Data & Analytics) | Exchange | No IPO product found (CLAIMED/UNKNOWN) | UNKNOWN | UNKNOWN | UNKNOWN | Website terms reportedly **prohibit automated collection** (CLAIMED); licensed display via NSE Data & Analytics (CLAIMED) | Price sheet exists, unread |
| BSE / BSE SME | Exchange | No IPO product in the (2014) corporate-data sheet (VERIFIED, dated) | UNKNOWN | UNKNOWN | UNKNOWN | Redistribution needs written consent (CLAIMED) | UNKNOWN |
| CMOTS (APIDataFeed) | Licensed vendor (claims exchange empanelment) | **Yes**: 11 IPO endpoints (VERIFIED) | **Not in listed fields** | Not flagged | UNKNOWN | **"Exhibition on its website"** permitted; no resale to other data vendors; platforms filled in per contract (VERIFIED template terms) | After login |
| Accord Fintech (ACE Datafeed) | Licensed vendor ("authorized" BSE/NSE vendor) | API/FTP feed listing IPO coverage (VERIFIED, no schema) | UNKNOWN | UNKNOWN | UNKNOWN | UNKNOWN | Contact sales |
| ipoalerts | Aggregator | Yes (VERIFIED) | **No: overall only, NSE only** | Yes (type SME) | "since 2012" per FAQ (CLAIMED) | Personal and commercial display permitted; no redistribution; **stop using data on termination** (VERIFIED) | ₹4,499–12,499 a year (VERIFIED) |
| IPO Guru | Aggregator | Yes (VERIFIED) | Endpoint exists (Standard+); schema undocumented | Yes | "since 2019", "300+ IPOs" (CLAIMED) | **Conflicting:** the API page allows paid commercial use with attribution; the site terms say personal use only and no republishing (VERIFIED) | ₹990–4,990 a year (VERIFIED) |
| Upstox IPO API | Broker API | Yes (VERIFIED) | No: overall only | Yes (sme) | UNKNOWN | **Unpublished**; tied to a user token | Not published |
| Prime Database | Specialist research | Web access only; no API (VERIFIED) | UNKNOWN | Yes (SME service) | Since 1989 (VERIFIED as claim on own site) | "No part … reproduced without explicit permission" (VERIFIED) | Annual subscription |
| Zerodha Kite Connect | Broker API | No IPO endpoint | — | — | — | **Public display prohibited** (VERIFIED) | — |
| TrueData, Global Datafeeds | Vendors | Fundamentals, no IPO module | — | — | — | TrueData: subscriber's own use only (VERIFIED) | Contact sales |
| Chittorgarh, InvestorGain, IPO Central (GMP sites) | Publishers | No API | — | — | — | **No licence; written permission required** (VERIFIED for Chittorgarh and InvestorGain) | — |

**Bottom line:**
1. No official exchange or regulator API for IPO data was found.
2. No vendor in the material Claude read documents **category-wise subscription** together with a public-display licence. **Amended in revision 2:** Codex reports that IPO Guru publishes a category/subcategory subscription schema (Claude saw the endpoint only); this is unresolved (section 10), and IPO Guru's own terms conflict. The gap is still the most important question for vendor calls.
   - **None of these is a licence for IPO STAT's full product**: no executed agreement exists (F01, section 9).
3. Only two providers publish terms that explicitly permit public display:
   - **CMOTS**, the only one among vendors claiming exchange empanelment ("exhibition on its website", via a template contract);
   - **ipoalerts**, an aggregator: display is permitted, but use must stop on termination.

## 2. Official sources

### 2.1 SEBI

**VERIFIED:**
- **Reuse.** https://www.sebi.gov.in/website-policy.html says: "Material featured on this Website may be reproduced free of charge after taking proper permission by sending a mail to us". The material must be "reproduced accurately and not to be used in a derogatory manner or in a misleading context", and "the source must be prominently acknowledged".
  - Third-party copyright material is excluded.
  - Linking is allowed without permission, but "we do not permit our pages to be loaded into frames on your site".
  - The page says nothing about automated access.
- **Offer documents.** The "Draft Offer Documents filed with SEBI" listing (https://www.sebi.gov.in/sebiweb/home/HomeAction.do?doListing=yes&sid=3&ssid=15&smid=10) has Date and Title columns, links to detail pages, and often an abridged-prospectus PDF.
  - It shows 2,283 records, 25 per page, with filters for Red Herring and Final Offer Documents.
  - There is no API, RSS, bulk download or export.
- **RSS.** https://www.sebi.gov.in/rss.html offers a feed of press releases, circulars and orders only, not offer documents.
- **Market data index.** SEBI's curation page (https://www.sebi.gov.in/Curation_Links_for_Securities_Market_Data.html) points "Primary Market – Equity Issues" to NSE and BSE public pages. SEBI does not itself publish issue-level structured data.

**CLAIMED:**
- The Handbook of Statistics has Excel tables, including primary-market aggregates.
- The SEBI data-sharing policy is for research and academic access only.

**Use in IPO STAT:**
- Links to offer documents. Linking needs no permission.
- With emailed permission: document metadata, and possibly facts extracted from offer documents, with prominent acknowledgement.
- **Not** a structured feed. Any extraction would be manual and reviewed, and is subject to SEBI permission and legal confirmation.

### 2.2 NSE (including NSE Emerge) and NSE Data & Analytics

- **VERIFIED:** nothing. Every NSE URL timed out.
- **CLAIMED (search snippets of NSE pages):**
  - The website Terms of Use say "User is prohibited to conduct any systematic or automated data collection activities (including scraping, data mining, data extraction and data harvesting)".
  - NSE Data & Analytics Ltd (formerly DotEx) licenses real-time, EOD and historical data, "corporate data" and snapshots. Display or redistribution applications pay fees under its terms.
  - A domestic price sheet dated March 2026 exists (unread).
  - No IPO or primary-market product appeared in the listings seen.
- **Implication:** IPO STAT must **not** collect data from nseindia.com IPO pages, even though SEBI's index links to them. Exchange data comes only through a licence (direct or via an authorized vendor).

### 2.3 BSE (including BSE SME)

- **VERIFIED:**
  - A **June 2014** BSE Corporate Data product sheet (via Deutsche Börse) lists corporate announcements, shareholding, results and corporate actions in XML. **No IPO product** is listed. It is old and must be re-confirmed.
  - A news report (Free Press Journal) says BSE will license international clients directly from 1 Jan 2027; domestic licensing is already direct.
- **CLAIMED:**
  - Redistribution requires "prior written consent".
  - Distribution is through leased lines, vendors, APIs or files.
- **Blocked (403):** BSE's data-products page, its terms page and its tariff PDF.

### 2.4 Registrars

- **KFin Technologies (VERIFIED):** https://www.kfintech.com/terms-of-use/ says "no use, reproduction, transformation or storage of the Proprietary Information" without written permission. **Not usable** without an agreement.
- **MUFG Intime (Link Intime):** UNKNOWN.

## 3. Third-party providers

### 3.1 CMOTS Infotech: APIDataFeed

**VERIFIED** (https://www.apidatafeed.com/, /product/ipo, /terms-of-use):
- **IPO endpoints:** Forthcoming, Open/Current and Closed IPOs; Draft Prospectus; Basis of Allotment; New Issue Monitor (+Details); New Listing NSE/BSE EOD; Best Performers NSE/BSE EOD.
- **Fields:**
  - issue type, issue size (₹ crore), price band, open, close and book-building dates;
  - minimum application and further multiples (the lot);
  - listing price;
  - new-listing EOD: list date, list price, offer price, high, low, close, volume, % change.
- **Formats:** grid, XML or JSON (base `apis.cmots.com`).
- **Terms:**
  - "Client will use the subscribed data only for exhibition on its website."
  - "will not re-distribute nor re-sell the subscribed data to any other data vendor."
  - Attribution: the statement "Data Powered by C-MOTS INFOTECH –ISO Certified 9001:2015' website www.cmots.com" is required on **hard-copy outputs**. No attribution requirement is stated for website display (re-checked directly on 2026-11-12).
  - The terms read as a **contract template**: Schedule II contains the unfilled placeholder "<mention all the platforms for which data is subscribed>". Platform scope is therefore negotiated per contract.
  - Payment is "in favour of C-MOTS Internet Technologies Pvt Ltd", which identifies a contracting entity.
  - The page says nothing about data after termination.
  - The client must tell C-MOTS how and where the data is presented.
  - Billing is annual, auto-renewing, with one month's notice and non-refundable fees.

**Gaps:**
- **No category-wise subscription and no SME flag in the listed fields.**
- The site footer says ©2017, so the catalogue may be dated.

**UNKNOWN:** price, rate limits, history depth, SME, update frequency, and whether stored history may be kept after termination.

### 3.2 Accord Fintech: ACE Datafeed / ACE Web

- **VERIFIED** (https://www.accordfintech.com/market-data-feed, /products-we-offer):
  - "Through FTP And API"; coverage includes IPOs, company information, historical and EOD data.
  - Calls itself an "Authorized data feed vendor of BSE/NSE/MCX/NCDEX".
  - ACE Web serves financial portals and media.
- **UNKNOWN:** IPO schema, subscription, SME, history, licence terms, price.

### 3.3 ipoalerts

**VERIFIED** (https://ipoalerts.in, /pricing, /terms-of-service, /changelog, /docs/api-reference/*):
- **Operator:** self-described "aggregator platform". **No registered company name or address.** Indian law, Navi Mumbai courts.
- **Stated sources:** "registrar platforms, broker platforms, issuer filings, and public disclosures including exchange announcements". Data "can be a few minutes behind".
- **API:**
  - `GET /ipos` (status open, upcoming, listed, closed or announced; type EQ, SME or DEBT; source nse or bse; date, year and page filters; `includeGmp`), `GET /ipos/{id}`, `GET /ipos/{id}/gmp` (5-minute to weekly intervals, aggregated across named GMP sources).
  - Header `x-api-key`.
- **Fields:** schedule, price range, lot (`minQty`), `minAmount`, issue size, prospectus URL, listing gain (nullable), GMP, and **subscription overall only, from NSE**.
  - **No category-wise subscription, listing price, allotment or financials documented.**
  - "listed" status means listed within the last 3 days.
- **Pricing (excl. GST):**

  | Plan | Yearly | Requests / month |
  | --- | --- | --- |
  | Free | ₹0 | 750 (25/day cap); open IPOs only |
  | Pro | ₹4,499 | 1,000 |
  | Pro | ₹8,999 | 2,500 |
  | Pro | ₹12,499 | 5,000 |

  - Pro includes "all historical IPOs".
  - The GMP add-on is **unpriced publicly**.
  - The docs conflict on the free-tier limit (25/day vs 8,640/day).
- **Terms:**
  - "This licence covers both personal and commercial use".
  - May "Display the Data to your end users in your websites…" and "Store and cache the Data as reasonably needed".
  - "You may not redistribute the Data".
  - **On termination, "stop using the Data to update or power your products"**.
  - Must not present the data as official exchange or regulator data.
  - "as is"; liability capped at fees paid; an SLA only on Enterprise.
  - Attribution: **terms silent**.

**CLAIMED:**
- "Every Indian IPO on NSE and BSE, mainboard and SME".
- NSE records since 2012.
- "500+ apps".

### 3.4 IPO Guru

**VERIFIED** (https://www.ipoguru.in/ipo-gmp-details-developer-api, /terms-conditions, /disclaimer, /about-us):
- **Operator:** team-run since 2019, with **no legal entity or governing law stated**. Keys are issued manually by email. An aggregator; GMP is "gathered from market sources".
- **API** (`/api/v2`, `X-API-KEY` header):
  - `/ipos`, `/ipos/{slug}`, `/gmp`;
  - `/ipos/{slug}/gmp/history` (Standard+);
  - `/ipos/{slug}/subscription` (Standard+);
  - `/subscription/history` and intraday GMP (Pro);
  - `/anchors`.
  - Money is sent as strings. Nulls are documented as "unknown, not zero".
- **Pricing:**

  | Plan | Yearly | Requests / day |
  | --- | --- | --- |
  | Basic | ₹990 | 250 |
  | Standard | ₹2,990 | 1,000 |
  | Pro | ₹4,990 | 3,000 |
  | Enterprise | custom: bulk export, webhooks, signed contract | — |

- **Terms conflict:**
  - The **API page** says: free tier non-commercial; paid tiers commercial with a dofollow attribution link; "Raw responses may not be resold, redistributed, or republished as a competing data feed".
  - The **site-wide terms** say "for your own personal use" and forbid you to "Republish… Redistribute content".
  - No precedence clause. Under our principle 3 (`SECURITY_AND_LICENSING.md`), the restrictive reading applies until written confirmation.
- **UNKNOWN:** subscription response schema (category split?), upstream sources, completeness.

### 3.5 Upstox IPO API

- **VERIFIED** (upstox.com developer docs):
  - `GET /v2/ipos` (status, regular or SME) and `GET /v2/ipos/{id}`.
  - Price band, lot, issue size, full timeline, overall subscription and listing price.
  - Bearer token; page size ≤ 30.
- **No published display or redistribution terms.** A forum question about commercial use was unanswered.

### 3.6 Others

| Provider | Finding |
| --- | --- |
| Prime Database | Primary-market specialist since 1989 with an SME service. Web access only. Reproduction needs explicit permission (VERIFIED). Worth a licence enquiry. |
| Zerodha Kite Connect | No IPO endpoint. "cannot be displayed to the public at large" (VERIFIED). **Excluded.** |
| TrueData | Fundamentals API, no IPO. "Subscriber's own use" only (VERIFIED). Financials fallback at most. |
| Global Datafeeds | Fundamentals API, no IPO category (VERIFIED). Possible financials fallback; terms unread. |
| EODHD / LSEG / Capital IQ / Bloomberg / Morningstar | Global IPO or deal data. India coverage not stated or not verified. Enterprise pricing. Low priority. |
| Chittorgarh / InvestorGain / IPO Central | GMP publishers. No licence offered. Reuse needs written permission. **Excluded** unless a written licence is granted. |
| Apify "India IPO Tracker" and similar | Community scrapers of the sites above. **Excluded** (unlicensed). |

## 4. Shortlist and recommendation

| Rank | Candidate | Role | Why | Must confirm in writing |
| --- | --- | --- | --- | --- |
| 1 | **CMOTS (APIDataFeed)** | Primary | Only published terms that explicitly allow website display (template contract, named legal entity); claims exchange empanelment; widest IPO endpoint set, incl. listing-day data | Category-wise subscription; SME; history depth; price; rate limits; retention after termination; mobile; current catalogue |
| 2 | **Accord Fintech** | Primary alternative | Authorized-vendor claim; IPO + fundamentals; serves portals | Everything: schema, terms, price |
| 3 | **ipoalerts** | Secondary / prototype | Documented API, published prices, display permitted | Termination clause (archive), category-wise subscription roadmap, attribution, GMP add-on price and rights |
| 4 | **Prime Database** | Historical depth | Deepest primary-market history incl. SME | Whether any licensed bulk or API product exists |
| 5 | **NSE Data & Analytics / BSE** | Official exchange licence | Authoritative category-wise and listing data, if licensable | Whether IPO data is a licensed product at all; fees; display terms |
| — | **SEBI** | Documents (links + metadata) | Official and free | Emailed permission for metadata or extract display; acknowledgement wording |

**Recommendation (SD-08):**
1. Pursue quotes from CMOTS and Accord as the primary, and ask NSE Data & Analytics and BSE whether IPO data is licensable.
2. Treat ipoalerts as a low-cost **prototype or secondary** source only if its termination clause is acceptable for non-archival use.
3. Link offer documents from SEBI.
4. Leave GMP as "Not available" unless a licence is obtained.
5. **IPO Guru is not recommended as a primary source** until it identifies a legal entity and resolves its terms conflict in writing.

## 5. Capability matrix against Stage 2 requirements

| Requirement | CMOTS | Accord | ipoalerts | IPO Guru | Upstox | SEBI |
| --- | --- | --- | --- | --- | --- | --- |
| Issue master (price band, lot, dates, size) | ✓ (V) | ? | ✓ (V) | ✓ (V) | ✓ (V) | PDFs |
| Category-wise subscription | ✗ listed | ? | ✗ (overall NSE) | ? endpoint exists | ✗ (overall) | ✗ |
| Listing-day price / performance | ✓ EOD (V) | ? | listing gain (nullable) | ✓ (V) | listing price | ✗ |
| Issuer financials / P/E | ? | fundamentals product | ✗ | partial "kpis", valuation (nullable) | ✗ | in offer documents |
| Offer-document links | Draft prospectus endpoint | ? | prospectus URL | "frequently null" | ? | ✓ |
| SME | ? | ? | ✓ | ✓ | ✓ | ✓ |
| GMP (unofficial) | ✗ | ✗ | add-on | ✓ | ✗ | ✗ |
| Public display licence | ✓ (V) | ? | ✓ with termination limit (V) | conflicting (V) | ? | with permission (V) |

V = verified on the provider's page; ? = unknown; ✗ = not offered in documentation read.

## 6. Questions for vendors (send with quote requests)

**All vendors:**
1. What is your legal entity, and will you sign a licence?
2. Is public, logged-out commercial display permitted on web and mobile, including derived statistics?
3. May we store data, for how long, and may we keep using stored history after termination?
4. What attribution do you require?
5. What is the per-field provenance (exchange, registrar, filings)? What is your correction process?
6. Is category-wise subscription (QIB, NII, bNII, sNII, retail, employee), day-wise and final, available? From what year, for Mainboard and SME?
7. What are your update latency during bidding, rate limits, history depth, SLA and deprecation notice?
8. Is there a bulk historical export? What is the price per plan?
9. **Upstream authority:** which exchange, registrar or filing is each field sourced from, and are you entitled to sublicense it to us? Provide it in writing.
10. **Field-by-field rights** for the matrix in section 9: per field, may we (a) display publicly, (b) deliver to our own front end, (c) store raw and normalised, (d) derive statistics, (e) cache at an edge, (f) keep backups, (g) keep using stored history after termination? What must we delete, how fast, and may we keep backups until they expire?
11. Do you permit **internal delivery to our own front end while forbidding API redistribution**, and do you require a stated attribution?

**Exchanges:**
- Is IPO or primary-market data (issue master, bids by category, basis of allotment, listing day) a licensed product?
- What are its fees, display rules and delay requirements?
- Does the website ban on automated collection apply to the public IPO pages?

**SEBI:**
- Permission and wording to display offer-document metadata and links; whether extracted facts may be shown.

**IPO Guru:**
- Legal entity; which terms govern; the subscription schema.

**ipoalerts:**
- Termination clause for archived data; GMP add-on price and rights; the category-wise roadmap.

## 7. Verified facts vs unverified licensing assumptions

The plan depends on some things we have **verified** and some we are only **assuming**. Assumptions must be confirmed in writing before the gate they block.

### 7.1 Verified (read on the provider's own page, 2026-11-12)

| Fact | Source |
| --- | --- |
| SEBI allows reproduction only after emailed permission, with prominent acknowledgement and no framing | sebi.gov.in/website-policy.html |
| SEBI publishes offer documents as an HTML listing and PDFs, with no API or bulk export | SEBI offer-document listing |
| CMOTS documents 11 IPO endpoints and the field lists in section 3.1 | apidatafeed.com/product/ipo |
| CMOTS template terms: "exhibition on its website", no resale to other data vendors, platforms to be filled in per contract, annual auto-renewal; credit line required on hard copies | apidatafeed.com/terms-of-use (re-checked directly) |
| ipoalerts terms: personal and commercial use; display on websites and apps; store and cache "as reasonably needed"; no redistribution; stop using on termination; no attribution clause; liability capped at fees paid | ipoalerts.in/terms-of-service §6.1–6.6, §10.2 (re-checked directly) |
| ipoalerts documents overall NSE subscription only; published prices | ipoalerts.in/docs, /pricing |
| IPO Guru endpoints and prices; its API-page and site-wide terms conflict | ipoguru.in developer API page, /terms-conditions |
| Zerodha Kite Connect forbids public display | kite.trade/terms |
| Chittorgarh and InvestorGain grant no licence without written permission | Their disclaimer pages |
| KFin restricts reuse without written permission | kfintech.com/terms-of-use |

### 7.2 Unverified assumptions the plan relies on (reconciled in revision 2)

Three evidence levels are tracked separately for each assumption. A provider's own statement is a **claim**; it becomes **legally confirmed** only with an executed contract or written confirmation naming the field, channel and representation; it becomes **runtime tested** only when a bounded, authorised trial has shown the coverage is really delivered. **Today no assumption is legally confirmed or runtime tested.**

| # | Assumption | Provider claim | Legally confirmed | Runtime tested | Blocks |
| --- | --- | --- | --- | --- | --- |
| U1 | At least one vendor will license **category-wise subscription** for public display | Possibly: IPO Guru's category/subcategory schema is reported published (Codex); Claude's 2026-11-12 reading found the endpoint but no schema. **Discrepancy, re-verify.** CMOTS and ipoalerts: no. | No | No | S2-PR-07 at full scope; subscription comparison rows |
| U2 | CMOTS's template covers a free, public, logged-out website (and any later app) and derived statistics | Template says "exhibition on its website"; platforms are a blank placeholder | No | No | G3 for CMOTS |
| U3 | A vendor licence allows **keeping stored history after termination** | CMOTS silent; **ipoalerts contradicts** (stop using the data on termination) | No | No | Archive durability |
| U4 | CMOTS and Accord are exchange-empanelled | Their own sites; unverified with NSE/BSE | No | No | Provenance confidence |
| U5 | NSE's published terms restrict automated collection | **Codex states this as established**; Claude could not load the pages (search snippets only). Treated as true. | n/a | n/a | Nothing: we never collect from exchange sites |
| U6 | NSE or BSE license IPO data as a product | Unresolved. **Codex: NSE data dissemination needs a suitable agreement and IPO-specific licensed coverage is unresolved; BSE offers licensed data products but IPO-specific fields and terms are unverified.** | No | No | Whether an exchange licence is an option |
| U7 | SEBI permits showing offer-document metadata or extracted facts | **Codex/SEBI policy: reproduction needs permission and acknowledgement; direct linking is separately permitted; no structured feed established.** Permission not yet requested. | No | n/a | Metadata and manual extraction |
| U8 | Vendor prices fit the budget | Unknown for CMOTS, Accord, Prime, exchanges | No | n/a | SD-08 / G3 |
| U9 | Derived aggregates count as permitted use, not redistribution | **ipoalerts: Codex reports published terms permit derived analysis; Claude's reading did not record this; re-verify the clause.** Others unknown. | No | n/a | S2-PR-18 to S2-PR-20 |
| U10 | "Every IPO" / "since 2012/2019" coverage claims are accurate | Marketing claims | n/a | No | Coverage statements |
| **U11** | The vendor holds **upstream authority** to sublicense each field to us | Unknown for all | No | n/a | F01, G3 |
| **U12** | The licence allows **backup copies**, and states what happens to them on termination | Unknown for all | No | n/a | Backup and restore design (`DATA_MODEL.md` 7.6) |
| **U13** | The provider's **update latency, history depth and SME coverage** match our freshness and history policy | Marketing only | n/a | No | Freshness thresholds, S2-PR-01 |
| **U14** | The provider's **termination notice and revocation timing** are compatible with our measurable deadlines | Unknown | No | n/a | `DATA_MODEL.md` 7.4 |

## 8. Pending investigations

- **GitHub "ipotrackr" repository: investigation pending. Not audited.** The owner has not yet supplied the separate investigation prompt for this repository. Nothing in this document set is based on it, and no claim is made about its code, data sources or licensing. It will be evaluated under its own instruction, using the same verified/claimed/unknown discipline. Any data it uses would need its own source-rights check before any reuse.
- Vendor quote requests and written licence confirmations (track 2.L in `IMPLEMENTATION_PLAN.md`).
- Re-try NSE and BSE terms pages from a different network or time, without bypassing any block, to move U5 and U6 out of "unverified".

## 9. Field-by-field rights matrix (F01)

**Purpose.** The licence blocker is that no executed agreement establishes rights for the complete product. This section is the document the owner completes, per provider, **before** any real data is imported. It is the human-readable form of the `rights_grant` table (`DATA_MODEL.md` section 7).

**Rule.** An empty cell means **not granted**. A cell is "granted" only when the evidence column names an executed contract or written confirmation and a clause. A provider's marketing or terms page is recorded as `provider_claim`, which the system treats as no right.

### 9.1 Required fields (the product need, from `PRODUCT_REQUIREMENTS.md`)

| Group | Fields |
| --- | --- |
| Issue master | name, board (Mainboard/SME), exchanges, price band low/high, final issue price, lot size, issue size and structure (fresh, OFS, post-issue shares), dates (open, close, allotment, refund, credit, listing), lifecycle events |
| Subscription | category-wise shares offered, shares bid, multiple; day-wise cut-offs; final; per consolidation basis; **Mainboard and SME, historical** |
| Listing | per exchange open/high/low/close/volume, issue price |
| Financials | restated revenue, PAT, EPS, net worth, borrowings, with period and basis |
| Documents | offer-document links and publication dates |
| GMP | unofficial series (optional) |
| History | all of the above over the full history window we claim |

### 9.2 Matrix template (one per provider; current state shown for all candidates)

Columns per (provider, field group): **upstream authority**, **field coverage tested?**, then rights for each channel/representation: **public web display**, **internal delivery**, **third-party API**, **export**, **derivation**, **edge cache**, **raw storage**, **normalised storage**, **quarantine excerpt**, **backup**, **retention limit**, **termination effect**, **historical use after termination**, **evidence** (contract or confirmation, clause), **exclusions**.

**Current state (2026-11-13), identical for every candidate:** no executed agreement exists; every grant cell is **NOT GRANTED**; coverage is **untested**. The table records what published materials *claim*, so the owner knows what to ask for:

| Provider | Upstream authority | Fields it claims to carry | Published-terms position (claim only) | Obvious exclusions / conflicts | Evidence level |
| --- | --- | --- | --- | --- | --- |
| CMOTS (APIDataFeed) | Unknown; claims exchange empanelment | Issue master, listing-day data, draft prospectus; **no category-wise subscription, no SME flag in listed fields** | Template: "exhibition on its website"; no resale to other vendors; platforms blank in template; silent on post-termination and backups | Subscription, history depth, SME, derivation, retention all unconfirmed | claim |
| Accord Fintech | Unknown; claims authorised vendor | IPO feed advertised; schema unknown | Unknown | Everything | claim |
| ipoalerts | "Registrar platforms, broker platforms, issuer filings, public disclosures" (unverified) | Issue master; overall NSE subscription only; GMP add-on | Display on websites/apps, store/cache "as reasonably needed" (claim); **no redistribution; stop using data on termination**; Codex reports derived analysis also permitted | Category-wise subscription absent; historical use after termination contradicted; no legal entity; third-party programmatic redistribution restricted | claim |
| IPO Guru | Unknown ("market sources") | Issue master; subscription endpoint (schema disputed, section 10); anchors; GMP | **Conflicting**: API page allows paid commercial use with attribution; site terms say personal use only. Restrictive reading applies. | No legal entity; terms conflict unresolved | claim |
| Upstox IPO API | Broker data | Issue master; overall subscription | Unpublished; tied to a user token | Redistribution unknown | claim |
| NSE / NSE Data & Analytics | Authoritative (exchange) | Unresolved for IPO | Website terms restrict automated collection; dissemination needs an agreement (Codex) | IPO-specific licensed coverage unresolved | none |
| BSE | Authoritative (exchange) | Licensed data products exist; IPO fields unverified | Redistribution needs written consent | IPO-specific fields and terms unverified | none |
| SEBI | Regulator | Offer documents (links, metadata) | Reproduction requires permission and acknowledgement; direct linking permitted; no framing; no structured feed | Facts extracted from documents need permission | none |
| Prime Database | Specialist publisher | Web access only | Reproduction needs explicit permission | No API | claim |

### 9.3 If a required field cannot be licensed: scope-change record (owner decision, **PENDING**)

A required field that no source can license for public display must not be shown. The change is recorded, not silently dropped. Template (to be recorded in `DECISIONS.md` only when the owner decides):

```text
Scope change ID:         SC-<n> (PENDING)
Requirement affected:    e.g. S2-PR-07 category-wise subscription
Field(s) not licensable: e.g. subscription.* by category, SME, history before <year>
Evidence of the attempt: providers asked, dates, written responses (or silence)
Chosen response:         (a) show overall subscription only; (b) show "Not available from an
                         authorized source"; (c) defer the feature; (d) pursue an exchange licence
Effect on comparison and aggregates: rows removed or reduced, coverage statement text
Owner approval reference: (none yet)
```

The default, until the owner decides, is (b): the product states what it does not have.

### 9.4 Outstanding requirements versus blockers to synthetic engineering

| Item | Status | Blocks |
| --- | --- | --- |
| Executed licence or written confirmation, per source | **None exists** | G3 (real data); **not** 2A or 2B |
| Completed rights matrix with clause references | **Empty** (every grant NOT GRANTED) | G3; **not** 2A or 2B |
| Upstream authority, backup and termination terms | Unknown for every provider | G3 |
| Historical-coverage and post-termination rights | Unknown (ipoalerts contradicts) | G4 |
| Price and spend approval | Unknown for the empanelled vendors | G3 |
| SEBI permission; counsel review | Not requested / not done | extracts; G5 |
| Codex re-review of the design; owner approvals SD-04 to SD-07, SD-11 to SD-14 | Pending | **2A** |

Exactly what G3 and G4 each require is listed in `IMPLEMENTATION_PLAN.md` section 1.2.

### 9.5 What the matrix gates

- **G3 (bounded licensed staging import)** requires the matrix completed and evidenced for **every field the staging import will write** (`IMPLEMENTATION_PLAN.md` section 1).
- **G4 (historical backfill)** additionally requires rights for historical coverage, retention, derivation and post-termination use.
- Synthetic engineering is **not** blocked by F01.

## 10. Reconciliation of Codex's source-research corrections (2026-11-13)

Codex's statements below are recorded as supplied by the owner; Claude's 2026-11-12 reading is kept alongside, and disagreements are flagged, not resolved by overwriting.

| Source | Codex correction | Claude's earlier finding | Reconciliation |
| --- | --- | --- | --- |
| SEBI | Reproduction requires permission and acknowledgement; direct linking is separately permitted; no structured feed established | Same (website policy; no API/RSS/bulk for offer documents) | **Agree.** Wording tightened in sections 1 and 2.1. |
| NSE | Published terms restrict automated collection; data dissemination requires a suitable agreement; IPO-specific licensed coverage unresolved | Pages timed out; terms known only from search snippets (CLAIMED) | **Adopt Codex's statement as the operating assumption.** Not independently verified by Claude. U5, U6 updated. |
| BSE | Offers licensed data products; current IPO-specific fields and terms unverified | 2014 corporate-data sheet had no IPO product; pages 403 | **Compatible.** Both say IPO coverage is unverified. |
| CMOTS / APIDataFeed | IPO endpoints documented; template licence contemplates website display; a signed product/platform-specific agreement and rights for history and derived statistics are unverified | Same, plus no category-wise subscription listed | **Agree.** |
| Accord Fintech | IPO feed/API advertised; schema, rights and prices unknown | Same | **Agree.** |
| ipoalerts | Some commercial display, caching and derived analysis permitted by published terms; third-party programmatic redistribution restricted; termination and long-term historical rights need explicit assessment | Display and store/cache permitted; no redistribution; stop using on termination; the derived-analysis permission was **not recorded** | **Partly new.** Re-verify the derived-analysis clause (U9) before relying on it. Termination point agrees. |
| IPO Guru | Category/subcategory subscription **schema is published**; API-page commercial-use claims conflict with more restrictive site-wide terms; rights and historical completeness unverified | Subscription endpoint listed (Standard+); **response schema undocumented**; same terms conflict | **Disagreement on the schema.** Re-read the developer API page; until then `U1` is "possibly, unverified", and the bottom line in section 1 is amended accordingly. Terms conflict agrees. |

**Distinguishing claims from rights from tests.** For every provider above: a *provider claim* (marketing or published terms) is not a *legally confirmed right* (executed contract), and neither proves *runtime coverage* (a bounded, authorised trial showing the field really arrives, complete and correct). The three are tracked separately (section 7.2) and the system treats only the second as authorisation.

**Still pending.** The GitHub "ipotrackr" investigation (section 8) remains pending, unaudited, and unused by this revision.

