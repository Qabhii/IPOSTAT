# IPO STAT — Session handoff

> **Superseded in part (2026-11-12, after commit `26a368a`).** Codex's re-review approved `b60b5e6`; the owner accepted Milestone 2 (Approval A04) and authorized the premium UI redesign (Approval A05). The reference image is now in the project at `docs/design/ipo_stat_india_s_ipo_research_platform.png`. Sections 3, 4, 7, 8 and 11 below describe the state *before* those events; `docs/DECISIONS.md` and `docs/TASKS.md` are current. The redesign has since been implemented (commits `1ad1ef1`–`2ca4fc6`), reviewed by Codex (1 MAJOR, 3 MINOR), and remediated; it awaits Codex re-review and is not owner-accepted. Statements below that it is "planned only" or "not started" are historical.
>
> **Further update (2026-11-13).** Codex's re-review approved the redesign remediation at `83c66d1` (as reported by the owner; the report is not stored here); owner visual acceptance is still pending. The Stage 2 planning proposal (`b2d1777`, then `6a272cc`; `docs/stage-2/`) was reviewed by Codex twice with the verdict REQUEST CHANGES; a third, documentation-only revision is recorded in `docs/stage-2/CODEX_REMEDIATION_REPORT.md` (Part B) and awaits Codex re-review. Stage 2 implementation is not authorized, and nothing in `docs/stage-2/` is an approval.

Prepared 2026-11-12 (Asia/Kolkata) at the end of a Claude Code session. This file
summarizes state; it does not record or grant any approval. The authoritative
records are `docs/DECISIONS.md` (approvals) and `docs/TASKS.md` (task status).
If anything here conflicts with those files, they win.

**Status terms used below:**

| Term | Meaning |
| --- | --- |
| Implemented | Code exists and is committed |
| Tested | Checks were actually run against it, with recorded results |
| Independently approved | Codex reviewed and approved it |
| Accepted | The owner accepted it, as recorded in `DECISIONS.md` |
| Pending approval | Awaiting Codex or the owner |
| Planned only | Not started |

## 1. Git HEAD and project state

- **Code HEAD:** `b60b5e620ea5a8fb38cc8e344fc25dd290325146` (`b60b5e6`, "Milestone 2 targeted remediation: 5 MAJOR findings + 8 additional corrections"). The commit that adds this handoff sits directly on top of it and changes nothing else.
- **Branch:** `main`, local only — no remote, nothing pushed, nothing deployed.
- **Project status:** Stage 1 (frontend UI on synthetic data) in progress. Milestone 1 is accepted. Milestone 2 is built and remediated but awaits re-review.

| Commit | Content | Status |
| --- | --- | --- |
| `b60b5e6` | Milestone 2 remediation | Implemented, tested, pending approval |
| `63c6c30` | Milestone 2 implementation report | Docs |
| `4f2032e` … `11e24c4` | Milestone 2 build, steps 1–4 | Implemented, tested; Codex returned REQUEST CHANGES |
| `ff819f0` | Milestone 1 acceptance recorded (A02) | Docs |
| `0f83eb2` | Milestone 1 final state | Independently approved and accepted |

## 2. Completed and accepted milestones

| Item | Status | Record |
| --- | --- | --- |
| Stage 0 planning | Closed | Approval A01, 2026-11-11 |
| Stage 1 Milestone 1: project setup, design system, landing page, money contracts, test infrastructure | Independently approved (Codex, at `0f83eb2`) and accepted | Approval A02, 2026-11-12 |

A02 was planning-only. It explicitly did not authorize Milestone 2 implementation.

## 3. Milestone 2 status

| Aspect | Status |
| --- | --- |
| Authorization | Approval A03, 2026-11-12: IPO Explorer and IPO Research |
| Build (`11e24c4`–`63c6c30`) | Implemented and tested. Codex returned **REQUEST CHANGES** (5 major findings, 8 additional corrections). |
| Remediation (`b60b5e6`) | Implemented and tested. **Pending independent approval.** |
| Owner acceptance | **Pending** |

Test results at `b60b5e6`, all actually run in-session:
- 163 unit, component and module-boundary tests passed (contracts 66, ui 37, web 44, boundary suite 16).
- 36 Playwright tests passed in real Chromium, desktop and mobile; 2 are skipped by design.
- Typecheck, lint, production build and `pnpm audit` (0 vulnerabilities) all clean.
- Against the built server: `/ipos` returns 200, `/ipos/<valid-id>` 200, `/ipos/<unknown-id>` 404.

Reports:
- Build: `docs/reviews/stage-1/milestone-2-claude-report.md`
- Remediation: `docs/reviews/stage-1/milestone-2-claude-remediation.md`

**Milestone 2 is not complete or approved.**

## 4. Pending Codex verification

Codex must re-review `b60b5e6` against findings M2-01 to M2-05 and the 8 additional corrections. It will either approve or return new findings. The owner then decides whether to accept Milestone 2, and that is recorded in `DECISIONS.md` (it would be A04). No new work should start before both have happened.

## 5. Current technical architecture

*Implemented. D12–D19 are approved under A01.*

- **Monorepo:** pnpm 9.15.9 workspaces, TypeScript throughout, Node `^22.12.0 || ^24.0.0 || >=26.0.0` (enforced by `.npmrc` `engine-strict=true`).
- **`apps/web`:** Next.js 15.5.29 (App Router), React 18.3.1, Tailwind CSS 3. Pages are Server Components; all URL query state is validated on the server.
- **`packages/contracts`:**
  - Synthetic data types and fixtures: 20 fictional IPOs, Mainboard and SME, covering all four statuses.
  - Exact money handling: INR stored as integer paise and parsed with bigint, never floats.
  - `Observation<T>` and `ValueOutcome<T>` types, so missing data is never read as zero.
  - Pure functions for filtering, sorting, pagination and URL validation.
  - Comparison by actual UTC instant, and selection of the latest price band by timestamp.
- **`packages/ui`:** shared components that don't depend on Next.js — Button, Badge, Card, the loading/empty/error/stale states, DataTable, FilterBar, SearchInput, Pagination, MetricStat, TrendChart (plain SVG, no chart library).
- **Module boundaries:** enforced by ESLint (`eslint-plugin-boundaries`): `app → ui, contracts`; `ui → contracts`; `contracts → nothing`. `scripts/test-boundaries.mjs` runs the real ESLint CLI from the repo root and from each package, and proves that removing either key setting would let a violation through.
- **Testing:** Vitest, Testing Library and jest-axe for unit and component tests; Playwright with Chromium for real-browser tests.
- **Approved but not built:** PostgreSQL as the database, Redis for cache, server-side sessions, central authorization, a transactional outbox (D14–D18). None of this exists yet.

## 6. Existing routes and features

*Implemented and tested.*

| Route | Features |
| --- | --- |
| `/` | Landing page: synthetic-data notice, a 3-IPO preview, "View all IPOs" link |
| `/ipos` | Category and status filters, case-insensitive name search (max 100 characters), sortable Name/Open/Close columns, pagination (default 10 per page, default sort by open date, newest first). All state lives in the URL, is validated on the server, and invalid values are rejected rather than silently truncated. Shows an empty state when nothing matches. |
| `/ipos/[id]` | Issue overview and lot size; latest price band chosen by timestamp; subscription by category (unavailable shown as "Not yet available", never 0); GMP history chart with real gaps for missing points, plus an observations table; methodology note. Unknown IDs return a real 404. |
| `/ipos` error boundary | `error.tsx` for unexpected runtime errors |
| NavBar | Home and IPO Explorer are real links. Dashboard, Screeners, Watchlist and Sign In are shown as disabled "coming soon". |

## 7. Premium fintech design direction

**Planned only — not implemented, not started.**

The owner selected this visual direction for a future redesign of `/`, `/ipos` and `/ipos/[id]`. A redesign request was given this session, but it said to stop unless Milestone 2 had been independently approved. It had not been, so no redesign work was done. There is also no redesign implementation approval in `DECISIONS.md`.

Owner-stated design decisions:

| Decision | Note |
| --- | --- |
| Deep navy / ink-blue primary, warm off-white surfaces, controlled emerald accent, restrained slate and status colors | Define all of these as reusable design tokens |
| Editorial serif display type for headlines; legible sans-serif for navigation, tables and metrics | Must meet WCAG AA contrast |
| An original architectural illustration in the hero | Not a third-party photo of a real building |
| An integrated IPO research preview in the hero, built from real React components | Not a screenshot or a full-page image |
| Self-hosted fonts where the font licenses allow it | Avoids fetching fonts from Google at build time |
| All figures from the existing synthetic fixtures | Do not reuse the reference image's sample names or numbers (e.g. "Arvind Renewables", ₹410–₹432) |

Constraints for when the redesign happens:

- **Navigation:** unbuilt sections (Research, Screeners, Watchlist, Dashboard, Sign In) must not appear to work. Show them as clearly marked "coming soon". "Pricing", which appears in the reference, was not in the owner's list.
- **Buttons:** "Explore IPOs" links to `/ipos`. "View Research Demo" links to an existing synthetic research page (e.g. `/ipos/demo-mb-01`).
- **Claims:** no invented regulatory or legal claims, user statistics, investment recommendations or return claims.
- **Testing:** check widths of 320 / 375 / 393 / 768 / 1024 / 1280 / 1440 px; respect reduced-motion preferences; capture real-browser desktop and mobile screenshots compared against the reference.
- **Report:** `docs/reviews/stage-1/premium-fintech-ui-claude-report.md`.

## 8. Reference image

- **Filename:** `ipo_stat_india_s_ipo_research_platform.png`
- **In the project:** **No.** A search of the project (excluding `node_modules` and `.git`) found no file by this name. The image was attached to the chat this session and was never saved into the repository.
- **The owner must attach this image again in the next session.** It is best committed into the repo at that point so it is versioned alongside the code.

## 9. Pending work and known limitations

**Pending approval:**
- Codex re-approval of `b60b5e6`.
- Owner acceptance of Milestone 2 (would be A04).
- A separate, recorded owner authorization for the redesign.
- Decisions D01 and D05–D11 remain unapproved.

**Planned only:** the premium redesign; Stage 1's remaining UI shells (investor dashboard, screeners, watchlist/alerts, sign-in/sign-up, employee/admin navigation — S1-UI-04/05/07/08/09); the cross-page accessibility evidence pass (S1-UI-06); all of Stage 2 (backend).

**Known limitations:**
- No route-level `loading.tsx` on `/ipos` or `/ipos/[id]`. A parent-segment one made `notFound()` return HTTP 200 instead of 404. All data reads are synchronous fixtures, so a loading screen has nothing to cover yet.
- `jest-axe` cannot check color contrast under jsdom. Contrast is checked by hand calculation and by Playwright computed-style tests instead.
- Playwright keyboard and focus checks do not cover every control.
- The `next lint` command is deprecated and will be removed in Next.js 16; it has not been migrated to the ESLint CLI.
- Git history before `03adc49` can't be reconstructed, because git was initialized after Milestone 1 was first built.
- There is no backend, persistence or authentication, by design. Nothing here demonstrates performance at real data volumes, and the 10,000 RPS figure is a target only.

## 10. Local development and testing

```sh
cd /Users/abhishek/Desktop/IPO
corepack enable                  # provides pnpm 9.15.9
pnpm install

pnpm dev                         # dev server (apps/web) at http://localhost:3000
pnpm --filter web build          # production build
pnpm --filter web start          # serve the production build

pnpm -r typecheck                # TypeScript, all packages
pnpm -r lint                     # ESLint, all packages
pnpm test                        # Vitest (all packages) + module-boundary suite
pnpm test:boundaries             # boundary suite only
pnpm audit                       # dependency vulnerability audit

# Real-browser tests. First time only: npx playwright install chromium
pnpm --filter web build          # Playwright serves the existing build; build first
pnpm --filter web test:e2e
```

## 11. Next development steps

Follow these in order. Do not skip a gate.

1. **Wait for Codex's re-review of `b60b5e6`.** If it returns findings, fix only those, add regression tests, report, and stop again.
2. **If Codex approves,** the owner decides whether to accept Milestone 2. Record that as A04 in `DECISIONS.md` and update `TASKS.md`. Do not record it before the owner says so.
3. **The owner attaches the reference image** and commits it to the repo.
4. **The owner explicitly authorizes the redesign.** Record it as its own approval, with the font, illustration and navigation decisions in section 7 as its scope.
5. **Only then** start the redesign, from whatever HEAD exists then. Re-read `AGENTS.md`, `CLAUDE.md` and all `docs/` files first. Work in small steps, run all checks, write the report, and stop for Codex review.

## 12. Security and scope restrictions

These apply at all times; see `AGENTS.md` and `docs/SECURITY.md`.

- Synthetic data only. No real PAN, bank, personal or financial data.
- No real authentication, backend, database or cache, external market-data APIs, or scraping.
- No PAN rental, third-party IPO applications, lending, brokerage or transactions.
- No secrets, API keys or `.env` contents in code, logs, tests or AI prompts.
- No deployment, no pushing to a remote, and no new external services without a specific owner approval.
- No new dependencies without a documented technical justification.
- Never claim 10,000 RPS capacity without benchmark evidence.
- Claude implements, Codex independently reviews, and the owner approves. No agent marks its own work as independently reviewed, and approvals are never inferred or backdated.
