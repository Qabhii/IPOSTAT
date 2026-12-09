# Database

PostgreSQL 17. Schema changes are forward-only SQL files in `database/migrations`, applied by the runner in `apps/api/src/db/migrate.ts`.

```bash
pnpm db:migrate
```

## Migration runner guarantees

- Files are named `NNNN_lower_snake_name.sql`, contiguous from `0001`, no duplicates; anything else in the directory is an error.
- A session-level PostgreSQL advisory lock serializes runners, so two runners cannot race.
- The SHA-256 of each applied file (CRLF normalized to LF) is recorded. If an applied file later changes, is renamed or deleted, the run stops before applying anything. Do not edit applied migrations; add a new one.

## Migration policy

- Published migration files are immutable. Fix forward with a new numbered migration; never edit an applied file.
- The runner verifies every applied file's checksum and refuses to continue on any mismatch. There is no override and no checksum alias.
- Migration files must not contain internal tracking references, so a file can be published unchanged. Migrations 0001-0003 are frozen at the text of the first public release.

## Migrations

| File | Purpose |
| --- | --- |
| `0001_foundation.sql` | `ipostat` schema, migration bookkeeping, ownership and privilege defaults |
| `0002_research_domain.sql` | Research tables, rights gate, append-only history, `ipostat_read` views, roles and grants |
| `0003_source_isolation.sql` | `displayable_source` view so facts from different sources never mix |

## Model

```mermaid
erDiagram
  source ||--o{ sync_run : "collected by"
  source ||--o{ ipo_provider_ref : "identifies"
  ipo ||--o{ ipo_provider_ref : "has"
  sync_run ||--o{ ingest_batch : "produces"
  ingest_batch ||--o{ observation : "contains"
  ipo ||--o{ observation : "has"
  field_definition ||--o{ observation : "typed by"
  observation ||--o{ observation_confirmation : "re-confirmed by"
  ingest_batch ||--o{ quarantine_record : "rejects into"
  source ||--o{ provider_usage : "spend"
```

| Table | Role |
| --- | --- |
| `source` | A data source with `storage_status` and `display_status` (`permitted` / `not_established`) and a `permission_ref`. Display requires storage. |
| `field_definition` | The catalogue of facts (price band, dates, GMP, subscription by category, ...) with their value types |
| `ipo` | Internal IPO identity |
| `ipo_provider_ref` | Maps a provider's identifier to an internal IPO |
| `sync_run` | One collection attempt; `UNIQUE (source, slot)` enforces one external run per source per IST day |
| `ingest_batch`, `quarantine_record` | Accepted batches and records rejected by validation |
| `observation` | Append-only facts with value, observation time, source and run; update and delete are rejected by trigger |
| `observation_confirmation` | Records that an unchanged value was seen again, without rewriting it |
| `provider_usage` | Budget reservation and actual charge per run |

## Roles

| Role | Type | Access |
| --- | --- | --- |
| `ipostat_owner` | NOLOGIN | Owns schema objects |
| `ipostat_api` / `ipostat_api_rt` | group / login | `SELECT` on `ipostat_read` views only |
| `ipostat_loader` / `ipostat_loader_rt` | group / login | `SELECT`, `INSERT`, and column-limited `UPDATE` on the worker's tables |

Login roles are created by `pnpm --filter @ipo-stat/api db:provision-roles` from `API_DB_PASSWORD` and `LOADER_DB_PASSWORD`; passwords are bound parameters and are never printed. The rights columns of `source` are changed only by the database owner, never by the worker or API.

## Local database

`compose.yaml` runs `postgres:17.11` (pinned by digest) bound to `127.0.0.1` with no default password. Integration tests create and drop their own `ipostat_it_*` databases and never touch the development database.
