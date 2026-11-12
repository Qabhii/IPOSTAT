# Stage 2 — security and licensing (PROPOSED)

**Status:** PROPOSED. This extends `docs/SECURITY.md`, whose prohibitions apply unchanged. It is not legal advice. Licence interpretations below must be confirmed by the owner, and by qualified counsel where noted, before any source is connected.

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

## 2. Application security for the public research API

- Read-only public surface. Strict input validation (Zod) with bounded `q`, page and pageSize; unknown parameters rejected.
- Parameterized SQL only (Kysely); no string-built queries.
- Rate limiting at the edge and API; request body limits (GET-only routes accept no body).
- Database roles: `api_reader` (SELECT on current views only), `worker_writer` (INSERT on observation and ops tables; no DELETE except via the licence-enforcement procedure), `migrator`. No superuser in application paths.
- Outbound allowlist: the worker can reach only hostnames in the approved source register. No user-controlled fetch targets (SSRF control).
- Error responses are problem+json without internals. Logs are allowlisted fields only (`ARCHITECTURE.md` section 8).
- Security headers on web (CSP, HSTS at deployment, frame-ancestors none), carried over from Stage 1 decisions as applicable.
- Dependency policy: pinned versions, `pnpm audit` gate, documented justification for each new package (X-05).

## 3. Prohibited (unchanged)

No PAN collection, personal investment-account data, trading or broker orders, IPO applications or UPI mandates, payment flows or lending. No recommendations, ratings or guaranteed-return language. No scraping of restricted endpoints, no access-control bypass, no invented data.

## 4. Licensing principles

1. **Visible does not mean licensed.** Data on a public website, including exchange and regulator websites, is not assumed to be reusable for commercial display, storage or redistribution. Each source needs a recorded basis.
2. **The licence is data.** Each source's rights (display, storage, retention, derived statistics, attribution, termination effects) are captured in `source_licence` (`DATA_MODEL.md` section 2.1) and enforced in code. A source without an approved licence row cannot run.
3. **The strictest reading wins.** Where a provider's documents conflict (e.g. API-page terms vs site-wide terms), treat the restrictive term as binding until the provider confirms otherwise **in writing**.
4. **Termination clauses decide historical value.** A licence that requires us to stop using data after termination means the historical archive built on it is **not ours to keep**. This affects the vendor choice (see `DATA_SOURCE_EVALUATION.md`).
5. **Derived statistics need explicit rights.** Aggregates (e.g. median listing gain) computed from licensed data may count as "use" or as "redistribution" depending on the terms. Confirm per source.
6. **Official documents.** Linking to offer documents on SEBI or exchange sites is the default. Extracting facts from public offer documents (manual extraction with review) is a candidate source type, **subject to legal confirmation** of reuse rights and the source sites' terms. Rehosting PDFs is not planned.
7. **Attribution.** The attribution text and placement each licence requires are rendered from `source.attribution_text` on every page and API response that uses the source.
8. **GMP.** Only from a source whose terms explicitly permit commercial display. Always labelled unofficial, never mixed with official values or used in computed fields (`PRODUCT_REQUIREMENTS.md` section 7).

## 5. Source approval checklist (D05 register entry)

For each source, before connection, the owner records:

- [ ] Legal entity and contact; signed licence or accepted terms (version and date)
- [ ] Permitted uses: public commercial display; storage and retention period; derived statistics; caching duration
- [ ] Redistribution limits (API resale, bulk export, screenshots, newsletters)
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
