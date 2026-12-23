# Decommissioned GMP modules

IPO Guru and Apify adapters, plus the in-memory research cache and its sync
loop that served them. Disabled in Phase 01 (2026-12-24): no entry point
imports this folder, and an ESLint rule keeps it that way. Kept, with unit
tests, only for the provider-client patterns (rate limits, uncertain billable
runs). Do not re-enable without an owner decision in `docs/DECISIONS.md`.
