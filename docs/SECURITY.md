# IPO STAT — security and data controls

Project status: **STAGE 1 IN PROGRESS** (see `TASKS.md`)  
Implementation status: **No investor/employee-facing security controls implemented or verified** (Stage 1 Milestone 1 added only a module-boundary lint rule and a dependency-vulnerability check as build-time hygiene; no auth, session, RBAC, or data-handling control exists yet)

Owner-imposed prohibitions below apply now. Technical controls and launch criteria are proposed requirements awaiting approval and implementation; this document is not a security certification or legal opinion.

## Immediate restrictions

- No PAN-rental or third-party IPO application flow.
- No real lending without authorized integrations. No such integration is authorized now.
- No real PAN or bank information during prototyping. Use synthetic fixtures only; no real user data is authorized at Stage 0.
- No unauthorized market-data scraping. Approve external financial sources and their rights before connecting or ingesting.
- No credentials, tokens, or financial data in AI logs.
- No application build, package installation, external service initialization, or deployment in Stage 0. Every later deployment requires explicit owner approval.

## Data handling model

| Data class | Examples | Proposed handling |
| --- | --- | --- |
| Public product content | Product descriptions, help text | Public delivery after approval; ensure content has no embedded secrets |
| Licensed or derived financial data | IPO observations, GMP, subscription figures, stock and dividend datasets | Approved source and usage rights, provenance, restricted raw access, retention and redistribution rules |
| Private investor data | Email, preferences, watchlists, saved filters | Minimum collection, server-enforced ownership, retention/deletion policy, encryption and restricted access |
| Security-sensitive material | Password hashes, session identifiers, tokens, credentials, recovery codes | Secret management, least privilege, rotation/revocation; never in logs, prompts, browser bundles or shared artifacts |
| Highly sensitive regulated identifiers | Real PAN, bank account information | Prohibited during prototyping; no collection path or placeholder that accepts real values |

Even public or licensed financial datasets must not be copied into AI logs. Use schema descriptions and invented fixtures for AI review. Operational logs and traces must omit financial payloads, account data, cookies, authorization headers, secrets, request/response bodies, and query strings that may contain private values. Keep only allowlisted metadata such as route templates, duration, safe status codes, and correlation IDs. Synthetic examples must be clearly identified and must not be copied from real records.

Do not set a retention period by guesswork. The owner must approve retention, deletion, backup expiry, audit access, data residency, and source-specific licensing rules before applicable collection. A later real-data milestone requires explicit approval; approving synthetic prototyping does not approve real-data collection.

## Threat model and proposed controls

| Threat or boundary | Proposed controls and evidence |
| --- | --- |
| Account takeover and credential stuffing | Approved authentication design, secure password hashing if locally managed, enumeration-resistant recovery, distributed rate limits, session rotation/revocation, employee MFA; negative-path tests |
| Investor-to-investor or investor-to-employee access | Deny by default, server-side ownership and permission checks on every route/job, no trust in client role flags, cross-user and cross-role tests |
| Injection and untrusted input | Runtime schema validation, parameterized queries, bounded filters/pagination, output encoding, reviewed HTML handling, safe error responses |
| Browser session theft or cross-site requests | Approved session model; if cookies, Secure/HttpOnly/SameSite settings and CSRF defenses; restrictive CORS/CSP and TLS; no tokens in URLs or browser-readable storage without reviewed justification |
| Provider compromise or feed errors | Explicit provider allowlists, limited outbound access, timeouts, validation/quarantine, source/version tracking, revision audit, freshness checks |
| SSRF and unauthorized scraping | No arbitrary user-controlled fetch targets; server-controlled approved adapters; restrict redirects, private-network destinations, and outbound credentials |
| Availability abuse and costly queries | WAF plus API limits, request/body/time bounds, query budgets, worker concurrency limits, backpressure, Redis outage policies |
| Secret or dependency compromise | Isolated environment secrets, no committed values, secret scanning with redacted findings, locked/pinned dependencies, scoped CI identities, reviewed updates |
| Privileged misuse | Distinct employee roles, least privilege, MFA, auditable role/source changes, restricted audit access, approval for high-risk actions |
| Data loss and tampering | Transactions and constraints, versioned migrations, encrypted backups, restore drills, restricted database roles and auditable administrative changes |
| Duplicate or forged job effects | Authenticated job channels, bounded retries, idempotency, transactional outbox, consent/authorization re-checks, dead-letter handling |

Authentication provider versus application-managed identity is undecided. Do not implement both or improvise a trust model. Future implementation must specify session lifetime, recovery, MFA, revocation, CSRF/CORS behavior, and abuse limits before enabling accounts.

## Employee RBAC proposal

Candidate roles are support reader, data operator, and administrator; names and exact permissions remain proposed. Build a permission matrix before implementation. Support should not receive bulk data export, credential access, or role-management rights by default. Source configuration, role changes, and sensitive operations require separate permissions and auditable attribution. Avoid implicit superuser access in normal application flows.

Audit events should record an authorized internal actor reference, action, target reference, time, outcome, and correlation ID without before/after sensitive payloads. Audit retention and privacy controls must be approved. Audit metadata belongs in access-controlled storage and must not be pasted into AI logs.

## Independent review and proposed release evidence

Codex independently reviews Claude's implementation and evidence. A review is not a claim of complete security. Evidence should include:

- Approved trust boundaries, source register, data classification, and employee permission matrix.
- Authentication/session, cross-user, cross-role, input validation, abuse, and job retry tests relevant to the release.
- Dependency/secret check results that expose no secret values; tracked remediation or owner-accepted residual risks where permitted.
- Migration review, backup/restore evidence, incident procedures, and environment isolation appropriate to the release.
- A sanitized test report tied to the exact build, unresolved issues with severity/owner, independent review outcome, and explicit deployment approval.

Proposed launch blockers include exposed secrets, authorization bypasses, prohibited data collection, unapproved financial sources, and critical exploitable defects. Do not waive owner prohibitions through a risk acceptance. Resolve blockers before release. Document limitations and seek owner decisions for remaining material risk; never silently downgrade findings.

## Incident readiness proposal

Before any live operation, assign an incident owner and contact path, define severity and escalation, and rehearse containment, token revocation, provider shutdown, restoration, and communication. Preserve restricted evidence without copying payloads into AI chats. Suspected secret disclosure requires containment and revocation/rotation through authorized tools, not printing the secret to confirm it. Legal notification duties require qualified review; no jurisdiction-specific compliance claim is made here.

Future NBFC integrations require a new threat model, authorized-partner verification, legal/security/privacy review, explicit data-sharing and consent rules, limited credentials, reconciliation, and owner approval before any connection. They remain outside the initial implementation scope.
