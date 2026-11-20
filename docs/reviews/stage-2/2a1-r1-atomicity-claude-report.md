# Stage 2A.1 — R1 atomicity remediation, R2 privilege risks, R3/R4 governance

Task: S2A1-01, Approval A06, targeted remediation only. Baseline: `386c202`. Date: 2026-11-20 (Asia/Kolkata). Author: Claude (implementer). **Not independently reviewed; not accepted.**

Scope kept: no Stage 2A.2 work, domain schema, new role, new dependency, frontend change, provider, real data, system-software change or deployment. The Lima override and the container were inspected only; neither was changed.

**Source note.** The adversarial review that raised R1–R4 is not stored in the repository, so this report works from the owner's remediation instruction of 2026-11-20, which names each finding and its required outcome. Every R1 and R2 claim below was reproduced independently on PostgreSQL 17.11. Recommendation: add the review to `docs/reviews/stage-2/` so the record is complete.

## 1. R1 (MAJOR): `--` comment termination disagreement

**Defect.** PostgreSQL ends a `--` comment at CR **or** LF (`scan.l`: `non_newline [^\n\r]`). The lexer at `386c202` ended it at LF only, and the restrictive format allowed CR anywhere. In `--\rCOMMIT\nWORK;` the lexer saw a comment followed by the code `WORK`, while the server saw the single statement `COMMIT WORK`. Because that is one server statement, the server-enforced one-statement-per-message boundary did not trigger. The transaction-id guard then fired only **after** the commit.

**Reproduction at `386c202`** (production `migrate()` on PostgreSQL 17.11; each file is `CREATE TABLE ipostat_meta.r1_proof (id int);` followed by the payload):

| Payload | Runner outcome | `r1_proof` durable | History |
| --- | --- | --- | --- |
| `--\rCOMMIT\nWORK;` | Rejected *after* commit ("ended the runner's transaction") | **yes** | `{1}` |
| `-- note\rCOMMIT\nAND NO CHAIN;` | Rejected *after* commit | **yes** | `{1}` |
| `--\rEND\nWORK;` | Rejected *after* commit | **yes** | `{1}` |
| `--\rINSERT INTO ipostat_meta.r1_proof\nVALUES (1);` | **Applied**; the lexer never saw the INSERT | yes | `{1,2}` |

**After the fix:** all four are rejected before any connection, with `r1_proof` durable = false and history `{1}`.

**Fix (two independent layers):**

- `apps/api/src/db/sql-lexer.ts`: a `--` comment now ends at the first CR or LF, matching PostgreSQL.
- `apps/api/src/db/migrate.ts` (`assertRestrictedFormat`): any CR not immediately followed by LF is rejected before the database is touched, with the line number (the text is never echoed). Valid CRLF files are unaffected, and the CRLF→LF checksum normalisation is unchanged.

Unchanged: the restrictive format (ASCII-only, no backslash, no E-strings or U&), server-enforced one-statement messages, the transaction-id check after every statement, and the `standard_conforming_strings` guards.

**Regression tests.**

- `test/integration/migrate.test.ts`, block "R1 production migrate()" (PostgreSQL 17):
  - Hidden COMMIT WORK, COMMIT AND NO CHAIN, END WORK and INSERT, each through production `migrate()`. Each one asserts:
    - a `MigrationError` naming the lone CR and its line;
    - no durable table, including a table after the payload;
    - migration history unchanged;
    - no session left inside a transaction (`pg_stat_activity.xact_start`);
    - the advisory lock released;
    - **recovery:** the corrected CRLF file applies as version 2 and the lock is free again.
  - The normal CRLF control case: a CRLF file with comments containing `COMMIT;` and `END WORK;` applies, its values are stored literally, and the stored checksum is the LF-normalised one.
  - The test seam (static policy bypassed): the corrected lexer sends the hidden COMMIT as its own statement, and the transaction-id guard stops the run at line 2.
- `test/unit/sql-lexer.test.ts`: code after a lone CR is now visible (COMMIT, END, INSERT); CRLF line numbers are right; `assertNoTransactionControl` alone now finds the hidden COMMIT.
- `test/unit/migration-format.test.ts`: lone-CR rejections for the 4 payloads, plus a CR at the start or end of the file, CR CR LF, and a CR inside a string or a block comment, each with the exact message and line. Accepted cases: CRLF throughout, mixed LF/CRLF, and CRLF inside a string.

**Mutation evidence** (each half of the fix undone separately, then restored):

| Mutation | API unit | Integration |
| --- | --- | --- |
| Lone-CR format rule removed (lexer fix kept) | 9 failed / 311 | 4 failed / 47 |
| Lexer reverted to LF-only (format rule kept) | 5 failed / 311 | 1 failed / 47 |

## 2. Verification (after the fix, PostgreSQL 17.11 container on 127.0.0.1:55432)

| Check | Command | Result |
| --- | --- | --- |
| PostgreSQL 17 integration | `pnpm test:integration` | **47 / 47** (41 previous + 6 new) |
| API unit | `pnpm --filter @ipo-stat/api test` | **311 / 311** (293 at `386c202` + 18 new) |
| All workspace tests + boundaries | `pnpm test` | contracts 66, ui 50, api 311, web 128; boundaries 24 passed, 0 failed |
| Boundary tests | `pnpm test:boundaries` | 24 passed, 0 failed |
| Typecheck | `pnpm typecheck` | Pass |
| Lint | `pnpm lint` | Pass (web: "No ESLint warnings or errors") |
| Build | `pnpm --filter @ipo-stat/api build`; `pnpm build` | Pass |
| Dependency audit | `pnpm audit` | No known vulnerabilities found |
| Whitespace | `git diff --check`; `git diff --check 86d8c44` | Clean |

Playwright end-to-end tests were not re-run, because no frontend file changed.

## 3. R2: privilege boundaries (documented; nothing changed)

Each row was verified on PostgreSQL 17.11 through production `migrate()`. Each file passed every static check.

| Risk | Evidence | Effect |
| --- | --- | --- |
| `SET LOCAL statement_timeout = 0` | `SELECT pg_sleep(0.7)` applied under a 500 ms statement budget | The per-statement server bound is disabled for the rest of the migration |
| `SET LOCAL transaction_timeout = 0` | 3 × 0.4 s applied under an 800 ms whole-file budget | The whole-file server bound is disabled |
| Both set to 0 | 2 × 1.5 s (3.0 s) applied under an 800 ms budget | Only the client-side query timeout remains (1.8 s here), and it applies **per statement** (each statement is its own message since F02), so the file as a whole is unbounded |
| `pg_advisory_unlock_all()` | Mid-run, a second session acquired the migration lock (control without the call: it could not) | Concurrent runners are no longer serialised; the migration still commits normally |
| Superuser execution | The role used by `.env.local`'s test connection has `rolsuper`, `rolcreaterole`, `rolcreatedb` and `rolbypassrls` all true | A migration can do anything the server permits, including role changes, `ALTER SYSTEM` and server-side file or program access |

**Meaning.** The runner's lock and timeout guarantees protect against **mistakes**, not against a hostile migration file. Migration files are trusted, reviewed source. In `migrate.ts`, the header comment states this trust boundary, and the stale F05 comment ("the whole file is ONE simple-query message") is corrected.

**Possible mitigations (proposals only, not implemented):**

- A dedicated non-superuser migration-owner role. This needs owner authorization and is not added.
- Static rejection of `pg_advisory_unlock*`, `statement_timeout`, `transaction_timeout`, `lock_timeout` and `idle_in_transaction_session_timeout` in migration files.
- A server-side check after each migration that the advisory lock is still held (`pg_locks`) and that the timeouts are unchanged (`current_setting`).

**Proposed local-only risk acceptance: PENDING owner approval.** It is recorded as pending in `docs/DECISIONS.md` ("Pending owner items under A06", item 2) and is **not** in effect.

## 4. R3/R4: governance

| Item | Change |
| --- | --- |
| R3, stale integration status | `AGENTS.md`: "tests remain BLOCKED until PostgreSQL 17 is available locally" is replaced with the current status (47 / 47 on 17.11); the old sentence is kept, labelled historical. `migrate.ts` and `migrate.test.ts` header comments no longer say BLOCKED. `TASKS.md` S2A1-01 records 47 / 47 after R1. |
| R3, authorization language | The A06 record forbids system-software installation without further approval. `AGENTS.md`, `CLAUDE.md` and `TASKS.md` listed "installation of system software" as unapproved while Colima, Lima and PostgreSQL 17 are installed. They now say "any **further** system software". The 2026-11-20 runtime authorization is referenced, but it has **no Approval entry** with an instruction reference, and Claude does not hold the original instruction. It is recorded in `DECISIONS.md` as a **pending owner item**, not as an approval. |
| R4, override scope | `TASKS.md` said the Lima override "applies to this VM only". Corrected: `~/.colima/_lima/_config/override.yaml` applies to every Lima instance in Colima's shared Lima home, so to every Colima profile on this macOS account, current or future. Re-verified read-only: the only instance is `colima-ipostat`; there is no `~/.lima`; the override SHA-256 is unchanged at `e7bd9db0…c561`; Lima resolves `colima-ipostat` with mounts `[]` (no host mounts); Colima 0.10.3; PostgreSQL 17.11. |

## 5. Changed files

| File | Purpose |
| --- | --- |
| `apps/api/src/db/sql-lexer.ts` | `--` comments end at CR or LF |
| `apps/api/src/db/migrate.ts` | Lone-CR rejection; R2 trust-boundary note; corrected timeout and status comments |
| `apps/api/test/integration/migrate.test.ts` | 6 R1 tests on PostgreSQL 17; header status |
| `apps/api/test/unit/sql-lexer.test.ts` | 6 R1 lexer tests |
| `apps/api/test/unit/migration-format.test.ts` | 12 R1 format tests |
| `docs/DECISIONS.md` | Pending owner items under A06 (runtime record; R2 risk acceptance) |
| `docs/TASKS.md`, `AGENTS.md`, `CLAUDE.md` | R3/R4 status and wording corrections |
| `docs/reviews/stage-2/2a1-r1-atomicity-claude-report.md` | This report |

## 6. Remaining risks and limitations

- R2 stands as documented: the runner trusts migration files, and the local role is a superuser.
- The lexer and server now agree on the line ends Claude has identified (LF, CRLF; lone CR rejected). Other lexer/server disagreements cannot be excluded by testing. The primary controls remain the restrictive format plus server-enforced statement boundaries, with the transaction-id check as the last resort. The last resort detects a commit; it does not undo one.
- The test seam (`staticValidation: false`) remains exported and is unused in production code.
- Carried over: a static service token, no rate limiting, a single database role, two proposed error slugs, and the restrictive format excluding legitimate backslash, non-ASCII and E-string SQL.
- No other Colima profile has been tested against the override.

## 7. Review handoff and owner items

- **Codex re-review range:** `386c202..HEAD` on `main` (the two commits of this remediation).
- **Owner items, all pending:**
  - supply the 2026-11-20 runtime instruction reference so it can be recorded as an Approval;
  - decide the R2 local-only risk acceptance;
  - S2A1-01 acceptance, after Codex review.

## 8. Addendum (2026-11-20, stabilization pass)

A later adversarial self-review found issues this report's section 6 did not list: a client-timeout recovery that claimed a rollback it had not confirmed (F-A), a checksum that ignored CRLF while CRLF text was executed (F-B), session state leaking between migrations (F-C), silently skipped directory entries (F-E), and R1 assertions that were vacuous for static rejections (F-G). They are corrected in code commit `0148246` and recorded in `docs/reviews/stage-2/2a1-stabilization-claude-report.md`. The R2 note in section 3 is narrowed, not closed, by that pass. Sections 1 to 7 above are left as written.
