# Stage 2 Revision 3 — independent Codex re-review

**Final verdict: REQUEST CHANGES**

| Review fact | Evidence |
| --- | --- |
| Reviewer | OpenAI Codex, independent of Claude's remediation |
| Review date | 2026-11-17, Asia/Kolkata |
| Reviewed HEAD | `43489db788c031c0afa3282398682ae80cfb88d2` (`43489db`), branch `main` |
| Previous baseline | `6a272ccd5957f2fabcdf9beb9b3358fefd0a5e82` (`6a272cc`) |
| Comparison | `git diff 6a272cc..43489db`: 31 files, 4,166 insertions, 394 deletions; documentation, governance and documentation evidence only |
| Starting worktree | Clean |
| Authorized output | This review file only; no existing file edits or commit |
| Review level | Architecture, contracts, documentation and abstract evidence; not an implementation acceptance or PostgreSQL integration pass |

Revision 3 fixes several concrete design problems. Fixed ordering modes eliminate the pairwise comparator cycle; atomic fields and sparse-response handling preserve partial disclosures; group locks address the demonstrated low/high race; exact rationals address double rounding; pinned manifests prevent source substitution in principle. Nevertheless, important correctness and security mechanisms remain incomplete or contradictory. The architecture is **not ready for a Phase 2A design pass** at this commit.

Missing commercial licences are a **real-data-only blocker**, not the reason to reject synthetic engineering. The engineering reasons for REQUEST CHANGES are F03, F05, F06, F07, F10, F11, F12 and F13 below.

## 1. Scope, references and evidence limits

Read the eight Stage 2 planning documents, `CODEX_REMEDIATION_REPORT.md`, both evidence scripts and the committed example objects; read the governance and shared root documents, task register, decision register and session handoff. Compared the revisions, including added evidence and governance changes. Stage 1 application code was not re-reviewed.

The preceding Codex review of `6a272cc` is available in this conversation and is the reference for F01–F13 and N01–N02. Its verbatim text is not saved in the repository. The original review of `b2d1777` is also absent from the repository. Claude's report at `docs/stage-2/CODEX_REMEDIATION_REPORT.md:19` says its remediation prompt did not contain the full Revision 2 report; that describes Claude's input, not the evidence available to this reviewer in this conversation. No unavailable first-review detail has been reconstructed.

Classification is of the **proposed design**. FIXED does not mean implemented, independently integration-tested or owner-approved. Actual SQL, role enforcement, failover, cache propagation and provider coverage remain **NOT VERIFIABLE from implementation evidence**, because no Stage 2 implementation or authorized database runtime exists. No such evidence is invented here.

## 2. Findings table

| ID | Classification | Residual severity | First affected gate | Evidence and result |
| --- | --- | --- | --- | --- |
| F01 | PARTIALLY FIXED | BLOCKER for real data only | 2C/G3; 2D/G4; launch | `DATA_SOURCE_EVALUATION.md:353,384`; `IMPLEMENTATION_PLAN.md:49`: clear gates and default-deny; no executed source rights exist |
| F02 | FIXED | None for the reviewed design issue | Verify in 2B | `API_CONTRACTS.md:24,32,380`: authenticated internal boundary preserved; public extraction limits are now qualified |
| F03 | PARTIALLY FIXED | MAJOR | 2A; 2B; 2C | `DATA_MODEL.md:415,433,474,496`: restore durability gap, incomplete representation enforcement and contradictory re-grant behavior |
| F04 | FIXED | None for the reviewed design issue | Verify in 2A/2B | `DATA_MODEL.md:131,151`; `API_CONTRACTS.md:163`: independent field states, values and provenance preserved |
| F05 | PARTIALLY FIXED | MAJOR | 2A | `DATA_MODEL.md:184,216,226,247`: temporal no-op loses assertions; generation identity and recorded-time visibility remain incomplete |
| F06 | PARTIALLY FIXED | MAJOR | 2A | `DATA_MODEL.md:291,306,351`; `ARCHITECTURE.md:176`: function/transaction boundary and lease-to-commit guarantee need a realizable protocol |
| F07 | PARTIALLY FIXED | MAJOR | 2A | `DATA_MODEL.md:576,580`; `ACCEPTANCE_CRITERIA.md:171`: open-to-withdrawn transition remains missing |
| F08 | FIXED | None for scheme-model correction; real schemes unverified | Verify synthetic model in 2A; load approved schemes before real use | `DATA_MODEL.md:618,626,642`: exchange/date/notice assignment and disjoint partitions address the previous model defects |
| F09 | FIXED | None for arithmetic/rounding design correction | Verify implementation in 2A | `DATA_MODEL.md:663,710,826`: exact inputs/rationals and single rounding; independent arithmetic agrees |
| F10 | PARTIALLY FIXED | MAJOR | 2B; related model decisions in 2A | `DATA_MODEL.md:793,802`; `API_CONTRACTS.md:223,356,366`; `evidence/api_examples.py:217,439`: hash invariant fails and pin identity/protocol needs completion |
| F11 | PARTIALLY FIXED | MAJOR | 2A; 2D | `DATA_MODEL.md:97,848,881,886,895`: verification is not scoped to the selected segment; mutable enumeration cannot prove the claimed completeness |
| F12 | PARTIALLY FIXED | MAJOR | 2A for privileged functions; 2B for API | `DATA_MODEL.md:505`; `API_CONTRACTS.md:144,200,304`; `evidence/api_examples.py:279`: authorization/audit protocol and contracts/evidence are incomplete |
| F13 | PARTIALLY FIXED | MAJOR | Before G0/GA-entry; 2B authorization | `IMPLEMENTATION_PLAN.md:42,103,109,201`; `ACCEPTANCE_CRITERIA.md:18`: explicit GB-entry and map added, but old exit/baseline instructions still contradict them |
| N01 | FIXED | None for persisted-metadata design correction | Verify in 2A/2B | `DATA_MODEL.md:156,173`; `API_CONTRACTS.md:78`: authority, assertion class, certainty, finality and correction metadata restored |
| N02 | PARTIALLY FIXED | MINOR | Governance correction before next handoff | `AGENTS.md:6,63`; `DECISIONS.md:6`: new status notes are accurate, but the current-next-action paragraph remains stale |

**Totals:** five FIXED and ten PARTIALLY FIXED. The latter comprise one external real-data BLOCKER, eight MAJOR engineering/process findings and one MINOR governance finding. This counts finding IDs, not every individual counterexample below.

## 3. Detailed verification and required corrections

### F01 — source rights and redistribution

**What is fixed:** The proposal explicitly distinguishes published material, confirmed rights and runtime coverage. G3 has a bounded staging scope and requires a completed rights matrix, upstream authority, environment/spend approval and owner-provisioned credentials. G4 adds historical rights, methodology, retention, coverage and budget. `IMPLEMENTATION_PLAN.md:66` and `:75` no longer allow an unapproved staging import to precede its gate.

**What remains:** `DATA_SOURCE_EVALUATION.md:353` states every actual grant is NOT GRANTED. No provider agreement, owner-approved D05 entry or tested provider coverage was found. A publicly documented subscription schema or derivation clause does not establish project-specific approved rights.

**Required correction:** Before G3, obtain and record executed terms or written confirmation for the actual import fields, channels, representations, environments and upstream authority. Before G4, establish historical retention, derivation and post-termination treatment. Obtain separate public-display/deployment approval before launch. Maintain the synthetic-only separation. Do not make licence procurement a prerequisite to the fully synthetic design corrections in this report.

### F02 — internal service boundary

The authenticated private service, first-party web delivery, separate operator CLI, and absence of third-party API credentials address the previous boundary defect. `API_CONTRACTS.md:28` now correctly says caps slow and reveal extraction rather than prevent it. No CORS-based authorization claim remains in the core boundary. B-08/Z-01 are future implementation evidence, not completed tests.

**Required correction:** None for the original boundary finding. Preserve this boundary while resolving the new snapshot POST's contract and privilege details under F10/F12. Provider acceptance of the resulting website/helpers remains F01.

### F03 — rights predicate, revocation and restore

The explicit source/licence checks, embargo, retention cutoff, shared ingestion/revocation lock, absolute `deliverUntil` and prohibition on stale serving are substantial improvements. The abstract nested-cache model passes. The following prevent closure:

1. **Committed-but-unmirrored revocation can disappear.** `DATA_MODEL.md:474` commits the database change and only then appends to the external ledger. At epoch 10, take a backup; commit revocation 11; lose the database before the external append. Restore the epoch-10 backup with the still-reachable epoch-10 external ledger. The startup comparison at `:499` sees matching watermarks and can serve the revoked source. Acknowledging external durability before reporting command success does not protect this committed-but-unacknowledged interval. R-16 even describes a behind ledger as recoverable without identifying an authoritative record of the missing revocation.
2. **Representation enforcement is incomplete.** The purported common predicate at `:420` hardcodes `normalized_observation`. The derivation rule checks observation rights on `derivation` and delivery channels; it does not specify a usable `derived_value` grant. Cache headers are emitted without a defined `edge_cache/cache_entry` grant check, and no executable backup eligibility rule is defined. A source permitted only normalized storage/public display must not thereby acquire cache, derived-storage or backup rights. Narrative checklists do not define these selection/write rules.
3. **Revocation and re-grant disagree.** `:433` says a new grant re-enables approved use, while `:428` permanently denies any covering source/licence/field/channel revocation without a grant-generation exception. A new grant with the same scope remains unreadable. Define whether revocation targets one grant generation or permanently bars the licence scope.
4. **Default-deny needs exact null behavior.** The text says NULL retention is denied, but its `LEAST` expression is insufficient as literal PostgreSQL logic: `LEAST` ignores null arguments. Explicit non-null preconditions are needed. Likewise define which grant witnesses and representation/channel expiries contribute to `deliverUntil`. [PostgreSQL conditional expressions](https://www.postgresql.org/docs/17/functions-conditional.html#FUNCTIONS-GREATEST-LEAST)

**Required correction:** Specify a durable external intent/commit or equivalent recovery protocol that makes the crash window detectable and keeps restore degraded until reconciled. Parameterize and enforce representation-specific rights on every write, derivation, cache and backup path. Resolve revocation generations and null semantics, with matching tests. Extend the predicate or define equivalent provenance/rights handling for licensed catalogue/document metadata outside observation rows (`issuer`, `ipo`, `offer_document`), rather than assuming raw identity fields are exempt.

**Gate:** Correct the synthetic predicate/recovery design before 2A; verify service/cache enforcement in 2B and actual restore/propagation in 2C. The proposed 315-second bound is a design target, not a measured result.

### F04 — atomic fields and partial records

Atomic observations preserve independent value state, timing and provenance. Sparse omission writes nothing by default, and available zero is distinct from unavailable. A disclosed revenue field can coexist with undisclosed EPS without either blanking the other. The field envelope expresses withheld values without their value/provenance. This fixes the core representation issue.

**Required correction:** None for F04 itself. Future A-02/B-02/B-06 must prove the implementation. Validator and temporal-verification defects are tracked under F12/F11, not counted again as an F04 failure.

### F05 — historical ordering and selection

The fixed ordering mode and lexicographic key remove the previous non-transitive pairwise comparison. Grouping revisions by validity segment before querying V fixes the January/February global-head example. Missing required markers are explicitly quarantined. Segment retraction and explicit gaps are now described.

**Residual counterexamples:**

- `DATA_MODEL.md:216` makes any candidate whose content equals the **current segment** head a no-op. Suppose the only segment says 100 valid from 10 January; an authoritative start correction says the same value was valid from 5 January. Dropping the assertion because its content is unchanged loses the 5–10 January interval. A correction of an older segment can also match a different, later segment's content. No-op must be scoped to the intended segment/assertion identity, not only current content.
- The identity uniqueness tuple at `:184` omits `ordering_generation`, but `:226` requires a mode change to create a new identity. The specified uniqueness prevents two otherwise identical identities for distinct generations, and cross-generation selection precedence is absent.
- Q3 at `:247` still filters `ingested_at <= K`. A statement inserted at 10:00 but committed at 10:02 must not appear in what the system could show at 10:01. The commit sequence solves pinned data visibility, but no mapping from K to a committed visibility boundary is defined for Q3. Historical rights/policy reconstruction is also not supplied by mutable rights rows alone.

**Required correction:** Define canonical idempotency over identity, generation, target segment and semantically relevant metadata; restrict verification-only no-ops accordingly. Put generation in the actual identity and define selection across generations. Specify Q3 using commit-visible cutoffs and retained policy/rights evidence, or explicitly defer Q3 without claiming that it reconstructs what was shown. Add start-correction-with-unchanged-value, older-segment correction and uncommitted-at-K cases.

**Gate:** 2A.

### F06 — transaction boundaries, concurrency and crash recovery

Removing standalone checkpoint/outbox mutation functions, adding group locks and retaining the commit-clock lock are sound improvements at the protocol level. The supplied interleaving model reports 4/6 invalid schedules without its group lock and 0/2 valid schedules violating the invariant with it. This is not a PostgreSQL lock test.

**Residual issues:**

- `DATA_MODEL.md:291` describes a `SECURITY DEFINER` function as owning a transaction. A SQL function executes within its caller's transaction; it cannot force COMMIT. An explicit caller transaction can call `commit_batch`, retain locks after function return, or call it again before committing, defeating the claim that no locks follow the final clock statement. The actual calling/commit protocol must be specified. PostgreSQL allows transaction control only in eligible CALL/DO contexts, and a simplistic switch to a privileged procedure is not automatically sufficient. [PostgreSQL transaction management](https://www.postgresql.org/docs/17/plpgsql-transactions.html)
- Lease check #2 precedes the potentially waiting `ingest_clock` lock and deferred constraint checks. Passing with just over the two-second margin does not prove the transaction commits before expiry. A shared job lock prevents takeover overlap but does not stop time advancing. Specify which invariant is required: no stale-token writer overlaps a successor, or no transaction commits after expiry; the present documents promise both without proving the latter.
- `transaction_timeout` is required, while the runtime choice remains PostgreSQL 16/17 (`ARCHITECTURE.md:176`). It is documented in 17 and absent from the 16 configuration reference. Pin a supported version or define an equivalent whole-transaction bound; do not assume statement timeouts are equivalent. [PostgreSQL 17 timeouts](https://www.postgresql.org/docs/17/runtime-config-client.html), [PostgreSQL 16 configuration](https://www.postgresql.org/docs/16/runtime-config-client.html)
- Observation idempotency is not batch idempotency. After commit-before-ack, the spec updates run counters and a checkpoint again, but does not define a durable request/batch replay key or the K-07 replay marker. Define compare-and-set checkpoint progression so a replay of an earlier page cannot regress a later checkpoint, including after lease reacquisition.

**Required correction:** Define the complete SQL-call/transaction/commit boundary and permitted caller behavior, server-side duration bounds from before the transaction, lease semantics through commit, durable batch replay identity, monotone checkpoint preconditions and counter treatment. Add real integration cases for explicit outer transactions, waits after check #2, deferred triggers, replay after a later page, and crashes at commit/ack. These tests belong to authorized 2A work; no database startup is authorized by this review.

### F07 — lifecycle

Reopening, suspension/resumption, authority, conflicts and obsolete-schedule suppression now have explicit mechanisms. Half-open closing intervals and the trading-evidence requirement are preserved.

However, `DATA_MODEL.md:576` says every unlisted transition produces `unknown`, and the table at `:580` does **not** allow `open -> withdrawn`. An official withdrawal during bidding therefore returns `unknown`, while L-05 (`ACCEPTANCE_CRITERIA.md:171`) requires terminal `withdrawn`. Simultaneous-event priority does not define this ordinary non-simultaneous transition.

**Required correction:** Add source-authorized withdrawal from every intended nonterminal state, explicitly including `open`, and reconcile transition rules with L-05/L-15. Specify how an operator resolution can restore a status from `unknown`, which is also absent from the table. Test these against the actual event-fold implementation, not merely enum exclusivity.

**Gate:** 2A, before lifecycle implementation.

### F08 — subscription categories

The revised scheme key, governing date, issue-specific/transitional assignment, unresolved state and exchange-specific assignment fix the earlier scheme-model omissions. A tree plus a named covering antichain fixes the NII/bNII/sNII and anchor/QIB double-counting examples. The supplied abstract checks support those limited examples.

**Required correction for the core model:** None. Align the older S-01/S-04 and section 10.2's display-only subtotal wording with the newer named-partition rule under F13; a top-level partition can intentionally include a subtotal. Actual regulatory scheme contents, mappings and provider taxonomy coverage must still be sourced, approved and tested before real use. No runtime coverage is established.

### F09 — monetary precision

Source decimals remain exact rather than fixed to six decimals; derived calculation state is an exact rational; delivery rounds once; rational medians are specified. This addresses the previous double-rounding defect.

Independent standard-library Fraction/Decimal checks confirm all ten conversion cases (including non-integral-paise rejection), all eight worked examples and the two stated half-even probes. The corrected values include 27,870 crore = 27,870,000,000,000 paise; 30,000 crore = 30,000,000,000,000 paise; minimum investment ₹14,874; gains 15.00% and -4.95%; market cap ₹3,330 crore; P/E 20.00; subscription 123.46; medians 11.25/10.00. The exact fraction in the revised subscription example is also correct.

**Required correction:** None for the arithmetic/rounding design. Implement positive normalized rational denominators, size bounds and exact conversions in authorized 2A work. Negative EPS cannot currently be represented by the proposed API type; that is a contract defect under F12, not an arithmetic failure.

### F10 — pinned comparisons and reproducibility

The dynamic/pinned distinction and manifest of original inputs address source substitution. Offer-time fallback and request-cutoff precedence are now explicit. The evidence does not establish the claimed canonical invariant:

- `evidence/api_examples.py:217` hashes complete cell objects, including full `Field` envelopes. Changing only `lastVerifiedAt` or `stale` changes the hash. Both are expressly excluded by `API_CONTRACTS.md:367`. I reproduced both hash changes without writing a file.
- The claimed mutation check at script lines 439–445 modifies an unrelated `mut` object but hashes the original `cells`/`desc` again. It cannot detect this failure. Row-level `comparable` and `comparabilityReasons`, which the normative hash includes, are not included in its hashed cells.
- `SnapshotDescriptor` (`API_CONTRACTS.md:223`) omits the IPO selection, and pinning is called idempotent by descriptor hash. Define canonical resolved IPO IDs/order, metrics and content/manifest identity. Controls alone can collide across comparisons; including `contentHash` inside the object whose hash it defines is circular unless explicitly excluded.
- Removing withheld cells changes a response-wide hash. It cannot remain numerically identical to the original full-response hash while also hashing a smaller set. Define stable per-cell hashes plus an explicitly changing aggregate hash, or a precise projected-original comparison.
- A dynamic result is later pinned by recomputing selection (`:356`). If rights change between GET and POST, the result being pinned can differ from the displayed result. Define expected content/manifest preconditions and mismatch behavior instead of silently pinning another selection.

**Required correction:** Specify one non-circular canonicalization and pin-creation identity/protocol, with stable per-cell evidence, immutable selected metadata and an explicit treatment of withheld projections. Test mutations on the actual canonicalization input, including lastVerifiedAt, stale, comparability, ID selection and rights changes between display and pin creation. Add an explicit POST example; the current sixteen files do not contain that endpoint's 201 response.

**Gate:** 2B; schema/manifest decisions must be settled before their 2A migration.

### F11 — provenance, freshness and backfill completeness

The sparse/replacement/failure classification fixes the omission-overwrite defect. Provisional/final freshness and correction sweeps are more explicit. Cursor expiry, provider snapshot strategies and verification passes are improvements.

**Residual issues:**

1. `last_verified_at` is still per `fact_identity` (`DATA_MODEL.md:97,848`), while one state identity now contains multiple segments. Verifying February's value updates the identity timestamp; a January historical segment or pinned older revision can then claim fresh verification it never received. Verification evidence must identify the assertion/segment actually affirmed.
2. A verification pass over a mutable provider does not prove complete enumeration. Start with keys 10,20,30; enumerate them; during verification insert key 15 just after the verifier passed 20. Both passes contain exactly the same IDs, but both missed 15. A bounded overlap cannot catch arbitrarily late inserts earlier than its lower boundary. The supplied model mutates only the first pass and compares against an omniscient in-memory set during verification; it does not cover this failure schedule.
3. `DATA_MODEL.md:886` permits completion without a total if its verification conditions hold, but `:895` always assigns unknown completeness when no total exists. The manifest outcome and watermark decision therefore differ by paragraph. Cursor restart under a new provider snapshot also cannot truthfully promise at most one page reprocessed (`:891`).

**Required correction:** Record verification against the selected observation/segment or an immutable affirmation event, retaining the actual successful fetch time. Define completeness relative to a provider snapshot or a documented monotone change cursor/bounded-lateness guarantee. Otherwise label the sweep partial/unknown and maintain an explicit eventual reconciliation policy. Reconcile totals, restart and watermark rules. Add a late insert during verification, an insert outside overlap, and freshness checks for two segments of the same identity.

**Gate:** 2A for the model and fake adapter; 2D for provider-dependent completeness.

### F12 — API contracts, validation evidence and authorization

Normative response shapes now exist for many more routes; SSRF, trusted-proxy and service-auth requirements remain appropriately explicit. Approval checks have moved into the privileged-operation description. Remaining problems are material:

**Contracts:** `PricePaise` only permits negative GMP (`API_CONTRACTS.md:144`), but financial EPS uses that type (`:212`) and M-09 explicitly requires negative EPS. A negative EPS must be deliverable and yield not_meaningful P/E. Subscription cutoff is Instant-only (`:200`) although the model permits date-only series cutoffs. Price-band segment ranges are date-only (`:209`) although the model permits instant precision. Cursor expiry is both 410 (`:293,432`) and 400 (`:304,420`). `knowledgeBasis` is accepted by subscription controls but absent from the referenced controls table. Statistics/year controls still lack several defaults/bounds. IpoDetail has no contract for required S2-PR-06 reservations, fresh/OFS shares, anchor portion or employee discount; absence from a provider must be expressible, not silently remove the requirement.

**Evidence overclaim:** The example script walks recognized Field objects and selected hand-written invariants; it is not a full endpoint-schema validator. Read-only mutations demonstrated that it accepts a missing required `IpoDetail.dates`, an impossible date `2026-02-30`, a negative non-GMP price, incorrect per-share display text, and replacing a money field by plain text. It skips schema validation of health/errors beyond a small shape check. Some examples contain publication/validity dates after their generatedAt and therefore cannot establish coherent historical behavior. `CODEX_REMEDIATION_REPORT.md:157` overstates what its passing script proves.

**Privileged operations:** The approval table checks are useful, but `sign_approval` is not specified to bind the signer to an authenticated, non-spoofable principal or immutable action/scope digest. Only CLI execution checks a decision_ref against the decision register; the DB accepts a merely well-formed string. Also, `DATA_MODEL.md:519` and Z-08 require a function to raise and persist an audit row. A normal audit INSERT in the failing transaction is rolled back. An independent durable audit mechanism or non-raising refusal protocol is needed. This follows PostgreSQL transaction/error semantics; no database experiment was performed. [PostgreSQL error handling](https://www.postgresql.org/docs/17/plpgsql-control-structures.html#PLPGSQL-ERROR-TRAPPING)

**Required correction:** Complete the signed-money and precision unions, endpoint fields/bounds and one error contract. Either narrow the evidence claims accurately or add real complete structural/semantic validators and mutation-negative tests. Specify trusted approval issuance/signer binding, approved-record validation, immutable signed scopes, and durable refused-call auditing. Add direct SQL tests for signer spoofing, nonexistent approvals and audit survival after rollback during authorized 2A work. Reconcile read-only service/role descriptions with the new snapshot creation capability.

**Gates:** 2A for the privilege/audit design; 2B for service contracts and delivery.

### F13 — gates and acceptance

GB-entry/SD-17 is a real improvement: owner acceptance of 2A is necessary but explicitly insufficient to authorize 2B. G3/G4 sequencing and synthetic-only boundaries are correctly separated. The mechanical map has 169 unique IDs, each assigned once (2A 133, 2B 22, 2C 6, 2D 8).

The map's existence does not reconcile the rest of the plan:

- `IMPLEMENTATION_PLAN.md:109` still requires the entire T/K/R/L/S/M series at 2A exit, including T-11, API/ETag and cache tests newly assigned to 2B.
- SD-07 (`:201`) and the migration task (`:103`) still identify Revision 2 as the baseline being approved/implemented. The next-review instruction (`:217`) still points to Revision 2. An owner approval of that literal record would not clearly approve the corrected Revision 3 baseline.
- Acceptance K-01 still specifies one head per identity despite one head per segment; S-01/S-04 retain the earlier board-only/leaf-only rules despite exchange-specific schemes and subtotal partitions; F-12 says the last two response classes can retract although incomplete pages must not retract. R-14 still tests refusal at the CLI while Z-08 requires direct database enforcement. The map checker does not inspect these semantics.

**Required correction:** Make the phase map the explicit normative source for phase exits; remove contradictory legacy exit requirements, identify the exact reviewed baseline/hash in SD-07, and reconcile all acceptance statements with current mechanisms. Re-run semantic consistency checks, not merely ID counting. Include SD-09 where the shared-contract change is assigned and retain its separate owner authorization.

**Gate:** Before design/implementation approval and before the affected phase starts. No owner approval has been fabricated by Revision 3.

### N01 — persisted assertion metadata and finality

Authority, assertion class, date certainty, finality, correction reasons, correction targets and retraction scope are restored as persisted validated metadata. Finals require an explicit source assertion; final-by-position is forbidden; vendor and exchange labels are distinguished. This closes the original missing-metadata design finding. The abstract finality example passes; actual failing-insert and adapter-mapping evidence is still required in 2A. Contract mappings and temporal ingestion details remain under F12/F05.

### N02 — governance reconciliation

The new AGENTS status note, DECISIONS header, TASKS status and handoff distinguish owner-reported engineering approval from owner visual acceptance and do not invent a Stage 2 approval. However, `AGENTS.md:63` still labels Codex's redesign re-review as the current next action, contradicting its own new note and `DECISIONS.md:6`.

**Required correction:** Update or clearly mark the stale current-next-action paragraph as historical, without changing approval records or claiming owner visual acceptance. The owner-supplied AGENTS instructions contain the same inconsistency; the explicit current review assignment authorizes this review despite it. This is a minor documentation issue, not a reason to request implementation permission here.

## 4. Independent public-source research

Only public documentation/policy/circular pages were consulted. No provider API endpoint, key, signup, purchase, ingestion or restricted feed was used. These checks establish published content, not a legally sufficient project licence or runtime coverage.

| Question | Independent result on 2026-11-17 |
| --- | --- |
| IPO Guru category/subcategory schema | Published: the developer documentation describes categories, subcategories, offered/applied shares and subscription multiples. Paid-plan commercial-use claims coexist with restrictive site-wide terms. Schema presence is established; upstream sublicensing, approved use and delivered completeness are not. [Developer documentation](https://www.ipoguru.in/ipo-gmp-details-developer-api), [site terms](https://www.ipoguru.in/terms-conditions) |
| ipoalerts derived analysis/internal delivery | Section 6.2 expressly contemplates derived analysis, storage/cache and its own backend-to-frontend delivery. Section 6.3 restricts third-party programmatic redistribution. Section 6.6 ends further use after access ends, with an exception for previously published content. Do not infer perpetual interactive archive rights. [Published terms](https://ipoalerts.in/terms-of-service) |
| NSE SME July 2025 rules | Circular NSE/IPO/68604 of 18 June 2025 establishes the Individual Investor change, two-lot minimum above ₹2 lakh, last-day 16:00 bidding closure and mandatory new process for issues opening from 1 July 2025, with transitional wording for earlier issues. This resolves the public-circular uncertainty; it does not populate or approve every historical scheme. [Official circular](https://nsearchives.nseindia.com/content/circulars/IPO68604.pdf) |
| NSE redistribution | The published data-sharing policy conditions redistribution on the relevant agreement. No IPO STAT agreement or IPO-specific entitlement is evidenced. [NSE policy](https://www.nseindia.com/static/market-data/nse-data-policy) |
| BSE | The tariff URL returned HTTP 403 during this review. Current IPO-specific coverage/terms are NOT VERIFIABLE from this fetch. Earlier accessible material in the preceding review is not promoted to a new current verification. [Attempted official tariff source](https://www.bseindia.com/downloads1/Information_Products_Pricing_Sheet.pdf) |

The source evaluation still describes the IPO Guru schema and ipoalerts derivation clause as unresolved reading disputes. Coordinate those factual corrections while keeping all actual grant cells NOT GRANTED. Other vendors' full catalogues, prices and terms were not comprehensively revalidated in this targeted review; none should be treated as selected or licensed.

## 5. Tests and evidence

| Check actually performed | Command/method | Result | What it does not establish |
| --- | --- | --- | --- |
| Commit/status/scope | `git rev-parse HEAD`, `git status --porcelain=v1`, comparison/stat and targeted diffs | Exact reviewed HEAD above; starting worktree clean; no app/package/lockfile changes in the comparison | No implementation acceptance |
| Supplied design models | `python3 -I -B docs/stage-2/evidence/design_models.py` | Exit 0; 45/45 checks passed | No actual SQL, lock scheduling, crash/restore, failover or provider tests |
| Committed API examples | Read-only in-memory AST adaptation of `api_examples.py`: replace only put() with JSON comparison, then execute its generator/validator | Exit 0; all 16 committed examples match generated objects and pass the supplied checks; no JSON file rewritten | Not a complete endpoint schema pass; not OpenAPI/Zod validation |
| API negative mutations | Execute validate_field / the existing validation section on in-memory copies | Missing detail.dates, impossible date, negative price, wrong price display and wrong field type all ACCEPTED | Demonstrates holes in the evidence validator, not an exploitable running API |
| Hash metamorphic probes | Hash the actual example cells after changing only lastVerifiedAt, then only stale | Both changed contentHash, contradicting the exclusion rule | Does not test a deployed snapshot service |
| Independent exact arithmetic | Standard-library Fraction/Decimal, 60-digit Decimal context | 10 conversion cases, 8 worked examples, 2 half-even probes agree; revised rational agrees | No database NUMERIC/BigInt implementation tested |
| Verification-pass counterexample | In-memory keyset schedule inserts 15 behind verifier after key 20 | Initial/verification IDs agree while source has an unseen key | No real provider tested; exposes absent snapshot/lateness guarantee |
| Documentation whitespace | `git diff --check 6a272cc..43489db` | Exit 2: trailing spaces at AGENTS.md:5 and DECISIONS.md:6 (Markdown hard-break spaces) | Cosmetic; not a technical rejection reason |
| PostgreSQL, browser, provider and Stage 1 suites | Not run | NOT VERIFIABLE in this review | No database started, no app build/test outputs fabricated, no provider calls |

The abstract models have important coverage limits. Their random ordering sets contain populated markers/publication fields, plus one explicit missing-marker rejection; they do not exhaust mixed-availability cases. Their lock model admits two fully serialized locked schedules, not a real blocking/failure scheduler. The lease model checks a Boolean at a chosen time, not elapsed time through COMMIT. The backfill model has an omniscient final set unavailable to a real client. The API hash mutation test is disconnected from its mutated object. Passing these tests is useful evidence of selected abstractions, not proof of the documented protocols.

### Reproducing the read-only example execution and key negative probes

The normal API example command writes existing JSON files and was deliberately not executed unchanged. This is the in-memory execution pattern used; it creates no file:

```sh
python3 -I -B - <<'PY'
import ast, contextlib, copy, hashlib, io, json
from pathlib import Path
p = Path('docs/stage-2/evidence/api_examples.py').resolve()
tree = ast.parse(p.read_text(), filename=str(p))
seen = []
def capture(name, obj):
    assert obj == json.loads((p.parent / 'api_examples' / name).read_text())
    seen.append(name)
    return obj
for node in tree.body:
    if isinstance(node, ast.FunctionDef) and node.name == 'put':
        node.body = ast.parse('return _capture_example(name, obj)').body
ast.fix_missing_locations(tree)
ns = {'__file__': str(p), '__name__': '__main__', '_capture_example': capture}
with contextlib.redirect_stdout(io.StringIO()):
    exec(compile(tree, str(p), 'exec'), ns)
print('Committed examples matched:', len(seen))
cells, descriptor, original_hash = ns['EX']['_canon_dynamic']
for key, value in [('lastVerifiedAt', '2030-01-01T00:00:00+05:30'), ('stale', True)]:
    changed = copy.deepcopy(cells)
    changed[0]['field'][key] = value
    new_hash = hashlib.sha256(ns['canon'](changed, descriptor).encode()).hexdigest()
    print('Hash changed for mutable field', key, new_hash != original_hash)
bad = copy.deepcopy(ns['EX']['ipo.detail.json']['data']['priceBand']['high'])
bad['value']['paise'] = -1
ns['ERRORS'].clear()
ns['validate_field']('priceBand.high', bad, set(ns['SOURCES']))
print('Negative non-GMP price rejected:', bool(ns['ERRORS']))
PY
```

Observed: 16 examples matched; mutable-field hashes changed; the negative non-GMP price was not rejected. Additional mutations described in the table were run in memory using the same functions. No additional test file is created by this review.

## 6. Remaining risks and approval separation

- Live-data rights, actual provider semantics/coverage, commercial cost, backup permission, post-termination use and attribution remain unconfirmed. They block the applicable real-data gates, not synthetic-only design work.
- PostgreSQL DDL, constraints, SECURITY DEFINER privileges, signer binding, lease/commit behavior, checkpoint replay, restore durability and performance have no integration evidence. They require authorized local synthetic implementation and independent review after the design gaps are corrected.
- The external ledger, degraded-startup override, snapshot retention/creation capability, proposed 315-second revocation target, lease/runtime numbers, financial methodologies and operator trust boundary require explicit owner decisions. Dual approval is not a substitute for the owner's authority or for evidence of current rights.
- No capacity benchmark exists. Nothing in this report demonstrates 10,000 HTTP requests per second.
- All SD-01–SD-17 remain pending in the decision register. Stage 1 owner visual acceptance/deferral remains separate from the reported engineering approval.

| Approval | Status after this review |
| --- | --- |
| Independent architecture review | REQUEST CHANGES for Revision 3 at 43489db |
| Owner architecture baseline approval (G0/SD decisions) | Not granted by this report |
| Owner implementation authorization (GA-entry/GB-entry) | Not granted; Stage 2 implementation remains unauthorized |
| Real-data licensing/import approval (G3/G4) | Not granted; required rights absent |
| Deployment/launch authorization | Not granted; always separate |

## 7. Exact next action

Claude should receive a **documentation-only remediation assignment** covering the remaining F03/F05/F06/F07/F10/F11/F12/F13 mechanisms and the minor N02 contradiction. Reconcile the planning baseline, gates and acceptance text together; repair or accurately narrow the evidence claims; add safe documentation evidence for the concrete counterexamples. Do not implement Stage 2, initialize PostgreSQL, install dependencies, connect providers or deploy under this review.

After that remediation is supplied at an identifiable commit, Codex must independently re-review it. Only after the engineering findings are closed should the owner decide G0 and the separate GA-entry implementation assignment, with the exact document/commit baseline, task scope, package/runtime authorization and exclusions recorded. GB-entry, G3/G4 and deployment remain separately gated.

This review creates only `docs/reviews/stage-2/revision-3-codex-review.md`. It does not edit governance/status files, rewrite examples, create a commit, approve its own implementation, or authorize application work.
