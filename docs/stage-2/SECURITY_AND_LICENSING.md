# Stage 2 — security and licensing (PROPOSED, revision 3)

**Status:** PROPOSED, revised after Codex's REQUEST CHANGES review (F01, F02, F03, F06, F12; see `CODEX_REMEDIATION_REPORT.md`). Revision 2 adds: a field-level rights model and default-deny rule (section 4), internal service authentication and trusted-proxy rules (section 2), outbound SSRF controls (section 3), operator authentication (section 2.5), backup and retention treatment (section 4.2), and an extended source checklist (section 5).

**Original status:** PROPOSED. This extends `docs/SECURITY.md`, whose prohibitions apply unchanged. It is not legal advice. Licence interpretations below must be confirmed by the owner, and by qualified counsel where noted, before any source is connected.

## 1. Secrets

| Rule | Detail |
| --- | --- |
| Server-side only | Provider credentials are read only by `apps/worker` (and `apps/api` if it ever needs a credential; none is planned). |
| Never `NEXT_PUBLIC_` | No credential in any `NEXT_PUBLIC_*` variable, browser bundle, client component, or URL sent to a browser. CI fails if a provider hostname or key-shaped string appears in `.next` client chunks (X-03). |
| Naming | `IPOSTAT_SRC_<SOURCE_CODE>_API_KEY` (e.g. `IPOSTAT_SRC_VENDORX_API_KEY`), plus `DATABASE_URL` for each service with its own least-privilege role. Names are documented in `.env.example`, with no values. |
| Local | `.env.local`, git-ignored. `.gitignore` already ignores `.env` and `.env.*` except `.env.example` (checked 2026-11-12). Local development uses the **fake adapter**, so no real key is needed. |
| Production / staging | A managed secret store (cloud secret manager or the hosting platform's encrypted environment), chosen at the deployment decision. Keys are injected at runtime, never baked into images. Separate keys per environment. |
| Rotation | Rotate on staff change, suspected exposure, or every 90 days if the provider supports multiple keys (proposed). Revocation runbook in incident readiness. |
| Query-string keys | Some vendors accept keys as query parameters. Always use the header form. Never log full outbound URLs. The HTTP client's logger records the host plus route template only. |
| Scanning | Secret scanning (e.g. gitleaks) in CI and as a pre-commit hook. Findings are reported redacted. A detected secret is revoked first and then removed from history; it is never printed to confirm it. |
| AI tooling | Claude and Codex never receive key values. The owner enters keys into the secret store directly. Diagnostics use counts and status codes, not payloads. |
| Screenshots and test reports | Taken against synthetic data only, in local and CI environments; staging screenshots need a review for licensed-data display rights before they are shared. |

## 2. Application security for the internal research service

### 2.1 General controls

- **Internal, read-only service** consumed only by `apps/web` (`API_CONTRACTS.md` section 1). Strict input validation (Zod) with bounded `q`, page, pageSize and depth cap; unknown parameters rejected.
- Parameterized SQL only (Kysely); no string-built queries.
- Rate limiting per service identity and attested client IP; request body limits (GET-only routes accept no body).
- **Database roles** (`DATA_MODEL.md` section 6.4): `app_api` has no base-table access and can execute delivery functions only; `app_worker` has **no direct table DML** and can execute only `commit_batch`, `acquire_lease`, `heartbeat` and `fail_run` (checkpoint, outbox and quarantine writes exist only inside `commit_batch`); `app_operator` can execute `set_rights`, `purge_source`, `resolve_conflict`, `resolve_lifecycle` and `start_backfill`, each **verifying a single-use, dual-signature approval inside the function** (`DATA_MODEL.md` 7.7) and writing an audit row; `app_approver` can only sign approvals; `app_migrator` is DDL-only and unused at runtime. No superuser in application paths. Observations are immutable (UPDATE/DELETE revoked and trigger-blocked) except through the purge function. A test enumerates grants (K-12).
- Error responses are problem+json without internals. Logs are allowlisted fields only (`ARCHITECTURE.md` section 8).
- Security headers on web (CSP, HSTS at deployment, frame-ancestors none), carried over from Stage 1 decisions as applicable.
- Dependency policy: pinned versions, `pnpm audit` gate, documented justification for each new package (X-05).

### 2.2 Internal service authentication (F12)

- Every research-service request (except `GET /v1/health/live`) is authenticated as a **service identity** by mutual TLS or a short-lived signed token (audience `research-service`, lifetime ≤ 5 min, keys in the secret store, rotated). Identities: `svc-web` (read), `svc-operator` (CLI only), nothing else.
- The service has **no public ingress** (private network interface). Network placement and authentication are independent layers: neither is trusted alone. The deployment details are a later decision (**PENDING**).
- Local development binds `127.0.0.1` and uses a synthetic dev credential so the same code path runs. No real credential is needed or used.
- Browser `Origin` headers are rejected. **CORS is not an access control** and none is relied on.

### 2.3 Trusted proxies and client IP

- Forwarded headers are trusted **only** from `TRUSTED_PROXY_CIDRS`. The client IP is the right-most address not in that list. A malformed or oversized `X-Forwarded-For` is ignored and counted, and the socket address is used.
- `apps/web` forwards the end-client IP to the research service only on authenticated `svc-web` calls; the service honours it only from that identity. An unauthenticated caller can never set it.
- Rate limits key on `(identity, attested client IP)` with a global per-identity ceiling. Private, loopback and link-local addresses are collapsed to one "internal" bucket.

### 2.4 Database timeouts

`statement_timeout` and `lock_timeout` are set per role (proposed: API 3 s / 2 s; worker 30 s / 5 s). Lease TTL exceeds the longest transaction. Connection pools are bounded per role.

### 2.5 Operator authentication and audit

- Stage 2 has **no operator web UI and no HTTP admin API**. Operators use a CLI on a trusted host with database role `app_operator`, issued by the owner.
- **Authorisation is enforced at the privileged database operation, not only in the CLI.** Each privileged function checks, inside its own transaction, that the caller is an `app_operator` member and holds a matching, unexpired, **single-use** approval with **two distinct approver signatures** (neither the requester) and a `decision_ref`. A direct function call from psql or another client is refused identically (`DATA_MODEL.md` 7.7; tests Z-08, R-14).
- The CLI additionally cross-checks `decision_ref` against `DECISIONS.md` (the database cannot read that file) and records actor, command, target and outcome in `operator_audit_log`.
- Operator identity management, MFA and RBAC beyond this belong to P10/D07 and are **PENDING**; this document does not design them.

## 3. Outbound controls (SSRF) and prohibited actions

### 3.1 Outbound egress from the worker (F12)

1. **Hostname allowlist:** only hostnames in the approved source register (`source.status = approved`). Nothing in a provider payload, queue row or operator input can add a host.
2. **Resolve, check, pin:** resolve DNS once, reject if **any** resolved address is private or special, then connect to the validated address (pinned) so DNS rebinding between check and connect cannot succeed. Blocked ranges: RFC 1918 (10/8, 172.16/12, 192.168/16), loopback (127/8, ::1), link-local (169.254/16 including cloud metadata 169.254.169.254, fe80::/10), carrier-grade NAT (100.64/10), unique-local (fc00::/7), unspecified (0.0.0.0, ::), multicast, and IPv4-mapped IPv6 forms of all of these.
3. **Redirects disabled by default.** If a provider requires them, each hop is re-validated against rules 1 to 2, must stay on the same registered host and `https`, and is capped at 3 hops. A redirect to any other host fails the request.
4. **HTTPS only**, standard port 443 only, TLS verification on, no user-supplied proxies.
5. **Caps:** connect 5 s, total 30 s, response size limit per endpoint, decompression-bomb limit.
6. **No fetch of URLs found in data.** A URL field in a provider payload (e.g. a prospectus link) is stored and displayed as a link **only if** it is `https` on an allowlisted official domain (SEBI, NSE, BSE); otherwise it is dropped and counted. We never request it. If later document hashing is wanted, it needs its own approval and these same controls.
7. **Egress is also denied at the network layer** except to the registered hosts (deployment-level control, **PENDING**), so an application bug cannot reach internal addresses.
8. Tests: the SSRF test suite runs against a fake HTTP server and DNS resolver (X-04 still holds: no live call).

### 3.2 Browser-facing links

Offer-document links render with `rel="noopener noreferrer nofollow"`, `https` only, on allowlisted domains. SEBI forbids framing, so no `<iframe>` of SEBI content.

### 3.3 Prohibited (unchanged)

No PAN collection, personal investment-account data, trading or broker orders, IPO applications or UPI mandates, payment flows or lending. No recommendations, ratings or guaranteed-return language. No scraping of restricted endpoints, no access-control bypass, no invented data.

## 4. Licensing principles

0. **An API key or a login is not a licence.** Holding a key proves access, not redistribution, display, storage or derivation rights. A source without an executed agreement or written confirmation covering the exact field, channel and representation has **no rights**. **Missing commercial licences are never treated as authorisation** to access, store or display live data (F01).
1. **Visible does not mean licensed.** Data on a public website, including exchange and regulator websites, is not assumed to be reusable for commercial display, storage or redistribution. Each source needs a recorded basis.
2. **The licence is data, per field, channel and representation.** Rights live in `rights_grant` (`DATA_MODEL.md` section 7) and are **default-deny**: no usable grant means no right. A `provider_claim` row is informational and never usable. Rights are enforced at write, selection, derivation, delivery and cache, and **fail closed**. A source without an approved licence cannot run.
3. **The strictest reading wins.** Where a provider's documents conflict (e.g. API-page terms vs site-wide terms), treat the restrictive term as binding until the provider confirms otherwise **in writing**.
4. **Termination clauses decide historical value.** A licence that requires us to stop using data after termination means the historical archive built on it is **not ours to keep**. This affects the vendor choice (see `DATA_SOURCE_EVALUATION.md`). **Withholding is not deleting**: withholding is immediate and reversible, while deletion is a contractual obligation carried out by the purge procedure. Which one a contract requires is per source and **PENDING**.
5. **Derived statistics need explicit rights.** Aggregates (e.g. median listing gain) computed from licensed data may count as "use" or as "redistribution" depending on the terms. A derived value is computed and delivered only if **every input** has a `derivation` grant, and it carries `lineage` so revocation reaches it (`DATA_MODEL.md` 7.3).
6. **Official documents.** Linking to offer documents on SEBI or exchange sites is the default. Extracting facts from public offer documents (manual extraction with review) is a candidate source type, **subject to legal confirmation** of reuse rights and the source sites' terms. Rehosting PDFs is not planned.
7. **Attribution.** The attribution text and placement each licence requires are rendered from `source.attribution_text` on every page and API response that uses the source.
8. **Upstream authority.** A vendor can only sublicense what it is entitled to. For each source the owner records who the **upstream authority** is (exchange, registrar, issuer filing) and whether the vendor's rights cover our use. A vendor's statement that it is "authorised" is a claim, not evidence (U4, U11).
9. **No third-party API redistribution.** Provider licences that allow display on our website may prohibit redistribution through an API. The research service is internal (section 2.2), and any third-party API is a separate licensed product.
10. **GMP.** Only from a source whose terms explicitly permit commercial display. Always labelled unofficial, never mixed with official values or used in computed fields (`PRODUCT_REQUIREMENTS.md` section 7).

### 4.2 Retention, purge, caches and backups (F03)

Per representation, what must happen on revocation, expiry or termination (full table in `DATA_MODEL.md` 7.5):
- **Raw payloads and quarantine excerpts:** not stored unless a specific grant exists (default none). A **prohibited-storage canary test** injects unique marker strings into fake provider payloads and scans the database, job/queue tables, logs, traces, temp files, error messages and object storage; any hit fails the build.
- **Normalised observations:** withheld at once on revocation; purged where the contract or owner policy requires it.
- **Derived values and stored snapshots:** found by `lineage`, withheld, then purged or recomputed from remaining permitted inputs.
- **Caches:** keyed by `rights_epoch`, TTL-capped by the revocation deadline, purged through the outbox.
- **Backups:** expire after a bounded retention (proposed ≤ 35 days). Each backup records a rights watermark. A restore **must reconcile with the external revocation ledger, advance `rights_epoch` past it and pass the startup scan before the service serves**; an unreachable ledger keeps the service in `rights-degraded` (503) (`DATA_MODEL.md` 7.6). Whether a provider allows backup copies is a licence question (**U12**).
- **Revocation deadlines** (database immediate; service replicas ≤ 15 s; last cached copy ≤ 15 s + `T_MAX` = 315 s, with `T_MAX` proposed at 300 s) are proposals for the owner to approve and measure (**PENDING D10**). They hold by absolute `deliverUntil`, whether or not purge succeeds (`DATA_MODEL.md` 7.4).

## 5. Source approval checklist (D05 register entry)

For each source, before connection, the owner records:

- [ ] Legal entity and contact; signed licence or accepted terms (version and date). **Evidence kind recorded**: executed contract, written confirmation, or `provider_claim` (not usable).
- [ ] **Upstream authority** (exchange, registrar, filings) and the vendor's right to sublicense it to us
- [ ] **Field-by-field rights matrix completed** (`DATA_SOURCE_EVALUATION.md` section 9): for every required field, the grants for each channel (public web display, internal delivery, third-party API, export, derivation, edge cache) and representation (raw, normalised, quarantine excerpt, derived, cache, backup), with clause references
- [ ] Permitted uses: public commercial display; storage and retention period; derived statistics; caching duration; delay requirements
- [ ] Redistribution limits (API resale, bulk export, screenshots, newsletters); explicit statement that internal delivery to our own front end is allowed
- [ ] **Backups** and disaster-recovery copies allowed? Retention limit?
- [ ] **Termination and revocation obligations:** withhold only, purge raw, purge all, or retain until a date; and the deadline
- [ ] Continued use of historical data after termination (the archive question)
- [ ] Attribution text and placement
- [ ] Termination effects on stored data
- [ ] Rate limits and quotas per plan; cost; billing owner
- [ ] Data provenance per field (exchange, registrar, filings) and correction process
- [ ] SLA or support expectations; change and deprecation notice
- [ ] Security: auth method, key handling, environments allowed (staging use?)
- [ ] Owner approval reference (approval ID in `DECISIONS.md`)

## 6. Regulatory and legal review (flagged, not resolved)

- Whether descriptive historical statistics, comparisons and GMP display fall within SEBI (Research Analysts) Regulations or (Investment Advisers) Regulations obligations depends on presentation and business model. **Qualified counsel must review before any public launch.** This document makes no compliance claim.
- Disclaimers (no advice, unofficial GMP, past performance, data accuracy) need legal wording.
- Exchange data licensing (NSE/BSE) has specific display and redistribution policies. Obtaining an exchange data licence is a commercial and legal decision for the owner (see `DATA_SOURCE_EVALUATION.md`).
