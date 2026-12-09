# Architecture

IPO STAT is a full-stack IPO research workspace built with Next.js, Fastify and PostgreSQL, featuring an independently running data-ingestion worker within a shared backend package.

## Components

```mermaid
flowchart TB
  subgraph Browser
    U[User]
  end
  subgraph "apps/web (Next.js 15)"
    SC[Server components<br/>research client]
  end
  subgraph "apps/api (one package, two entry points)"
    API["main.ts: Fastify HTTP API<br/>/v1/health, /v1/research"]
    WRK["ingest-cli.ts: ingestion worker<br/>one-shot or daemon"]
  end
  DB[(PostgreSQL 17<br/>ipostat / ipostat_read)]
  U --> SC
  SC -- "Bearer token, server-side only" --> API
  API -- "ipostat_api_rt: SELECT on ipostat_read views" --> DB
  WRK -- "ipostat_loader_rt: INSERT, limited UPDATE" --> DB
  SYN[data/synthetic] --> WRK
  PRV[Optional provider adapters<br/>disabled by default] -.-> WRK
```

| Component | Responsibility |
| --- | --- |
| `apps/web` | Renders pages on the server. Holds the API address and service token in server-only environment variables; no provider key and no token ever reaches the browser. |
| `apps/api` (`main.ts`) | Authenticated, read-only HTTP API. Validates every query and path parameter, returns RFC 9457-style problem responses, applies request and database timeouts, shuts down gracefully. |
| `apps/api` (`ingest-cli.ts`) | The ingestion worker. Collects from one source per run (or on a daily schedule), validates and normalizes, and appends observations. |
| `packages/contracts` | Shared types and exact money/decimal helpers (amounts in integer paise). |
| `packages/ui` | Presentational components, including loading/empty/error/stale states. |
| PostgreSQL | System of record. Rights, history and uniqueness rules are enforced by the database, not only by application code. |

## The worker: a process, not a microservice

The worker is a **second entry point in the same package as the API**. It runs as its own OS process, so it can run while the API is stopped and vice versa, and it connects with a different database role. But it is built, versioned and deployed together with the API: there is no separate package, no worker container image, no HTTP surface, and no health or metrics endpoint. Calling it a microservice would overstate the current design; extracting it is on the [roadmap](ROADMAP.md).

## Data flow

1. The worker asks a provider (`synthetic`, or an optional adapter) for a batch.
2. The batch is validated; invalid records go to a quarantine table instead of being dropped silently.
3. The **rights gate** checks the source row: storage must be `permitted` before anything is written, and display must be `permitted` before it is served.
4. Observations are appended (never updated). An unchanged value is counted, not rewritten.
5. The API reads only through the `ipostat_read` views, which hide sources whose display permission is not established.
6. The web app calls the API server-side and renders the result with its source and observation time.

## Key design decisions

- **Append-only observations.** History is immutable (enforced by trigger), so GMP and subscription trends are reconstructable.
- **Source isolation.** Facts from different sources are never merged or mixed; when a permitted provider has data, synthetic records are hidden.
- **Least privilege.** Separate database roles for reading (API) and writing (worker); the API cannot modify data.
- **Cost and abuse bounds.** One external collection per source per IST day, enforced by a unique constraint; a monthly budget (default `0`) must cover a billable run's maximum charge; uncertain outcomes are never retried automatically.
- **Local-only by default.** The API binds to loopback, requires loopback database hosts, and refuses `NODE_ENV=production`.
- **No secrets in output.** Logs and CLI output use fixed messages and error classes; tokens, URLs and provider text are never printed.

## Known limitations

| Limitation | Effect |
| --- | --- |
| Worker shares the API package and build | Cannot be versioned or scaled independently |
| No worker container image | Worker runs only from a source checkout |
| No worker health or metrics | Failures are visible only in the `sync_run` table and process output |
| Monthly budget check is not atomic | Two concurrent billable runs could together exceed the budget |
| A crashed run keeps its daily slot | It is closed as interrupted on the next daemon start but is not re-run that day |
| Catalogue rebuilt in memory per request | Fine for hundreds of IPOs; filtering and paging should move into SQL |
| Static service token | One shared secret between web and API; no per-user identity |
| API refuses production mode | No production deployment is verified |

See [ROADMAP.md](ROADMAP.md) for how each will be addressed.
