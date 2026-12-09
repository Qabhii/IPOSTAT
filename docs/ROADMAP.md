# Roadmap

Prioritized by risk and by what unblocks other work. Effort: S (days), M (1-2 weeks), L (several weeks). Nothing here is scheduled or promised.

## Priority 1: correctness and operability of the existing design

| # | Item | Purpose | Depends on | Acceptance | Effort |
| --- | --- | --- | --- | --- | --- |
| 1 | Atomic budget reservation | Prevent concurrent billable runs from over-reserving the monthly budget | none | Two concurrent runs whose combined maximum exceeds the budget: exactly one proceeds (integration test); reservation and check happen in one statement or under a lock | S |
| 2 | Crash recovery | Make a crashed run's outcome explicit and its slot policy deliberate | 1 | A killed worker leaves no open run after restart; a documented, tested policy decides whether the slot is released | S |
| 3 | Worker health and observability | Make worker failures visible without querying tables | none | Structured run summaries, a last-success timestamp exposed to the API's readiness, and alerting hooks documented | M |
| 4 | DB-side pagination and filtering | Stop rebuilding the catalogue per request | none | Filter, sort and page are SQL queries; response times stay flat as rows grow; existing API contract tests pass unchanged | M |
| 5 | Rate limiting | Bound request rates on the API | none | Per-identity limits with `429` and `Retry-After`; tests for burst and recovery | S |

## Priority 2: security and structure

| # | Item | Purpose | Depends on | Acceptance | Effort |
| --- | --- | --- | --- | --- | --- |
| 6 | Auth hardening | Replace the single static token with rotation-capable service credentials | 5 | Two valid tokens during rotation; expiry; audit log of use | M |
| 7 | Independent worker package, image and deployment | Version and scale the worker separately | 2, 3 | Own package and build, container image, health endpoint, documented deployment, no shared runtime imports beyond contracts | L |

## Priority 3: product

| # | Item | Purpose | Depends on | Acceptance | Effort |
| --- | --- | --- | --- | --- | --- |
| 8 | Historical GMP and subscription analytics | Trends across the append-only history | 4 | Time-series endpoints and charts with documented gaps handling | M |
| 9 | User authentication and authorization | Per-user identity | 6 | Sessions, roles, per-user authorization tests | L |
| 10 | Watchlists, screeners and alerts | Personal workflows | 8, 9 | Persisted per-user lists and alert delivery with opt-in | L |
| 11 | Production deployment | A verified hosted deployment | 6, 7, 9 | Lift the production-mode refusal behind explicit configuration, TLS, secrets management, backups, monitoring runbook | L |

## Not planned

Application submission on behalf of users, handling of identity or bank details, and lending features.
