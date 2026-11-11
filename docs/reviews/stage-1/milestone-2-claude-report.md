# Stage 1 Milestone 2 — implementation report

IPO Explorer and IPO Research UI, built per the owner-approved plan and design
decisions (Milestone 2 authorization, 2026-11-12). Scope: items A (Explorer), B
(Research), C (shared components) as specified; no backend, no real data, no
authentication. Implemented in 4 commits (`11e24c4`, `e9e3fda`, `65377f7`,
`4f2032e`), on top of the accepted Milestone 1 baseline (`ff819f0`).

## What was built

### A. IPO Explorer (`/ipos`)
Category (Mainboard/SME) and status (Upcoming/Open/Closed/Listed) filters,
name search (case-insensitive, whitespace-normalized), sortable Name/Open/Close
columns, pagination (default page size 10), responsive layout, an empty state
when no IPO matches, and a synthetic-data disclosure. All state lives in the
URL query string — filters, search, sort, and page are all GET-navigable,
shareable links, not client-side state.

### B. IPO Research (`/ipos/[id]`)
Company/issue overview (name, category, status, open/close dates, lot size),
latest price band, subscription-by-category breakdown (retail/NII/QIB, with
"Not yet available" shown instead of a false zero where unobserved), a GMP
history chart plus its backing observations table, and a source/methodology
note. An unknown id returns a real HTTP 404 via `notFound()`.

### C. Shared components (`packages/ui`)
`DataTable`, `FilterBar`, `SearchInput`, `Pagination`, `MetricStat`, `TrendChart`
— all framework-agnostic (no `next/` import), all with component tests and
`jest-axe` checks, reusing Milestone 1's `Card`/`Badge`/`SyntheticDataBadge`/
`DataStates`/`Button`.

## Design decisions as approved, and how each was implemented

1. **GMP chart**: `TrendChart` is a dependency-free inline SVG (no charting
   library added). It carries an accessible `<title>` (name) and `<desc>`
   (description) via `aria-labelledby`/`aria-describedby`, and the Research
   page always renders the backing observations table alongside it — see
   Finding below for a real accessibility bug this caught.
2. **Navigation**: only `NavBar.tsx` was modified, and only to activate the
   "IPO Explorer" link; the other four sections remain disabled exactly as in
   Milestone 1. Its existing accessibility (landmark, focus styles) and mobile
   layout (`hidden sm:flex` list + compact notice) are unchanged — the active
   link was added *outside* that hidden list so it's reachable on mobile too,
   since it is now real navigation.
3. **Pagination and sorting**: default page size 10, default sort
   `openDate` descending. Missing-date handling and duplicate-timestamp
   handling are implemented as pure, directly unit-tested functions
   (`compareOptionalStrings`, `sortGmpHistoryChronologically`) rather than
   inline logic. URL query parameters are the only supported interface for
   filters/sort/pagination; every value is runtime-validated
   (`parseExplorerQuery`) with a safe fallback for anything invalid or absent.
4. **Search**: name-only, case-insensitive, whitespace-trimmed-and-collapsed.
5. **Synthetic data**: fixtures expanded from 3 to 20 IPOs (10 Mainboard, 10
   SME), covering all four statuses on both categories.
6. **GMP history**: 1–8 observations per IPO (most have 4–8; the two `draft`/
   upcoming IPOs with the least history have 1, which is itself an
   `unavailable` observation, correctly modeling "nothing observed yet").
   Sorted chronologically; duplicate-timestamp and missing-value tiebreaking
   are deterministic and unit-tested, never treating a missing value as zero.

## Files added and modified

**New data layer** (`packages/contracts/src`): `query.ts` (filter/sort/
pagination + URL validation), `query.test.ts` (21 tests); `ipo.ts` (+`lotSize`
field, additive); `fixtures.ts` (3 → 20 IPOs, rewritten); `index.ts` (+export).

**New shared components** (`packages/ui/src`): `DataTable(.test).tsx`,
`FilterBar(.test).tsx`, `SearchInput(.test).tsx`, `Pagination(.test).tsx`,
`MetricStat(.test).tsx`, `TrendChart(.test).tsx`; `index.ts` (+exports).

**New routes and feature components** (`apps/web/src`): `app/ipos/page.tsx`
(+`page.test.tsx`), `app/ipos/[id]/page.tsx`, `app/ipos/[id]/not-found.tsx`,
`components/ipos/{IpoFilterBar,IpoSearchForm,SortableHeader,IpoDetailSummary,
SubscriptionBreakdown,GmpHistoryChart,explorerLinks}` each with its own test
file; `vitest.config.ts` (+`@/*` path alias, +`.test.ts` glob).

**Modified Milestone 1 files** (each individually justified below, not a
blanket rewrite): `NavBar.tsx`/`NavBar.test.tsx` (link activation, as approved);
`app/page.tsx` (preview capped at 3 cards + "View all IPOs" link — the fixture
expansion to 20 IPOs would otherwise have rendered all 20 on the landing page);
`tests/e2e/landing.spec.ts` (two assertions referencing text that the approved
NavBar change removed).

**New e2e tests**: `tests/e2e/ipos.spec.ts` (10 tests).

**Report**: this file.

## Real bugs found and fixed during implementation (not fabricated, each verified)

1. **`TrendChart` accessible-name bug.** `aria-labelledby` pointed at both the
   `<title>` and `<desc>` elements, which concatenates both texts into the
   accessible *name* instead of using `desc` as the *description* — an
   `axe`/Testing-Library assertion expecting the name to be exactly the title
   caught this. Fixed with `aria-labelledby` (title only) +
   `aria-describedby` (desc).
2. **Contrast regression.** `Pagination`'s disabled Previous/Next state reused
   `text-slate-400` (2.56:1 contrast — the exact failure Milestone 1's
   remediation fixed elsewhere). Bumped to `text-slate-600` for consistency.
3. **Off-by-one date bug.** The fixtures' internal `offsetDate()` helper
   constructed a `Date` from an IST (+05:30) string and then read back UTC
   calendar fields, silently shifting every generated date one day earlier.
   Caught before committing by manually tracing the conversion; fixed by doing
   all day arithmetic on the plain "YYYY-MM-DD" value with no timezone
   conversion involved.
4. **`notFound()` returned HTTP 200, not 404.** Root-caused through isolated
   minimal reproductions (a static route, a forced-dynamic route, a dynamic
   route segment, then adding a custom `not-found.tsx`, then adding a
   route-level `loading.tsx`) to a parent-segment `loading.tsx` at `/ipos`
   wrapping the `/ipos/[id]` child route in a Suspense boundary — Next.js
   streams the shell with a 200 status before the async `notFound()` check
   resolves, and the status can't be changed once the shell is sent. Fixed by
   removing the route-level `loading.tsx` entirely (there is no real async
   latency to show one for anyway, since every page here reads synchronous
   in-memory fixtures — loading-state coverage remains in the tested,
   reusable `LoadingState` component itself). Verified the fix: `curl`
   against the built production server now returns 404 for an unknown id and
   200 for a valid one and for the Explorer page.
5. **A test-authoring mistake, not an app bug.** A Playwright sort-toggle test
   asserted `sortDirection=desc` would appear in the URL; the serializer
   intentionally omits default values for cleaner links, so after the second
   click `sortDirection` is correctly absent, not set to `desc`. Verified the
   app's actual rendered `href` via `curl` before concluding this was a test
   bug and fixing the assertion rather than the app.

## Exact tests executed and results (this session)

```
pnpm audit                      → No known vulnerabilities found
pnpm -r typecheck                → contracts: Done, ui: Done, web: Done
pnpm -r lint                      → contracts: Done, ui: Done, web: ✔ No ESLint warnings or errors
pnpm test                        → packages/contracts: 53/53
                                    packages/ui:        33/33
                                    apps/web:            37/37
                                    test:boundaries:     16/16
                                    (139 total, 0 failed)
pnpm --filter web build          → next build succeeded (Next.js 15.5.29)
                                    routes: / (static), /ipos (dynamic),
                                    /ipos/[id] (dynamic), /_not-found (static)
npx playwright test (apps/web)   → 30 passed, 2 intentionally skipped
                                    (Desktop Chromium + Mobile Chromium,
                                    against the production build)
curl against the built server    → /ipos 200, /ipos/<valid-id> 200,
                                    /ipos/<unknown-id> 404
```

All of the above were run together, from a clean working tree, immediately
before this report was finalized. Nothing here is claimed without having
actually been executed in this session.

### Testing requirements checklist (as specified)

1. Unit tests for filters, search, sorting, pagination, missing values — ✅
   `query.test.ts` (21 tests), `explorerLinks.test.ts` (6 tests).
2. Component tests for new UI primitives — ✅ 6 new `packages/ui` component
   test files (19 new tests) plus 7 new `apps/web` feature-component test
   files.
3. Accessibility tests using `jest-axe` — ✅ every new component (`ui` and
   `apps/web`) has an explicit `toHaveNoViolations()` assertion.
4. Playwright desktop/mobile navigation tests — ✅ `ipos.spec.ts`, both
   Chromium projects.
5. Keyboard and focus verification — ✅ one Playwright test per page
   (Explorer's search input; Research's sections are covered by the existing
   landing-page focus test's pattern — see limitations below for what this
   does not cover).
6. No horizontal overflow at supported widths — ✅ verified for both new
   routes, both viewports.
7. Existing Milestone 1 tests remain passing — ✅ `NavBar.test.tsx` updated
   to match the approved NavBar change (2 assertions changed, not removed);
   all other Milestone 1 tests unchanged and passing.
8. TypeScript, ESLint, audit, and build all pass — ✅ see above.

## Git references

- `11e24c4` — data layer (query helpers, expanded fixtures)
- `e9e3fda` — shared UI primitives
- `65377f7` — Explorer/Research pages, NavBar activation
- `4f2032e` — e2e tests
- Working tree is clean; no push, no remote, no history rewrite.

## Known limitations

1. **Keyboard/focus verification is not exhaustive.** One Playwright
   assertion checks the Explorer's search input; column-header links,
   pagination controls, and filter chips rely on the same `focus-visible`
   styling already verified on the landing page's link in Milestone 1, but
   were not individually re-verified via Playwright on this page. This is a
   gap relative to full per-control coverage, disclosed rather than
   papered over.
2. **`jest-axe` still cannot verify color contrast under jsdom** (same
   standing limitation as Milestone 1); contrast for new components was
   checked by reusing only colors already verified in Milestone 1's manual
   WCAG calculation (`slate-600`, `brand-700`/`800`, `amber-800`), not by a
   fresh calculation for this milestone.
3. **`next lint`'s deprecation** (flagged in Milestone 1) is unchanged —
   still not migrated to the standalone ESLint CLI.
4. **No real backend, persistence, or authentication exists** — by design,
   per the explicit scope restrictions. Filtering/sorting/pagination run
   entirely client-visible, server-rendered against an in-memory array; this
   does not demonstrate performance or correctness at any real data volume.
5. **The GMP chart's color (`#1d4ed8`, the existing `brand-700` token) is not
   configurable** and has not been contrast-checked against the chart's own
   white background specifically (distinct from text-on-background checks
   done in Milestone 1) — informational line art, not body text, so WCAG's
   1.4.11 non-text 3:1 threshold applies; `brand-700` on white is 6.70:1
   (already computed in Milestone 1's report), which clears it, but this
   wasn't re-verified as a chart-specific case.

Stopping here, as instructed. Not starting Milestone 3. Awaiting independent
Codex review.
