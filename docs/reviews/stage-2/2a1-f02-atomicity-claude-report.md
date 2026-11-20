# Stage 2A.1: F02 migration-atomicity remediation and F08 status (Claude)

| Fact | Value |
| --- | --- |
| Task | S2A1-01, Milestone 2A.1 (Approval A06) |
| Baseline | `a744775` |
| Instruction | Owner instruction "IPO STAT — A06 TARGETED REMEDIATION", 2026-11-20: F02 (MAJOR) migration atomicity, F08 (MINOR) documentation status, and a network inspection |
| Commits | The code commit (F02) and the documentation commit that adds this report (F08); hashes are in the handoff message |
| Author | Claude. This is not an independent review. |
| Source of the finding | The owner's instruction names "Codex's continued E-string bypass". Codex's review text is not stored in the repository. The payload below is Claude's own reconstruction of that class of bypass, reproduced on a real server. It is not claimed to be Codex's exact input. |

No dependency, production-networking change, Stage 2A.2 work or deployment is included.

## 1. Reproduction on real PostgreSQL 17.11, before the fix

PostgreSQL keeps a string continuation in escape mode after an `E'…'` literal. A continuation is the next string literal, separated only by whitespace that includes a newline. In that continuation, `\'` is an escaped quote. The lexer at `a744775` treated the continuation as a standard string, where `\` is an ordinary character and `'` closes the literal. The two readings disagree about where strings end, so text the lexer saw as inside a string, the server executed as top-level SQL.

Payload (file `0002_bypass.sql`; `\n` shown as line breaks):

```text
CREATE TABLE ipostat_meta.f02_bypass_proof (id int);
SELECT E'a'
'\' ; SELECT 1 ; ' ; COMMIT; SELECT 'x
' ; -- '
```

Result with production `migrate()` at `a744775`, on a throwaway database:

| Observation | Value |
| --- | --- |
| Static validation | **Accepted** |
| `migrate()` | Threw "ended the runner's transaction; it was NOT recorded" |
| Table `f02_bypass_proof` after the failure | **Exists: durably committed** |
| Migration history | `[1]` |

The transaction-id guard detected the problem only after the server had already committed. Atomicity was broken.

## 2. Fix: a restrictive format and server-enforced statement boundaries

As the owner preferred, the fix restricts the input format instead of making the hand-written parser more complex. There are three independent layers.

1. **Restrictive, auditable format** (`assertRestrictedFormat`, checked before any database work):
   - **printable ASCII (0x20–0x7E), tab, LF and CR only**; any other character is rejected by line number and never echoed;
   - **no backslash anywhere**, whether in a literal, identifier, comment or code. Backslashes are the *only* point where PostgreSQL's string semantics differ between standard strings, E-strings and E-string continuations, so without them the lexer and the server delimit quotes identically;
   - **no `E'…'` and no `U&'…'` / `U&"…"` forms**.

   The existing rules still apply: transaction-control keywords and any mention of `standard_conforming_strings` are rejected.
2. **Server-enforced statement boundaries.**
   - Each statement the lexer finds is sent as its **own extended-protocol message** (`queryMode: "extended"`).
   - PostgreSQL refuses an extended-protocol message that contains more than one statement, with SQLSTATE `42601`. This was verified on 17.11, where the continued-E-string chunk is also refused with `42601`.
   - So if the lexer and server ever disagree about where a statement ends, the outcome is an error inside the open transaction and a rollback, never hidden execution.
   - Each server-side parse starts afresh at the beginning of its own chunk, so the leading keyword that the transaction-control check inspects is the same token the server sees.
   - Chunks holding only comments are skipped. Chunks holding only literals are still sent, so the server rejects them rather than anything being dropped silently.
   - DDL works over the extended protocol, which was also verified.
3. **Last-resort detection after every statement.** The transaction id is checked after **each** statement, not once per file, so execution stops at the first deviation.

The lexer now also returns each statement's raw text and the lexical forms it uses. Its existing 71 tests are unchanged and pass.

## 3. Regression evidence

**Unit tests (`test/unit/migration-format.test.ts`, new):**
- The reproduced payload is rejected (backslash), and is still rejected by the E-string rule even with the backslash removed.
- A backslash is rejected in a string, a comment, a quoted identifier, a dollar body, code and a psql meta-command, with the line reported.
- Characters outside the allowed set are rejected: é, NBSP, zero-width space, RLO, NUL, VT, FF, DEL and an emoji, without echoing them. Tab, LF and CRLF are accepted.
- E-string forms are rejected: upper case, lower case, on a later line, and as a continuation. U& forms are rejected: string, lower case, identifier and `UESCAPE`.
- Allowed forms are accepted: standard continuation, doubled quotes, COMMIT inside a string, comment or dollar body, multiline statements with block comments, typed literals, bit and hex strings, and the repository's 0001.
- Statement-text splitting is covered.

**Real PostgreSQL 17.11, production `migrate()`, each starting from an applied baseline:**

| Case | Result |
| --- | --- |
| The reproduced continued-E-string bypass; same-line COMMIT; ROLLBACK on a later line; COMMIT then BEGIN; COMMIT after a block comment; backslash-quote before COMMIT; E-string without a backslash; U& string; non-ASCII character; `standard_conforming_strings` change (10 cases) | Rejected before execution. **No durable table, history unchanged (`[1]`), lock released** |
| Allowed multiline file with nested comments, `;` and `COMMIT` inside literals, doubled quotes, a standard string continuation and a dollar-quoted `DO` body | Applied in one transaction; values stored literally |
| The reproduced payload with static policy **bypassed** (test seam) | Refused by the server, `MigrationError (SQLSTATE 42601)`. **No durable table**, history `[1]` |
| Existing seam tests (COMMIT, ROLLBACK, COMMIT+BEGIN injected with static policy bypassed) | Detected immediately; nothing after the injected statement ran (`adv_b` absent). These document the last-resort layer: with policy bypassed the injected statement does run, which is why layers 1 and 2 are the primary controls. |

**Mutation checks** (each reverted on its own, then restored and confirmed with `cmp`):

| Reversion | Unit tests failing | Integration tests failing |
| --- | --- | --- |
| Restrictive format disabled | 27 | 5 |
| Whole file sent as one simple-query message (the old behaviour) | 0 | 4 |
| Transaction-id check only at the end of the file | 0 | 3 |
| Restored | 293 pass | 41 pass |

**Full verification on the final tree:**

| Check | Result |
| --- | --- |
| `pnpm -r typecheck`, `pnpm -r lint` | Pass |
| API unit tests | 293 / 293 (252 before) |
| Other unit suites | contracts 66, ui 50, web 128 |
| Boundaries | 24 / 24 |
| **PostgreSQL 17.11 integration** (`pnpm test:integration`) | **41 / 41** (29 + 12 new) |
| API build | Pass |
| `pnpm audit` | No known vulnerabilities |
| Playwright | 76 passed, 42 skipped (baseline) |
| `git diff --check 86d8c44` | Clean |
| Credentials | 0 occurrences of the database password or service token in 16 evidence files, the diff or the new files |

## 4. F08: documentation status

`docs/TASKS.md`:
- The S2A1-01 row now states the current runtime (Colima VM, loopback-only forwarding, PostgreSQL 17.11) and records **29 / 29 at `a744775`** and 41 / 41 after this remediation.
- The earlier BLOCKED counts (18, 21, 29) are kept, labelled as historical, with links to their reports.
- The exclusions line marks the "no container runtime" sentence as historical.

**Not changed (outside the F08 instruction, which names `TASKS.md`):** `AGENTS.md` still says "its PostgreSQL integration tests remain BLOCKED until PostgreSQL 17 is available locally". That is now stale. It is a one-sentence change awaiting owner approval.

## 5. Network inspection (read-only, nothing changed)

**Effective rules, as Lima 2.3.0 resolves them** (`limactl list colima-ipostat --format '{{json .Config.PortForwards}}'`):

| # | Rule | Source |
| --- | --- | --- |
| 0 | Guest any interface, ports 1–1023, TCP and UDP: **ignored** | override.yaml |
| 1 | Guest any interface, ports 1024–65535, TCP and UDP: forwarded to **127.0.0.1** | override.yaml |
| 2–3 | Docker and containerd sockets (Unix) | Colima |
| 4–5 | Guest `0.0.0.0` (exact), TCP / UDP: forwarded to host `0.0.0.0` | Colima, **still present but shadowed by rules 0–1** |
| 6–7 | Guest 127.0.0.1: forwarded to host 127.0.0.1 | Colima |

**Verified:**
- `override.yaml` is unchanged (SHA-256 `e7bd9db0…c561`).
- Its scope, `LIMA_HOME=~/.colima/_lima`, contains only `colima-ipostat`, and there is no `~/.lima`.
- The listeners of every VM-related host process are `127.0.0.1:57204` (Lima SSH) and `127.0.0.1:55432` (PostgreSQL) only.
- TCP 22, 53, 55432 and 57204 are closed on the LAN IPv4 and global IPv6 addresses.
- Inside the VM, `docker-proxy` binds 127.0.0.1 only.

**Not verified, so no claim is made:**
- Behaviour for a guest listener on `0.0.0.0` or `[::]` at a port at or above 1024. By the documented first-match rules it would reach host 127.0.0.1 only, but no such listener exists to test, and creating one was not authorized.
- Any **other** Colima profile. None exists. A future profile would inherit the override, but that was not tested.
- Reachability from another physical machine. Probes were run from this Mac against its own external addresses.

## 6. Remaining risks

- The restrictive format forbids legitimate SQL that needs a backslash, non-ASCII text or E-strings. Such needs would require an approved format change, for example data loaded through parameters rather than migration literals.
- Statements in a migration may not use bind parameters (`$1`) or `COPY … FROM STDIN`; neither is needed in 2A.1.
- The test seam remains exported, documented and unused in production code.
- Unchanged from earlier reports: a static service token, no rate limiting, a single database role, and two proposed error slugs.

## 7. Codex re-review handoff

Please review `a744775..HEAD`. Suggested focus:
1. Is there any input the restrictive format accepts on which the lexer and PostgreSQL 17 still disagree?
2. Is the single-statement extended-protocol boundary sound, including the claim that leading keywords are classified on server-fresh chunks?
3. Is per-statement execution compatible with intended migration content?
4. Are the network claims scoped accurately?

Decisions for the owner:
- acceptance of 2A.1;
- whether to approve the one-sentence `AGENTS.md` status update.

Nothing here authorizes 2A.2.
