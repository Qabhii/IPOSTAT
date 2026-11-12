# Premium fintech UI redesign — Codex review remediation

**Status:** remediation implemented and tested by Claude. **Awaiting independent Codex re-review. Not owner-accepted.**

| | |
| --- | --- |
| Reviewed commit | `2ca4fc6` (Codex: 1 MAJOR, 3 MINOR, no BLOCKER) |
| Authorization | A05, premium fintech UI redesign. No new approval was used or recorded. |
| Remediation commits | `a182e96` (finding 1), `4bf3729` (finding 3), `766a9b2` (finding 2), plus the documentation and evidence commit that adds this report |
| Scope kept | Frontend only. No changes to `packages/contracts`, backend, data, authentication or deployment, and no new dependencies. |

## 1. Findings and fixes

### Finding 1 (MAJOR): dark chart accessibility

**Problem.** In the dark tone, `TrendChart` drew the missing-observation marker in `ink-500`, which is 2.55:1 on `ink-900` (WCAG 1.4.11 requires 3:1). An empty or all-unavailable dark chart fell back to `EmptyState`, which always used `ink-600` (1.79:1; 1.4.3 requires 4.5:1).

**Root cause.** The dark palette was tuned by eye for a subtle marker, and the original contrast table only covered text, not this graphic. `EmptyState` had no tone, so the dark chart could not pass its tone through to it. The preview always has data, so the empty path was never rendered on a dark surface during review.

**Fix:**
- **Gap marker.** The dark gap marker is now `ink-400`: 4.19:1 on `ink-900` and 4.52:1 on `ink-950`. It stays lighter than the data line, so the chart still looks the same.
- **Empty state.** `EmptyState` takes a `tone` prop (`dark` = `ink-300`, 7.27:1), and `TrendChart` passes its own tone through.
- **Unchanged:** light tone, plotted values, gap positions, and the `role="img"`, title, description and per-point `<title>`.

The tone classes are exported as `TREND_CHART_TONES` and `EMPTY_STATE_TONES`, so tests measure the real classes rather than copies of them.

### Finding 2 (MINOR): preview spacing at 320px

**Problem.** At 320px, the closing date "13 Nov 2026" ran 16.4px past the content edge of the preview's issue-facts card, into its padding, and sat 7.6px from the neighbouring fact. Measured in Chromium before the fix.

**Root cause.** Below `sm`, the facts used a fixed `grid-cols-2`. At 320px that gives 220px of content width, so each column is 98px. The value is 114px wide and `whitespace-nowrap`, so it spilled out of its column.

**Fix.** Below `sm`, the grid now uses columns with a minimum width of 7.5rem (`repeat(auto-fit, minmax(min(100%, 7.5rem), 1fr))`):
- 320px: one stacked column;
- 375px and 393px: two columns;
- `sm` and wider: the original flex layout, unchanged.

Text clearance to the content edge, measured from the glyph boxes, is in addition to the card's 16px padding:

| Width | Layout | Rows | Clearance to content edge | Document overflow |
| --- | --- | --- | --- | --- |
| 320 | grid, 1 column | 4 | 105.6px | 0 |
| 375 | grid, 2 columns | 2 | 11.1px | 0 |
| 393 | grid, 2 columns | 2 | 20.1px | 0 |
| 768 | flex (unchanged) | 1 | 0px; last item is flush by design, so 16px from the border | 0 |
| 1024 | flex (unchanged) | 2 | 0px (same) | 0 |
| 1440 | flex (unchanged) | 1 | 0px (same) | 0 |

### Finding 3 (MINOR): invalid date formatting

**Problem.** `formatCalendarDate("2026-02-30")` returned "30 Feb 2026", and `formatTimestamp("2026-11-05T99:99:00Z")` returned "5 Nov 2026, 99:99 UTC".

**Root cause.** The formatters checked the digit pattern but never range-checked the day against the month, or the hour, minute, second or offset.

**Fix.** A new `apps/web/src/lib/isoDate.ts` (`parseCalendarDate`, `parseTimestamp`) checks every field against the real calendar and clock without normalizing anything:
- **Date.** Month 1–12; day within the month, using leap-year rules (÷4, except ÷100 unless ÷400).
- **Time.** Hour 0–23, minute 0–59, second 0–59. Hour 24 and leap second 60 are rejected, because accepting them would mean rolling over into the next minute or day.
- **Offset.** From −12:00 to +14:00, minutes 0–59.

**Fallback.** Invalid input now shows the explicit label **"Invalid date"** (`INVALID_DATE_LABEL`). Previously the raw string was echoed, and "2026-02-30" shown verbatim still reads like a real date. The three existing tests that asserted the raw-string echo were updated for this deliberate change.

Valid output is unchanged:
- the written date and time, with no timezone conversion;
- "IST" for +05:30, "UTC" for Z, "UTC±HH:MM" otherwise.

A test asserts that all 40 fixture dates and all 140 fixture timestamps pass the strict rules, so no page shows the fallback. The dates are each IPO's open and close date. The timestamps are 81 GMP observations, 39 available subscription observations and 20 price-band revisions.

**MT-01 coordination; owner authorization needed.** `parseInstant` in `packages/contracts/src/query.ts` (used for ordering and for choosing the latest price band) still uses `Date.parse`, which rolls "2026-02-30" over to 1 March. Fixing it is a shared-contract change, so I did not make it.
- **Proposed scope:** replace `parseInstant`'s validity check with the same rules (move `isoDate.ts` into contracts and export it). An invalid timestamp would then become `undefined` and follow the existing "invalid sorts last / excluded from latest" policy.
- **Effect:** no fixture changes, since all fixtures are valid.
- **Tests:** add contract tests for 30 February and out-of-range times.
- **Status:** stopped here pending your authorization. MT-01 stays open in `TASKS.md`.

### Finding 4 (MINOR): governance consistency

Stale "not started" / "not yet implemented" statements were corrected:

| File | Change |
| --- | --- |
| `docs/DECISIONS.md` | Status banner only. No approval record (A01–A05) or decision text changed. |
| `docs/TASKS.md` | Project status line, redesign status paragraph, and an MT-01 coordination note. |
| `AGENTS.md` | "Current next action". |
| `docs/SESSION_HANDOFF.md` | The "superseded in part" note now says the redesign was implemented, reviewed and remediated, and marks later "planned only" text as historical. |
| `premium-fintech-ui-claude-report.md` | A dated update note pointing here; the rest is kept as the original record. |

Every status now reads: implemented, independently reviewed, remediated, awaiting re-review, **not owner-accepted**.

## 2. Exact files changed

| File | Commit | Purpose |
| --- | --- | --- |
| `packages/ui/src/TrendChart.tsx` | `a182e96` | Dark gap token `ink-500` → `ink-400`; exported `TREND_CHART_TONES`; tone passed to `EmptyState` |
| `packages/ui/src/DataStates.tsx` | `a182e96` | `EmptyState` `tone` prop; exported `EMPTY_STATE_TONES` |
| `packages/ui/src/TrendChart.test.tsx` | `a182e96` | Dark-tone tests: gap marker, empty and all-unavailable, light default |
| `packages/ui/src/DataStates.test.tsx` | `a182e96` | `EmptyState` tone test |
| `apps/web/src/design/chartContrast.test.ts` | `a182e96` | Contrast ratios computed from `tailwind.config.ts` tokens for both tones |
| `apps/web/src/lib/isoDate.ts` | `4bf3729` | New strict date/time/offset parser |
| `apps/web/src/lib/format.ts` | `4bf3729` | Formatters use the strict parser; `INVALID_DATE_LABEL` |
| `apps/web/src/lib/format.test.ts` | `4bf3729` | New date tests (see section 3) |
| `apps/web/src/components/home/snapshotData.test.ts` | `4bf3729` | Fallback assertions updated to the new label |
| `apps/web/src/components/home/ResearchPreview.tsx` | `766a9b2` | Auto-fit facts grid; `data-testid` for measurement |
| `apps/web/tests/e2e/codex-redesign-findings.spec.ts` | `766a9b2` | Chromium checks for findings 1 and 2 |
| `AGENTS.md`, `docs/{DECISIONS,TASKS,SESSION_HANDOFF}.md`, `docs/reviews/stage-1/premium-fintech-ui-claude-report.md` | docs commit | Finding 4 |
| `docs/reviews/stage-1/premium-fintech-ui-codex-remediation.md`, `docs/reviews/stage-1/screenshots/*` | docs commit | This report and the evidence |

## 3. New regression tests

**Contrast (`chartContrast.test.ts`, 17 tests).** Each pairing is computed from the token hex values with the WCAG formula, for both tones and their surfaces:
- light tone on white and `paper-50`; dark tone on `ink-900` and `ink-950`;
- gap marker at least 3:1, data line at least 3:1, axis labels at least 4.5:1, empty/all-unavailable text at least 4.5:1;
- a calibration test that reproduces Codex's 2.55 and 1.79 measurements for the old classes.

**Components (`TrendChart.test.tsx` +5, `DataStates.test.tsx` +1):**
- the dark missing-observation marker uses the dark gap token and not `ink-500`, with two points and one gap still rendered;
- empty and all-unavailable dark charts render dark empty text;
- light remains the default.

**Dates (`format.test.ts`, 34 tests):**
- leap years (2024, 2026, 2028, 1900, 2000, 2100);
- 29 February valid only in leap years; 30 February rejected (Codex's reproduction);
- 31st of 30-day months, day 0 or 32, month 0 or 13;
- hours, minutes and seconds out of range, including `99:99`, `24:00`, `:60`;
- boundaries `00:00:00` and `23:59:59`; omitted and fractional seconds;
- valid UTC, +05:30, +05:45, −04:00, +14:00 and −12:00;
- out-of-range offsets;
- 12 malformed timestamp strings and 6 malformed date strings;
- all fixtures valid.

**Chromium (`codex-redesign-findings.spec.ts`, 7 tests):**
- the gap marker's computed `stroke` contrast against its composited background, which resolves translucent ancestors;
- at 320, 375, 393, 768, 1024 and 1440px: document overflow, glyph-box containment inside the card's content box, at least 8px between facts that share a row, and at least 12px padding.

Both browser checks were confirmed to **fail on the pre-fix code**:
- the gap marker measured 2.554:1;
- at 320px, "13 Nov 2026" was outside the content box and facts 2 and 3 were 7.6px apart. Reproduced by temporarily restoring `grid-cols-2` and rebuilding.

## 4. Test results (final code, this session)

```
pnpm audit                    → No known vulnerabilities found
pnpm -r typecheck             → contracts, ui, web: Done
pnpm -r lint                  → ✔ No ESLint warnings or errors
pnpm test                     → contracts 66/66, ui 50/50 (was 44), web 128/128 (was 77), boundary 16/16
pnpm --filter web test:e2e    → production build into .next-e2e succeeded (/ static; /ipos, /ipos/[id] dynamic),
                                then Playwright desktop + mobile: 76 passed, 42 skipped, 0 failed
                                (was 69/35: +7 new checks, which skip on the mobile project because they set viewports explicitly)
screenshot capture            → 6 passed
```

**Accessibility coverage:**
- `jest-axe` runs in the component and page suites, including `TrendChart` and `DataStates`.
- Contrast is covered by the token-resolved tests and the Chromium computed-colour check, because `jest-axe` cannot evaluate contrast under jsdom.
- The existing WCAG 2.5.8 touch-target, overflow, keyboard-order and reduced-motion browser suites all still pass.

## 5. Browser evidence

Real Chromium against the isolated `.next-e2e` production build:

- **Computed dark gap stroke:** `rgb(107, 127, 153)`, which is `ink-400`.
- **Before/after:** gap marker 2.554:1 before (test failure output); the after value is asserted at ≥ 3 in the test and computes to 4.19:1 against the `ink-900` card surface.
- **Layout measurements:** the table in finding 2.
- **Screenshots** in `docs/reviews/stage-1/screenshots/`:
  - `remediation-preview-facts-320-after.png`: the stacked issue facts at 320px.
  - `remediation-dark-chart-gap-after.png`: the dark chart with the visible dashed missing-observation marker at 11 Nov.
  - The six page screenshots (home, explorer and research at 1440 and 393), regenerated on the final code.

## 6. Known remaining issues

- **MT-01:** contract-level `parseInstant` still accepts impossible dates. A fix is proposed above and needs owner authorization.
- **MT-02:** the `next lint` deprecation is still open.
- **Dark-tone empty state:** not shown on any live route, because the preview's demo IPO has data. It is verified by component and token-contrast tests, not in a browser.
- **`next-env.d.ts`:** still rewritten by e2e builds; it was restored before every commit.
- **Earlier limitations unchanged:** phone tables scroll horizontally inside their regions; no route-level `loading.tsx`.
- **Stray servers on this machine.** Ten `next-server` processes are listening on ports 3301–3309 and 3400. They were started on 12 Nov between 00:46 and 01:31 under the old `test:e2e` script, so they very likely came from Claude's earlier diagnostic runs. They were not stopped, because Claude only stops processes it can confirm it started. The process on port 3100 is presumably the owner's dev server and was not touched. These do not affect the isolated `.next-e2e` tests on port 3200.

## 7. Review handoff

**For Codex to re-verify:**
- The four findings against commits `a182e96`, `4bf3729` and `766a9b2`, plus the docs commit.
- That light-tone appearance and chart semantics are unchanged.
- The "Invalid date" fallback choice.
- The proposed MT-01 contract scope.

**Owner decisions required:**
- authorization, or not, of the MT-01 contract change;
- acceptance of the redesign after Codex re-review.

Nothing here is self-approved or marked accepted.
