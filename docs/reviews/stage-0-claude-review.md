# IPO STAT — Stage 0 architecture review (Claude)

Project status: **STAGE 0 - PLANNING**
Review status: Claude's independent read of the Codex-authored planning baseline, as requested by the human owner (see `../DECISIONS.md` SN01).
Scope: This document analyzes `PRODUCT_SPEC.md`, `ARCHITECTURE.md`, `SECURITY.md`, `TASKS.md`, `DECISIONS.md`, `AGENTS.md`, and `CLAUDE.md` as they exist today. It does not approve, implement, or modify any of them.

This review is not a substitute for Codex's independent architecture/security review role defined in `AGENTS.md`. Per that file's working agreement, no agent may describe its own implementation as independently reviewed; Claude has authored no implementation at Stage 0, so this is Claude's assessment of Codex-authored documentation, offered for the owner's and Codex's consideration, not a final or exclusive review.

No application code, packages, or services were touched to produce this document.

---

## Executive summary

The Stage 0 documentation set is internally consistent, appropriately conservative (everything material is marked PROPOSED/TBD), and the governance model — Claude implements, Codex reviews, owner approves — is clearly stated and enforceable on paper. The chosen stack (Next.js/Node.js/TypeScript/PostgreSQL/Redis, modular monolith) is a reasonable default for the stated product shape: a read-heavy research platform with a smaller authenticated-write surface, growing toward identity, notifications, and screeners in later stages.

The most important gap is not in any single technical choice but in **sequencing**: several decisions marked "TBD" or deferred to later Decision IDs (D04 outbox/queue mechanism, D07 identity strategy, D09 workload composition) are load-bearing for Stage 1 scaffolding choices. If Stage 1 proceeds without resolving at least the mechanism-level shape of these (not full implementation, just the decision), the foundation will likely need rework once they are resolved. No BLOCKER issues exist for *Stage 0 documentation* itself; several BLOCKER-level issues are identified for *Stage 1 entry* below.

## Validated architecture decisions

- Modular monolith over microservices at this stage is correct — no evidence yet justifies independent service scaling or team-boundary separation.
- Next.js for presentation with no direct database access, and a separate Node.js API as the authorization boundary, is a defensible separation that avoids the common anti-pattern of authorization logic living only in frontend route handlers.
- Redis scoped to cache/rate-limiting/derived data only, explicitly excluded from canonical storage, is the right boundary and avoids silent business-state loss on eviction.
- Outbox pattern for coupling canonical writes to side effects (notifications, ingestion follow-up) is the standard correct approach for at-least-once delivery with transactional consistency.
- Treating the 10,000 RPS figure as an unverified target rather than a claim, and requiring workload decomposition before any benchmark, reflects correct engineering discipline and should be preserved through Stage 6.
- Provenance-first data modeling (source time vs. observation time vs. ingestion time vs. display freshness; preserving revision history rather than overwriting) is well suited to a research product whose credibility depends on reproducibility of past claims.
- Explicit prohibition of real PAN/bank data, unauthorized scraping, and real user data at Stage 0/1 is correctly treated as a hard constraint, not a style guideline.

## Critical issues and missing requirements

**BLOCKER — before Stage 1 scaffolding (S1-02):**

1. **No enforcement mechanism named for module-boundary rules.** `ARCHITECTURE.md` states modules must not reach into each other's private repositories, but no lint/dependency-boundary tool (e.g., ESLint import-boundary rules, dependency-cruiser, TS project references) is named. Without this committed at S1-02, the "modular monolith" degenerates into an unstructured monolith within a few feature PRs — this is the single most common way modular-monolith intentions fail in practice.
2. **Outbox/job-dispatch mechanism is unresolved (ARCHITECTURE.md:30, "durable job system's implementation is TBD").** This is not a detail — it determines whether S1-04's schema draft needs a `jobs`/`outbox` table with specific columns (status, attempt count, dedup key, visibility timeout) or an external queue client. Schema work in S1-04 cannot be meaningfully "minimal but correct" without this decision made first, even at a decision-only level.
3. **Identity/session strategy undecided (D07) but has schema and module-boundary consequences.** Whether sessions are managed by an external IdP (tokens validated at the edge) or application-managed (password hashes + session table in Postgres) changes what the `identity` module owns and what `packages/contracts` needs to expose. This should be decided (not implemented) before S1-01 closes, or S1-01's "foundation contracts" deliverable will need revision once D07 resolves.

**MAJOR:**

4. **Redis-outage behavior is a stated principle, not a rule.** `ARCHITECTURE.md:108` says protected routes "should" fail safely rather than silently bypass abuse controls, but gives no default. Recommend the baseline explicitly state: auth/admin/write routes fail closed (reject request) on rate-limiter unavailability; public read routes may fail open with a bounded, documented fallback. Leaving this unstated risks an implementer defaulting to fail-open everywhere, which disables abuse protection exactly when an outage makes abuse likelier.
5. **No named mechanism for centralized authorization enforcement.** "Deny by default, server-side ownership and permission checks on every route/job" (`SECURITY.md:36`) is correct intent, but per-handler ad hoc checks are the most common source of real-world authorization bugs (one handler forgets the check). A central authorization middleware/guard pattern, invoked uniformly, should be named as a requirement for the `identity`/`admin` module design, not left to implementer discretion per route.
6. **Idempotency key design is referenced three times (investor writes, ingestion, alert dispatch) but never specified.** No decision yet on whether this is a request-header convention, a dedicated idempotency-key table, or Redis-backed with TTL. This affects the S1-04 schema draft and should be folded into D06/D04 before that task starts.
7. **SSRF surface for *approved* provider adapters is not fully closed.** `SECURITY.md:40` correctly blocks arbitrary user-controlled fetch targets, but doesn't yet address redirect-following or DNS-rebinding protection for the approved adapters themselves, which matters if a provider endpoint is later compromised or begins redirecting. Should be an explicit control under D05, not assumed covered by "allowlisted adapters."

**MINOR:**

8. Pagination/query-complexity bounds are described narratively (`ARCHITECTURE.md:92`, `SECURITY.md:41`) but not yet captured as a reusable shared contract (e.g., a bounded-pagination type in `packages/contracts`). Low cost to formalize now; higher cost to retrofit across P08 screeners later.
9. Employee RBAC's three candidate roles (support reader, data operator, administrator) may be too coarse if support or data-operator access later needs per-source or per-row scoping — flagged as a design question for D07/D10, not a current defect.
10. No accessibility tooling (e.g., axe-core in E2E) is named yet, despite `PRODUCT_SPEC.md:51` requiring accessibility review evidence. Should be named as a tooling decision at S1-03, even if not installed until authorized.

## Security vulnerabilities and concerns

No implemented code exists to scan for vulnerabilities; the following are design-level concerns in the proposed controls themselves:

- **MAJOR** — Authorization-check centralization (see Critical Issues #5) is the single highest-leverage security design decision outstanding; its absence is a security risk, not just an architecture tidiness issue, because distributed per-handler checks are where authorization bypasses are most often introduced and missed in review.
- **MAJOR** — Rate-limiter fail-open ambiguity (Critical Issues #4) is a concrete abuse-control gap under Redis outage, specifically on authentication and admin routes where it matters most.
- **MINOR** — `SECURITY.md` correctly bans tokens in logs/prompts and specifies allowlisted log metadata, but there is no named mechanism (e.g., a structured logger wrapper enforcing the allowlist at the code level) to make this a property of the system rather than a convention every contributor must remember. Recommend this land as part of S1-03's tooling setup (a thin logging wrapper in `packages/config` or similar) once approved.
- **MINOR** — CSRF/CORS/session-cookie attributes (`SECURITY.md:38`) are correctly deferred to D07, but note that "same-origin web/API arrangement" (`ARCHITECTURE.md:44`) reduces but does not eliminate CSRF risk for cookie-based sessions; the specific defense (double-submit token, SameSite=Strict/Lax choice) still needs to be a named part of D07, not assumed solved by same-origin deployment.

No BLOCKER-level security issue was found in the documentation itself — the SECURITY.md threat model is comprehensive for its stage. The BLOCKER-level items live in Critical Issues above because they're prerequisites for Stage 1, not because the current documents contain an unsafe design.

## Scalability analysis

The 10,000 RPS target cannot be assessed as pass/fail at Stage 0 because, by the document's own correct admission, it isn't yet decomposed into a testable workload. What can be assessed is whether the *architecture* is structurally compatible with eventually reaching it:

- **Public cacheable reads** (IPO list/detail, landing page): a CDN-fronted, cache-eligible Next.js/edge-cache path can plausibly sustain very high RPS with this architecture; this is the least risky part of the target and likely where most of the 10,000 would concentrate in practice.
- **Authenticated/write paths**: the modular monolith + connection pooling + stateless replicas approach is standard and workable, but the document provides no placeholder figure for what share of 10,000 RPS is assumed to hit this path. Recommend drafting a provisional split now (e.g., "~95% edge/cacheable, ~5% origin API, further split by auth/write") purely as a planning artifact — this does not require any benchmark and can be revised, but gives Stage 1 something concrete to design connection-pool sizing and query budgets against.
- **Requires benchmarking later (explicitly not now):** actual p50/p95/p99 latency under load, cache hit-rate assumptions, database connection-limit behavior under concurrent write bursts, Redis failover behavior, and cold-cache stampede behavior. All five are already correctly flagged as requiring authorized load testing in `ARCHITECTURE.md:98-108` — this review concurs with that gating and adds no new benchmarking requirement beyond what's listed there.
- **Structural risk to flag**: the document does not yet state a database connection-pool sizing strategy relative to expected replica count × pool size vs. PostgreSQL's connection ceiling — a common real-world capacity ceiling before query performance itself becomes the bottleneck. Worth adding to D09's checklist explicitly (it's implied by "database connection limits" in `ARCHITECTURE.md:102` but not detailed).

## Recommended improvements

1. Resolve the three BLOCKER items (module-boundary enforcement tool, outbox/job mechanism, identity strategy shape) as decision-only additions to `DECISIONS.md` before S1-01 is considered ready to close — none of these require installing anything or writing code.
2. State an explicit Redis-outage fail-open/fail-closed policy per route class (Critical Issues #4) as a line item in `SECURITY.md`'s threat model table rather than leaving it as "should."
3. Name a centralized authorization-check pattern (middleware/guard) as a requirement in the `identity`/`admin` module description in `ARCHITECTURE.md`, so it's part of the approved baseline rather than an implementer's later choice.
4. Add a provisional RPS workload split (edge vs. origin vs. authenticated vs. write) to `ARCHITECTURE.md` or `DECISIONS.md` (D09) now, as a planning placeholder explicitly marked revisable — this turns an unfalsifiable number into a reviewable one.
5. Formalize idempotency-key and bounded-pagination conventions as named contracts in the proposed `packages/contracts` directory description, rather than leaving them as narrative requirements scattered across sections.
6. Add database connection-pool sizing to the explicit checklist under the "Performance and scaling plan" section, alongside the already-listed capacity variables.

## Stage 1 readiness assessment

**Not yet ready to assign S1-02 (scaffolding) or S1-04 (schema draft).** S1-01 (foundation contracts and tooling selection) can reasonably proceed once the three BLOCKER-level decisions above are recorded at decision-level in `DECISIONS.md` — none of them require code, packages, or services, so resolving them does not itself require crossing the Stage 1 approval gate.

Readiness by task:

| Task | Readiness | Condition |
| --- | --- | --- |
| S1-01 | Ready pending decision-only resolution of module-boundary tooling choice, outbox mechanism shape, and identity-strategy shape | No code/package action required to resolve these |
| S1-02 | Blocked on S1-01 outcome + explicit package-installation authorization (per `AGENTS.md`) | Also needs the module-boundary lint tool named so it can be wired in from the first commit |
| S1-03 | Blocked on S1-02 | Should also name an accessibility-check tool and a log-redaction enforcement approach at this stage |
| S1-04 | Blocked on S1-02 and D04/D06/idempotency-key decision | Schema cannot be "minimal but correct" without outbox/job table shape and idempotency approach settled |
| S1-05 | Not assessable yet | Depends on all prior Stage 1 tasks |

This assessment should be read alongside Codex's own independent review before the owner relies on it for a Stage 1 approval decision, consistent with `AGENTS.md`'s requirement that Claude's work not be treated as self-certified.
