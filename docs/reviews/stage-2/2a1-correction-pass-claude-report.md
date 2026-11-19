# Stage 2A.1 targeted correction pass (Claude)

| Fact | Value |
| --- | --- |
| Task | S2A1-01, Milestone 2A.1 backend foundation (Approval A06) |
| Baseline | `6d3e6d1` (F01–F08 remediation) |
| Instruction | Owner instruction "IPO STAT — STAGE 2A.1 TARGETED CORRECTION PASS", 2026-11-20: remaining F02 (MAJOR) and F01, F05, F04, F08 (MINOR), plus Markdown whitespace |
| Commits | `c80c1f5` (F02, F01, F05), `9835f5b` (F04), and the documentation commit that adds this report (F08 and whitespace) |
| Author | Claude. This is not an independent review. |
| Source of findings | The owner's instruction only. Codex's review text is not stored in the repository and was not reconstructed. |

There is no Stage 2A.2 work, domain schema, real data, provider, dependency change or system-software installation.

## 1. Corrections

| ID | Instruction | Correction | Regression evidence |
| --- | --- | --- | --- |
| **F02** (MAJOR) | Enforce and verify `standard_conforming_strings=on` for migration sessions; add adversarial transaction tests | The lexer's string rules assume the setting is on, so it is now enforced at three independent levels. (1) **Startup parameter:** every session (pool, migration, test client) sends `-c standard_conforming_strings=on` first in `options`. Startup-packet settings outrank `ALTER DATABASE` and `ALTER ROLE` defaults, and `options` is pinned, so `PGOPTIONS` cannot replace it. (2) **Runtime verification:** the runner reads the setting after connecting and refuses to run unless it is `on`, then re-reads it inside each migration's transaction after the file's SQL; a change (for example a dynamically built `set_config`) is rolled back and the migration is not recorded. (3) **Static refusal:** any file mentioning `standard_conforming_strings` in any form or position is rejected before the database is touched. The `applyMigrationFiles(…, { staticValidation: false })` test seam exists only so integration tests can prove levels 1 and 2 on their own; `migrate()` and the CLI always validate. | **Unit tests:** startup option first and still `on` when `PGOPTIONS` says off; 10 refusal forms (SET, SET LOCAL, mixed-case SET SESSION, RESET, `set_config` in a string, ALTER DATABASE, ALTER ROLE, inside a DO body, a comment, and the quote-parity attack); 9 backslash, E-string, `e`-prefix and U&-string parity cases; static validation is on by default in `applyMigrationFiles`. **PostgreSQL 17 (BLOCKED):** mid-file COMMIT, ROLLBACK, and COMMIT followed by BEGIN are each detected and not recorded, with the lock released; a dynamic `set_config(concat(…))` is detected and rolled back; a database-level default of `off` does not reach the session (it reads `on`); the production path rejects the same files statically. |
| **F01** (MINOR) | Control `PGSSLNEGOTIATION`, `PGBINARY` and `PGREPLICATION` consistently | All three are refused in `pgClientConfig()`, the single function every API pool, migration session and test client uses; it throws `UnsafePgEnvironmentError` naming the variable, never its value. `env.ts` reports the same list at startup through the same helper. Every other environment read in pg 8.23.1 is neutralized: fields and options are always non-empty, `ssl:false` ignores `PGSSLMODE`, and `connectionTimeoutMillis` ignores `PGCONNECT_TIMEOUT`. | The list is exactly those three; each is refused through both an explicit env and `process.env`; the value is never echoed; `env.ts` reports `PGSSLNEGOTIATION`. |
| **F05** (MINOR) | Fix per-statement versus whole-file migration timeout semantics | `statement_timeout` bounds **each** statement: PostgreSQL 13+ applies it per statement even within one multi-statement message. The **whole file** is bounded by PostgreSQL 17 `transaction_timeout` (`migrationTimeoutMs`; exceeding it terminates the session, so the server rolls back and releases the lock). The client query timeout is `migrationTimeoutMs + clientMarginMs`: the file is one message, so the client must outlast the whole-file limit, not one statement. Validated: `lockTimeoutMs < statementTimeoutMs <= migrationTimeoutMs`, margin at least 1 s. The runner checks the server is PostgreSQL 17. | **Unit tests:** derived session limits; statement over file rejected; equal limits accepted; real driver config carries `transaction_timeout` and the correct client backstop; `pgClientConfig` rejects a client timeout not above the transaction timeout, and a transaction timeout below the statement timeout. **PostgreSQL 17 (BLOCKED):** two statements each under the per-statement limit but over it together **succeed**; three statements each under the per-statement limit but over the whole-file limit **fail**, are not recorded, release the lock, and recover with a larger budget. |
| **F04** (MINOR) | Finite diagnostic allow-list, never arbitrary matching metadata | Regex families are replaced by two **finite sets**. `LOGGABLE_ERROR_CODES` holds 26 named SQLSTATEs, 7 Fastify codes and 14 Node system and HTTP-parser codes. `LOGGABLE_ERROR_TYPES` holds 12 class names. A code is logged only if it is literally in the set; anything else is dropped. A type outside the set becomes `Error`. | Values shaped like a known family but not on the list (`99ZZZ`, `SECRT`, `FST_ERR_SECRET_VALUE_IN_CODE`, `ERR_TOKEN_ABC123`, `ESECRET`) are dropped; a custom error name becomes `Error`. |
| **F08** (MINOR) | Reconcile `CLAUDE.md`, `docs/ARCHITECTURE.md` and `TASKS.md` with A06; correct the integration count to 21 | `CLAUDE.md`: status line and both approval paragraphs now name A06's 2A.1 exception and everything still unapproved. `docs/ARCHITECTURE.md`: status line, the backend-initialization sentence, and the Stage 0 "only documentation exists" paragraph (now marked historical and listing what exists). `AGENTS.md`: status line. `TASKS.md`: the stale "18" is replaced by the series 18 at `f6034e5`, **21 at `6d3e6d1`**, and 29 after this pass; the status line names this pass. The first 2A.1 report keeps its "18", which was accurate for `f6034e5`. | Document review |
| Whitespace | Fix Markdown whitespace warnings | Hard-break trailing spaces added in this milestone (`AGENTS.md`, `docs/DECISIONS.md`, `docs/TASKS.md`) are replaced by paragraph breaks; edited header lines in `CLAUDE.md` and `AGENTS.md` carry none. | `git diff --check 86d8c44` exits 0, covering everything added since the A06 baseline |

## 2. Changed files

| File | Change |
| --- | --- |
| `apps/api/src/db/connection.ts` | F01 three-variable refusal in `pgClientConfig`; F02 `standard_conforming_strings=on` startup option; F05 optional `transaction_timeout` and coherent client-timeout checks |
| `apps/api/src/db/migrate.ts` | F02 static refusal, PostgreSQL 17 and setting verification, post-SQL re-check, `applyMigrationFiles` and its test seam; F05 `migrationTimeoutMs`, `sessionTimeoutsFor`, validation |
| `apps/api/src/config/env.ts` | F01 shared `forbiddenPgEnv` helper |
| `apps/api/src/logging/logger.ts` | F04 finite allow-lists |
| `apps/api/test/unit/{connection,env,logger,migration-files,sql-lexer}.test.ts` | Regression tests |
| `apps/api/test/integration/migrate.test.ts` | 8 new real-database tests (BLOCKED) |
| `CLAUDE.md`, `AGENTS.md`, `docs/ARCHITECTURE.md`, `docs/TASKS.md`, `docs/DECISIONS.md` | F08 and whitespace |
| `docs/reviews/stage-2/2a1-correction-pass-claude-report.md` | This report |

## 3. Verification

All checks were run on 2026-11-20 with Node v22.22.3 and pnpm 9.15.9.

| Check | Result |
| --- | --- |
| `pnpm -r typecheck` | Pass, 4 packages |
| `pnpm -r lint` | Pass |
| API unit tests | **252 / 252** (204 at `6d3e6d1`) |
| `c80c1f5` alone (stash isolation) | Typecheck, lint and 245 tests pass |
| Mutation checks (each reverted, then restored and confirmed with `cmp`) | `pgClientConfig` env refusal removed: 7 fail. `PGSSLNEGOTIATION` dropped: 3 fail. Startup option removed: 3 fail. Static mention check removed: 11 fail. Regex fallback restored for codes: 2 fail. Any error name accepted: 2 fail. Client timeout taken from the statement limit: 3 fail. Statement-not-above-file check removed: 1 fails. Restored: 252 pass. |
| Boundaries | 24 / 24 |
| Other suites | contracts 66, ui 50, web 128 |
| Frontend Playwright | 76 passed, 42 skipped, 0 failed (baseline). The generated `next-env.d.ts` change was restored. |
| `pnpm --filter @ipo-stat/api build` | Pass; no `.ts` specifiers in the output |
| `pnpm audit` | No known vulnerabilities |
| `git diff --check 86d8c44` | Clean |
| Secret scan | No matches; no `.env.local` in the repository |
| `pnpm test:integration` | **Exit 1: `BLOCKED: DATABASE_URL_TEST is not set`** |

**PostgreSQL integration tests: 29, all BLOCKED.**
- `migrate.test.ts` has 21: the 13 from before this pass, plus 3 parameterized adversarial-transaction cases and 5 other new tests.
- `database.test.ts` has 8.

None has ever run, because no PostgreSQL 17 or container runtime is installed. So these claims are unproven:
- the server-side enforcement and verification of the string setting;
- `transaction_timeout` behaviour and the exact error PostgreSQL returns for it;
- transaction-id detection and lock release.

## 4. Remaining risks

- **No real-database evidence.** That is the dominant risk.
- **The static mention check is coarse,** for example a comment that names the setting fails. It deliberately fails closed. A setting changed dynamically is caught only by the runtime re-check, which is not yet tested against a server.
- **The test seam is exported.** `applyMigrationFiles` with `staticValidation: false` is documented as test-only and is not used by the CLI, but nothing technically prevents another caller from using it.
- **PostgreSQL 17 is required.** `transaction_timeout` is a startup option, so an older server refuses the connection; this is reported as "Could not open the migration session".
- **Unchanged from earlier reports:** a static service token, no rate limiting, a single database role, two proposed error slugs, and TypeScript run directly in development and tests.

## 5. Codex re-review handoff

Please re-review `6d3e6d1..HEAD`. Suggested focus:
1. **F02.** Can any path still run migration SQL with `standard_conforming_strings` off, or make the lexer and server disagree?
2. **F01.** Is there any remaining environment input to the driver?
3. **F05.** Are the per-statement and whole-file semantics correct for PostgreSQL 17?
4. **F04.** Is the content of the finite lists right?
5. **F08.** Are the governance texts accurate?

Your decisions remain:
- acceptance of 2A.1;
- approval to install a container runtime, so the 29 integration tests can run.

Nothing here authorizes 2A.2.
