#!/usr/bin/env python3
"""
Generates the FULL synthetic API examples in ./api_examples/*.json and validates every
one against the contract rules in docs/stage-2/API_CONTRACTS.md. Not application code;
standard library only. Run: python3 -I api_examples.py   (exit 0 = all examples valid).
All names, ids and figures are invented. Synthetic ids are UUIDv5 in a reserved namespace.
"""
import hashlib
import json
import os
import re
import sys
import uuid

OUT = os.path.join(os.path.dirname(os.path.abspath(__file__)), "api_examples")
SYN_NS = uuid.UUID("0a1b2c3d-0000-5000-8000-00000000fade")
GEN = "2026-11-12T09:00:00+05:30"
SRC_ID = "src_synthetic_a"
SOURCES = {SRC_ID: {"name": "Synthetic fixture source (invented)", "kind": "synthetic", "attribution": None, "url": None}}
STATUS = {"announced", "upcoming", "open", "suspended", "closed", "postponed", "withdrawn", "listed", "unknown"}
CLASSES = {"official_disclosure", "confirmed_result", "third_party_observation", "unofficial_indicator"}
AUTH = {"regulator", "exchange", "registrar", "issuer_filing", "vendor_derived", "aggregator", "operator_extract"}
STATES = {"available", "not_disclosed", "not_applicable", "unavailable", "withheld_by_licence"}
OUTCOMES = {"value", "unavailable", "not_applicable", "not_meaningful", "invalid", "withheld_by_licence"}
DATE_RE = re.compile(r"^\d{4}-\d{2}-\d{2}$")
INSTANT_RE = re.compile(r"^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}:\d{2}[+-]\d{2}:\d{2}$")
AMOUNT_RE = re.compile(r"^-?(0|[1-9][0-9]*)$")
DEC_RE = re.compile(r"^-?(0|[1-9][0-9]*)(\.[0-9]+)?$")
MAX_SAFE = 2 ** 53 - 1
ERRORS = []


def err(where, msg):
    ERRORS.append(f"{where}: {msg}")


def ipo_id(slug):
    return str(uuid.uuid5(SYN_NS, slug))


def indian(n):
    s = str(int(n))
    if len(s) <= 3:
        return s
    head, tail = s[:-3], s[-3:]
    parts = []
    while len(head) > 2:
        parts.insert(0, head[-2:])
        head = head[:-2]
    if head:
        parts.insert(0, head)
    return ",".join(parts) + "," + tail


def price(p):
    return {"paise": p, "display": f"₹{p // 100:,}.{p % 100:02d}"}


def amount_cr(crore):
    paise = int(crore) * 10 ** 9
    return {"paise": str(paise), "display": f"₹{indian(crore)} crore"}


def ratio(v, scale, unit):
    return {"value": v, "scale": scale, "unit": unit}


def prov(cls="official_disclosure", auth="exchange", cert=None, fin=None, vfrom="2027-01-05", prec="date",
         vto=None, pub="2027-01-05T18:00:00+05:30", ver="2026-11-12T08:45:00+05:30", stale=False, src=(SRC_ID,)):
    return {"class": cls, "authority": auth, "certainty": cert, "finality": fin,
            "valid": {"from": vfrom, "precision": prec, "to": vto}, "publishedAt": pub,
            "lastVerifiedAt": ver, "stale": stale, "sourceIds": list(src)}


NULL_PROV = {"class": None, "authority": None, "certainty": None, "finality": None, "valid": None,
             "publishedAt": None, "lastVerifiedAt": None, "stale": None, "sourceIds": []}


def avail(value, **kw):
    return {"state": "available", "value": value, **prov(**kw), "reason": None, "note": None}


def stored_absent(state, reason=None, **kw):
    return {"state": state, "value": None, **prov(**kw), "reason": reason, "note": None}


def no_obs(reason="no_observation"):
    return {"state": "unavailable", "value": None, **NULL_PROV, "reason": reason, "note": None}


def withheld():
    return {"state": "withheld_by_licence", "value": None, **NULL_PROV, "reason": None, "note": None}


def meta(**extra):
    m = {"dataMode": "synthetic", "generatedAt": GEN, "rightsEpoch": 17, "selectionPolicy": "sel-1",
         "deliverUntil": "2026-11-12T09:05:00+05:30", "sources": SOURCES, "disclaimers": ["synthetic_data", "past_performance"]}
    m.update(extra)
    return m


def status(v="upcoming", stage=None, unc=False, prec="date"):
    return {"value": v, "postCloseStage": stage, "transitionUncertain": unc, "statusPrecision": prec,
            "rule": "status-v3", "reasons": []}


def list_item(slug, name, board, st, open_d, close_d, list_d, high, size_cr):
    return {"id": ipo_id(slug), "slug": slug, "name": name, "board": board, "exchanges": ["NSE", "BSE"] if board == "mainboard" else ["NSE_EMERGE"],
            "status": st,
            "openDate": avail(open_d, cert="confirmed", vfrom="2026-12-01") if open_d else stored_absent("not_disclosed", vfrom="2026-12-01"),
            "closeDate": avail(close_d, cert="confirmed", vfrom="2026-12-01") if close_d else stored_absent("not_disclosed", vfrom="2026-12-01"),
            "listingDate": avail(list_d, cert="tentative", vfrom="2026-12-01") if list_d else stored_absent("not_disclosed", vfrom="2026-12-01"),
            "priceBandHigh": avail(price(high), vfrom="2026-12-01") if high else no_obs(),
            "issueSize": avail(amount_cr(size_cr), vfrom="2026-12-01") if size_cr else withheld()}


def put(name, obj):
    os.makedirs(OUT, exist_ok=True)
    with open(os.path.join(OUT, name), "w", encoding="utf-8") as f:
        json.dump(obj, f, ensure_ascii=False, indent=2, sort_keys=True)
        f.write("\n")
    return obj


EX = {}

# ---- 1. list (sorted by openDate desc, nulls last, ties by id asc)
items = [
    list_item("synthetic-example-industries-2027", "Example Industries Ltd (illustrative)", "mainboard", status("upcoming"), "2027-01-12", "2027-01-14", "2027-01-19", 22200, 27870),
    list_item("synthetic-sample-components-2026", "Sample Components Ltd (illustrative)", "mainboard", status("listed", "trading_confirmed", prec="instant"), "2026-12-02", "2026-12-04", "2026-12-09", 15000, 30000),
    list_item("synthetic-model-foods-2027", "Model Foods Ltd (illustrative)", "sme", status("announced"), None, None, None, None, None),
]
EX["ipos.list.json"] = put("ipos.list.json", {"data": items, "meta": meta(page=1, pageSize=20, total=3, totalExact=True, withheldCount=0, sort="openDate", dir="desc", dataCutoff=48211)})

# ---- 2. detail
low, high = 20000, 22200
detail = {
    "id": ipo_id("synthetic-example-industries-2027"), "slug": "synthetic-example-industries-2027",
    "name": "Example Industries Ltd (illustrative)", "board": "mainboard", "exchanges": ["NSE", "BSE"], "issueMethod": "book_built",
    "sector": avail("synthetic_sector_a", vfrom="2026-12-01"),
    "status": status("upcoming"),
    "dates": {k: avail(v, cert=c, vfrom="2026-12-01") for k, v, c in [("open", "2027-01-12", "confirmed"), ("close", "2027-01-14", "confirmed"), ("allotment", "2027-01-15", "tentative"), ("refund", "2027-01-16", "tentative"), ("dematCredit", "2027-01-16", "tentative"), ("listing", "2027-01-19", "tentative")]},
    "priceBand": {"low": avail(price(low), vfrom="2026-12-01"), "high": avail(price(high), vfrom="2026-12-01"), "finalIssuePrice": stored_absent("not_disclosed", vfrom="2026-12-01")},
    "lot": {"shares": avail(67, vfrom="2026-12-01"), "minLots": avail(1, vfrom="2026-12-01"),
            "minInvestment": {**avail({"paise": str(67 * high), "display": "₹14,874.00"}), "note": "At upper band"}},
    "structure": {"freshAmount": avail(amount_cr(20000), vfrom="2026-12-01"), "ofsAmount": avail(amount_cr(7870), vfrom="2026-12-01"),
                  "totalAmount": avail(amount_cr(27870), vfrom="2026-12-01"), "postIssueShares": avail(150000000, vfrom="2026-12-01")},
    "subscriptionSummary": {"total": no_obs()},
    "listing": [],
    "documents": [{"kind": "rhp", "url": "https://www.sebi.gov.in/example-synthetic-rhp", "publishedOn": "2027-01-05", "sourceId": SRC_ID}],
}
detail["lot"]["minInvestment"]["value"] = {"paise": str(67 * high), "display": "₹14,874.00"}
EX["ipo.detail.json"] = put("ipo.detail.json", {"data": detail, "meta": meta()})

# ---- 3. subscription (NII subtotal with bNII/sNII children; anchor inside QIB)
def sub_cell(code, label, role, parent, offered, bid, times, fin, cutoff, day, basis="category_allocation"):
    p = dict(cls="third_party_observation" if fin == "provisional" else "confirmed_result", auth="exchange" if fin == "final" else "vendor_derived",
             fin=fin, vfrom=cutoff, prec="instant", pub=cutoff)
    return {"categoryCode": code, "bidDay": day, "cutoff": cutoff, "offeredBasis": basis, "consolidationBasis": "exchange_consolidated",
            "sharesOffered": avail(offered, **p), "sharesBid": avail(bid, **p),
            "times": avail(ratio(times, 2, "times"), **p)}

cats = [
    {"code": "qib", "sourceLabel": "Qualified Institutional Buyers", "aggregationRole": "subtotal", "parentCode": "total"},
    {"code": "anchor", "sourceLabel": "Anchor Investors", "aggregationRole": "leaf", "parentCode": "qib"},
    {"code": "qib_ex_anchor", "sourceLabel": "QIB (excluding anchor)", "aggregationRole": "leaf", "parentCode": "qib"},
    {"code": "nii", "sourceLabel": "Non-Institutional Investors", "aggregationRole": "subtotal", "parentCode": "total"},
    {"code": "bnii", "sourceLabel": "bNII (above ₹10 lakh)", "aggregationRole": "leaf", "parentCode": "nii"},
    {"code": "snii", "sourceLabel": "sNII (₹2 lakh to ₹10 lakh)", "aggregationRole": "leaf", "parentCode": "nii"},
    {"code": "retail_individual", "sourceLabel": "Retail Individual Investors", "aggregationRole": "leaf", "parentCode": "total"},
]
D3 = "2027-01-14T17:00:00+05:30"
matrix = [
    sub_cell("qib_ex_anchor", "QIB (excluding anchor)", "leaf", "qib", 20000000, 2000000000, "100.00", "provisional", D3, 3, "category_ex_anchor"),
    sub_cell("bnii", "bNII", "leaf", "nii", 10000000, 1234567800, "123.46", "provisional", D3, 3),
    sub_cell("snii", "sNII", "leaf", "nii", 5000000, 250000000, "50.00", "provisional", D3, 3),
    sub_cell("retail_individual", "RII", "leaf", "total", 35000000, 70000000, "2.00", "provisional", D3, 3),
]
sub = {"data": {"scheme": {"schemeId": "scheme_syn_mainboard_nse_v1", "board": "mainboard", "exchange": "NSE", "basis": "effective_period", "label": "Synthetic Mainboard scheme v1 (invented)"},
                "partitions": {"top_level": ["qib", "nii", "retail_individual"], "leaf": ["anchor", "qib_ex_anchor", "bnii", "snii", "retail_individual"]},
                "categories": cats, "matrix": matrix,
                "finalFigure": {"state": "unavailable", "reason": "no_observation", "note": "No source has asserted finality; the latest cut-off above is provisional"}},
       "meta": meta()}
sub["data"]["finalFigure"] = no_obs()
EX["subscription.json"] = put("subscription.json", sub)

# ---- 4. price bands (segments)
pb = {"data": {"segments": [
    {"validFrom": "2026-12-01", "validTo": "2026-12-20", "low": avail(price(19000), vfrom="2026-12-01"), "high": avail(price(21000), vfrom="2026-12-01")},
    {"validFrom": "2026-12-20", "validTo": None, "low": avail(price(low), vfrom="2026-12-20"), "high": avail(price(high), vfrom="2026-12-20")}],
    "finalIssuePrice": stored_absent("not_disclosed", vfrom="2026-12-01")}, "meta": meta()}
EX["price-bands.json"] = put("price-bands.json", pb)

# ---- 5. financials
def fin_row(end, basis, rev_cr, eps_state):
    return {"periodEnd": end, "periodKind": "fy", "months": 12, "basis": basis, "restated": True,
            "revenue": avail(amount_cr(rev_cr), cls="official_disclosure", auth="issuer_filing", fin="final", vfrom=end),
            "pat": avail({"paise": "-150000000000", "display": "-₹150 crore"}, auth="issuer_filing", fin="final", vfrom=end),
            "epsDiluted": avail(price(1110), auth="issuer_filing", fin="final", vfrom=end) if eps_state else stored_absent("not_disclosed", auth="issuer_filing", vfrom=end)}
EX["financials.json"] = put("financials.json", {"data": {"periods": [fin_row("2026-03-31", "consolidated", 12000, True), fin_row("2025-03-31", "standalone", 9000, False)]}, "meta": meta()})

# ---- 6. gmp (synthetic series; unofficial)
gp = dict(cls="unofficial_indicator", auth="aggregator", vprec="instant")
def gmp_pt(at, v):
    return {"effectiveAt": at, "gmp": avail({"paise": v, "display": f"₹{v // 100}.{v % 100:02d}" if v >= 0 else f"-₹{abs(v) // 100}.{abs(v) % 100:02d}"}, cls="unofficial_indicator", auth="aggregator", vfrom=at, prec="instant", pub=at)}
EX["gmp.json"] = put("gmp.json", {"data": {"series": [gmp_pt("2027-01-11T18:00:00+05:30", 1500), gmp_pt("2027-01-10T18:00:00+05:30", -200)]},
                                  "meta": meta(nextCursor=None, disclaimers=["gmp_unofficial", "synthetic_data"])})

# ---- 7. revisions (includes a withheld entry; keyset cursor)
EX["revisions.json"] = put("revisions.json", {"data": [
    {"fieldId": "price_band.high", "revisionNo": 3, "changeKind": "update", "validFrom": "2026-12-20", "publishedAt": "2026-12-20T09:00:00+05:30", "ingestedAt": "2026-12-20T09:05:00+05:30",
     "previous": avail(price(21000), vfrom="2026-12-01"), "current": avail(price(22200), vfrom="2026-12-20")},
    {"fieldId": "event.close", "revisionNo": 2, "changeKind": "correction", "validFrom": None, "publishedAt": None, "ingestedAt": "2026-12-18T10:00:00+05:30",
     "previous": withheld(), "current": withheld()}],
    "meta": meta(nextCursor="c_v1_0000a3f0", cursorExpiresAt="2026-11-12T09:10:00+05:30")})

# ---- 8/9. compare: canonical content hash over canonical parts only
def canon(cells, descriptor):
    return json.dumps({"descriptor": descriptor, "cells": cells}, sort_keys=True, separators=(",", ":"), ensure_ascii=False)

id_a, id_b = ipo_id("synthetic-example-industries-2027"), ipo_id("synthetic-sample-components-2026")
desc = {"selectionPolicy": "sel-1", "metricRegistry": "mr-1", "dataCutoff": 48211, "validAt": GEN, "knownAt": None, "knowledgeBasis": None, "headlineExchangePolicy": "headline-1"}
cells_a = [
    {"ipoId": id_a, "outcome": "value", "period": "FY2026", "basis": "consolidated", "inputs": [{"factIdentityId": "fi_0001", "revisionNo": 2}],
     "field": avail(ratio("20.00", 2, "times"), cls="official_disclosure", auth="issuer_filing")},
    {"ipoId": id_b, "outcome": "not_meaningful", "reason": "eps_not_positive", "period": "FY2025", "basis": "standalone", "inputs": [{"factIdentityId": "fi_0002", "revisionNo": 1}],
     "field": {**avail(price(0), auth="issuer_filing"), "note": "EPS = 0 (a real reported zero)"}},
]
rows = [{"fieldId": "pe_upper_band", "group": "valuation", "label": "P/E at upper price band", "unit": "times", "scale": 2, "asOfRule": "offer_time",
         "comparable": False, "comparabilityReasons": ["different_fiscal_year", "different_accounting_basis"], "cells": cells_a}]
h = hashlib.sha256(canon(cells_a, desc).encode()).hexdigest()
dyn = {"data": {"ipos": [{"id": id_a, "name": "Example Industries Ltd (illustrative)"}, {"id": id_b, "name": "Sample Components Ltd (illustrative)"}], "rows": rows},
       "meta": meta(mode="dynamic", snapshot={**desc, "contentHash": "sha256:" + h}, disclaimers=["no_recommendation", "synthetic_data"])}
EX["compare.dynamic.json"] = put("compare.dynamic.json", dyn)

pinned_cells = [dict(c) for c in cells_a]
pinned_cells[0] = {**cells_a[0], "outcome": "withheld_by_licence", "field": withheld()}  # source revoked after pinning
pinned_cells[0].pop("reason", None)
# canonical hash is over the cells that are still readable (the withheld cell is listed separately)
readable_cells = [cells_a[1]]
h2 = hashlib.sha256(canon(readable_cells, desc).encode()).hexdigest()
pin = {"data": {"snapshotId": "snap_" + h[:16], "ipos": dyn["data"]["ipos"],
                "rows": [{**rows[0], "cells": pinned_cells}], "withheldCells": [{"fieldId": "pe_upper_band", "ipoId": id_a}]},
       "meta": meta(mode="pinned", rightsEpoch=19, snapshot={**desc, "contentHash": "sha256:" + h2, "hashScope": "readable_cells_only"},
                    disclaimers=["no_recommendation", "synthetic_data"])}
EX["compare.pinned.json"] = put("compare.pinned.json", pin)
EX["_canon_dynamic"] = (cells_a, desc, h)
EX["_canon_pinned"] = (readable_cells, desc, h2)

# ---- 10. registry
EX["compare.fields.json"] = put("compare.fields.json", {"data": [
    {"fieldId": "pe_upper_band", "group": "valuation", "label": "P/E at upper price band", "unit": "times", "scale": 2, "asOfRule": "offer_time",
     "definition": "Upper price band divided by diluted EPS of the latest full-year restated financials known at the offer instant",
     "comparabilityRule": "same accounting basis, same fiscal year, 12-month periods, EPS > 0", "roundingMode": "half_even", "undefinedOutcomes": ["unavailable", "not_meaningful"]},
    {"fieldId": "listing_gain_open", "group": "listing", "label": "Listing gain at open", "unit": "percent", "scale": 2, "asOfRule": "at_listing",
     "definition": "(listing open − final issue price) / final issue price × 100, raw prices, named exchange",
     "comparabilityRule": "same exchange policy", "roundingMode": "half_even", "undefinedOutcomes": ["unavailable", "not_meaningful"]}], "meta": meta()})

# ---- 11/12. stats
cov = {"nCohort": 5, "nIncluded": 3, "excluded": {"unavailable": 1, "withheld_by_licence": 0, "not_meaningful": 1, "not_applicable": 0}}
EX["stats.subscription.json"] = put("stats.subscription.json", {"data": {"board": "mainboard", "fromYear": 2026, "toYear": 2026, "category": "bnii", "schemeFamily": "mainboard_v1",
                                                                         "median": avail(ratio("11.25", 2, "times"), cls="third_party_observation", auth="vendor_derived", fin="final", vfrom="2026-01-01"), "coverage": cov, "smallSample": True}, "meta": meta()})
EX["stats.listing.json"] = put("stats.listing.json", {"data": {"board": "mainboard", "fromYear": 2026, "toYear": 2026, "metric": "gain_open", "exchangePolicy": "headline-1",
                                                                "median": avail(ratio("11.25", 2, "percent"), cls="confirmed_result", auth="exchange", fin="final", vfrom="2026-01-01"),
                                                                "shareAboveIssuePrice": avail(ratio("66.67", 2, "percent"), cls="confirmed_result", auth="exchange", fin="final", vfrom="2026-01-01"), "coverage": cov, "smallSample": True}, "meta": meta()})

# ---- 13/14. sources + health + errors
EX["sources.json"] = put("sources.json", {"data": [{"sourceId": SRC_ID, "name": "Synthetic fixture source (invented)", "kind": "synthetic", "attribution": None,
                                                    "coverage": [{"board": "mainboard", "year": 2026, "family": "subscription", "expectedCount": 5, "receivedCount": 5, "completeness": "complete", "completedAt": "2026-11-12T08:00:00+05:30"},
                                                                 {"board": "sme", "year": 2026, "family": "subscription", "expectedCount": None, "receivedCount": 2, "completeness": "unknown", "completedAt": None}]}], "meta": meta()})
EX["health.live.json"] = put("health.live.json", {"status": "ok"})
EX["health.ready.json"] = put("health.ready.json", {"status": "ready", "rightsState": "ok", "rightsEpoch": 17})
EX["errors.json"] = put("errors.json", [
    {"type": "https://ipostat.invalid/problems/page-out-of-range", "title": "Page out of range", "status": 400, "detail": "page × pageSize must not exceed 1000.", "instance": "req_8f3a", "errors": [{"param": "page", "code": "depth_cap"}]},
    {"type": "https://ipostat.invalid/problems/cursor-expired", "title": "Cursor expired", "status": 410, "detail": "Restart the listing without a cursor.", "instance": "req_8f3b"},
    {"type": "https://ipostat.invalid/problems/rights-unavailable", "title": "Rights state unavailable", "status": 503, "detail": "Data cannot be served right now.", "instance": "req_8f3c"},
    {"type": "https://ipostat.invalid/problems/snapshot-unavailable", "title": "Snapshot unavailable", "status": 410, "detail": "The pinned snapshot has expired.", "instance": "req_8f3d"}])

# =============================== validation ===============================
def walk_fields(node, where, found, srcs):
    if isinstance(node, dict):
        if "state" in node and "sourceIds" in node and "class" in node:
            found.append((where, node))
        for k, v in node.items():
            walk_fields(v, f"{where}.{k}", found, srcs)
    elif isinstance(node, list):
        for i, v in enumerate(node):
            walk_fields(v, f"{where}[{i}]", found, srcs)


def check_money(where, v):
    if isinstance(v, dict) and "paise" in v and "display" in v:
        p = v["paise"]
        if isinstance(p, str):
            if not AMOUNT_RE.match(p) or abs(int(p)) > 10 ** 17:
                err(where, f"amount paise invalid: {p}")
            m = re.match(r"^(-?)₹([\d,]+) crore$", v["display"])
            if m:
                crore = int(m.group(2).replace(",", ""))
                if int(p) != (-1 if m.group(1) else 1) * crore * 10 ** 9:
                    err(where, f"display '{v['display']}' != paise {p}")
        elif isinstance(p, int) and not isinstance(p, bool):
            if abs(p) > MAX_SAFE:
                err(where, "price paise exceeds safe integer")
        else:
            err(where, f"paise has wrong type {type(p).__name__}")
    elif isinstance(v, dict) and set(v) == {"value", "scale", "unit"}:
        if not DEC_RE.match(v["value"]) or (len(v["value"].split(".")[1]) if "." in v["value"] else 0) != v["scale"] or v["unit"] not in ("times", "percent"):
            err(where, f"ratio invalid: {v}")


def validate_field(where, f, srcs):
    st = f["state"]
    if st not in STATES:
        err(where, f"bad state {st}")
        return
    has_val = f.get("value") is not None
    if (st == "available") != has_val:
        err(where, "value present iff state=available violated")
    if st == "withheld_by_licence":
        if any(f[k] not in (None, []) for k in ("class", "authority", "certainty", "finality", "valid", "publishedAt", "lastVerifiedAt", "stale", "reason", "note")) or f["sourceIds"] != []:
            err(where, "withheld field leaks provenance/hints")
        return
    has_prov = f["class"] is not None
    if st == "available" and not has_prov:
        err(where, "available field missing provenance")
    if has_prov:
        if f["class"] not in CLASSES or f["authority"] not in AUTH:
            err(where, "bad class/authority")
        if not f["sourceIds"] or any(s not in srcs for s in f["sourceIds"]):
            err(where, "sourceIds must be non-empty and resolve in meta.sources")
        v = f.get("value")
        is_time = isinstance(v, str) and (DATE_RE.match(v) or INSTANT_RE.match(v))
        if is_time and f["certainty"] not in ("confirmed", "tentative", "estimated"):
            err(where, "date-valued field needs date_certainty")
        if f["class"] == "confirmed_result" and f["finality"] != "final":
            err(where, "confirmed_result requires finality=final")
        if f["finality"] == "final" and f["authority"] == "exchange" and f["class"] not in ("confirmed_result", "official_disclosure"):
            err(where, "exchange final must be confirmed_result/official_disclosure")
    else:
        if f["sourceIds"] != [] or st != "unavailable" or f["reason"] != "no_observation" and f["reason"] not in ("scheme_unresolved", "not_yet_valid", "retracted_by_source", "input_rights"):
            err(where, "no-observation field must be unavailable with a reason and empty sourceIds")
    if v_is_money(f.get("value")):
        check_money(where, f["value"])


def v_is_money(v):
    return isinstance(v, dict)


def collect_all_sources(obj):
    ids = set()
    def rec(n):
        if isinstance(n, dict):
            if "sourceIds" in n and isinstance(n["sourceIds"], list):
                ids.update(n["sourceIds"])
            for v in n.values():
                rec(v)
        elif isinstance(n, list):
            for v in n:
                rec(v)
    rec(obj)
    return ids


for name, doc in list(EX.items()):
    if name.startswith("_") or name in ("errors.json", "health.live.json", "health.ready.json"):
        continue
    srcs = set(doc["meta"]["sources"])
    if doc["meta"]["dataMode"] not in ("synthetic", "licensed"):
        err(name, "bad dataMode")
    if not doc["meta"].get("deliverUntil") or not INSTANT_RE.match(doc["meta"]["deliverUntil"]):
        err(name, "meta.deliverUntil missing")
    found = []
    walk_fields(doc["data"], name, found, srcs)
    if not found and name not in ("compare.fields.json", "sources.json"):
        err(name, "no Field objects found")
    for where, f in found:
        validate_field(where, f, srcs)
    for sid in collect_all_sources(doc["data"]):
        if sid not in srcs:
            err(name, f"unresolved source {sid}")

# list rules
lst = EX["ipos.list.json"]
if lst["meta"]["page"] * lst["meta"]["pageSize"] > 1000:
    err("list", "depth cap")
for it in lst["data"]:
    if it["status"]["value"] not in STATUS:
        err("list", "bad status")
    if it["id"] != ipo_id(it["slug"]):
        err("list", "synthetic id is not the reserved-namespace UUIDv5")
    if not it["slug"].startswith("synthetic-") or not it["name"].endswith("(illustrative)"):
        err("list", "synthetic naming rule")
keys = []
for it in lst["data"]:
    od = it["openDate"]["value"] if it["openDate"]["state"] == "available" else None
    keys.append((od is None, "" if od is None else "".join(chr(255 - ord(c)) for c in od), it["id"]))  # desc by date, nulls last, id asc
if keys != sorted(keys):
    err("list", "not ordered by openDate desc, nulls last, id asc")

# subscription rules: antichain partitions and finality
sd = EX["subscription.json"]["data"]
parent = {c["code"]: c["parentCode"] for c in sd["categories"]}
def anc(c):
    out = set()
    while parent.get(c):
        c = parent[c]
        out.add(c)
    return out
for pname, members in sd["partitions"].items():
    for a in members:
        for b in members:
            if a != b and a in anc(b):
                err("subscription", f"partition {pname} not an antichain: {a} ancestor of {b}")
for cell in sd["matrix"]:
    if cell["sharesBid"]["finality"] != "provisional" and cell["sharesBid"]["authority"] != "exchange":
        err("subscription", "final without exchange authority labelled wrongly")
if sd["finalFigure"]["state"] == "available":
    err("subscription", "last intraday must not be final")

# compare rules + canonical hash
for nm in ("compare.dynamic.json", "compare.pinned.json"):
    d = EX[nm]
    for r in d["data"]["rows"]:
        if r["comparable"] is False and not r["comparabilityReasons"]:
            err(nm, "comparable=false without reasons")
        for c in r["cells"]:
            if c["outcome"] not in OUTCOMES:
                err(nm, "bad outcome")
            if c["outcome"] == "value" and c["field"]["state"] != "available":
                err(nm, "value cell not available")
            if c["outcome"] == "withheld_by_licence" and c["field"]["state"] != "withheld_by_licence":
                err(nm, "withheld cell mismatch")
for key, nm in (("_canon_dynamic", "compare.dynamic.json"), ("_canon_pinned", "compare.pinned.json")):
    cells, desc_, h_ = EX[key]
    if "sha256:" + hashlib.sha256(canon(cells, desc_).encode()).hexdigest() != EX[nm]["meta"]["snapshot"]["contentHash"]:
        err(nm, "contentHash does not match canonical content")
# mutable metadata must not affect the hash
cells, desc_, h_ = EX["_canon_dynamic"]
mut = json.loads(json.dumps(EX["compare.dynamic.json"]))
mut["meta"]["generatedAt"] = "2030-01-01T00:00:00+05:30"
mut["meta"]["rightsEpoch"] = 99
if hashlib.sha256(canon(cells, desc_).encode()).hexdigest() != h_:
    err("compare", "hash changed with mutable metadata")

# error catalogue
for e in EX["errors.json"]:
    if not e["type"].startswith("https://ipostat.invalid/problems/") or not {"title", "status", "detail", "instance"} <= set(e):
        err("errors", "problem+json shape")

# money vectors
for crore, paise in ((27870, "27870000000000"), (30000, "30000000000000")):
    if amount_cr(crore)["paise"] != paise:
        err("money", f"{crore} crore != {paise}")
bad = {"paise": "278700000000000", "display": "₹27,870 crore"}
before = len(ERRORS)
check_money("negative-test", bad)
if len(ERRORS) == before:
    err("money", "the wrong revision-1 pair was NOT rejected")
else:
    ERRORS.pop()  # expected rejection

n_files = len([f for f in os.listdir(OUT) if f.endswith(".json")])
if ERRORS:
    print("FAIL")
    for e in ERRORS:
        print(" -", e)
    sys.exit(1)
print(f"OK: {n_files} example files generated and validated (field unions, money, ordering, partitions, hashes, errors)")
