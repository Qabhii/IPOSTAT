# Phase 01 tracker: real data foundation

As of 2026-12-24, branch `phase/02-ingestion-reliability`. **Phase 01 is not complete: about 90%.** The remaining 10% needs a decision or a permission from the owner (see "Open items").

| Checkpoint | Weight | Done | State |
| --- | --- | --- | --- |
| 1.1 Preserve work, disable GMP | 15 | 15 | Verified |
| 1.2 Persistent PostgreSQL | 15 | 15 | Verified |
| 1.3 Source verification | 15 | 15 | Verified |
| 1.4 IPO data | 20 | 12 | Partial: SME coverage, listings, closing prices and subscription are missing |
| 1.5 Offer documents | 15 | 13 | Partial: older filings are not reachable by a permitted method |
| 1.6 API and website | 10 | 10 | Verified in a browser |
| 1.7 Persistence and regression | 10 | 10 | Verified |

Percentages are the developer's estimate. No independent (Codex) review has taken place.

**Review on 2026-12-24: narrow FAIL.** "Verified" above predates that review, which found defects in imports, IPO status and website wording. Four must be fixed before Phase 02: see `docs/PHASE_01_REVIEW.md`.

## What is stored

40 IPOs (37 Mainboard, 3 SME): 2 upcoming, 3 open, 35 closed, 0 confirmed listed. Bidding dates run from 23 Sep to 30 Dec 2026. By opening month: Sep 2, Oct 8, Nov 3, Dec 27.
108 offer documents from 62 companies, all official links; no copies are stored. 498 facts, each with its document and the place in it.

| Fact | IPOs that have it (of 40) |
| --- | --- |
| Open, close, planned allotment and planned listing dates | 40 |
| Price band, minimum bid | 27 |
| Final issue price | 26 |
| Issue size | 29 |
| Actual listing, listing price, closing price, subscription, symbols, ISIN | 0 |

"Closed" includes issues that have probably listed since. An offer document gives only the planned listing date, so none is called listed.

## Sources

| Source | Automated use | Decision |
| --- | --- | --- |
| SEBI public-issue lists | Plain list pages are open; robots.txt allows them | Used once a day. Links and filing details only |
| SEBI "next page" request | Refused with "Unauthorized Request Blocked" | Never used again |
| Offer documents at SEBI | Public | Facts entered by hand from the text, with citation |
| NSE, NSE Emerge | Terms prohibit systematic collection; non-browser clients are cut off | Not collected |
| BSE, BSE SME | Policy requires written consent | Not collected |
| Issuer and registrar sites | Vary by site; terms not reviewed one by one | Not collected; supported by the import file |

SEBI's policy allows direct links without permission but asks for an email before its material is reproduced. Get that permission, and legal advice, **before any public launch**. The database permission rows cover local development only.

## Open items for the owner

1. **Exchange data.** Listing prices, closing prices, subscription and most SME issues are published only by NSE and BSE. This needs written consent, a licensed feed, or manual entry.
2. **Older filings.** The list pages show the newest 25 entries: drafts back to 13 Nov, RHPs to 29 Nov, prospectuses to 7 Oct. To fill the gap, save the older list pages from a browser and import them (command below).
3. **Permission from SEBI** to reproduce material, before launch.
4. **Spot-check the figures.** They were transcribed by the AI assistant and compared with the document text by script; no person has reviewed them.

Known missing issue: Maharaja Polyfab Limited (BSE SME, 22 to 24 Dec 2026) was seen on the exchange site and deliberately not imported.

## Start and resume

```sh
scripts/db.sh up        # starts PostgreSQL, applies pending migrations, never resets data
pnpm dev:api            # API on 127.0.0.1:4100
pnpm dev                # website on 127.0.0.1:3000
scripts/db.sh status    # health and row counts
```

Add data (every command is safe to repeat):

```sh
pnpm -s --filter @ipo-stat/api ingest --source sebi                       # today's filings
pnpm -s --filter @ipo-stat/api ingest --source official --file <file>     # facts from documents
pnpm -s --filter @ipo-stat/api ingest --listing-file <page.html> --stream rhp   # a list page saved in a browser
pnpm --filter @ipo-stat/api ingest:daemon                                 # scheduled daily filings
```

Import files are in `data/official-import/`, which is not in Git. The database backup also contains their facts.

## Backup and recovery

`scripts/db.sh backup` writes a dump to `backups/` (not in Git). `scripts/db.sh verify <dump>` restores it into a temporary database, counts the rows and removes that database. Copy dumps to another disk; the backups are on the same machine as the database.

To recover, restore into a **new** database, check it, then point the three database URLs in `.env.local` at it. Do not overwrite the current one:

```sh
export DOCKER_HOST=unix://$HOME/.colima/ipostat/docker.sock
docker exec ipostat-postgres-1 sh -c 'PGPASSWORD="$POSTGRES_PASSWORD" createdb -U "$POSTGRES_USER" ipostat_restored'
docker exec -i ipostat-postgres-1 sh -c 'PGPASSWORD="$POSTGRES_PASSWORD" pg_restore --exit-on-error -U "$POSTGRES_USER" -d ipostat_restored' < backups/<file>.dump
```

On a new server, run `scripts/db.sh up` and `scripts/db.sh roles` first; the logins are not in the dump.

The previous database `ipostat` and its volume are untouched.

## Evidence (2026-12-24)

- Persistence: container removed and recreated, then API and website restarted. Row counts and a checksum of all facts were identical each time.
- Repeat imports wrote 0 rows. The second file, with later prospectuses, wrote 187 facts and left 309 unchanged. No company has two IPO records.
- Tests: API 430, website 155, contracts 80, UI 47, integration 99 on PostgreSQL 17, browser 139 (59 skipped by device), boundaries 24. Type check, lint and builds pass.
- One integration test failed once, after 234 seconds, while three builds ran beside it. It passed alone and in the next full run. The cause was not found.
- Screenshots of the site on this data: `docs/evidence/phase01/`.
