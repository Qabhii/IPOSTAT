# Stage 2A.1: migration reliability stabilization (self-review F-A to F-G)

Task S2A1-01, Approval A06, targeted remediation only. Baseline `4f27622`. Date 2026-11-20 (Asia/Kolkata). Author: Claude (implementer). **Not independently reviewed. Stage 2A.1 is not accepted.**

Scope kept: no Stage 2A.2 work, product feature, provider, frontend change, deployment, new database role or schema, or infrastructure change (Colima, Lima and the container were not touched). No new dependency.

**Provenance.** The source is Claude's adversarial *self*-review of `386c202..4f27622`, delivered in chat; it is summarized here because it is not stored elsewhere. It is not an independent review, and the earlier review that raised R1 to R4 is also not archived in the repository.

## 1. Per-finding corrections

| Finding | Defect (verified before the fix) | Correction | Evidence |
| --- | --- | --- | --- |
| **F-A** | After a client-side timeout the runner queued a `ROLLBACK` behind the stuck statement (failure took 2 x the client timeout), then said "failed and was rolled back" although nothing was confirmed; the lock stayed held until the statement ended | Outcomes are `rolled_back`, `committed`, `termination_pending`, `unknown`, and "rolled back" is claimed only once established: the server confirmed `ROLLBACK`, or the backend is gone and the migration is not in history (checked from a separate control connection). After a client timeout the socket is closed, the backend is terminated through the control connection, and the wait is bounded (`recoveryWaitMs`, default 5 s). The session also starts with `client_connection_check_interval` (default 1 s) so an orphaned backend stops by itself | 3 integration tests; PostgreSQL 17.11 measurement: orphan gone in **218 ms with the setting vs 7 786 ms without** |
| **F-B** | `checksumOf` normalized CRLF to LF but the raw text was executed: the same checksum stored 17 vs 18 characters for a multi-line literal | **Execute exactly the canonical text used for hashing.** Files are normalised CRLF to LF once at load; a lone CR is still rejected by the format rule; `applyMigrationFiles` refuses non-canonical SQL. The checksum contract is unchanged (SHA-256 of the LF text), so every applied migration still verifies | 2 integration tests incl. an independently computed SHA-256 of repository `0001` equal to the stored value; 3 unit tests |
| **F-C** | One session served all migrations: a plain `SET statement_timeout = 0` in migration 2 reached migration 3 (verified: it saw `0`) | `RESET ALL` before each migration, then a settings snapshot must equal the post-connect baseline. Before a migration is recorded, the five limits and `standard_conforming_strings` are re-verified and the session must still hold the advisory lock (`pg_locks`). A migration that changes them is rolled back and not recorded | 9 integration tests (5 limits, leak of `search_path` and `default_transaction_read_only`, budgeted values seen by every migration, `pg_advisory_unlock_all()`) |
| **F-E** | Symlinks and subdirectories were skipped silently, dotfiles by design; the header claimed anything else is an error | Every entry must be a regular file named `NNNN_name.sql`; symlinks, directories and dotfiles are errors | 6 unit tests |
| **F-G** | My R1 "rollback / lock released" assertions were vacuous for static rejections (no session is opened) and the seam test could be read as a rollback | R1 static-rejection tests are renamed and commented as static; a unit test proves rejection happens before any session (R1 payloads against an unreachable database return the static error); the seam test now asserts the hidden COMMIT is durable | 4 unit tests; edited integration assertions |

Not addressed (not requested): F-D (the transaction-id guard cannot see subtransactions, e.g. a hidden `SAVEPOINT`/`ROLLBACK TO`; static rejection of `SAVEPOINT` remains the control) and F-F (informational dollar-quote tokenization difference; fails closed).

## 2. Design choices and compatibility

- **Checksum contract unchanged.** Alternative considered: reject CR everywhere. It would also give one meaning per checksum, but would reject CRLF checkouts that were valid under the old contract. Normalising once and executing the normalised text keeps old and new files compatible. Repository migration `0001` has no CR (verified), so no applied checksum changes. A local test database that had a CRLF literal applied by the earlier runner would hold CR bytes under the same checksum; none exists in the repository history.
- **Strictness is deliberate and recorded as owner-revisable** in `DECISIONS.md` (pending item 3): dotfiles such as `.DS_Store` are errors; a migration may not even tighten the guarded limits.
- **A test found a defect in my first design.** The "client-side failure" heuristic matched the word "timeout" in the runner's own messages, so limit-drift errors took the heavy control-connection path instead of a confirmed `ROLLBACK`. The heuristic now applies only to driver errors.

## 3. PostgreSQL 17.11 evidence

New integration tests (13), all in `apps/api/test/integration/migrate.test.ts`:

- F-A: client timeout terminates the backend and the lock is free at once (elapsed under 6 s against a 20 s statement), then retry applies; `termination_pending` while the backend still runs (lock held, retry gives up at its lock deadline, backend ends, lock recovers, retry applies); `unknown` when the control connection is unreachable (the orphan check still frees the lock).
- F-B: LF and CRLF files with a multi-line literal store identical data and one checksum; historical verification (stored checksum equals an independent SHA-256, CRLF re-save verifies, a content change is rejected).
- F-C: 5 limit changes rolled back and not recorded; no leakage of `search_path` or `default_transaction_read_only`; budgeted limits and lock seen by each migration; lost lock detected.

Existing outcome assertions were added to the 42P01, 25P04 and killed-session tests. All earlier F01 to F08 and R1 tests are unchanged and pass.

**Mutation checks** (one safeguard removed at a time, then restored byte-for-byte):

| Mutation | Integration result | Tests that failed |
| --- | --- | --- |
| No `RESET ALL` | 1 failed / 60 | leakage test |
| No pre-commit limit check | 5 failed | the five limit tests |
| No pre-commit lock check | 1 failed | `pg_advisory_unlock_all()` test |
| Execute raw text, not canonical | 7 failed | LF/CRLF, historical, CRLF control, R1 static tests |
| `connectionCheckIntervalMs` default 0 | 2 failed | `unknown` test, check-interval limit test |

## 4. Verification (executed after all changes)

| Check | Command | Result |
| --- | --- | --- |
| PostgreSQL 17.11 integration | `pnpm test:integration` | **60 / 60** (47 before + 13 new) |
| API unit | `pnpm --filter @ipo-stat/api test` | **324 / 324** (311 + 13) |
| All workspace tests | `pnpm test` | contracts 66, ui 50, api 324, web 128 passed; boundaries 24 / 24 |
| Typecheck, lint | `pnpm typecheck`, `pnpm lint` | Pass |
| Builds | `pnpm --filter @ipo-stat/api build`, `pnpm build` | Pass |
| Audit | `pnpm audit` | No known vulnerabilities found |
| Whitespace | `git diff --check 4f27622`, `git diff --check 86d8c44` | Clean (one hard-break line replaced with a paragraph break) |

Not run: Playwright (no frontend file changed).

## 5. Remaining limitations

- **R2 stands.** A hostile migration still runs unbounded while it executes: limits and lock ownership are checked after its SQL, not during it. The role is a superuser and the checks run in the same process as the file. R2 local-only acceptance remains **PENDING**; nothing was accepted.
- The `committed` outcome (a client failure that actually committed) has no deterministic trigger and is covered by inspection only.
- `termination_pending` and `unknown` are produced in tests through two documented test seams (`skipTerminationForTest`, `controlConnectionForTest`), not naturally.
- `client_connection_check_interval` acts at statement interrupt points; it is a second layer, not a guarantee.
- Recovery needs a second connection with the same role and can add up to `recoveryWaitMs` (5 s) to a failure.
- F-D remains; the transaction-id guard still detects commits, not partial rollbacks.

## 6. Owner items (all pending)

1. Record the 2026-11-20 local-runtime authorization with an instruction reference (the override file's "Approval A06, owner Option 1" comment is not supported by A06).
2. Decide the R2 local-only risk acceptance.
3. Accept or revise the behavior choices in `DECISIONS.md` pending item 3 (strict directory, no limit changes, canonical text).
4. Stage 2A.1 acceptance, only after independent Codex review.

## 7. Independent review handoff

- **Range for Codex: `386c202..HEAD` on `main`.** Commits: `4207654` and `4f27622` (R1), `0148246` (this pass, code and tests), and the documentation commit that carries this report.
- Please verify specifically: the outcome semantics in `settleFailedMigration` / `verifyBackend`, that no path reports "rolled back" without the evidence described above, the canonical-text contract in `loadMigrations` and `applyMigrationFiles`, and the reachable limits of the F-C checks.
- Claude does not mark this work independently reviewed or accepted.

## 8. Addendum (2026-11-20, acceptance-review remediation)

An acceptance review of `386c202..7945495` showed that two claims in this report were too broad. The F-A "verified from a control connection" outcome could be reported while the backend was still alive, because the backend identity was compared as text that depends on TimeZone and DateStyle (Finding 1). The F-C isolation covered settings only, not temp tables, prepared statements, cursors, LISTEN or extra advisory locks (Finding 2). Both are corrected in `02a9cef` and recorded in `docs/reviews/stage-2/2a1-acceptance-remediation-claude-report.md`. Sections 1 to 7 above are left as written.
