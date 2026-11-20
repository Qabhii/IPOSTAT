# Stage 2A.1: acceptance-review remediation (Findings 1 and 2)

Task S2A1-01, Approval A06, targeted remediation only. Baseline `7945495`. Date 2026-11-20 (Asia/Kolkata). Author: Claude (implementer). **Not independently reviewed. Stage 2A.1 is not accepted.**

Scope kept: no Stage 2A.2 work, product feature, provider, frontend change, deployment, new role, schema or infrastructure change. No new dependency.

**Provenance.** The acceptance review of `386c202..7945495` was run by a separate Claude agent that was given the scope and restrictions but none of the implementer's findings. Its verdict was REQUEST CHANGES. Its report was delivered in chat; the findings are summarized here. Before remediation, the implementer reproduced both findings on PostgreSQL 17.11. This review is **not** the independent Codex review that `AGENTS.md` requires.

## 1. Finding 1 (MAJOR): rollback confirmed while the backend was alive

**Defect (experimentally verified at `7945495`).** `sessionState()` recorded `backend_start::text` and `verifyBackend()` matched the backend with `backend_start::text = $2` from a new control connection. That text depends on the session's TimeZone and DateStyle. A migration that ran `ALTER DATABASE ... SET timezone` (or `ALTER ROLE ... IN DATABASE ... SET datestyle/timezone`) changed the defaults of the control connection only, so it found no match. With a later client timeout, the runner reported `rolled_back` with "backend gone, lock released" while `pg_stat_activity` still showed the `ipostat-migrate` backend `active` and holding the migration lock.

**Correction** (`apps/api/src/db/migrate.ts`):

- Identity is the pid plus the backend start time recorded as exact epoch seconds (`extract(epoch FROM backend_start)::text`, a numeric) and compared on the server as `numeric`. Neither session's TimeZone or DateStyle affects it. Termination targets the same pid and start time.
- `classifyBackend()` (exported, pure) returns `alive`, `gone` (no row for the pid, or the pid now belongs to a newer backend) or `ambiguous` (identity not recorded, or start time not visible). Ambiguous is reported as `unknown`. A missing identity is `unknown` before anything is terminated.
- A confirmed outcome now needs evidence:
  - control path: the identified backend is gone, the migration is not in history, and no migration-lock row is held by that backend (otherwise `unknown`; a history row gives `committed`);
  - ROLLBACK path: the server answered `ROLLBACK` and the migration is not in history, read on the same session (if that read fails, the control path decides). The lock is released when the session closes; that is not claimed in the message.
- Bounded recovery (`recoveryWaitMs`) and the termination, pending and orphan-check behavior are unchanged.

## 2. Finding 2 (MINOR): non-setting session state crossed migrations

**Defect (experimentally verified at `7945495`).** Migration 3 read a temporary table created by migration 2. The review also observed leaked prepared statements, a held cursor, a LISTEN channel and an extra advisory lock.

**Isolation contract.** Every migration starts with no session state left by an earlier one. Before each migration the runner executes `CLOSE ALL`, `SET SESSION AUTHORIZATION DEFAULT`, `RESET ALL`, `DEALLOCATE ALL`, `UNLISTEN *`, `DISCARD PLANS`, `DISCARD TEMP`, `DISCARD SEQUENCES`. This is `DISCARD ALL` without `pg_advisory_unlock_all()`, which would drop the migration lock. Every other advisory lock held by the session is released one level at a time (exclusive and shared, bigint and int-pair keys, at most 1 000 passes), never the migration lock. The runner then verifies zero cursors, prepared statements, LISTEN channels, temporary relations and other advisory locks, and an unchanged session and current user, or it refuses to run the migration. The existing settings-baseline and pre-commit limit and lock checks remain.

Not covered by the contract (not session state): rows, objects, sequence values, notifications already delivered, and anything a superuser does outside the session. These remain under R2.

## 3. PostgreSQL 17.11 evidence

New tests:

- Integration (`apps/api/test/integration/migrate.test.ts`, 3): TimeZone via `ALTER DATABASE`, and DateStyle plus TimeZone via `ALTER ROLE ... IN DATABASE`, each followed by a client timeout with the orphan check disabled. The test asserts `rolled_back`, then that zero `ipostat-migrate` backends remain, the lock is free, the table is absent, history is `[1, 2]`, and retry applies. The isolation test: migration 2 leaves a temp table, a prepared statement, a held cursor, LISTEN, sequence `currval` state, a re-entrant lock, a negative bigint key, a shared int-pair lock and a transaction-level lock. Migration 3 must see none of them except the migration lock.
- Unit (`apps/api/test/unit/migration-recovery.test.ts`, 5): `classifyBackend()` cases.

**All three new integration tests failed at `7945495`** (backend still listed after "rolled back"; leaked state). They pass after the fix.

**Mutation checks** (one change at a time, file restored byte-for-byte after each):

| Mutation | Result |
| --- | --- |
| Identity compared as `backend_start::text` at all four sites | exactly the 2 TimeZone/DateStyle tests fail |
| Drop `DISCARD TEMP`, `DEALLOCATE ALL`, `UNLISTEN *`, `CLOSE ALL` or `DISCARD SEQUENCES` (each separately) | the isolation test fails |
| No selective advisory-lock release | the isolation test fails |
| Use `pg_advisory_unlock_all()` as cleanup | 54 of 63 fail (the migration lock is lost) |
| Classifier treats an invisible start time as gone | the unit case fails |

## 4. Verification (executed after the fix)

| Check | Command | Result |
| --- | --- | --- |
| PostgreSQL 17.11 integration | `pnpm test:integration` | **63 / 63** (three full runs) |
| Existing recovery tests | verbose run | all pass: rollback, recovery, before-commit failure, DO-block COMMIT, statement and lock timeouts, lock deadline, killed session, whole-file timeout, client timeout, pending, unknown, limit and lock checks |
| API unit | `pnpm --filter @ipo-stat/api test` | **329 / 329** (12 files) |
| All workspace tests | `pnpm test` | contracts 66, ui 50, api 329, web 128; boundaries 24 / 24 |
| Boundary tests | `pnpm test:boundaries` | 24 passed, 0 failed |
| Typecheck, lint | `pnpm typecheck`, `pnpm lint` | Pass |
| Builds | `pnpm --filter @ipo-stat/api build`, `pnpm build` | Pass |
| Audit | `pnpm audit` | No known vulnerabilities found |
| Whitespace | `git diff --check 7945495` | Clean |

Not run: Playwright (no frontend change).

## 5. Verified versus inferred

- **Experimentally verified:** both defects at `7945495`; the fixes and every row of sections 3 and 4.
- **Inferred:** that pid plus start time to the microsecond cannot collide (two backends cannot share both); that `pg_cursors` lists the extended protocol's own portal only under the empty name, which the verification excludes; the R2 items listed in `DECISIONS.md` (not run).

## 6. Remaining limitations

- R2 stands and its acceptance remains **PENDING**: a hostile migration runs unbounded while it executes, the role is a superuser, and the items in `DECISIONS.md` pending item 2 are not prevented.
- The `committed` outcome and the "lock row still listed for a gone backend" contradiction have no deterministic trigger; they are covered by inspection only.
- `termination_pending` and `unknown` are still produced in tests through the documented test seams.
- Finding 2 isolation is verified for the listed kinds of state. Other per-session state would need to be added to the contract.

## 7. Independent review handoff

- **Range for Codex: `386c202..HEAD` on `main`.** This pass: `02a9cef` (code and tests) and the documentation commit carrying this report.
- Please verify specifically: `classifyBackend` and `verifyBackend` (no confirmed outcome without the evidence above), the advisory-lock release SQL (key reconstruction, modes, never the migration key), and the completeness of the isolation contract.
- Claude does not mark this work independently reviewed or accepted.
