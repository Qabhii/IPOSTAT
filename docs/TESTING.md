# Testing

| Layer | Command | Needs |
| --- | --- | --- |
| Types | `pnpm typecheck` | nothing |
| Lint (ESLint, architecture boundaries, SQL rules) | `pnpm lint` | nothing |
| Unit tests (api, web, contracts, ui) | `pnpm test` | nothing |
| Architecture boundary test | `pnpm test:boundaries` (part of `pnpm test`) | nothing |
| Integration tests | `pnpm test:integration` | local PostgreSQL (`DATABASE_URL_TEST`) |
| End-to-end (Playwright) | `pnpm --filter web test:e2e` | built web app; Playwright browsers |
| Build | `pnpm build` | nothing |

## Integration tests

They run against a real PostgreSQL 17. Each test file creates and drops its own `ipostat_it_*` database; the development database is never touched. They cover the migration runner (checksums, locking, failure semantics), role privileges, append-only history, the rights gate, source isolation, ingestion runs, budget handling and idempotence.

```bash
./scripts/dev-setup.sh          # provides the database and DATABASE_URL_TEST
pnpm test:integration
```

## End-to-end tests

Playwright runs the web app against a stub API that serves clearly fictional fixtures ("Fixture ... Test Ltd"), so it needs no database. It exercises the explorer, detail, comparison and GMP views at desktop and mobile sizes, including accessibility checks.

```bash
pnpm --filter web exec playwright install chromium   # once
pnpm --filter web test:e2e
```

Some specs are skipped on some viewport projects by design. One spec exercises a live third-party widget and is skipped unless explicitly enabled.

## Fixtures

Test fixtures use invented names and arbitrary numbers. They follow a provider's documented response structure but contain no provider data. See `apps/api/test/fixtures/ipoguru/README.md`.

## Continuous integration

`.github/workflows/ci.yml` runs typecheck, lint, unit and integration tests and the build on pushes and pull requests, with read-only permissions, a PostgreSQL service container, and no secrets. End-to-end tests are not part of CI yet.
