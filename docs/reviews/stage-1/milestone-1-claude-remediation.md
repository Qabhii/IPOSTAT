# Stage 1 Milestone 1 — remediation record

Addresses the 8 findings returned against the original Milestone 1 handoff (project
initialization, shared layout/navigation, design system, landing page, synthetic IPO
data contracts). Scope is unchanged from what Approval A01 / `TASKS.md` authorized —
every change below fixes a defect in that approved scope; none adds or removes a
deliverable.

## Issues fixed

**Finding 1 — Next.js security.** `next@14.2.18` carried 4 critical and several
high-severity advisories (`pnpm audit`), including an authorization-bypass-in-middleware
CVE and two unauthenticated RCE advisories only patched in the 15.5.x line. Upgraded to
`next@15.5.29` (the latest patched release on the actively-patched line) and
`eslint-config-next` to match. React stayed at 18.3.1 (Next 15's peer range allows
`^18.2.0`). Also added `pnpm.overrides` for `postcss` (Next's own bundled copy was
vulnerable to 4 advisories), `micromatch`, and `minimatch` (ReDoS, pulled in
transitively by `eslint-plugin-boundaries` and `@typescript-eslint`). `pnpm audit`
result: **0 known vulnerabilities** (down from 43: 4 critical / 14 high / 21 moderate / 4 low).
No vulnerability was suppressed or ignored — every one was resolved by a version bump.
Note: adding the Finding 5 test tooling (`vitest@2.1.8`) subsequently reintroduced 15
new vulnerabilities (3 critical — a Vitest UI arbitrary file read/execute and two
Tinypool prototype-pollution-to-RCE advisories — plus 1 high and 11 moderate/low, all
in `vitest`/`vite`/`esbuild`/`tinypool`). Caught by re-running `pnpm audit` as part of
this same remediation pass; fixed by bumping to `vitest@5.1.0` with an explicit `vite`
devDependency at `^7.3.8` (vitest 5's peer range requires vite `^6.4`/`^7`/`^8`) and
`@types/node` to `^22.10.0`. Final `pnpm audit`: **0 known vulnerabilities.**

**Finding 2 — module boundary enforcement.** Two real defects, both confirmed with
reproductions before fixing:
1. `boundaries/elements` patterns (e.g. `packages/ui/*`) default to resolving against
   `process.cwd()`. Running ESLint from inside a package directory (e.g.
   `cd packages/ui && eslint src`) silently reclassified every file as unmatched, so the
   rule never fired. Fixed by pinning `boundaries/root-path` to `__dirname` in
   `.eslintrc.cjs`, resolved once at the monorepo root regardless of invocation `cwd`.
2. The plugin's dependency-node default is `["import"]` only — `export * from`,
   `export { x } from`, `require(...)`, and dynamic `import(...)` were never checked.
   Fixed by setting `boundaries/dependency-nodes` to all four forms.

Added `scripts/test-boundaries.mjs`, a permanent automated regression suite (10 cases)
covering both defects: each disallowed form (static import, `export *`, `export {}`,
dynamic import, `require`) is tested as a rejected case, each allowed dependency
(`ui -> contracts`, `app -> ui`) as an accepted case, and every case runs with `cwd` at
both the workspace root and inside the relevant package directory. Wired into
`pnpm test` as `test:boundaries`.

**Finding 3 — financial data contracts.** Replaced raw `number` INR fields with an
exact representation in `packages/contracts/src/money.ts`:
- `Paise` (branded integer minor-unit type) and `parseInrToPaise(decimalString)`, which
  parses via string splitting and `BigInt` arithmetic — never float division or
  multiplication — and rejects malformed input (wrong decimal places, negative,
  non-numeric, thousands separators, amounts exceeding `Number.MAX_SAFE_INTEGER`).
- `formatPaiseAsInr` for display, using integer `Math.trunc`/`%` only.
- `Multiple` (branded ratio type) for subscription multiples, kept structurally
  separate from `Paise` so a ratio can never be mistaken for a currency amount.
- `Observation<T>` (`{status: "available", value, observedAt} | {status: "unavailable",
  reason}`) so a missing GMP or subscription figure is representable without being
  read as zero, per `docs/PRODUCT_SPEC.md`'s "never imply a missing observation is
  zero" rule. Applied to `GmpObservation.gmp` and `SubscriptionObservation.subscription`.
- Fixtures updated to use the new types, including at least one `unavailable` GMP and
  one `unavailable` subscription observation to exercise the missing-data path.
32 unit tests cover parsing edge cases (0, sub-rupee amounts, whole rupees, both
one- and two-decimal-digit fractions, rejection of 3+ decimal digits/negative/non-numeric/
thousands-separator input, safe-integer overflow), formatting (including Indian digit
grouping, e.g. ₹1,50,000.00), and fixture-level invariants (every observation is either
valid or explicitly unavailable, never silently zero).

**Finding 4 — accessibility.** Computed WCAG contrast ratios for every color pairing in
use (see table below) and found `text-slate-400` on white (2.56:1) and `text-slate-500`
on white (4.76:1, passing but thin) failing or marginal against the 4.5:1 AA threshold
for normal text. Replaced both with `text-slate-600` (7.58:1) across `NavBar.tsx`,
`page.tsx`, and `DataStates.tsx`. Added an explicit `focus-visible` outline to the
`NavBar` logo link (previously relied on browser default only). Fixed a real mobile
overflow bug: the five "upcoming section" nav labels plus the logo were in one
unconstrained flex row, which would overflow/wrap awkwardly below ~400px; the list is
now hidden below the `sm` breakpoint and replaced with a one-line "More sections coming
soon" notice. Added `jest-axe` automated checks (14 assertions across `Button`, `Badge`,
`Card`, `DataStates`, `NavBar`) — all pass with zero violations.

Manual checks (reported separately, as requested, since they are not machine-verified):
- Contrast ratios below were computed from the actual Tailwind hex values via the WCAG
  relative-luminance formula, not visually eyeballed:

  | Pair | Ratio | AA (4.5:1 text / 3:1 UI) |
  | --- | --- | --- |
  | slate-400 on white | 2.56:1 | **fails** — replaced |
  | slate-500 on white | 4.76:1 | passes, thin — replaced with slate-600 anyway |
  | slate-600 on white | 7.58:1 | passes |
  | amber-800 on amber-50 | 6.84:1 | passes |
  | brand-800 on brand-50 | 8.01:1 | passes |
  | white on brand-700 (primary button) | 6.70:1 | passes |
  | brand-800 on white (secondary button) | 8.72:1 | passes |
  | red-800 on red-50 (error state) | 7.60:1 | passes |

- Keyboard navigation: confirmed by source inspection that every interactive element
  (`Button`, the `NavBar` link) carries a visible `focus-visible` style and no
  `tabIndex` is removed anywhere; **not verified via an actual keyboard/browser
  session** — no interactive browser-automation tool was available in this
  environment. Flagged as unexecuted per Finding 7.
- `jest-axe`'s `color-contrast` rule does not reliably evaluate Tailwind utility
  classes under jsdom (no real CSS engine/layout), so the automated a11y tests above
  catch structural issues (roles, labels, redundant alt text, ARIA misuse) but **not**
  contrast — contrast was verified by the manual calculation above instead, not by the
  automated suite.

**Finding 5 — test infrastructure.** Replaced every `echo "no tests yet" && exit 0`
placeholder with real Vitest suites:
- `packages/contracts`: 32 tests (`money.test.ts`, `fixtures.test.ts`), node environment.
- `packages/ui`: 14 tests across 4 files, jsdom + Testing Library + jest-axe.
- `apps/web`: 4 tests (`NavBar.test.tsx`), jsdom + Testing Library + jest-axe.
- `scripts/test-boundaries.mjs`: 10 ESLint-boundary regression cases (see Finding 2).

**Total: 60 tests, all passing.** Confirmed failures produce a nonzero exit code: (a)
one genuine bug was caught and fixed during this work — missing `afterEach(cleanup())`
in both `vitest.setup.ts` files caused DOM elements to leak between tests, which
`Button.test.tsx`'s second test caught immediately (`vitest run` exited 1); (b)
separately verified the boundary-test harness itself exits 1 on a failing assertion via
a deliberate inverted-expectation check. No test was adjusted to make a false result
pass; the two failures encountered were both fixed at the root cause (missing cleanup,
and the two config bugs in Finding 2).

**Finding 6 — git and review evidence.** `.gitignore` reviewed — excludes
`node_modules/`, `.next/`, `dist/`, `out/`, `*.tsbuildinfo`, `.DS_Store`, `.env*`
(with `.env.example` allowed). No `.env` file, credential, or secret exists anywhere in
the tree (confirmed via `find . -iname "*.env*"`). Git was **not initialized** during
the original Milestone 1 build. Initializing it now and reconstructing a byte-exact
"pre-fix" commit would require hand-recreating `pnpm-lock.yaml`, which pnpm generated
and which cannot be faithfully reproduced from memory — doing so would itself be a
fabrication of history. Rather than fabricate that baseline, `git init` was run and a
single commit (`03adc49`) was made representing the repository after Findings 1–7 were
already applied (those were fixed before `git init` was run, in the same working
session as this report). This limitation is stated plainly rather than hidden. A
second commit, made after this report was written, captures Finding 8's documentation
reconciliation and this report file as a genuinely separate, reviewable diff on top of
`03adc49` — see Git baseline and remediation references below for both hashes. No push,
no remote, no history rewrite.

**Finding 7 — build and browser validation.** See Checks run below for exact commands
and results. Desktop/mobile pixel-level rendering was **not** verified via real browser
automation — no such tool (Playwright, Puppeteer, etc.) was installed or available in
this environment, and installing a full browser binary was judged out of scope for a
remediation pass. What was verified instead: `curl` against both the dev server and the
production server returned HTTP 200 with the expected markup (nav, hero, synthetic-data
badge, IPO cards, the new `hidden sm:flex` / mobile-notice markup for the nav fix); the
responsive Tailwind classes are present in the rendered HTML; and the jsdom-based
component tests exercise the same components Testing-Library style. Actual visual
confirmation across device widths is an unexecuted check, reported rather than claimed.

**Finding 8 — documentation consistency.** `docs/TASKS.md`'s and `docs/DECISIONS.md`'s
top banners still read "STAGE 0 - PLANNING" / "no owner approvals recorded" despite
Approval A01 being on record and Milestone 1 having shipped code — both are now updated
to "STAGE 1 IN PROGRESS" / "PARTIALLY APPROVED", with the historical C01–C08 constraint
table, D01–D21 decision register, and the full Approval A01 log left untouched.
`docs/ARCHITECTURE.md`'s banner claimed "no application or infrastructure exists" and
"no packages or services should be initialized during Stage 0" — both now false; updated
to reflect that a frontend-only workspace exists under Stage 1, with backend/database/
cache still unauthorized. `docs/PRODUCT_SPEC.md` and `docs/SECURITY.md` banners updated
for the same stage-label consistency; their substantive content (P01–P11 phase gating,
the security threat model) was **not** changed, per the instruction not to alter
approved decisions or expand scope. Separately flagged, not silently fixed: `CLAUDE.md`
and `AGENTS.md` still read "STAGE 0 - PLANNING" / "do not build the application" — these
are the owner's own governance files setting this assistant's operating constraints, so
this remediation did not edit them; `TASKS.md` now carries an explicit note recommending
the owner update those two banners directly.

## Files changed

| File | Change |
| --- | --- |
| `apps/web/package.json` | `next` 14.2.18 → 15.5.29; `eslint-config-next` matched; added Vitest/Testing-Library/jest-axe devDependencies; `test` script now runs Vitest |
| `package.json` (root) | Added `pnpm.overrides` for `postcss`/`micromatch`/`minimatch`; added `test:boundaries` script |
| `.eslintrc.cjs` | Added `boundaries/root-path` and `boundaries/dependency-nodes` settings (Finding 2) |
| `scripts/test-boundaries.mjs` | New — automated boundary-rule regression suite |
| `packages/contracts/src/money.ts` | New — `Paise`, `Multiple`, `Observation<T>` exact-money types and validators |
| `packages/contracts/src/ipo.ts` | `PriceBandRevision`/`SubscriptionObservation`/`GmpObservation` now use the new money types |
| `packages/contracts/src/fixtures.ts` | Updated to the new types; added one unavailable GMP and one unavailable subscription fixture |
| `packages/contracts/src/money.test.ts`, `fixtures.test.ts` | New — 32 tests |
| `packages/contracts/package.json`, `vitest.config.ts` | Added Vitest; `test` script now runs it |
| `packages/contracts/tsconfig.json` | Removed `rootDir` (was blocking Vitest config inclusion) |
| `packages/ui/src/DataStates.tsx` | Contrast fix (`slate-500` → `slate-600`) |
| `packages/ui/src/*.test.tsx` (4 files) | New — 14 component + accessibility tests |
| `packages/ui/package.json`, `vitest.config.ts`, `vitest.setup.ts`, `tsconfig.json`, `src/vitest-matchers.d.ts` | Added Vitest/Testing-Library/jest-axe; test cleanup fix |
| `apps/web/src/components/NavBar.tsx` | Contrast fix, focus-visible outline, mobile-overflow fix |
| `apps/web/src/app/page.tsx` | Contrast fix (`slate-400`/`slate-500` → `slate-600`) |
| `apps/web/src/components/NavBar.test.tsx` | New — 4 tests |
| `apps/web/vitest.config.ts`, `vitest.setup.ts`, `src/vitest-matchers.d.ts` | New — Vitest + jsdom + JSX-transform fix + test cleanup |
| `docs/TASKS.md`, `docs/DECISIONS.md`, `docs/ARCHITECTURE.md`, `docs/PRODUCT_SPEC.md`, `docs/SECURITY.md` | Status-banner reconciliation (Finding 8) |
| `docs/reviews/stage-1/milestone-1-claude-remediation.md` | This file |

## Dependencies updated

- `next`: 14.2.18 → 15.5.29 (security)
- `eslint-config-next`: 14.2.18 → 15.5.29 (matched)
- `postcss` (override, including Next's internal copy): → ^8.5.32 (security)
- `micromatch` (override): → ^4.0.8 (security)
- `minimatch` (override, `@typescript-eslint` transitive): → ^11.0.1 (security)
- Added: `vitest` ^5.1.0, `vite` ^7.3.8, `@testing-library/react` ^16.1.0, `@testing-library/jest-dom` ^7.0.1, `jest-axe` ^9.0.0, `@types/jest-axe` ^3.5.9, `jsdom` ^25.0.1 (test infrastructure, Finding 5); `apps/web`'s `@types/node` bumped ^20.17.9 → ^22.10.0 to satisfy vitest 5's peer range

## Exact tests executed and results

```
pnpm audit                    → 0 known vulnerabilities (was 43: 4 critical/14 high/21 moderate/4 low)
pnpm -r typecheck              → contracts: Done, ui: Done, web: Done
pnpm -r lint                   → contracts: Done, ui: Done, web: ✔ No ESLint warnings or errors
pnpm --filter contracts test   → 2 files, 32 tests passed
pnpm --filter ui test          → 4 files, 14 tests passed
pnpm --filter web test         → 1 file, 4 tests passed
node scripts/test-boundaries.mjs → 10/10 passed
pnpm --filter web build        → next build succeeded (Next.js 15.5.29, static landing page generated)
curl against dev + prod server → HTTP 200, expected markup present
```

All of the above were re-run together immediately before this report was written, from
a clean `pnpm install`, and all passed. Nothing here is claimed without having been run
in this session.

## Git baseline and remediation references

- `03adc49` — "Initial commit: Stage 1 Milestone 1 (post-remediation)". As explained
  under Finding 6, this single commit covers Findings 1–7 together because git did not
  exist before this remediation session; it is not a true pre-fix baseline.
- A second commit (hash reported after this report is written and committed) captures
  Finding 8's documentation reconciliation and this report file — the first commit made
  under this remediation that is a genuinely separate, reviewable diff.
- No push performed; no remote configured; no history rewritten.

## Remaining known limitations

1. No real browser/device visual verification (Finding 7) — only HTTP-level and
   jsdom-level checks were possible in this environment.
2. `jest-axe` cannot verify color contrast under jsdom; contrast was instead verified by
   manual WCAG-formula calculation (Finding 4), not by an automated tool run.
3. Git history before commit `03adc49` cannot be reconstructed; Findings 1–7 are bundled
   into that single commit rather than individually reviewable commits (Finding 6).
4. `next lint` (used by `apps/web`'s `lint` script) is itself deprecated by Next.js and
   scheduled for removal in Next 16; migrating to a standalone ESLint CLI invocation for
   `apps/web` was judged out of scope for this remediation and is left as a follow-up.
5. `CLAUDE.md`/`AGENTS.md` still state "STAGE 0 - PLANNING" / "documentation only" —
   flagged to the owner rather than self-edited (Finding 8).
6. D01 and D05–D11 remain unapproved; nothing in this remediation changes that.
