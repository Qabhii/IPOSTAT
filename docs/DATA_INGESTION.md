# Data ingestion

Ingestion runs as a separate process from the API, started from `apps/api/src/ingest-cli.ts`. It uses its own database role (`ipostat_loader_rt`) and writes to PostgreSQL; the API only reads.

```bash
pnpm --filter @ipo-stat/api ingest -- --source synthetic          # one run, no network
pnpm --filter @ipo-stat/api ingest -- --daemon                    # scheduled; opt-in
```

## Sources

| Source | Network | Cost | Default |
| --- | --- | --- | --- |
| `synthetic` | none | none | available; fictional data from `data/synthetic/ipo-demo.json` |
| `ipoguru` | yes | requires the operator's own paid API key | disabled |
| `apify` | yes | billable per run | disabled; needs `--confirm-billable` and a budget |

Provider adapters are included so the pipeline can be exercised against real response shapes. **Enabling one is the operator's responsibility**: you need the provider's permission to store and display its data. A newly created provider source starts as `not_established` for both storage and display, and the worker will not write anything until the database owner records the permission.

## Run lifecycle

```mermaid
stateDiagram-v2
  [*] --> requested
  requested --> skipped: slot used / storage not permitted / budget too low
  requested --> started
  started --> succeeded
  started --> failed
  started --> uncertain: response lost after a billable run began
  succeeded --> [*]
  failed --> [*]
  uncertain --> [*]
  skipped --> [*]
```

Every transition is committed before the next external step.

## Safeguards

- **Daily slot.** `sync_run` is unique per source and slot; an external source gets one slot per IST day, so a second run the same day is impossible, even from two processes.
- **Rights gate.** A source without storage permission is skipped *before* any external call, without using up the day's slot.
- **Budget.** `PROVIDER_MONTHLY_BUDGET_USD` defaults to `0`. A billable run starts only if its maximum charge fits the remaining monthly budget, and that maximum is reserved before the call. Spend is recorded before persistence so a storage failure never hides cost.
- **Uncertain outcomes** (a lost response after a billable run began) are recorded and **never retried automatically**; the slot stays used.
- **Validation and quarantine.** Records failing validation are stored in a quarantine table, not dropped silently and not published.
- **Append-only observations.** Unchanged values are counted as confirmations, not rewritten.
- **Source isolation.** Facts from different sources are never mixed. Once a permitted provider has stored data, synthetic records are hidden.
- **Fixed output.** Logs and CLI output contain counts and fixed error classes only: never tokens, URLs, provider text or SQL errors.
- **Daemon opt-in.** The scheduler starts only with `SYNC_ENABLED=true` and a non-empty `SYNC_SOURCES`; on start it closes runs a dead process left open.

## Configuration

| Variable | Purpose | Default |
| --- | --- | --- |
| `LOADER_DATABASE_URL` | Worker's database identity (loopback only) | required |
| `SYNC_ENABLED` | Master switch for any live collection | `false` |
| `SYNC_SOURCES` | Daemon's sources | empty |
| `SYNC_HOUR_IST`, `SYNC_CHECK_MINUTES` | Earliest IST hour and polling interval | `7`, `15` |
| `PROVIDER_MONTHLY_BUDGET_USD` | Monthly spend ceiling | `0` |
| `APIFY_MAX_ITEMS`, `APIFY_MAX_CHARGE_USD` | Per-run caps | `100`, `0.125` |
| `APIFY_API_TOKEN`, `IPOGURU_API_KEY` | Provider credentials | empty |

Credentials belong only in your untracked `.env.local`.

## Known limitations

- The monthly budget check is not atomic across concurrent runs.
- A crashed run is closed as interrupted at the next daemon start but keeps its daily slot.
- There is no worker health or metrics endpoint; inspect `ipostat.sync_run`.
