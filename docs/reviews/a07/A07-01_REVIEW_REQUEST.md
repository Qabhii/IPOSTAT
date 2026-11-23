# A07-01 — independent review request: IPO Guru GMP widget

Requested reviewer: OpenAI Codex. Author: Claude. Status: **awaiting independent review** (nothing here is a review verdict).

## What to review

| Commit | Content |
| --- | --- |
| `7b41207` | Widget, Explorer integration, release gate, copy changes, unit/component and E2E tests |
| `976863f` | Fix found by the author before review: the frame is created only after hydration (a server-rendered frame could load before `onLoad` and the message listener were attached) |

Files: `apps/web/src/components/ipos/{ipoGuruWidget.ts,IPOGuruGMPWidget.tsx,IPOGuruGMPWidget.test.tsx}`, `apps/web/src/app/ipos/page.tsx`, `apps/web/tests/e2e/ipoguru-widget.spec.ts`, `apps/web/playwright.config.ts`, and the copy edits in `SiteFooter.tsx`, `Hero.tsx` and `ValueStrip.tsx`.

Provider sources for every embed parameter, all read 2026-11-23:

- the builder script at `https://www.ipoguru.in/ipo-widgets`;
- the loader at `https://www.ipoguru.in/widget.js`;
- the response headers of `https://www.ipoguru.in/widget/gmp`, which include `Content-Security-Policy: frame-ancestors *`.

## Review checklist

1. **Sandbox and source.**
   - `sandbox="allow-scripts allow-popups allow-popups-to-escape-sandbox"`, with no `allow-same-origin`, so the frame has an opaque origin.
   - The host is a constant. `type`, `rows` and `theme` are allowlisted at runtime, and the frame id must match `[a-z0-9]{1,32}`.
   - Is `allow-popups-to-escape-sandbox` acceptable? It is needed so that the provider's links, including its credit, open normally.
2. **postMessage.**
   - A message is accepted only if `event.source === frame.contentWindow`, and `ipoguru === "resize"`, and `id` matches, and the height is a number with 0 < height < 5000.
   - `event.origin` is deliberately **not** checked: a sandboxed frame without `allow-same-origin` posts with origin `"null"`. Confirm that the source-identity check is sufficient.
   - A resize message can only change the frame's height.
3. **CSP and isolation.**
   - IPO STAT currently sends **no CSP** (pre-existing; Stage 1 never added one).
   - The widget adds no script to IPO STAT's origin; the provider's `widget.js` is not loaded.
   - Referrer: `strict-origin-when-cross-origin`, so the provider sees the IPO STAT origin.
   - Before any release, IPO STAT should send at least `frame-src https://www.ipoguru.in`. This is recorded as release work, not done here.
4. **Attribution.**
   - The provider's own "Data by IPO Guru" footer renders inside the frame.
   - The frame is resized from the provider's height messages so that the footer is never cropped. The live E2E asserts that the footer's box lies inside the frame's box.
   - IPO STAT adds its own visible credit, a link to the provider's disclaimer, and "unofficial / not investment advice / does not predict listing price".
5. **States.**
   - Server render: loading placeholder only.
   - `loading` → `ready` on frame `load`.
   - `unavailable` when there is no load within 15 s of the frame entering the viewport, or when the browser is offline.
   - Retry remounts the frame. A late load clears the alert.
   - Gate off: a notice is shown and no frame is created.
   - Limitation: a cross-origin frame cannot report HTTP errors. If the provider returns an error page that does load, it is shown as the provider rendered it.
6. **Responsive behaviour.** `width:100%; max-width:480px`. The existing overflow and WCAG 2.5.8 touch-target E2E checks pass with the widget enabled at 320, 375 and 393 px.
7. **Release gate.**
   - On by default only when `NODE_ENV=development`; otherwise on only with `IPOSTAT_IPOGURU_WIDGET=enabled`, and `disabled` always wins.
   - The gate is read at request time; the Explorer page is dynamic because it uses `searchParams`.
8. **Accessibility.**
   - The frame has a `title`.
   - Status and alert roles are used for the states.
   - Links that open a new tab are announced.
   - axe runs on IPO STAT's markup (`iframes:false`, because jsdom cannot host the provider document).
   - Known minor issue: while the frame is in `loading` it is transparent (`opacity-0`) but still focusable.

## Evidence (author-run, 2026-11-23, after `976863f`)

| Command | Result |
| --- | --- |
| `pnpm typecheck`, `pnpm lint` | pass |
| `pnpm --filter @ipo-stat/web test` | 146 passed |
| `pnpm --filter @ipo-stat/web test:e2e` (gate off) | 78 passed, 44 skipped by the existing per-device rules. Asserts zero requests to `ipoguru.in` |
| `IPOSTAT_E2E_LIVE_WIDGET=1 npx playwright test` (gate on, live provider) | 78 passed, including the live frame, provider credit, no cropping, overflow and touch targets |
| `pnpm audit` | no known vulnerabilities |

Live screenshots are written to `apps/web/test-results/` (gitignored). They contain IPO Guru's figures, and its terms forbid copying them, so they are not committed.

## Explicitly not claimed

- **No commercial-release permission.** The widgets page says the widgets are free on any site. The site-wide Terms license material "for your own personal use" and forbid republishing or redistribution, with no widget exception. Release needs owner approval and written confirmation from IPO Guru.
- **No deployment approval.** A passing local browser test is evidence of rendering only.
