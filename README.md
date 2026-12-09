# IPO STAT

A full-stack IPO research workspace for the Indian primary market, built with Next.js, Fastify and PostgreSQL. It features an independently running data-ingestion worker within a shared backend package.

> **v0.1.0: Developer Preview.** This release runs on a **synthetic (fictional) demonstration dataset**. No live data provider is activated or authorized, and there is no production deployment: the API refuses production mode and authenticates with a single static service token. Treat it as a local development project. It is not investment advice. See [Known limitations](#known-limitations).

![IPO explorer running on the fictional synthetic dataset](docs/images/explorer.png)

*Screenshots show the bundled fictional dataset, not real IPOs.*

## What it does

- **IPO explorer** with board (mainboard / SME) and lifecycle filters, search, sorting and pagination.
- **IPO detail pages** with issue terms, dates, subscription by category, and grey-market premium (GMP) history, each value labelled with its source and observation time.
- **Side-by-side comparison** of IPOs and a **GMP ranking** view.
- **Honest data states**: a missing value is shown as unavailable, never as zero; stale and error states are explicit.
- **Rights-aware ingestion**: a source's data is stored and displayed only if its recorded permission allows it.

![IPO detail page](docs/images/detail.png)

## Architecture at a glance

```mermaid
flowchart LR
  B[Browser] --> W[Next.js web app]
  W -- "server-side, bearer token, loopback" --> A[Fastify API]
  A -- "read-only role" --> D[(PostgreSQL 17)]
  I[Ingestion worker<br/>apps/api/src/ingest-cli.ts] -- "writer role" --> D
  S[Synthetic dataset] --> I
  P[Optional providers<br/>disabled by default] -.-> I
```

The ingestion worker is a **separate process** started from a second entry point of the backend package (`apps/api`). It shares that package's code and build, but it does not run inside the API process and has no HTTP surface. It is not a microservice. Details: [docs/ARCHITECTURE.md](docs/ARCHITECTURE.md).

## Scope of v0.1.0

Included: Next.js research interface (IPO explorer, detail pages, GMP tracking and comparison), Fastify research API, PostgreSQL persistence, an independently running ingestion worker process, provider adapter interfaces, rights-gated ingestion with cost controls and source isolation, fictional demonstration data, local development setup, automated tests, engineering documentation and a GitHub Actions workflow.

Not included: authorized live provider activation, production deployment, end-user authentication, fully independent microservice packaging, and watchlists, alerts or completed screeners (these appear as disabled, labelled items in the interface).

## Quick start

Prerequisites: Node.js 22.18+ (or 24+; the API runs TypeScript directly, which needs Node's default type stripping), pnpm 9.15.9, and Docker with Compose.

```bash
git clone https://github.com/Qabhii/IPOSTAT.git
cd IPOSTAT
./scripts/dev-setup.sh      # env file, PostgreSQL, migrations, roles, synthetic data
pnpm dev:api                # terminal 1: API on http://127.0.0.1:4100
pnpm dev                    # terminal 2: web on http://localhost:3000
```

`dev-setup.sh` generates local credentials into an untracked `.env.local`, never overwrites an existing env file, never resets a database, and never contacts a data provider. Step-by-step instructions and troubleshooting: [docs/LOCAL_DEVELOPMENT.md](docs/LOCAL_DEVELOPMENT.md).

## Repository layout

| Path | Contents |
| --- | --- |
| `apps/web` | Next.js 15 frontend (App Router) |
| `apps/api` | Fastify 5 API, migration runner, ingestion worker |
| `packages/contracts` | Shared types and money/decimal helpers |
| `packages/ui` | Shared presentational components |
| `database/migrations` | Forward-only SQL migrations |
| `data/synthetic` | Fictional demonstration dataset |
| `scripts` | Setup script and architecture-boundary test |

## Testing

```bash
pnpm typecheck && pnpm lint
pnpm test                   # unit tests across packages + boundary check
pnpm test:integration       # real PostgreSQL; needs the database running
```

See [docs/TESTING.md](docs/TESTING.md).

## Documentation

[Architecture](docs/ARCHITECTURE.md) · [Local development](docs/LOCAL_DEVELOPMENT.md) · [Database](docs/DATABASE.md) · [API](docs/API.md) · [Data ingestion](docs/DATA_INGESTION.md) · [Testing](docs/TESTING.md) · [Roadmap](docs/ROADMAP.md) · [Security](SECURITY.md) · [Contributing](CONTRIBUTING.md) · [Changelog](CHANGELOG.md)

## Data and provider notice

All bundled data is fictional and test fixtures contain no provider responses. Third-party provider adapters exist but are **off by default** and require the operator to hold the provider's permission and credentials. Do not enable live collection without the right to store and display the data.

## Known limitations

The ingestion worker is an independently running process, but it is not yet an independently packaged service. Extracting it is on the roadmap.


- The ingestion worker shares the API package and build; there is no separate worker container image.
- The worker has no health or metrics endpoint.
- The monthly provider budget check is not atomic: concurrent runs could over-reserve.
- A crashed run is closed as interrupted at the next daemon start but keeps its daily slot; it is not re-run that day.
- The catalogue is reconstructed in memory per request; filtering and pagination are not done in SQL yet.
- Authentication is one static service token between web and API.
- The API refuses `NODE_ENV=production`; no production deployment has been verified.

Each item has a roadmap entry in [docs/ROADMAP.md](docs/ROADMAP.md).

## License

No license has been chosen yet. Until one is added, all rights are reserved by the author.
