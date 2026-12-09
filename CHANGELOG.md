# Changelog

All notable changes are recorded here. The format follows [Keep a Changelog](https://keepachangelog.com/).

## [0.1.0] - Developer Preview (not yet released)

Synthetic demonstration data only; no live provider activated; no production deployment.

### Added
- Next.js IPO research frontend: explorer, detail, comparison and GMP views with explicit loading, empty, error and stale states.
- Fastify API: health endpoints and read-only research endpoints with service-token authentication, strict validation and problem-style errors.
- PostgreSQL schema with forward-only migrations, a rights gate, append-only observation history, source isolation and least-privilege roles.
- Ingestion worker (separate process, shared package) with a synthetic source, daily slots, budget limits and quarantine; optional provider adapters, disabled by default.
- `scripts/dev-setup.sh` for safe local setup, and GitHub Actions CI.
- Public documentation set.

### Not included
Authorized live provider activation, production deployment, end-user authentication, fully independent microservice packaging, and watchlists, alerts or completed screeners.

### Known limitations
See the README and [docs/ROADMAP.md](docs/ROADMAP.md).
