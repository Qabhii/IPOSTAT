# Stage 2 — data source evaluation (PROPOSED)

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
2. No vendor in the material we read documents **category-wise subscription** together with a public-display licence. That gap is the single most important question for vendor calls.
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

### 7.2 Unverified assumptions the plan currently relies on

| # | Assumption | Status | Blocks |
| --- | --- | --- | --- |
| U1 | At least one vendor will license **category-wise subscription** for public display | **Unverified.** No provider documents it with display rights. | S2-PR-07 at full scope; the subscription comparison rows |
| U2 | CMOTS's template terms cover a free, public, logged-out website (and any later mobile app), and allow derived statistics | **Unverified.** "Exhibition on its website" is undefined; platforms are left blank in the template. | G3 for CMOTS |
| U3 | A vendor licence allows **keeping stored history after termination** | **Unverified for CMOTS** (terms silent); **contradicted for ipoalerts** | The historical archive's durability |
| U4 | CMOTS and Accord are exchange-empanelled vendors | **Claimed on their own sites; not verified with NSE or BSE** (the BSE vendor list returned 403) | Provenance confidence |
| U5 | NSE's website terms prohibit automated collection | **Unverified** (search snippets only; NSE pages timed out). The plan treats it as true, the conservative reading. | Nothing: we don't collect from exchange sites in any case |
| U6 | NSE or BSE do not license IPO data as a product | **Unverified** (pages unreachable or 403; the BSE sheet is from 2014) | Whether an exchange licence is an option |
| U7 | SEBI will grant permission to show offer-document metadata, or facts extracted from offer documents | **Unverified.** Permission must be requested by email. | Offer-document metadata and manual extraction |
| U8 | Vendor prices fit the project budget | **Unknown.** CMOTS, Accord, Prime Database and the exchanges publish no prices. | SD-08 / G3 |
| U9 | Derived aggregates (median listing gain and similar) count as permitted "use", not redistribution | **Unverified** for every source | S2-PR-18 to S2-PR-20 |
| U10 | The ipoalerts and IPO Guru claims of "every IPO" or "since 2012/2019" coverage are accurate | **Marketing claims**, untested | Coverage statements |

## 8. Pending investigations

- **GitHub "ipotrackr" repository: investigation pending. Not audited.** The owner has not yet supplied the separate investigation prompt for this repository. Nothing in this document set is based on it, and no claim is made about its code, data sources or licensing. It will be evaluated under its own instruction, using the same verified/claimed/unknown discipline. Any data it uses would need its own source-rights check before any reuse.
- Vendor quote requests and written licence confirmations (track 2.L in `IMPLEMENTATION_PLAN.md`).
- Re-try NSE and BSE terms pages from a different network or time, without bypassing any block, to move U5 and U6 out of "unverified".
