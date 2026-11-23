# O-3 — owner approval request: least-privilege database roles (local only)

Status: **PENDING owner decision.** No cluster role has been created or changed.

Design source: Amendment B (2026-11-21) in `docs/stage-2/REVISION_4_STAGE_2A2_FOCUSED_DESIGN.md` §3.3, §4.2, §4.9, tests A2-I-02, A2-I-03, A2-I-10 to A2-I-12 and A2-R-10. Amendment B is still an **uncommitted** working-tree edit; commit it, or let Claude commit it unchanged, so the review has a fixed hash.

Independent review: **not done.** Codex has not reviewed Amendment B. The notes below are the author's pre-review check and are not an independent review.

## Why it is needed

The API and the integration tests currently connect with the single `DATABASE_URL` role, which is the compose superuser. A07 Priority 3 (database-backed research services) needs a runtime path that is not a superuser. A07 excludes granting new database privileges without a separate decision, so implementation is blocked on this one.

## Smallest approval (proposed wording for the owner)

```text
Approval ID: A08 (O-3)
Scope: local PostgreSQL 17 cluster at 127.0.0.1:55432 only.

1. Provisioning, as an idempotent operator script run with DATABASE_URL:
   - three NOLOGIN roles: ipostat_owner, ipostat_api, ipostat_loader;
   - two LOGIN roles: ipostat_api_rt (CONNECTION LIMIT 20) and ipostat_loader_rt (CONNECTION LIMIT 2);
   - all five roles NOSUPERUSER NOCREATEDB NOCREATEROLE NOREPLICATION NOBYPASSRLS; ipostat_owner also NOINHERIT and never has members;
   - memberships ipostat_api_rt -> ipostat_api and ipostat_loader_rt -> ipostat_loader only, each WITH INHERIT TRUE, SET FALSE, ADMIN FALSE;
   - passwords taken from API_DATABASE_URL and LOADER_DATABASE_URL in the untracked .env.local, sent as a client-computed SCRAM-SHA-256 verifier, never logged;
   - the script stops on any pre-existing role whose attributes or memberships differ, and never alters it.
2. Ownership and execution, in a forward-only migration:
   - every object in schemas ipostat and ipostat_read is owned by ipostat_owner;
   - from PUBLIC: revoke ALL on both schemas, EXECUTE on all functions in them (including default privileges for future functions), TEMPORARY on the database, and CONNECT on the database;
   - grant CONNECT on the database to the two login roles only;
   - ipostat_api: USAGE on ipostat_read, SELECT on its views, EXECUTE on ipostat.readable(...);
   - ipostat_loader: USAGE on ipostat, EXECUTE on ipostat.record_batch(jsonb);
   - exactly these two functions are SECURITY DEFINER, owned by ipostat_owner, with SET search_path = pg_catalog, pg_temp; no superuser-owned function is reachable at runtime.
3. Runtime: the API connects only as ipostat_api_rt and the loader only as ipostat_loader_rt; both refuse to start if their identity is a superuser, holds an elevated attribute, or can reach another group or ipostat_owner. DATABASE_URL remains for migrations, provisioning and the test harness only.
4. Evidence required before acceptance: PostgreSQL 17 integration tests A2-I-02, A2-I-03 and A2-I-10 to A2-I-12, and A2-R-10, proving each denied operation by attempting it, plus catalogue enumeration of ownership, ACLs, memberships and SECURITY DEFINER settings.

Not approved: any change to the migration superuser itself (R2 stays pending); roles on any other cluster; deployment; real or unlicensed market data.
```

In item 2, the `CONNECT` and default-privilege revocations are additions to Amendment B (author notes B-1 and B-2 below). Delete them if you prefer the amendment exactly as written.

## Author pre-review notes on Amendment B (not independent)

| # | Note | Effect on O-3 |
| --- | --- | --- |
| B-1 | Functions created by later migrations get `EXECUTE` for `PUBLIC` by default. Amendment B relies on per-migration revokes plus the A2-I-10 enumeration. `ALTER DEFAULT PRIVILEGES ... REVOKE EXECUTE ON FUNCTIONS FROM PUBLIC` for the migration role closes this by construction. | Added to the approval wording |
| B-2 | `CONNECT` on the database is granted to `PUBLIC` by default, so any login role in the cluster can connect. | Added to the approval wording |
| B-3 | The client-side SCRAM verifier is new cryptographic code (`node:crypto`; no new dependency). It must be tested by actually logging in with the provisioned password and by checking that the plaintext never reaches the server or the logs. | Test requirement; no scope change |
| B-4 | O-3 removes the superuser from runtime paths only. Migrations still run as the superuser (R2, pending risk acceptance), and the ownership transfer depends on that. | R2 stays a separate owner item |
| B-5 | `dataset_clock.synthetic_as_of` is designed for synthetic data. A provider-independent real-data schema needs per-source freshness (`fetched_at` and the provider's own as-of time) instead. | Affects the next code milestone, not O-3 |

Other open Stage 2A.1 database-security items (DECISIONS.md, "Pending owner items under A06") do not block O-3:

- R2: migration risk acceptance.
- R3: there is no approval record for the Colima/PostgreSQL runtime. It should be recorded, because O-3 creates roles on that runtime.

## After approval (A07 scope, local only)

1. The provisioning script, the migration and the identity checks at API startup, with the integration tests listed in item 4.
2. A provider-independent research schema and read-only catalogue and detail services:
   - IPO entity and board;
   - dates, price band, lot size and issue size, stored in paise or as exact decimals;
   - observations of a source record, with GMP (signed, distinguishing null from zero) and subscription, plus a revision history;
   - loader input validated by `record_batch`.
   The only data is test fixtures; no provider is ingested until its licence is confirmed.
