# Stage 2A.1 backend foundation — implementation report (Claude)

| Fact | Value |
| --- | --- |
| Task | S2A1-01, Milestone 2A.1 backend foundation |
| Authorization | Approval A06, 2026-11-19 (`docs/DECISIONS.md`), recorded at `f92f295` |
| Baseline | `86d8c44` |
| Implementation commits | `76ed945` foundation, `f689915` database and migrations, `aa6e89d` health, auth, guards, shutdown |
| Author | Claude (primary developer). This report is not an independent review. |
| Status | **In review.** Awaiting independent Codex review and owner acceptance. PostgreSQL integration evidence is **BLOCKED** (section 4). |

## 1. Scope delivered, and what was not built

Delivered, all inside A06:

- `apps/api`: an internal Fastify service in strict TypeScript. It binds to loopback only.
- Environment validation, a bounded `pg` pool, allow-listed logging with redaction, and problem+json errors.
- Request bounds: URL length, no request bodies, and timeouts.
- Service-token authentication. Origin rejection is a separate layer.
- `/v1/health/live` and `/v1/health/ready`.
- Graceful shutdown.
- A forward-only SQL migration runner, with an empty foundation migration.
- A PostgreSQL 17 compose file, extended module boundaries, and tests.

Not built, per the A06 exclusions:
- IPO domain tables and real or synthetic IPO data.
- Providers, user authentication, admin endpoints and comparison APIs.
- Frontend integration, Redis, queues and deployment.

`apps/web`, `packages/contracts` and `packages/ui` are unchanged.

## 2. Changed files and their purpose

| File | Purpose |
| --- | --- |
| `docs/DECISIONS.md`, `docs/TASKS.md` | A06 record, migration-library evaluation, S2A1-01 task entry (`f92f295`); task status (this commit) |
| `apps/api/package.json`, `pnpm-lock.yaml` | New workspace package. Exact versions: fastify 5.12.8, zod 4.6.7, pg 8.23.1, @types/pg 8.23.1. Dev tooling uses the workspace's existing typescript, vitest, vite and @types/node ranges. |
| `apps/api/tsconfig.json`, `tsconfig.build.json` | NodeNext, strict plus `exactOptionalPropertyTypes` and `erasableSyntaxOnly`. Source uses `.ts` import specifiers, which Node 22 runs directly; `rewriteRelativeImportExtensions` emits `.js` for `dist/`. |
| `apps/api/vitest.config.ts`, `vitest.integration.config.ts` | Unit suite, and a separate real-PostgreSQL suite with a BLOCKED-on-missing-database global setup |
| `apps/api/src/config/env.ts` | Zod environment schema. Loopback-only host and database. Refuses `NODE_ENV=production` and the example token. Error messages never echo values. |
| `apps/api/src/logging/logger.ts` | Allow-list logger options, pino redaction paths, `scrubSecrets`, `safeError` (no stack, no SQL) |
| `apps/api/src/http/problem.ts` | RFC 9457 catalogue with a fixed title and detail per slug |
| `apps/api/src/http/service-auth.ts` | `svc-web` bearer verification: SHA-256 digests compared with `crypto.timingSafeEqual` |
| `apps/api/src/http/guards.ts` | 414 URL bound, 413 no-body rule, 403 Origin rejection |
| `apps/api/src/http/query.ts` | Strict Zod query parsing. Unknown and duplicate parameters are rejected, and values are never echoed. |
| `apps/api/src/app.ts` | Request pipeline: shutdown, URL, body, Origin, auth, then the route. Default-deny auth, error and 404 handlers, security headers, request logs. |
| `apps/api/src/modules/health/routes.ts` | Health endpoints |
| `apps/api/src/db/pool.ts` | Pool factory, ping, idempotent close |
| `apps/api/src/db/migrate.ts`, `migrate-cli.ts` | Migration runner and CLI (`pnpm db:migrate`) |
| `apps/api/src/lifecycle.ts`, `main.ts` | Shutdown sequence and entry point |
| `apps/api/test/**` | 98 unit tests (8 files), 18 integration tests (2 files), shared helpers |
| `database/migrations/0001_foundation.sql` | Creates the empty `ipostat` schema and revokes PUBLIC privileges on it and CREATE on `public` |
| `compose.yaml` | `postgres:17.11` pinned by digest, `127.0.0.1:55432`, password required from `.env.local` |
| `.env.example` | Variable names with synthetic placeholders |
| `.eslintrc.cjs` | `app` element split into `web` (permissions unchanged) and `api` (may import only itself). Parameterized-SQL rule for `apps/api/src`. |
| `scripts/test-boundaries.mjs` | 8 new boundary cases |
| `package.json` (root) | `dev:api`, `db:migrate`, `test:integration` scripts |

## 3. Design decisions to review

1. **Custom migration runner.**
   - postgrator 8.0.1 and node-pg-migrate 9.0.0 were evaluated first; the table is in `DECISIONS.md` under A06.
   - Neither combines a strong checksum, a concurrency lock and an automatic transaction per migration.
   - The runner is about 200 lines with no new dependencies.
2. **Readiness returns `200 { status: "degraded", rightsState: "degraded", rightsEpoch: 0 }` while the database is reachable.**
   - With no rights engine, the service cannot claim rights are `ok`. This is the fail-closed reading proposed for F03.
   - 503 `unavailable` means the database is unreachable or shutdown has started.
3. **Two error slugs not in contract section 7.**
   - `payload-too-large` (413) and `bad-request` (400) are proposed additions.
   - The Stage 2 contract document was not edited.
4. **Static service token.**
   - The contract's short-lived signed token (audience `research-service`, 5 minutes or less) is not implemented.
   - The static local token exercises the same authenticated code path.
   - `forbidden-service` (403) is defined but unreachable, because only one identity exists.
5. **Authentication on unknown routes.** Unknown routes require authentication, so an anonymous caller gets 401 for every path except `GET /v1/health/live` and cannot discover which routes exist.
6. **Origin rejection on the public route.** It also applies to `/v1/health/live`, which matches contract section 1's "rejects browser Origin requests".
7. **No database role separation yet.**
   - The API and migrations use the same `DATABASE_URL`.
   - The `app_api`, `app_worker`, `app_operator` and `app_migrator` roles in `DATA_MODEL.md` 6.4 belong to the schema design (SD-07), which A06 excludes.

## 4. Checks run and results

All commands were run on 2026-11-19 on macOS (Darwin 27.2.0) with Node v22.22.3 and pnpm 9.15.9. The final results are for the tree at `aa6e89d`.

| Check | Command | Result |
| --- | --- | --- |
| Typecheck (all packages) | `pnpm -r typecheck` | Pass: contracts, ui, api, web |
| Lint (all packages) | `pnpm -r lint` | Pass (exit 0) |
| Unit tests (all packages) | `pnpm test` | Pass. contracts 66/66, ui 50/50, **api 98/98**, web 128/128 |
| Module boundaries | `pnpm test:boundaries` (part of `pnpm test`) | **24 passed, 0 failed** (16 existing plus 8 new) |
| Frontend regression | `pnpm --filter @ipo-stat/web test:e2e` | **76 passed, 42 skipped, 0 failed**. Identical to the redesign baseline (`premium-fintech-ui-codex-remediation.md`: 76 passed, 42 skipped by design). |
| API production build | `pnpm --filter @ipo-stat/api build` | Pass; emitted imports rewritten to `.js` |
| Dependency audit | `pnpm audit` | No known vulnerabilities found |
| Secret scan of committed changes | `git diff 86d8c44..HEAD` filtered for AWS, GitHub, OpenAI and Slack token patterns and private-key headers | No matches. The only `.env`-family file added is `.env.example`, which holds placeholders. |
| Per-commit verification | Staged-only tree via `git stash --keep-index`: typecheck, lint, api unit tests | `76ed945`: 36 tests pass. `f689915`: 54 pass. `aa6e89d`: the full tree above. |
| Mutation checks | Temporary source edits, each reverted | Auth always accepting: 5 tests fail. Origin guard removed: 2 fail. Raw URL logged: 1 fails. The restored file passes 98/98. |
| Manual smoke | `node src/main.ts` against an unreachable loopback database | live 200; ready without token 401; ready with token 503 plus `Retry-After`; Origin 403; `?token=` 400; SIGTERM exits 0. Leak check: 0 occurrences of the password, token or query secret in the logs. |
| Migration CLI smoke | `node src/db/migrate-cli.ts` | Unreachable database: exit 1, `connect ECONNREFUSED 127.0.0.1:1`, no URL printed. Missing configuration: exit 78. |

**Unit test coverage, 98 tests with no mocked database:**
- **Environment validation:** 25 tests.
- **Service authentication:** 18 tests, in isolation with no HTTP layer and no Origin header. They cover:
  - each credential variant, plus repeated headers;
  - that every comparison is a 32-byte `timingSafeEqual`;
  - that the raw token is not kept on the authenticator.
- **HTTP contract:** 21 tests. They cover:
  - public `live`;
  - unknown, duplicate and hostile query parameters;
  - identical 401 responses for missing, malformed and wrong credentials;
  - authentication on unknown routes and on other methods of the public route;
  - Origin rejected even with a valid token;
  - no CORS headers, including on preflight;
  - the 414, 413 and chunked-body bounds;
  - a generic 500 with the logged error scrubbed;
  - caller request ids ignored;
  - 503 during shutdown;
  - a log allow-list test with an exact key set and no credentials, cookies or query strings.
- **Logger scrubbing:** 11 tests.
- **Migration file validation:** 17 tests.
- **Graceful shutdown over a real socket:** 4 tests.
- **The real entry point as a child process:** 2 tests.
- **The SQL lint rule through the real ESLint CLI:** 2 tests.

The "database down" cases use a real `pg.Pool` aimed at closed loopback port 1, so the driver sees a genuine connection refusal.

### BLOCKED: PostgreSQL integration tests (18)

**Why blocked.** No Docker-compatible runtime is installed. Docker, Podman, Colima, OrbStack and Lima are all absent, as are `psql` and `postgres`. A06 forbids installing system software without further approval. The suite was **not run**.

**What happens if you run it.** `pnpm test:integration` exits 1 with `BLOCKED: DATABASE_URL_TEST is not set`. The global setup also refuses a non-loopback URL, an unreachable server, or a server that isn't PostgreSQL 17. No mock stands in for these tests.

**Written but never executed. They need debugging on first run:**

| File | Tests |
| --- | --- |
| `test/integration/migrate.test.ts` (10) | apply to an empty database and record checksums (asserts no domain tables); re-run is a no-op; refuse when an applied file changed (and do not apply a later file); refuse when an applied file was deleted; roll back a failing migration completely (SQLSTATE 42P01) and keep earlier ones; recover with a corrected file; roll back a failure injected after the SQL but before commit; three concurrent runners apply each migration exactly once; give up at the lock deadline without applying; recover after the runner's backend is terminated mid-migration |
| `test/integration/database.test.ts` (8) | connect and ping; server-side statement timeout (SQLSTATE 57014); session settings and application name; bounded pool checkout timeout; hostile values stay data; readiness 200 degraded with a live database; readiness 503 after the database is dropped, then recovery after it is recreated; graceful shutdown finishes an in-flight query before the pool ends |

**To unblock:**
1. The owner installs a Docker-compatible runtime (a separate approval).
2. Copy `.env.example` to `.env.local` and set real local values.
3. Run `docker compose --env-file .env.local up -d`, then `pnpm db:migrate` and `pnpm test:integration`.

`compose.yaml` itself is also unvalidated, because there is no runtime to parse or start it.

## 5. Remaining risks and limitations

- **No real-database evidence yet.** The migration runner's locking, rollback and crash recovery, and the pool's timeouts, are reasoned about and unit-tested only. That stays true until the 18 integration tests run.
- **Static shared service token.** It has no expiry, no rotation and no audience. It is fine for loopback development but not for any networked environment. The signed short-lived token in the contract is future work.
- **No rate limiting.** The contract requires per-identity limits. They need either a new dependency or an in-house limiter, and neither is in A06's package list.
- **Single database role.** There is no least-privilege role split until the schema design is approved.
- **No TLS.** It isn't needed on loopback, but it would be required off-host.
- **The checksum doesn't cover encoding or BOM variants** beyond CRLF→LF normalization.
- **No ETag on health responses,** although contract section 2 says "ETag on every GET". They are `no-store` instead, which is a deliberate departure to review.
- **Two error slugs proposed beyond contract section 7.**
- **Running TypeScript source directly in development.** `pnpm dev:api` and the tests rely on Node's built-in type stripping, which Node 22 still labels experimental. `pnpm --filter @ipo-stat/api start` runs the compiled `dist/`.
- **Earlier findings unaffected.** The open Stage 2 design findings (F03, F05, F06, F07, F10, F11, F12, F13, N02) were outside this milestone, and none of them is resolved by it.
- **No capacity claim.** Nothing here demonstrates any request rate. The 10,000 RPS figure remains a target.

## 6. Independent review request (Codex)

Please review commits `f92f295..aa6e89d` against Approval A06. Suggested focus:

1. **Scope.** Confirm nothing outside A06 was added: no domain tables, routes beyond health, or unapproved dependencies. Confirm `apps/web`, `packages/contracts` and `packages/ui` are untouched.
2. **Authentication.** Default-deny behaviour, the header grammar, timing-safe comparison, identical failure responses, and auth enforced independently of the Origin guard.
3. **Logging and redaction.** Can any path log a URL, header, cookie, query string, SQL text or connection string?
4. **Migration runner.** Lock, transaction and checksum correctness, the transaction-control check, crash behaviour, and whether the custom runner is justified over the evaluated libraries.
5. **Readiness semantics** (200 `degraded`) and the two proposed error slugs.
6. **Test quality.** Whether the unit tests prove their claims. Review, but do not count as evidence, the 18 BLOCKED integration tests.
7. **The boundary rule change** (`app` split into `web` and `api`, `api → api`).

**Approvals still required from the owner:**
- Acceptance of 2A.1 after review.
- Separate approval to install a container runtime, if wanted, so the integration suite can run.

2A.2 still needs everything listed under A06's conditions: the Revision 4 remediation, a Codex pass, G0, and SD-07, SD-11, SD-13 and SD-14.
