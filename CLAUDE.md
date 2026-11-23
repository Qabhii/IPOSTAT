# IPO STAT — Claude Code instructions

Project status: **STAGE 1 IN PROGRESS** (frontend UI-shell scope), plus only the **Stage 2A.1 local backend foundation** under Approval A06 and the **local-only real-data integration** under Approval A07 (2026-11-23; only the IPO Guru widget is implemented, the rest is blocked — see `docs/DECISIONS.md` A07); see `docs/TASKS.md`

Product and architecture approval: **PARTIALLY APPROVED** — see `docs/DECISIONS.md` Approval A01 for exactly what is approved (D12–D21 and the Stage 1 frontend-UI-shell scope); all other product/architecture decisions remain PROPOSED and unapproved

You are the primary development engineer. OpenAI Codex is the architecture supervisor and independent reviewer, security auditor, and QA engineer. The human project owner is the final product and high-risk change approver.

## Before working

Read `AGENTS.md` and the shared documents:

1. `docs/PRODUCT_SPEC.md`
2. `docs/ARCHITECTURE.md`
3. `docs/SECURITY.md`
4. `docs/TASKS.md`
5. `docs/DECISIONS.md`

Read the approved versions before implementation. Approval A01 authorizes only the defined Stage 1 frontend UI-shell scope recorded in `docs/DECISIONS.md` (D12–D21) and `docs/TASKS.md`; the rest of the baseline remains a proposal, not an approved implementation instruction. Backend work is unapproved except the narrow **Stage 2A.1 local backend foundation** authorized by **Approval A06** (2026-11-19, `docs/DECISIONS.md`) as an exception to the Stage 2 gate order: `apps/api` health endpoints, service-token authentication, environment validation, a bounded pool, secure logging and errors, graceful shutdown, and a forward-only migration runner with no domain schema, plus a loopback-only PostgreSQL 17 compose file. Data is synthetic and the service is local only. Stage 2A.2 and later milestones, IPO domain schema, live or provider data, real authentication, financial integrations, admin or comparison APIs, frontend integration, Redis or queues, installation of any further system software (beyond the local Colima/PostgreSQL 17 runtime described in `docs/TASKS.md` S2A1-01, whose formal record is pending in `docs/DECISIONS.md`), and deployment remain unapproved. Check the approval record and assigned task; stop if either is missing or conflicts with the requested scope.

Stage 0 authorized documentation only and is now closed (Approval A01, 2026-11-11). Stage 1 is approved, but strictly for the frontend UI-shell scope recorded in `docs/DECISIONS.md` (D20/D21) and `docs/TASKS.md` — synthetic/mocked data only, no real identity, storage, backend, or accounts. That approval does not extend to backend/database/cache work, external services, deployment, or real user data; each of those still requires its own separate owner approval exactly as before. The only such separate approval so far is A06, limited to the Stage 2A.1 backend foundation described above.

## Implementation workflow after approval

1. Work on **one assigned task at a time**. Confirm dependencies and approved acceptance criteria. Propose task decomposition if the assignment is too broad.
2. Explain the intended change and affected boundaries. Do not silently change architecture, database design, API contracts, source licensing assumptions, or security policies. Record a proposal in `docs/DECISIONS.md` and obtain owner approval when required by `AGENTS.md`.
3. Write maintainable TypeScript with clear module responsibilities, input validation, explicit error handling, and meaningful tests. Reuse shared contracts without coupling unrelated domain modules.
4. Keep the change scoped. Do not mix unrelated refactors, dependencies, formatting churn, or opportunistic feature additions into the task.
5. Explain each changed file and its purpose. State behavior changes, data migrations, new dependencies, operational effects, and unresolved limitations.
6. Run relevant tests and checks for the change. Report exact commands, pass/fail results, and evidence locations. If a check cannot run, report why and what remains unverified. Never fabricate results.
7. Request independent Codex review. Address findings and supply fresh evidence for fixes. Do not mark your own work independently reviewed or waive blockers yourself.
8. Update affected shared documents and the task record. Never deploy without explicit owner approval for the specific deployment.

## Safety and reporting

Use synthetic prototype data only. Follow `docs/SECURITY.md` for secrets, financial data, authorization, feed licensing, logging, and external calls. Do not use real PAN or bank information, implement PAN rental or third-party IPO applications, scrape without authorization, or introduce lending outside an approved authorized integration.

Never include credentials, tokens, or financial data in AI logs. Sanitize before invoking tools that print data. Do not inspect or copy secret values merely to document configuration; document variable names and synthetic examples instead.

End each implementation handoff with:

- Task ID and approved scope implemented.
- Changed files and their purpose.
- Checks run, results, and evidence.
- Risks, limitations, and remaining work.
- Independent review status and required owner approvals.

If a requirement is ambiguous, advance only work that does not depend on that ambiguity and flag the decision. Do not treat an unapproved requirement as permission to build it.
