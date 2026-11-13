#!/usr/bin/env python3
"""
Stage 2 design-validation models (revision 3).

NOT application code. Standard library only. Nothing here is imported by, or
modifies, any application source. Each model reproduces a counterexample from
Codex's review of 6a272cc using the OLD rule (to show the failure) and the NEW
rule from docs/stage-2 (to show it is closed). Run:  python3 -I design_models.py
Exit code 0 means every assertion held. Output is deterministic.
"""
import itertools
import random
import re
import sys
from decimal import Decimal as D, ROUND_HALF_EVEN, getcontext
from fractions import Fraction

getcontext().prec = 60
RESULTS = []


def check(name, cond, detail=""):
    RESULTS.append((name, bool(cond), detail))
    print(f"[{'PASS' if cond else 'FAIL'}] {name}" + (f" :: {detail}" if detail else ""))


# ---------------------------------------------------------------- 1. total order (F05)
# An observation of ONE identity. marker = source_revision (or None), pub = publication
# instant (or None), rev = revision_no (unique, ingestion order).
def old_gt(a, b):
    """Revision 2 rule: first level BOTH have (marker, then pub, then revision_no)."""
    if a["marker"] is not None and b["marker"] is not None and a["marker"] != b["marker"]:
        return a["marker"] > b["marker"]
    if a["pub"] is not None and b["pub"] is not None and a["pub"] != b["pub"]:
        return a["pub"] > b["pub"]
    return a["rev"] > b["rev"]


def new_key(o, mode):
    """Revision 3: one fixed mode per (source, family); lexicographic tuple => total order."""
    primary = {"marker": o["marker"], "published": o["pub"], "ingestion": 0}[mode]
    if primary is None:
        raise ValueError("missing_ordering_marker -> quarantine")  # never compared
    return (primary, o["rev"])  # revision_no is unique => strict total order


# A: marker 2, no pub, rev 1   B: no marker, pub 10, rev 2   C: marker 1, pub 20, rev 3
A = dict(id="A", marker=2, pub=None, rev=1)
B = dict(id="B", marker=None, pub=10, rev=2)
C = dict(id="C", marker=1, pub=20, rev=3)
cycle = old_gt(A, C) and old_gt(C, B) and old_gt(B, A)
# A>C (marker 2>1), C>B (pub 20>10), B>A (rev 2>1)
check("F05 old comparator is cyclic (A>C, C>B, B>A)", cycle)

random.seed(7)
violations = 0
for _ in range(300):
    n = random.randint(3, 7)
    for mode in ("marker", "published", "ingestion"):
        obs = []
        for r in range(1, n + 1):
            obs.append(dict(id=r, marker=random.choice([1, 2, 3, 3, 4]), pub=random.choice([5, 6, 6, 7, 8]), rev=r))
        keys = {o["id"]: new_key(o, mode) for o in obs}
        for a, b, c in itertools.permutations(obs, 3):
            ka, kb, kc = keys[a["id"]], keys[b["id"]], keys[c["id"]]
            if ka > kb and kb > kc and not ka > kc:
                violations += 1
            if ka > kb and kb > kc and kc > ka:
                violations += 1
        for a, b in itertools.combinations(obs, 2):
            if not (keys[a["id"]] > keys[b["id"]]) ^ (keys[b["id"]] > keys[a["id"]]):
                violations += 1  # totality / antisymmetry
check("F05 new order: no transitivity/totality violation (300 random sets x 3 modes)", violations == 0, f"violations={violations}")
try:
    new_key(dict(marker=None, pub=1, rev=1), "marker")
    check("F05 missing marker in marker-mode is rejected", False)
except ValueError:
    check("F05 missing marker in marker-mode is rejected (quarantine), not compared", True)

# ---------------------------------------------------------------- 2. valid-time selection (F05)
# state fact: observation = (valid_from, valid_to|None, value, pub, commit_seq, rev, kind)
def select_old(obs, V):
    """Revision 2: head = max ordering key among ALL revisions, then filter by effective interval."""
    head = max(obs, key=lambda o: (o["pub"], o["rev"]))
    return head["value"] if head["valid_from"] <= V else None


def select_new(obs, V, K=None, cutoff=None):
    vis = [o for o in obs
           if (cutoff is None or o["seq"] <= cutoff) and (K is None or (o["pub"] is not None and o["pub"] <= K))]
    groups = {}
    for o in [x for x in vis if x["kind"] == "assert"]:   # 1) group by assertion validity start
        groups.setdefault(o["valid_from"], []).append(o)
    heads = {}
    for vf, g in groups.items():                    # 2) total order inside a group
        top = max(g, key=lambda o: (o["pub"], o["rev"]))
        heads[vf] = top
    for r in [o for o in vis if o["kind"] == "retract_segment"]:  # 3) segment retraction
        tgt = heads.get(r["retracts"])
        if tgt is not None and (r["pub"], r["rev"]) > (tgt["pub"], tgt["rev"]):
            del heads[r["retracts"]]
    line = sorted(heads.items())                    # 4) timeline; interval = [vf, next vf) or explicit valid_to
    chosen = None
    for i, (vf, o) in enumerate(line):
        end = line[i + 1][0] if i + 1 < len(line) else None
        if o.get("valid_to") is not None:
            end = o["valid_to"] if end is None else min(end, o["valid_to"])
        if vf <= V and (end is None or V < end):
            chosen = o
    return None if chosen is None else chosen["value"]


JAN, FEB, MAR = 1, 32, 60
obs = [
    dict(valid_from=JAN, valid_to=None, value=100, pub=JAN, seq=1, rev=1, kind="assert"),
    dict(valid_from=FEB, valid_to=None, value=120, pub=FEB, seq=2, rev=2, kind="assert"),
]
check("F05 OLD rule returns NO value for a January query (global head is the Feb revision; 100 is lost)", select_old(obs, JAN + 10) is None)
check("F05 NEW Q1 returns 100 for January", select_new(obs, JAN + 10) == 100)
check("F05 NEW Q2 (knowable at Jan 15) returns 100", select_new(obs, JAN + 10, K=JAN + 14) == 100)
check("F05 NEW February query returns 120", select_new(obs, FEB + 5) == 120)
obs_c = obs + [dict(valid_from=JAN, valid_to=None, value=105, pub=MAR, seq=3, rev=3, kind="assert")]  # March correction of the Jan value
check("F05 correction of Jan value: Q1 Jan -> 105; Q2 as of Feb -> 100; Feb value untouched",
      select_new(obs_c, JAN + 10) == 105 and select_new(obs_c, JAN + 10, K=FEB + 1) == 100 and select_new(obs_c, FEB + 5) == 120)
obs_r = obs + [dict(valid_from=None, retracts=FEB, value=None, pub=MAR, seq=3, rev=3, kind="retract_segment")]
check("F05 segment retraction of Feb: Feb query returns 100 again; Q2 before the retraction still 120",
      select_new(obs_r, FEB + 5) == 100 and select_new(obs_r, FEB + 5, K=FEB + 20) == 120)
obs_e = [dict(valid_from=JAN, valid_to=FEB, value=100, pub=JAN, seq=1, rev=1, kind="assert")]
check("F05 explicit valid_to leaves a gap (no value) instead of extending", select_new(obs_e, FEB + 3) is None)

# ---------------------------------------------------------------- 3. cross-field invariant (F06)
def run_interleavings(use_group_lock):
    """Two writers: W1 sets low=105; W2 sets high=102. State: low=100, high=110. Invariant low<=high.
    Each writer: read other field, check, write. Enumerate every interleaving of the 2x3 steps."""
    bad = 0
    total = 0
    steps = ["lock", "read", "write", "unlock"] if use_group_lock else ["read", "write"]
    n = len(steps)
    for order in set(itertools.permutations([1] * n + [2] * n, 2 * n)):
        st = dict(low=100, high=110)
        pc = {1: 0, 2: 0}
        seen = {}
        holder = None
        blocked = False
        ok_run = True
        for w in order:
            s = steps[pc[w]]
            if s == "lock":
                if holder not in (None, w):
                    ok_run = False  # would block: not a valid schedule under the lock
                    break
                holder = w
            elif s == "read":
                seen[w] = st["high"] if w == 1 else st["low"]
            elif s == "write":
                if w == 1 and 105 <= seen[1]:
                    st["low"] = 105
                if w == 2 and seen[2] <= 102:
                    st["high"] = 102
            elif s == "unlock":
                holder = None
            pc[w] += 1
        if not ok_run:
            continue
        total += 1
        if st["low"] > st["high"]:
            bad += 1
    return bad, total


bad0, t0 = run_interleavings(False)
bad1, t1 = run_interleavings(True)
check("F06 without group lock some interleaving breaks low<=high", bad0 > 0, f"{bad0}/{t0} interleavings violate")
check("F06 with group lock no valid interleaving breaks low<=high", bad1 == 0, f"{bad1}/{t1} violate")

# ---------------------------------------------------------------- 4. lease expiry without takeover (F06)
def write_allowed_old(job, token):
    return job["token"] == token

def write_allowed_new(job, token, owner, now, margin=2):
    return job["token"] == token and job["owner"] == owner and job["expires"] > now + margin

job = dict(token=1, owner="A", expires=30)
check("F06 OLD rule lets an expired, un-taken-over worker write", write_allowed_old(job, 1) and job["expires"] < 100)
check("F06 NEW rule rejects expired lease even with no takeover", not write_allowed_new(job, 1, "A", now=100))
check("F06 NEW rule rejects a write that would commit inside the safety margin", not write_allowed_new(job, 1, "A", now=29))
job2 = dict(token=2, owner="B", expires=200)
check("F06 NEW rule rejects stale token after takeover", not write_allowed_new(job2, 1, "A", now=100) and write_allowed_new(job2, 2, "B", now=100))
TTL = 30
check("F06 timing bounds: heartbeat=TTL/3, max tx duration < TTL/3 leaves >= 1 full heartbeat before expiry", TTL / 3 + TTL / 3 < TTL)

# ---------------------------------------------------------------- 5. nested cache revocation (F03)
def exposure(naive, T_MAX=300):
    """Revocation at t=0. Edge entry fetched at t=-1; web ISR refills from the edge at t=290."""
    swr = 60
    edge_fetched, edge_ttl = -1, 300
    deliver_until = edge_fetched + 301 if not naive else None  # absolute expiry stamped by the service
    edge_expires = edge_fetched + edge_ttl + (swr if naive else 0)
    web_fetch = 290
    web_age_at_fetch = web_fetch - edge_fetched
    web_ttl = 300
    if naive:
        web_expires = web_fetch + web_ttl                       # ignores the age already spent at the edge
        stale_if_error = 600                                    # served on provider error
        return max(edge_expires, web_expires + 0), web_expires + stale_if_error
    web_expires = min(web_fetch + web_ttl, deliver_until)       # clamp to the ABSOLUTE expiry
    return max(min(edge_expires, deliver_until), web_expires), web_expires  # stale-if-error = 0 for governed content


naive_last, naive_sie = exposure(True)
new_last, _ = exposure(False)
check("F03 OLD nested caches expose revoked content past the 300 s target", naive_last > 300, f"last served t={naive_last}s (with stale-if-error t={naive_sie}s)")
check("F03 NEW absolute deliverUntil keeps exposure <= 300 s across layers", new_last <= 300, f"last served t={new_last}s")

# ---------------------------------------------------------------- 6. pinned snapshot lineage (F10)
obsA = dict(id="obsA", source="A", value=20)
obsB = dict(id="obsB", source="B", value=21)
precedence = ["A", "B"]
manifest = {"pe_ipo1": "obsA"}
revoked = {"A"}
store = {"obsA": obsA, "obsB": obsB}

def reselect():  # naive: re-run selection after revocation
    for s in precedence:
        if s not in revoked:
            return store["obsA" if s == "A" else "obsB"]

def pinned(manifest, cell):
    o = store[manifest[cell]]
    return None if o["source"] in revoked else o  # withhold, never substitute

naive_v = reselect()["value"]
check("F10 naive re-selection silently substitutes source B after A is revoked", naive_v == 21)
check("F10 pinned manifest withholds instead of substituting", pinned(manifest, "pe_ipo1") is None)

# ---------------------------------------------------------------- 7. sparse refresh (F11)
prior = {"revenue": 500, "eps": 1110}
sparse_response = {"revenue": 500}  # provider omitted eps, documented omission_semantics = unchanged
old_state = {k: sparse_response.get(k, "unavailable") for k in prior}  # revision 2 behaviour
new_state = dict(prior)
for k, v in sparse_response.items():
    new_state[k] = v
check("F11 OLD turns omitted eps into 'unavailable' (loses a real value)", old_state["eps"] == "unavailable")
check("F11 NEW keeps prior eps; omission writes nothing and does not touch last_verified_at", new_state["eps"] == 1110)

# ---------------------------------------------------------------- 8. backfill gaps (F11)
def paginate_offset(source, mutate_after_page, page_size=3):
    out, off, page = [], 0, 0
    while True:
        chunk = source[off:off + page_size]
        if not chunk:
            break
        out += chunk
        off += page_size
        page += 1
        if page == mutate_after_page:
            source.insert(0, "NEW")  # late insert BEHIND the cursor (sorts before everything seen)
    return out

src = ["a", "b", "c", "d", "e", "f", "g"]
got = paginate_offset(list(src), 1)
check("F11 OFFSET paging duplicates a record when an insert lands behind the cursor", got.count("c") == 2, f"got={got}")

def sweep_keyset(source, mutate_after_page, page_size=3, verify=True):
    seen, last, page = [], None, 0
    src = list(source)
    while True:
        chunk = [x for x in sorted(src) if last is None or x > last][:page_size]
        if not chunk:
            break
        seen += chunk
        last = chunk[-1]
        page += 1
        if page == mutate_after_page:
            src.append("A0")  # late insert BEHIND the cursor: sorts before 'a'
    complete_ids = set(seen)
    if verify:  # verification pass over [start, last]: any id not seen => restart
        for _ in range(2):
            missing = set(x for x in src if x <= last) - complete_ids
            if not missing:
                break
            seen += sorted(missing)
            complete_ids |= missing
    return seen, set(src) <= complete_ids

seen, complete = sweep_keyset(src, 1, verify=False)
check("F11 keyset WITHOUT a verification pass misses a late insert behind the cursor", "A0" not in seen)
seen, complete = sweep_keyset(src, 1, verify=True)
check("F11 keyset WITH verification pass catches it; completion check true", "A0" in seen and complete)

# ---------------------------------------------------------------- 9. nested categories (F08)
tree = {"total": ["qib", "nii", "retail"], "nii": ["bnii", "snii"], "qib": ["anchor", "qib_ex_anchor"]}
offered = dict(anchor=30, qib_ex_anchor=20, bnii=10, snii=5, retail=35)
offered["qib"] = offered["anchor"] + offered["qib_ex_anchor"]
offered["nii"] = offered["bnii"] + offered["snii"]
offered["total"] = offered["qib"] + offered["nii"] + offered["retail"]

def descendants(n):
    out = set()
    for c in tree.get(n, []):
        out |= {c} | descendants(c)
    return out

def is_antichain(nodes):
    return not any(b in descendants(a) for a, b in itertools.permutations(nodes, 2))

naive_sum = offered["nii"] + offered["bnii"] + offered["snii"]
check("F08 naive sum of NII+bNII+sNII double counts", naive_sum == 30 and offered["nii"] == 15)
check("F08 {nii,bnii,snii} is NOT an antichain (rejected)", not is_antichain(["nii", "bnii", "snii"]))
leaf_set = ["anchor", "qib_ex_anchor", "bnii", "snii", "retail"]
check("F08 leaf partition is an antichain and sums to the total", is_antichain(leaf_set) and sum(offered[x] for x in leaf_set) == offered["total"])
check("F08 {nii, retail, qib} is also a valid disjoint partition", is_antichain(["nii", "retail", "qib"]) and sum(offered[x] for x in ["nii", "retail", "qib"]) == offered["total"])
check("F08 {qib, anchor} rejected (anchor is inside qib)", not is_antichain(["qib", "anchor"]))

# ---------------------------------------------------------------- 10. exact rounding (F09)
def q(x, s):
    return x.quantize(D(10) ** -s, rounding=ROUND_HALF_EVEN)

def round_exact(n, d, scale):
    """Single rounding from an exact rational using integer arithmetic only (half-even)."""
    num, den = n * 10 ** scale, d
    qt, rem = divmod(abs(num), den)
    twice = 2 * rem
    if twice > den or (twice == den and qt % 2 == 1):
        qt += 1
    return (-qt if (num < 0) != (den < 0) else qt), scale

n, d = 1250001, 10_000_000  # exactly 0.1250001
stored6 = q(D(n) / D(d), 6)  # revision-2 persistence: NUMERIC(18,6)
old_final = q(stored6, 2)
new_i, _ = round_exact(n, d, 2)
new_final = D(new_i) / D(100)
check("F09 OLD double rounding gives 0.12 for 0.1250001", old_final == D("0.12"), f"stored6={stored6}")
check("F09 NEW single rounding from exact state gives 0.13", new_final == D("0.13"))
cases = [(125, 1000, 2, "0.12"), (135, 1000, 2, "0.14"), (-1100, 22200, 2, "-0.05")]
ok = all(D(round_exact(a, b, s)[0]) / D(10 ** s) == D(e) for a, b, s, e in cases)
check("F09 integer half-even matches Decimal at exact halves and negatives", ok)
check("F09 percent -1100/22200*100 at 2dp = -4.95", D(round_exact(-110000, 22200, 2)[0]) / 100 == D("-4.95"))
# even-n median kept exact as a rational
m = (Fraction(1250001, 10_000_000) + Fraction(1250003, 10_000_000)) / 2
check("F09 even-n median is an exact rational before the single rounding", m == Fraction(1250002, 10_000_000))
CR = D(10) ** 9
check("F09 INR conversions preserved: 27,870 crore = 27870000000000 paise; 30,000 crore = 30000000000000",
      int(D("27870") * CR) == 27870000000000 and int(D("30000") * CR) == 30000000000000)

# ---------------------------------------------------------------- 11. final subscription authority (N01)
intraday = [dict(day=3, cutoff="17:00", finality="intraday", n=1), dict(day=3, cutoff="end", finality="intraday", n=2)]
bidding_closed = True
naive_final = intraday[-1] if bidding_closed else None  # 'last observation after close is final'
check("N01 naive rule promotes the last intraday observation to final", naive_final is not None)
explicit = [o for o in intraday if o["finality"] == "final_consolidated"]
check("N01 explicit persisted finality: no observation is final until the source asserts it", explicit == [])

# ---------------------------------------------------------------- 12. acceptance coverage (F13)
path = __file__.rsplit("/", 1)[0] + "/../ACCEPTANCE_CRITERIA.md"
try:
    text = open(path, encoding="utf-8").read()
    defined = re.findall(r"^\| ([A-Z]-\d\d) \|", text, re.M)
    check("F13 acceptance IDs are unique", len(defined) == len(set(defined)), f"{len(defined)} ids")
    pm = text.split("## Phase map")[1].split("## Cross-cutting")[0]
    rows = [r for r in pm.splitlines() if r.startswith("| **2")]
    per_phase = {}
    for r in rows:
        phase = re.search(r"\*\*(2[A-D])", r).group(1)
        cells = r.split("|")
        ids_cell = cells[-2]
        toks = [t.strip() for t in ids_cell.split(",")]
        out = []
        for t in toks:
            m = re.match(r"^([A-Z])-(\d\d)\.\.\1-(\d\d)$", t)
            if m:
                out += [f"{m.group(1)}-{n:02d}" for n in range(int(m.group(2)), int(m.group(3)) + 1)]
            elif re.match(r"^[A-Z]-\d\d$", t):
                out.append(t)
            else:
                out.append("BAD:" + t)
        per_phase[phase] = out
    allm = [x for v in per_phase.values() for x in v]
    check("F13 phase map has no malformed tokens", not [x for x in allm if x.startswith("BAD")])
    check("F13 every acceptance ID has exactly one first phase", sorted(allm) == sorted(defined),
          f"missing={sorted(set(defined) - set(allm))[:5]} dup/extra={sorted(set(allm) - set(defined))[:5]}")
    check("F13 phase partition: 2A has DB/domain/ingestion tests; 2B has API/cache/web; 2C=C-series; 2D=D-series",
          all(x[0] == "C" for x in per_phase["2C"]) and all(x[0] == "D" for x in per_phase["2D"])
          and all(x[0] in "BTRZ" for x in per_phase["2B"]) and any(x.startswith("K-") for x in per_phase["2A"])
          and any(x.startswith("B-") for x in per_phase["2B"]),
          str({k: len(v) for k, v in per_phase.items()}))
    api_in_2a = [x for x in per_phase["2A"] if x in ("B-01", "B-02", "Z-01", "Z-02", "Z-03", "Z-07", "R-03", "R-12", "R-13")]
    check("F13 no API/ETag/browser test is scheduled before 2B", not api_in_2a, str(api_in_2a))
    check("F13 T-11 (canonical content reproducibility) is a 2B test needing the compare API", "T-11" in per_phase["2B"])
except (FileNotFoundError, IndexError) as e:
    check("F13 acceptance file and phase map present", False, str(e))

failed = [n for n, ok, _ in RESULTS if not ok]
print(f"\n{len(RESULTS) - len(failed)}/{len(RESULTS)} checks passed")
sys.exit(1 if failed else 0)
