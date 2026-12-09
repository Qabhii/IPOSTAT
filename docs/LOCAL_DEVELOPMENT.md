# Local development

## Prerequisites

- Node.js 22.18+ (or 24+; the API runs TypeScript directly and relies on Node's default type stripping) and pnpm 9.15.9 (`corepack enable && corepack prepare pnpm@9.15.9 --activate`)
- Docker with the Compose plugin (Docker Desktop, Colima, or any compatible engine)
- Ports `3000` (web), `4100` (API) and `55432` (PostgreSQL) free, or override them (below)

## One-command setup

```bash
./scripts/dev-setup.sh
```

The script:

1. checks prerequisites;
2. creates `.env.local` with freshly generated random credentials, **only if it does not exist**;
3. installs dependencies from the lockfile;
4. starts PostgreSQL 17 bound to `127.0.0.1` (`docker compose up -d --wait`);
5. applies migrations and provisions the two runtime roles;
6. loads the fictional synthetic dataset;
7. creates `apps/web/.env.local` (server-side API address and token), if absent.

It never overwrites an env file, never drops or resets a database, and never calls a data provider. Re-running it is safe.

Overrides: `IPOSTAT_PG_PORT`, `IPOSTAT_API_PORT`, `IPOSTAT_COMPOSE_PROJECT` (separate project name and data volume), `IPOSTAT_SKIP_INSTALL=1`.

## Run

```bash
pnpm dev:api     # http://127.0.0.1:4100
pnpm dev         # http://localhost:3000
```

Check the API:

```bash
curl -s http://127.0.0.1:4100/v1/health/live
curl -s -H "Authorization: Bearer $(grep ^SVC_WEB_TOKEN= .env.local | cut -d= -f2)" \
  "http://127.0.0.1:4100/v1/research/ipos?pageSize=3"
```

## Manual setup

If you prefer not to use the script: copy `.env.example` to `.env.local`, replace every placeholder (see the comments in that file), set `RESEARCH_STORE=postgres`, then:

```bash
pnpm install --frozen-lockfile
docker compose --env-file .env.local up -d --wait
pnpm db:migrate
pnpm --filter @ipo-stat/api db:provision-roles
pnpm --filter @ipo-stat/api ingest -- --source synthetic
```

and create `apps/web/.env.local` containing `IPOSTAT_API_URL=http://127.0.0.1:4100` and `IPOSTAT_API_TOKEN=<the value of SVC_WEB_TOKEN>`.

## Ingestion

```bash
pnpm --filter @ipo-stat/api ingest -- --source synthetic   # one run, no network
```

Provider sources are disabled by default; see [DATA_INGESTION.md](DATA_INGESTION.md) before enabling any.

## Stopping and cleaning up

```bash
docker compose down        # stop; keeps the data volume
docker compose down -v     # stop and delete the local database volume (destructive)
```

## Troubleshooting

| Symptom | Likely cause |
| --- | --- |
| `SVC_WEB_TOKEN is still the .env.example placeholder` | `.env.local` was copied but not edited; run the setup script or generate a value |
| Web shows "no data provider configured" | `RESEARCH_STORE` is `memory`, `apps/web/.env.local` is missing, or the worker has not loaded data |
| `connection refused` on 55432 | Database container not running; check `docker compose ps` |
| `must point to a loopback host` | Database URLs must use `127.0.0.1`/`localhost`; remote databases are refused by design |
| Port already in use | Set `IPOSTAT_PG_PORT` / `IPOSTAT_API_PORT` before running the setup script |
