# Phase 01 review: result and open defects

Review date: 2026-12-24. Code reviewed: `6cc4af9` on `phase/02-ingestion-reliability`.

**Result: FAIL, narrowly.** Fix H1, H2, H4 and M2 before Phase 02 starts. The database, persistence, removal of grey market data and the sampled figures all held up.

**This was not an independent review.** The developer (Claude) ran it, helped by separate Claude agents that had not seen the earlier answers. Codex review is still outstanding.

## Verified state

- **Data:** 40 IPOs (37 Mainboard, 3 SME; 2 upcoming, 3 open, 35 closed, 0 confirmed listed), 498 cited facts, 108 filing links from 62 companies, no stored document files.
- **Persistence:** all 14 application tables and the migration history had identical checksums after a PostgreSQL container restart, on the same volume.
- **Accuracy:** 14 IPOs, 15 fields each. 171 match, 38 blank in both document and database, 1 missing, 0 mismatched. The readings used text already extracted from SEBI files, not fresh downloads.
- **Display:** 309 values on all 40 IPO pages matched the API.
- **Tests:** unit 712 passed; PostgreSQL integration 99 passed, twice; browser 139 passed, 59 skipped; module boundaries 24 passed; type check, lint and builds passed.
- **Run type check and lint separately from the boundary suite.** They failed when run beside it, probably because that suite writes temporary bad files into the packages.

## Open defects

"Reproduced" means shown in a throwaway database or a browser. "From code" means read, not run.

| ID | Severity | Defect | Expected | Evidence | Before Phase 02 |
| --- | --- | --- | --- | --- | --- |
| H1 | High | `apps/api/src/modules/ingest/persist.ts` (`valueHash`, `batchKeyOf`): a corrected source link or location is dropped when the value is unchanged | A new revision | Reproduced | **Yes** |
| H2 | High | `persist.ts`: importing A, then B, then A on one day leaves B stored but reports success. Board and company name corrections are also ignored | Compare with the current value; allow the corrections | Reproduced | **Yes** |
| H3 | High | `identity.ts`: a relaunched issue merges into the company's earlier IPO on the same board, and old confirmed dates win. No current record is affected | One identity per issue, or refuse the import | Reproduced | No, but fix before entering any relaunched issue |
| H4 | High | `catalogue/query.ts` (`deriveStatus`): no withdrawn, postponed or unknown state; status comes from planned dates; an issue with no closing date stays open for ever | Add the states and show their basis. **Changes the API contract: needs owner approval** | From code, and a function test | **Yes** |
| M1 | Medium | `documents/sync.ts`: losing the database connection during collection crashes the collector and leaves the run open until the next start | Handle the error and record a failure | Reproduced | No |
| M2 | Medium | False labels on the website: "Not fixed yet" for the price of closed issues, "Not published" for terms that are public. "Up to" issue sizes look final | "Not available"; mark upper limits | Browser | **Yes** |
| M3 | Medium | Intermittent React error #418 on IPO pages: 7 in 120 loads with four tabs, 1 in 271 with one. Content stayed correct. Cause unknown | No page errors | Reproduced | No |
| M4 | Medium | "Filed" is SEBI's list date, not the document date (LIQVD: dated 26 Sep, shown 17 Nov) | Relabel, and store the document date | Documents | No |
| M5 | Medium | The rights record for `src_official_documents` says manual import, but about 60 documents were fetched by script. No code reads `acquisition_mode` | Correct the record and enforce the mode | From code | No, but no more SEBI documents may be fetched by script until resolved |
| M6 | Medium | Imports accept future or impossible closing-price dates, and any host the file lists as an issuer. Either could mark an IPO listed wrongly | Validate both | Dates reproduced | No |
| M7 | Medium | An interrupted saved-list import cannot be retried; SEBI corrections to a known link are ignored; re-importing an old file resets "last checked" | Fix each | From code | No |
| D1 | Data | Atomberg's issue size (Rs 1,329.358 crore at the cap price) is in the cited addendum but not stored | Add it | Document | No |
| L1 | Low | Some filing titles are misclassified ("Updated DRHP"); `DB_POOL_MAX=1` stalls collection | Fix when convenient | From code | No |

## Limits that are not defects

- Subscription, listing prices, closing prices, symbols and ISIN are missing for all 40 IPOs. They need NSE or BSE consent, a licensed feed or manual entry.
- "Closed" is out of date for many IPOs: 29 had planned listing dates before the review date.
- SEBI's policy allows direct links. Reproduction needs permission by email. It does not mention automated collection or local copies, so the "permitted" record for document facts rests on the owner's instruction alone.
- The dashboard planned for Phase 02 also needs date-range filters and sorting by price and size.
- Nothing runs or restarts the daily collection.

## Where to continue

1. Owner: approve the new IPO states for H4.
2. Fix H1, H2, H4 and M2, each with a test that fails first. Rerun all suites.
3. Request Codex review, then start Phase 02.

Start, import and recovery commands are in `docs/PHASE_01_TRACKER.md`.

Database checkpoint: `backups/ipostat_v2-20261224-114030.dump` (not in Git), restored and counted successfully. SHA-256: `83ce4887743ac1d2b986a75f057062479881f27d8c029eec22d0a4080878b657`.
