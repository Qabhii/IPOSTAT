# Stage 1 Milestone 2 — targeted remediation

Addresses Codex's REQUEST CHANGES on Milestone 2 (baseline `ff819f0`, reviewed head
`63c6c30`): 5 MAJOR findings and 8 additional corrections. No application rebuild;
only the verified defects and their directly related regression coverage were
touched. Milestone 3 was not started.

Every finding below was independently reproduced against the actual code before
being fixed — none were taken on faith.

## MAJOR M2-01 — URL state preservation

**Root cause:** `IpoSearchForm.tsx` preserved `offeringType`/`status`/`sortBy`/
`sortDirection` as hidden fields but not `pageSize`. Confirmed by reading the file:
submitting a search while `pageSize=50` was active silently reset it to the default
(10).

**Fix:** Added a `pageSize` hidden field, included only when non-default (consistent
with the existing pattern for the other fields). `page` remains intentionally
excluded — a new search should start at page 1. Query parameter validation/
normalization was already in place via `parseExplorerQuery` and is unchanged.

**Regression tests:** `IpoSearchForm.test.tsx` — two new tests (preserves non-default
`pageSize`; omits it when already default). `ipos.spec.ts` — one new Playwright test
submitting a search with `pageSize=50&offeringType=sme&sortBy=name&sortDirection=asc`
active and asserting all four plus the new search term survive in the resulting URL,
while `page` does not appear.

## MAJOR M2-02 — GMP chronological order

**Root cause:** `compareOptionalStrings` compared ISO timestamp strings
lexicographically. Confirmed the defect concretely: `"2026-01-01T04:00:00+05:30"`
(22:30 UTC the previous day) is lexicographically *greater* than
`"2026-01-01T03:30:00+00:00"` (03:30 UTC) even though it is chronologically
*earlier* — string order and instant order disagree whenever timestamps use
different UTC offsets.

**Fix:** Added `compareInstants(a, b, direction)` in `query.ts`, which parses both
values with `Date.parse` and compares actual epoch milliseconds, not strings. A
timestamp that fails to parse is treated as invalid and always sorts after every
valid one, regardless of direction — an explicit, documented, deterministic policy
rather than letting `NaN` propagate. `sortGmpHistoryChronologically` now uses
`compareInstants` on each observation's `observedAt` (see M2-03 for why that field
is now always present). `compareOptionalStrings` (used for the Explorer's
plain-date `openDate`/`closeDate` sort, where lexicographic order is correct since
those are offset-free `YYYY-MM-DD` values) was left unchanged — this is a targeted
fix of the specific defect, not a blanket rewrite.

**Regression tests:** `query.test.ts`, new `describe("compareInstants (M2-02)")`
block — includes the exact 03:30-UTC-vs-04:00-in-+05:30 case named in the finding,
an equal-instant-different-offset case, and the invalid-timestamp policy. A further
`sortGmpHistoryChronologically` test sorts two observations whose instants disagree
with their string order and asserts the chronologically-correct (not
lexicographically-correct) result.

## MAJOR M2-03 — missing GMP observations

**Root cause (deeper than just the sort function):** the data model itself had no
way to represent this correctly. `GmpObservation.gmp` was an `Observation<Paise>`,
and that type's `unavailable` branch has no timestamp at all — by design, for a
single-snapshot field like a subscription multiple, where "observed" implies "a
time exists." For a *time series* like GMP history, this meant an unavailable point
had no temporal position to sort by, so `sortGmpHistoryChronologically` could only
push every unavailable point to one end — destroying a genuine mid-sequence gap.

**Fix:** Restructured `GmpObservation` (`ipo.ts`) to carry `observedAt` as its own
top-level, always-present field — the observation attempt's real time, independent
of whether a value resulted — with `gmp` now a new `ValueOutcome<Paise>` type
(`money.ts`) that holds only the value-or-reason, no nested timestamp.
`sortGmpHistoryChronologically` now sorts by that top-level `observedAt` via
`compareInstants`, so an available → unavailable → available sequence sorts to
exactly that order, never relocating the unavailable entry. `GmpHistoryChart.tsx`
was updated to read the chart point's label from the observation's own
`observedAt`. The existing segment-break logic in `TrendChart` (a gap wherever a
point's value is unavailable) already produced a real gap once given points in the
correct order — confirmed this, not just asserted it (see regression tests below).

**Fixture:** `demo-mb-03`'s GMP seed was changed to an explicit
available → unavailable → available sequence (day -3, -2 unavailable, -1, 0), so
this scenario exists in real, reviewable fixture data, not only in synthetic test
constructions.

**Regression tests:** `query.test.ts` — a dedicated test asserting status order
`["available", "unavailable", "available"]` with temporal positions unchanged.
`GmpHistoryChart.test.tsx` — a test against the `demo-mb-03` fixture asserting at
least 2 separate `<polyline>` elements render (a real gap, not one continuous line)
and that the table's unavailable row appears in position 2 of 4, not last.
`app/ipos/[id]/page.test.tsx` (new) — a full research-page test rendering the real
`IpoDetailPage` Server Component for `demo-mb-03` end to end, checking the same
polyline-count and row-order properties through the actual page, not just the
component in isolation.

## MAJOR M2-04 — latest price band

**Root cause:** `IpoDetailSummary.tsx` selected `priceBands[priceBands.length - 1]`
— purely array-position-dependent, with no validation of `revisedAt` and no
defined tie policy.

**Fix:** Added `selectLatestPriceBand(bands)` in `query.ts`: selects by validated
`revisedAt` instant (via `compareInstants`), independent of array order. A revision
whose `revisedAt` fails to parse is excluded from candidacy entirely — it can never
silently "win" by falling through a broken comparison — and if every revision is
invalid or the array is empty, the function returns `undefined` so the caller shows
its existing "Not yet announced" fallback rather than an unvalidated guess. Ties
(identical valid timestamps) break deterministically by `revisionId` descending —
an explicit, documented, array-position-independent second key.
`IpoDetailSummary.tsx` now calls this function instead of indexing the array.

**Regression tests:** `query.test.ts`, new `describe("selectLatestPriceBand (M2-04)")`
— latest-by-timestamp-regardless-of-array-order (and its reverse), latest-is-first-
in-array (the case that specifically defeats "just use the last element"), an
exact-timestamp tie broken by `revisionId` (and its reverse, confirming the tie
answer doesn't depend on which side of the comparison it's on), a corrupt/invalid
`revisedAt` excluded from candidacy, and all-invalid/empty returning `undefined`.
`IpoDetailSummary.test.tsx` — one new test with deliberately shuffled revisions
(the actually-latest one placed first in the array) asserting the correct one is
still selected.

## MAJOR M2-05 — accessibility contrast

**Root cause:** `SearchInput.tsx`'s `<input>` had no explicit placeholder color, so
it rendered with the Tailwind preflight/browser default — not verified against
WCAG AA.

**Fix:** Added `placeholder:text-slate-600` — the same color already verified
elsewhere in the design system (7.58:1 against white, well past the 4.5:1 AA
threshold for normal text). Keyboard behavior (tab order, `focus-visible` outline)
was not touched.

**Verification:** `SearchInput.test.tsx` — a unit test confirming the class is
applied (jsdom cannot compute real `::placeholder` styles from Tailwind classes,
so this is a proxy check, not the real verification). The real verification is a
new Playwright test (`ipos.spec.ts`) that calls
`window.getComputedStyle(el, "::placeholder").color` in an actual Chromium
instance and asserts it equals `rgb(71, 85, 105)` (slate-600) — this is the
"automated browser regression check" the finding asked for, and it passed on the
real rendered page, not a mock.

## Additional corrections

1. **Malformed pagination integers.** `parsePositiveInt` used `Number.parseInt`,
   which silently truncates `"2junk"` to `2` and `"5e1"` to `5` instead of
   rejecting them. Replaced with `parseStrictInt`, gated by a strict
   `/^\d{1,15}$/` regex — anything that isn't a plain, complete integer literal
   (including `"2junk"`, `"5e1"`, `"3.5"`, `"0x10"`) falls back to the default
   instead of being partially accepted. Reproduced both named cases
   (`page=2junk`, `pageSize=5e1`) in a new `query.test.ts` case before fixing, and
   confirmed the fix against them afterward.
2. **Maximum search length.** Added `MAX_SEARCH_LENGTH = 100` and a
   `normalizeSearch` helper that trims, collapses whitespace, and truncates (not
   rejects — a slightly-too-long but otherwise reasonable term stays usable) to
   that length. Tested with a 10,000-character direct value to confirm the cap
   applies regardless of how the value arrives, not just through well-behaved UI
   input.
3. **Non-finite chart values.** `TrendChart.tsx`'s "available point" check was
   `point.value !== null`, which let `NaN`/`Infinity` through as plottable,
   corrupting the min/max scale. Added an `isPlottable` predicate requiring
   `Number.isFinite`, applied consistently to the scale calculation, the segment
   -break logic, and the circle rendering. Tested with a `NaN` and an `Infinity`
   point mixed into an otherwise-valid series (renders only the finite points,
   with valid numeric SVG coordinates) and an all-non-finite series (falls back to
   the same empty-state text as an all-null series).
4. **Route loading/error states, preserving 404.** Added `apps/web/src/app/ipos/
   error.tsx` for unexpected runtime-error recovery; verified against the built
   production server that `/ipos/nonexistent` still returns 404 after adding it. A
   route-level `loading.tsx` was deliberately *not* re-added: Milestone 2's
   original build had one, and it was removed after discovering (via isolated
   minimal reproductions) that a `loading.tsx` at the parent `/ipos` segment
   necessarily wraps the `[id]` child segment in a Suspense boundary, which
   streams a premature 200 status before `notFound()` can set 404 — a Next.js
   App Router behavior, not something fixable by restructuring the loading UI
   itself. Since every data read on both routes is a synchronous in-memory
   fixture lookup, there is no real latency for a loading state to cover; the
   tested, reusable `LoadingState` component remains available for when real
   async data fetching is introduced.
5. **Duplicate GMP timestamp policy.** Already implemented (ties break by
   original array position) but restated explicitly in `sortGmpHistoryChronologically`'s
   doc comment and covered by its own dedicated test, so the policy is
   documented, not merely incidental.
6. **Mobile scroll-region accessibility.** `DataTable.tsx`'s horizontally-scrolling
   wrapper `<div>` had no way for a keyboard-only user to reach content past the
   visible edge. Added `tabIndex={0}`, `role="region"`, `aria-label={caption}`,
   and a `focus-visible` outline matching the rest of the design system.
   Table-cell/row keyboard behavior is unchanged. Verified both via a unit test
   and a new Playwright test that focuses the region and confirms it's reachable.
7. **Authorization records reconciled.** Added **Approval A03** to
   `docs/DECISIONS.md`, recording the actual "IPO STAT — STAGE 1 MILESTONE 2
   AUTHORIZATION" owner instruction (2026-11-12) that authorized Milestone 2
   implementation — distinct from A02, which is preserved exactly as it was
   (planning-only, explicitly stating it "does not authorize Milestone 2
   implementation"). No approval date was invented; A03 uses the same
   2026-11-12 date already on record for that chat session. A03 does not alter,
   supersede, or backdate A02.
8. **Stale TASKS.md descriptions corrected.** The Milestone 2 status note
   previously said "`NavBar.tsx` was the only Milestone 1 file modified" — this
   was inaccurate; `app/page.tsx` (landing page preview cap + link) and
   `tests/e2e/landing.spec.ts` (two updated assertions) were also Milestone 1
   files touched during Milestone 2, as the original Milestone 2 report itself
   already documented in its own files-changed table. Rewrote the status note to
   list all three accurately, and to reference Approval A03 by name instead of
   the vague "owner-approved plan and design decisions."

## Files changed

| File | Change |
| --- | --- |
| `packages/contracts/src/money.ts` | Added `ValueOutcome<T>`, `available`, `unavailableValue` |
| `packages/contracts/src/ipo.ts` | `GmpObservation`: `observedAt` now top-level and always present; `gmp` is now `ValueOutcome<Paise>` (M2-03) |
| `packages/contracts/src/query.ts` | `parseStrictInt` (replaces `parsePositiveInt`), `MAX_SEARCH_LENGTH`/`normalizeSearch`, `compareInstants` (M2-02), `selectLatestPriceBand` (M2-04), `sortGmpHistoryChronologically` rewritten to use top-level `observedAt` (M2-03) |
| `packages/contracts/src/fixtures.ts` | GMP fixture construction updated to the new shape; `demo-mb-03` given a deliberate mid-sequence gap |
| `packages/contracts/src/query.test.ts` | New/rewritten tests for all of the above |
| `packages/ui/src/SearchInput.tsx` (+test) | Placeholder contrast fix (M2-05) |
| `packages/ui/src/TrendChart.tsx` (+test) | Non-finite value guard (correction 3) |
| `packages/ui/src/DataTable.tsx` (+test) | Keyboard-accessible scroll region (correction 6) |
| `apps/web/src/components/ipos/IpoSearchForm.tsx` (+test) | Preserve `pageSize` (M2-01) |
| `apps/web/src/components/ipos/IpoDetailSummary.tsx` (+test) | Use `selectLatestPriceBand` (M2-04) |
| `apps/web/src/components/ipos/GmpHistoryChart.tsx` (+test) | Updated to the new `GmpObservation` shape; gap regression test |
| `apps/web/src/app/ipos/[id]/page.test.tsx` | New — full research-page test for the M2-03 scenario |
| `apps/web/src/app/ipos/error.tsx` | New — error boundary (correction 4) |
| `apps/web/tests/e2e/ipos.spec.ts` | 4 new Playwright tests: M2-01, M2-05, correction 6, plus re-verification of all existing tests |
| `docs/DECISIONS.md` | Added Approval A03 (correction 7) |
| `docs/TASKS.md` | Corrected the Milestone 2 status note (correction 8) |

## Exact commands and results (this session)

```
pnpm audit                      → No known vulnerabilities found
pnpm -r typecheck                 → contracts: Done, ui: Done, web: Done
pnpm -r lint                       → contracts: Done, ui: Done, web: ✔ No ESLint warnings or errors
pnpm test                         → packages/contracts: 66/66 (was 53)
                                     packages/ui:        37/37 (was 33)
                                     apps/web:            44/44 (was 37)
                                     test:boundaries:     16/16
                                     (163 total, 0 failed)
pnpm --filter web build           → next build succeeded (Next.js 15.5.29)
curl against the built server     → /ipos 200, /ipos/<valid-id> 200,
                                     /ipos/<unknown-id> 404 (preserved after
                                     adding error.tsx)
npx playwright test (apps/web)    → 36 passed, 2 intentionally skipped
                                     (was 30 passed; +6 net: 4 new tests,
                                     2 pre-existing landing tests unaffected)
git status                        → clean except the files listed above;
                                     no untracked artifacts, no secrets
```

All of the above were run together, from the actual built artifacts, immediately
before this report was finalized.

## Remaining known limitations

1. **No route-level `loading.tsx` for `/ipos` or `/ipos/[id]`** — a deliberate,
   explained trade-off (see correction 4), not an oversight. If real async data
   fetching is introduced in a later stage, this should be revisited alongside
   whatever replaces the current synchronous fixture reads.
2. **`jest-axe` still cannot verify color contrast under jsdom** (standing
   limitation from Milestone 1); the M2-05 fix's real verification is the new
   Playwright computed-style test, not an automated accessibility-tool run.
3. **`next lint`'s deprecation** is unchanged, as before.
4. **No real backend, persistence, or authentication** — unchanged, by design.
5. Keyboard/focus verification remains non-exhaustive (standing limitation from
   the original Milestone 2 report) — this remediation added focus checks for the
   search input (already existed) and the new scroll-region, but not every
   individual control.

## Git

Not committed as part of writing this report — see the commit immediately
following it for the exact hash, which will cover all files listed above plus this
report together as one reviewable diff.

Stopping here, as instructed. Not starting Milestone 3. Awaiting independent Codex
re-review.
