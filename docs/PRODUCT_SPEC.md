# IPO STAT — proposed product specification

Project status: **STAGE 1 IN PROGRESS** (see `TASKS.md`; UI-shell-only scope approved per `DECISIONS.md` Approval A01)  
Baseline date: 2026-11-11 (Asia/Kolkata)  
All product requirements, priorities, and acceptance criteria below: **PROPOSED** (unchanged by Stage 1 UI-shell work, which implements no real P01–P11 feature)

The operating restrictions in `../AGENTS.md` apply immediately. This document grants no implementation, launch, financial-data, or regulated-activity approval.

## Vision and users

IPO STAT is a proposed Indian IPO and listed-stock analytics SaaS platform. It should help investors discover offerings, inspect source-attributed information, compare research signals, and organize their own research. Enterprise-grade security, reliability, and observability are goals requiring implementation and evidence, not present capabilities.

Proposed users are public visitors, registered investors, authorized employees, and narrowly scoped service identities. Employee access is separate from investor access. Future NBFC partners are outside the initial product boundary.

## Proposed capability map

| ID | Capability | Intended behavior | Suggested phase |
| --- | --- | --- | --- |
| P01 | Public landing page | Explain the product and data limitations, provide navigation and registration entry points | Initial prototype |
| P02 | Mainboard and SME IPO discovery | Browse, search, filter, and inspect IPOs with offering type, status, dates, and source timestamps | Initial prototype |
| P03 | IPO GMP trends and history | Show timestamped historical observations, methodology, missing data, and source limitations | Initial prototype using synthetic data; live source separately approved |
| P04 | Subscription and price bands | Show category-wise subscription observations and price-band revisions with units and as-of times | Initial prototype |
| P05 | Listed-stock research and dividend screening | Research listed securities and screen dividend history with documented calculation rules | Later phase |
| P06 | Investor registration and authentication | Register, sign in, recover access, manage sessions, and sign out securely | Subsequent identity milestone |
| P07 | Personalized dashboard | Present authorized investor preferences and saved research | Subsequent investor milestone |
| P08 | Advanced IPO and stock screeners | Filter approved datasets with documented fields, units, and bounded queries | Later phase |
| P09 | Watchlists, saved filters, notifications | Persist investor-owned selections and opt-in notifications with deduplication and preferences | Subsequent investor milestone |
| P10 | Employee administration and RBAC | Give approved employees least-privilege tools and auditable workflows | Before any employee-controlled live data workflow |
| P11 | Future regulated NBFC integration | Integrate only with authorized partners after separate product, legal, privacy, and security approval | Future, gated |

Phases are sequencing proposals, not commitments or authorization. The owner must approve the initial scope and ordering. Public data administration, employee controls, and secure ingestion must be ready before connecting any live feed even if other features are deferred.

## Proposed research behavior

- Distinguish Mainboard and SME offerings, draft/open/closed/listed states, and revised dates. Preserve revision history rather than silently replacing historical observations.
- Use clear INR units, percentages, subscription multiples, exchange/security identifiers, and display precision. Store money in exact representations and handle market dates using explicit Asia/Kolkata semantics.
- Keep source publication time, observation time, ingestion time, and display freshness distinct. Label stale, delayed, unavailable, and synthetic data visibly; never imply a missing observation is zero.
- Treat GMP as an indicative, unofficial research input, not an exchange quote, guaranteed allotment outcome, or return promise. Its availability depends on an approved source and methodology.
- Define dividend yield, price adjustments, corporate-action treatment, and historical comparison rules before implementing related calculations. Use provenance and revision identifiers so results can be reproduced.
- Show loading, empty, partial, error, and stale states. Use accessible keyboard navigation, readable labels, responsive layouts, and clear as-of timestamps.
- Personal data is private by default. Enforce ownership and employee permissions on the server for every protected operation.
- Notifications are opt-in, preference-aware, retry-safe, and deduplicated. Delivery channels and vendors require approval before integration.

## Proposed initial prototype acceptance criteria

The prototype scope, if approved, covers P01–P04 using synthetic fixtures only. It does not imply approval to implement P05–P11.

`DECISIONS.md` D20/D21 (**approved**, Approval A01, 2026-11-11) bring forward UI-shell-only prototypes for P06 (sign-in/sign-up), P07 (dashboard), P08 (screeners), P09 (watchlist/alerts), and P10 (employee/admin navigation) — presentational pages against fully mocked, non-persistent data, with no backend, no real accounts, and no live query engine — within the reordered Stage 1 in `TASKS.md`. This approval does not, by itself, expand this acceptance scope to real P05–P11 implementation (persistence, authentication, or live data); that remains separately gated exactly as the rest of this document describes.

1. Visitors can navigate a landing page, IPO list, and IPO detail view for both offering types.
2. IPO detail includes synthetic price bands, subscription observations, and historical GMP with explicit source/demo labels and timestamps.
3. Filters return consistent, bounded results; invalid filters and unavailable data have clear behavior.
4. Mobile and desktop layouts, keyboard flows, loading/error states, and accessibility checks have review evidence.
5. No account data, PAN, bank information, live market feed, application submission, payment, lending, or external notification delivery is introduced.
6. Relevant tests and independent review pass against the owner-approved criteria.

Historical note: this paragraph originally described Stage 1 as engineering-foundation planning and repository setup, not the full prototype. That sequence is superseded — Approval A01 (2026-11-11) reordered Stage 1 to be the approved frontend UI/UX implementation using synthetic data (D20/D21, above), with the former foundation work now Stage 2. The full P01–P04 prototype (with a working backend) still needs its own explicit stage gate. See `TASKS.md`'s "Proposed stage order" section for the current sequence and the "Prior stage sequence" section for the superseded one.

## Boundaries imposed by the owner

- No PAN-rental or third-party IPO application flow.
- No real lending without authorized integrations. P11 does not authorize any lending activity.
- No real PAN or bank information during prototyping; use synthetic data only.
- No unauthorized market-data scraping; external financial sources need owner approval and documented rights.
- No credentials, tokens, or financial data in AI logs.
- No deployment without explicit approval.

IPO STAT is scoped here as research and information software. Transaction execution, personalized financial recommendations, custody, payments, and financial onboarding are outside this proposal unless separately reviewed and explicitly approved; prohibited flows above remain prohibited. Required disclaimers and applicable legal obligations must be reviewed by qualified advisers before launch; no regulatory compliance claim is made here.

## Proposed quality and capacity goals

- Design toward 10,000 aggregate HTTP requests per second under a documented workload. No capacity is demonstrated at Stage 0.
- Define separate CDN, origin API, authenticated, and write traffic measurements. A cache-heavy public test cannot establish authenticated or write capacity.
- Establish owner-approved availability, freshness, latency, recovery, accessibility, and cost targets before performance sign-off. These values remain TBD.
- Require deterministic domain calculations, secure ownership controls, observable failures, and reproducible verification.

## Open product decisions

Owner approval is needed for initial scope and ordering, audience and commercialization, source licensing/budget, freshness expectations, identity strategy, notification channels, employee permissions, retention, and eventual launch criteria. Subscription billing, paid entitlements, language coverage, and recommendation features are not approved requirements. Track decisions in `DECISIONS.md`.
