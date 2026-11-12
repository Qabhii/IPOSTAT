# Stage 2 — acceptance criteria (PROPOSED)

**Status:** PROPOSED. Criteria for each phase in `IMPLEMENTATION_PLAN.md`.
- Codex verifies each phase independently, and the owner accepts it.
- Every criterion needs evidence: exact commands, results, files, and screenshots where relevant.
- A criterion that can't be checked is reported as unverified, never as passed.

## Cross-cutting criteria (every phase)

| ID | Criterion | Evidence |
| --- | --- | --- |
| X-01 | `pnpm audit`, typecheck, lint, unit, boundary and existing Playwright suites pass; Stage 1 synthetic regression tests are unchanged and passing | Command output |
| X-02 | No secret values in the repo, its history, logs, test reports or screenshots | Secret-scan output (findings redacted); `.env*` ignored except `.env.example` holding names only |
| X-03 | No `NEXT_PUBLIC_` variable holds a provider credential; the browser bundle has no provider hostnames or keys | Bundle grep for provider hosts and key-shaped strings |
| X-04 | No live provider call in local development or CI | Network-deny test harness; the fake adapter is the only adapter wired in these environments |
| X-05 | New dependencies are listed with justification, licence and pinned version, and their installation is owner-approved | Dependency table in the phase report |
| X-06 | No IPO application, trading, payment, lending, PAN or personal-account feature; no recommendation, rating or prediction wording | Code review plus a wording-guard test extended from Stage 1 |
| X-07 | Accessibility: axe has no violations; WCAG 2.2 AA contrast is maintained; responsive overflow and touch-target suites pass on all new routes | Test output and screenshots |

## Phase 2A: foundations on synthetic data

| ID | Criterion |
| --- | --- |
| A-01 | Migrations create the `DATA_MODEL.md` schema and apply cleanly to an empty local database, run twice (idempotent). Down or rollback strategy documented. |
| A-02 | Check constraints reject value columns on non-`available` rows, negative prices, `price_low > price_high` and impossible dates. Each rule has a failing-insert test. |
| A-03 | Idempotent ingestion: replaying the same fixture run twice creates zero new observation rows. |
| A-04 | Revision rule: a changed value with a newer `source_time` supersedes the old one; an older `source_time` does not. Both rows are retained. |
| A-05 | Quarantine: each validation rule in `ARCHITECTURE.md` section 4 has a fixture that is quarantined, and the previous active value remains. |
| A-06 | Status derivation is table-tested, including boundary days, holidays, tentative listing dates and withdrawal. |
| A-07 | Derived metrics match hand-computed expected values exactly (integer or decimal), including the "Not meaningful" and "Not available" paths. |
| A-08 | Retry and backoff honour `Retry-After`, stop after N attempts, and dead-letter. A circuit breaker opens after the configured failures, tested with a fake clock. |
| A-09 | The fake adapter and all fixtures are clearly invented: no real company names, prices or dates copied from real records. |

## Phase 2B: read API and frontend routes on synthetic data

| ID | Criterion |
| --- | --- |
| B-01 | Every endpoint in `API_CONTRACTS.md` section 3 validates input per section 4, with tests for each error type. |
| B-02 | Contract tests: responses parse with the published Zod schemas; no non-`available` `Field` has a `value`; every `sourceIds` entry resolves. |
| B-03 | `/ipos/history`, `/ipos/upcoming` and `/compare` render from the API with loading, empty, error and stale states, and stay in the Stage 1 visual system. |
| B-04 | `/compare` accepts 2–4 IPOs, keeps the selection in the URL, shows "Not comparable" with reasons, and has no ranking or colour-coded judgement. Covered by a wording and markup guard test. |
| B-05 | Every displayed fact can show its source and as-of time; each page has a "Sources and freshness" section. |
| B-06 | Unavailable and zero render differently: a fixture with a real 0 and one with `unavailable` produce different visible text, asserted in tests. |
| B-07 | The licence filter works: a fixture source with `permits_display = false` never appears in API output or the UI. |

## Phase 2C: first licensed provider in non-production (only after gate G3)

| ID | Criterion |
| --- | --- |
| C-01 | A written licence or terms approval is recorded in the D05 source register, with display, storage, retention and attribution captured in `source_licence`. |
| C-02 | The API key is provisioned by the owner into the staging secret store; Claude never sees or prints its value. The key is read only by `apps/worker`. |
| C-03 | The adapter respects the provider's documented rate limits, verified by limiter tests and by the observed quota headers in staging logs (counts only). |
| C-04 | A normalizer conformance suite, run against documented schemas with invented values, passes. Any field the provider omits maps to `unavailable` or `not_disclosed`, never to 0. |
| C-05 | A reconciliation report for a sample of N issues (N agreed with the owner) compares the vendor's values with the official documents, listing mismatches. Report kept in restricted storage, not in AI logs. |

## Phase 2D: historical backfill and analytics (only after gate G4)

| ID | Criterion |
| --- | --- |
| D-01 | The backfill is resumable, quota-bounded and has a dry run; a rerun creates no duplicates. |
| D-02 | The coverage report per board and year (counts with and without each fact family) is published in `/v1/sources` and on the history page. |
| D-03 | Every aggregate shows n, period and formula; methodology approved under D06. |
| D-04 | Freshness alerts fire in a staging drill (provider stub outage), and the stale badge appears. |

## Stage 2 exit (proposed)

All phase criteria pass, independently verified by Codex with blockers resolved. The owner accepts the phases. Data governance (D10), retention and legal review of disclaimers are recorded. Deployment is still a separate approval.
