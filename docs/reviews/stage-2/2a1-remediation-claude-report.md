# Stage 2A.1 targeted remediation — Codex findings F01–F08 (Claude)

| Fact | Value |
| --- | --- |
| Task | S2A1-01, Milestone 2A.1 backend foundation (Approval A06) |
| Reviewed commit | `f6034e5`. Independent Codex verdict: **REQUEST CHANGES**, findings F01–F08 |
| Authorization | Owner instruction "IPO STAT — STAGE 2A.1 TARGETED REMEDIATION", 2026-11-20, inside the existing A06 scope |
| Remediation commits | `a9efbac` (F01, F02, F05, F07), `c57059c` (F03, F04, F06), plus the documentation commit that adds this report (F08) |
| Author | Claude. This is not an independent review. |
| Source of findings | The owner's remediation instruction, which summarizes F01–F08. The full Codex review text is not stored in the repository and was not available to Claude; its wording has not been reconstructed. |

Scope was not expanded. There is no domain schema, new route, new dependency, frontend change, real data, provider, user authentication, deployment or system-software installation.

## 1. Per-finding corrections

| ID | Finding (as instructed) | Reproduced before fixing | Correction | Regression evidence |
| --- | --- | --- | --- | --- |
| **F01** | PostgreSQL URL query options can override validated settings | Yes, from the driver source: pg 8.23.1 `lib/connection-parameters.js:60` merges the parsed connection string **over** explicit config, and `val()` falls back to `PG*` environment variables for empty options | New `src/db/connection.ts`. `DATABASE_URL` is parsed once into `{host, port, user, password, database}`. The scheme must be postgres, the host loopback, user and password present, and the path one database name. **Any query string or fragment is rejected.** The raw URL is not kept in the config. The driver gets a config built from those fields with **no `connectionString`**. `options` (carrying the statement, lock and idle timeouts), `client_encoding` and `ssl:false` are set to non-empty values, so `PGOPTIONS`, `PGCLIENTENCODING` and `PGSSLMODE` cannot apply. `PGBINARY` and `PGREPLICATION`, which cannot be pinned, are refused at startup. `DATABASE_URL_TEST` goes through the same parser (`test/integration/support.ts`, `global-setup.ts`). | `env.test.ts`: `?host=`, `?statement_timeout=`, `?options=`, `?sslmode=`, empty `?`, fragment, missing user or password, two path segments, bad port, bad percent-encoding, `PGBINARY`, `PGREPLICATION`, and no echo of query contents in errors. `connection.test.ts` inspects the real `pg.Client`'s resolved parameters: exact host, port and timeouts; unaffected by `PGHOST`, `PGPORT`, `PGOPTIONS`, `PGSSLMODE`, `PGCLIENTENCODING`, `PGDATABASE`, `PGUSER` and `PGAPPNAME`; and a test documenting the driver's override behaviour itself. |
| **F02** | Transaction-control check bypassed by statements not at line start | Yes, by inspection: `CREATE TABLE t (id int); COMMIT;` passed the `^…`/`m` regex | New `src/db/sql-lexer.ts`, a SQL-aware tokenizer. It handles nested block comments, line comments, standard strings (`''`), `E''` strings (backslash escapes), quoted identifiers (`""`), and dollar quotes (tagged, distinct from `$1` and `a$b`). It splits at top-level semicolons and rejects BEGIN, COMMIT, ROLLBACK, ABORT, END, START TRANSACTION, SAVEPOINT, RELEASE, PREPARE TRANSACTION and CALL in **any** statement position. An unterminated string, comment, identifier or dollar quote rejects the file (fail closed). **Defence in depth:** the runner reads `pg_current_xact_id()` before and after each migration's SQL; a change stops the run without recording the migration. Atomicity is unchanged: one transaction holds the SQL and its bookkeeping row. | `sql-lexer.test.ts` (52): embedded COMMIT and ROLLBACK after SQL on the same line, lower case, no trailing semicolon, after comments, strings containing `;`, E-strings, doubled quotes, quoted identifiers, tagged dollar quotes and nested comments; all ten keywords; line reporting; the same words allowed inside comments, literals, identifiers and function bodies; six unterminated-input rejections; and the documented `BEGIN ATOMIC` fail-closed case. `migration-files.test.ts`: embedded COMMIT and ROLLBACK, and an untokenizable file rejected before any database work. **Real PostgreSQL** (BLOCKED): a COMMIT hidden in a `DO` block fails and rolls back. |
| **F03** | Malformed-URL errors bypass the application error handler | Yes: `GET /v1/health/live/%zz?secret=abc` returned Fastify's `{"code":"FST_ERR_BAD_URL","message":"'/v1/health/live/%zz?secret=abc' is not a valid url component"}` as `application/json`, with no security headers. A parser-level bad request got Fastify's plain JSON 400. | `frameworkErrors` sends the fixed problem+json `bad-request` body (no URL, query or code) with `nosniff`, `no-referrer` and `no-store`, and logs only `FST_ERR_BAD_URL`. `clientErrorHandler` writes the same fixed problem+json 400 with the security headers directly to the socket, or destroys the socket on reset or when it is unwritable. | `http.test.ts`: three malformed URLs carrying query secrets each get a 400 `bad-request` with no URL fragment, secret, `FST_ERR` text or stack, plus all three security headers. The log contains the code but not the URL. A raw socket `GARBAGE … NOT-HTTP` request gets a problem+json 400 with the headers and no echo. |
| **F04** | Arbitrary error messages logged | Yes, by design: `safeError()` logged `scrubSecrets(err.message)`. Driver messages can embed SQL parameter values (`invalid input syntax for type integer: "…"`). | `safeError()` returns only `{type, code?}`. The type must match a class-name pattern (otherwise `Error`). The code must be a SQLSTATE, `FST_ERR_*`, `ERR_*` or `E*` identifier. All call sites use fixed messages. The pino `err` serializer emits `"[omitted]"` for message and stack. Regex scrubbing (`scrubSecrets`) was removed. `main.ts` and `migrate-cli.ts` print fixed text plus type and code. The CLI still prints `MigrationError` messages, which are templates built from validated file names, versions and SQLSTATEs. | `logger.test.ts` (12): a driver-shaped error carrying a URL, a parameter value, a token and a cookie in `message`, `detail`, `hint` and `where` is logged as `{type, code}` only. Code and type allow-lists are tested. An end-to-end thrown error through the app is checked with log and body free of every secret. The pino `err` key shows placeholders. |
| **F05** | Migration client-side and server-side timeouts inconsistent | Yes: the runner borrowed the API pool (client-side query timeout = API statement timeout + 1 s, about 6 s by default) but raised `statement_timeout` to 60 s per transaction, so the client would give up while the server kept running | The runner opens its **own** `pg.Client` with one validated `MigrationBudget`: `lockTimeoutMs < statementTimeoutMs`; client-side `query_timeout` = statement timeout + margin, with the margin at least 1 s so the server-side timeout fires first; idle-in-transaction timeout = query timeout; plus connect timeout and advisory-lock wait. All are applied as session settings from validated fields. An incoherent budget is refused before any connection or file read. The session is **always closed** at the end, so after any failure PostgreSQL rolls back and releases the advisory lock, even if ROLLBACK or unlock could not be sent. | `migration-files.test.ts`: coherent defaults; five incoherent budgets rejected; refusal before connecting; clean, bounded failure with no secret against an unreachable port. **Real PostgreSQL** (BLOCKED): a statement over budget gets SQLSTATE 57014 and is rolled back, the lock is released, and the run recovers; a DDL lock wait over `lockTimeoutMs` gets SQLSTATE 55P03 and is rolled back. |
| **F06** | Public liveness exception not method-specific; duplicate Authorization not rejected | Yes: unauthenticated `HEAD /v1/health/live` returned 200 (automatic HEAD route). Two Authorization headers over a socket, valid first then invalid, **authenticated**, because Node keeps only the first value in `request.headers`. | The opt-out requires `method === "GET"` and `exposeHeadRoutes: false`. Authentication reads `request.raw.rawHeaders`: zero headers is missing, two or more is rejected; the response is the identical 401. | `http.test.ts`: HEAD, OPTIONS, DELETE, PUT and PATCH on `/v1/health/live` without credentials get 401; an authenticated HEAD gets 404; a route marked public on GET and DELETE is public for GET only. Over a real socket: valid-then-invalid, invalid-then-valid and valid-twice all get 401, and a single valid header gets through. `service-auth.test.ts`: `verifyRawHeaders` cases. |
| **F07** | Integration procedure cannot safely obtain `DATABASE_URL_TEST` | Yes: `vitest` does not load `.env.local` | `pnpm test:integration` runs `node --env-file-if-exists=../../.env.local node_modules/vitest/vitest.mjs …`. That is explicit loading by Node itself with no new dependency; values already in the environment take precedence. The URL is strictly validated, and every BLOCKED message is value-free. | Verified with a temporary synthetic `.env.local`, deleted immediately afterwards: (1) no file gives BLOCKED "not set"; (2) a file with `?host=db.example.com` gives BLOCKED "must not contain query parameters", proving the file is read; (3) a valid URL with nothing listening gives BLOCKED "cannot connect". The synthetic password and host appeared 0 times in the output. |
| **F08** | Governance documents do not acknowledge A06 | Yes: `AGENTS.md` said no Stage 2 implementation was authorized, and its "current next action" was the stale redesign step (also Codex's earlier N02); the `TASKS.md` header did the same | `AGENTS.md`: a dated status note describing exactly what A06 authorizes, its remediation state, and everything still excluded; the next-action paragraph updated, with the superseded text marked historical. `TASKS.md`: a dated status line with the same scope and exclusions; the S2A1-01 row set to "in remediation, then re-review". The 2A.2, real-data and deployment restrictions are restated, not loosened. | Document review. |

## 2. Changed files

| File | Change |
| --- | --- |
| `apps/api/src/db/connection.ts` (new) | F01 strict URL parser; field-based driver configuration |
| `apps/api/src/db/sql-lexer.ts` (new) | F02 tokenizer and transaction-control classifier |
| `apps/api/src/db/migrate.ts` | F02 lexer validation and transaction-id guard; F05 own session, validated budget, always closed |
| `apps/api/src/db/migrate-cli.ts` | Structured connection; F04 fixed output |
| `apps/api/src/db/pool.ts` | F01 field-based pool configuration |
| `apps/api/src/config/env.ts` | F01 `database` fields replace `DATABASE_URL`; `PGBINARY` and `PGREPLICATION` refused |
| `apps/api/src/app.ts` | F03 `frameworkErrors`, `clientErrorHandler`, shared security headers; F06 GET-only opt-out, no automatic HEAD routes, raw-header auth |
| `apps/api/src/http/service-auth.ts` | F06 `verifyRawHeaders` |
| `apps/api/src/logging/logger.ts` | F04 `{type, code}` only; placeholders in the `err` serializer; `scrubSecrets` removed |
| `apps/api/src/main.ts` | F04 fixed startup-failure text |
| `apps/api/package.json` | F07 `test:integration` loads `.env.local` explicitly |
| `apps/api/test/unit/*.test.ts` | New tests: `connection` (5), `sql-lexer` (52). Extended: `env`, `http`, `logger`, `migration-files`, `service-auth`. |
| `apps/api/test/support/app.ts` | Field-based unreachable pool |
| `apps/api/test/integration/{support,global-setup,migrate}.test.ts` | F01 strict test URL; new migrate signature; new F02 and F05 real-database cases |
| `AGENTS.md`, `docs/TASKS.md` | F08 |
| `docs/reviews/stage-2/2a1-remediation-claude-report.md` (new) | This report |

## 3. Checks run and results

All checks were run on 2026-11-20: macOS (Darwin 27.2.0), Node v22.22.3, pnpm 9.15.9. The tree includes `c57059c`; the documentation commit changes no code.

| # | Check | Command | Result |
| --- | --- | --- | --- |
| 1 | TypeScript | `pnpm -r typecheck` | Pass: contracts, ui, api, web |
| 2 | Lint | `pnpm -r lint` | Pass (exit 0) after replacing a `let` flagged by `prefer-const` |
| 3 | API unit tests | `pnpm --filter @ipo-stat/api test` | **204 passed / 204** (previously 98). By file: connection 5, env 38, http 37, lifecycle 4, logger 12, migration-files 29, process 2, service-auth 23, sql-lexer 52, sql-lint-rule 2. |
| 4 | Security regression (mutation) | Revert each fix temporarily, run the suite, restore (`cmp` confirmed each restore) | URL query allowed: 6 fail. `options` not pinned: 2 fail. COMMIT not detected: 18 fail. No `frameworkErrors`: 4 fail. Parsed header used instead of raw: 2 fail. Any method public: initially **survived**, so a multi-method public-route test was added, after which 1 fails. HEAD routes re-enabled: 1 fails. Error message logged: 5 fail. Restored tree: 204 pass. |
| 5 | Module boundaries | `pnpm test:boundaries` | 24 passed, 0 failed |
| 6 | Other unit suites | `pnpm test` | contracts 66, ui 50, web 128: all pass |
| 7 | Frontend regression | `pnpm --filter @ipo-stat/web test:e2e` | **76 passed, 42 skipped, 0 failed**. Identical to the baseline. The run's generated `apps/web/next-env.d.ts` change was restored and not committed. |
| 8 | Build | `pnpm --filter @ipo-stat/api build` | Pass. No `.ts` import specifiers in the emitted JS. |
| 9 | Dependency audit | `pnpm audit` | No known vulnerabilities. No dependency added or changed. |
| 10 | Secret scan | Diff and new files filtered for AWS, GitHub, OpenAI and Slack token patterns and private-key headers | No matches. No `.env.local` exists in the repository. |
| 11 | Per-commit isolation | `git stash --keep-index`, then typecheck, lint and api tests on `a9efbac`'s tree alone | Pass, 182 tests |

### BLOCKED: PostgreSQL 17 integration tests (21)

No Docker-compatible runtime or PostgreSQL is installed, and system software may not be installed. `pnpm test:integration` therefore **exits 1 with "BLOCKED"**. Nothing is mocked in its place.

**Written, typechecked and linted, but never executed:**
- `migrate.test.ts` (13): the 10 earlier cases on the new signature, plus three new ones: F02 `DO`-block COMMIT, F05 statement over budget (57014), and F05 DDL lock timeout (55P03).
- `database.test.ts` (8): unchanged.

**What this leaves unproven:**
- Transaction correctness, lock release, timeout behaviour and crash recovery are **claimed by design only**.
- In particular, two behaviours are unverified:
  - the transaction-id guard;
  - whether closing the session after a client-side timeout releases the lock promptly.

## 4. Remaining risks and limitations

- **No real-database evidence.** See above. First execution will likely need fixes.
- **Lexer scope.** The lexer covers the lexical forms PostgreSQL uses with `standard_conforming_strings = on` (the default). Turning that setting off in a migration session would change how strings tokenize; nothing in 2A.1 does this. `BEGIN ATOMIC` function bodies are rejected (fail closed, documented).
- **No transaction-id check before the first statement.** The guard compares the transaction id after `BEGIN` with the one after the file's SQL. A file that commits and then runs `BEGIN` itself would also produce a new id, so it would be caught; this is untested against a real server.
- **Driver-level options still read from the environment.** `PGBINARY` and `PGREPLICATION` are refused rather than pinned, and the driver may still read other `PG*` variables for options this service does not use (for example `PGSSLNEGOTIATION`, which has no effect with `ssl:false`).
- **Client-error responses.** Every parser-level error, including header overflow and request timeout, gets a 400 `bad-request`. There are no 431 or 408 slugs, which keeps the contract additions to the two already proposed.
- **Unchanged from the first report:** a static service token, no rate limiting, a single database role, no ETag on health responses, development and tests running TypeScript directly, and two proposed error slugs.
- **Governance gap outside F08's named files.** `CLAUDE.md` still says "Future backend work … remain unapproved regardless of Stage 1's status", which now conflicts with A06. The owner instruction named `AGENTS.md` and `TASKS.md` only, so `CLAUDE.md` was not changed. It needs an owner decision.

## 5. Independent re-review request (Codex)

Please re-review `f6034e5..HEAD` against F01–F08 and A06. Suggested checks:

1. **F01.** Is any path left where URL or environment input changes the host, port, timeouts, SSL or options? Is the field-based configuration complete?
2. **F02.** Lexer correctness: look for any lexical construct that hides a top-level transaction-control statement or causes a false split. Is the transaction-id guard sound?
3. **F03.** Are there other framework or parser error paths that bypass `frameworkErrors`, `clientErrorHandler` or the error handler, for example timeouts, header overflow or aborted requests?
4. **F04.** Can any log call still emit error text?
5. **F05.** Is the budget coherent, and does always closing the session guarantee rollback and lock release?
6. **F06.** Is anything left public beyond `GET /v1/health/live`? Is raw-header counting correct for every way Node represents headers?
7. **F07 and F08.** Is the integration procedure safe, and are the governance texts accurate?

Only the owner can grant:
- acceptance of 2A.1 after re-review;
- approval to install a container runtime so the 21 integration tests can run;
- a decision on the `CLAUDE.md` wording.

Nothing in this remediation authorizes 2A.2.
