# /// script
# requires-python = ">=3.11"
# dependencies = ["pypdfium2"]
# ///
"""Recompute every check from the printed values and compare with the answer keys.

It shares no code with generate.py, so a mistake in one shows up here.
Run:  uv run test-bills/verify.py
"""
import json, sys
from collections import Counter, defaultdict
from datetime import date
from pathlib import Path

import pypdfium2 as pdfium

HERE = Path(__file__).parent
VAGUE = ("miscellaneous", "other charges", "sundry", "service charge")


def run(b):
    """Return {(check, line number or None)} for one bill."""
    f, L, h, t = set(), b["lines"], b["header"], b["totals"]
    start, end = date.fromisoformat(h["admitted"]), date.fromisoformat(h["discharged"]); nights = (end - start).days
    seen, rates, room_rate, sums, nights_used = set(), defaultdict(Counter), {}, Counter(), {}
    for l in L:
        if l["section"] == "Pharmacy": rates[l["item"]][l["rate"]] += 1
    room_days = sum(l["qty"] for l in L if l["section"] == "Room charges")
    for l in L:
        n, s = l["no"], l["section"]; sums[s] += l["amount"]
        if l["qty"] * l["rate"] != l["amount"]: f.add(("CAL-01", n))
        k = (l["item"], l["date"], l["end_date"], l["qty"], l["rate"])
        if k in seen: f.add(("DUP-01", n))
        seen.add(k)
        if not start <= date.fromisoformat(l["date"]) <= end: f.add(("LOS-03", n))
        if l["mrp"] and l["rate"] > l["mrp"]: f.add(("RX-01" if s == "Pharmacy" else "CON-04", n))
        if s == "Pharmacy" and l["rate"] > min(rates[l["item"]]): f.add(("RX-03", n))
        if "per day" in l["item"] and l["qty"] > nights + 1: f.add(("DAILY-EXCESS", n))
        if any(v in l["item"].lower() for v in VAGUE): f.add(("UNEXPLAINED", n))
        if s == "Room charges":
            if room_rate.setdefault(l["item"], l["rate"]) != l["rate"]: f.add(("RM-02", n))
            for d in range(date.fromisoformat(l["date"]).toordinal(), date.fromisoformat(l["end_date"]).toordinal() + 1):
                if d in nights_used: f.add(("ROOM-OVERLAP", n))
                nights_used[d] = n
            if room_days > nights + 1 and "Ward" in l["item"]: f.add(("LOS-01", n))
    if any(sums[s] != v for s, v in b["subtotals"].items()): f.add(("CAL-02", None))
    if sum(b["subtotals"].values()) != t["gross"]: f.add(("CAL-03", None))
    if abs(t["gross"] * t["discount_percent"] / 100 - t["discount"]) > 1: f.add(("CAL-04", None))
    if sum(r["amount"] for r in t["receipts"]) != t["advance_credited"]: f.add(("CAL-06", None))
    if t["net"] - t["advance_credited"] != t["balance"]: f.add(("CAL-07", None))
    return f


def rupees(p):
    s = str(p // 100); a, z = s[:-3], s[-3:]
    while a: z, a = a[-2:] + "," + z, a[:-2]
    return f"{z}.{p % 100:02d}"


bad, per, kinds, pages, clean, lines = 0, Counter(), Counter(), [], 0, 0
for p in sorted((HERE / "answers").glob("*.json")):
    b = json.loads(p.read_text()); got = run(b); want = {(k["check"], k.get("line")) for k in b["expected_findings"]}
    diff = {x for x in got ^ want if x[0] not in b["may_also_flag"]}
    if diff: bad += 1; print("MISMATCH", b["bill"], "found only:", got - want, "key only:", want - got)
    for name in b["files"]:
        if not (HERE / "bills" / name).is_file(): bad += 1; print("MISSING", name)
    if b["kind"] == "pdf":    # the printed page must show what the key says
        doc = pdfium.PdfDocument(HERE / "bills" / b["files"][0]); text = [pg.get_textpage().get_text_bounded() for pg in doc]
        for l in b["lines"]:
            if l["item"] not in text[l["page"] - 1] or rupees(l["amount"]) not in text[l["page"] - 1]: bad += 1; print("NOT PRINTED", b["bill"], l["no"])
    per.update({k["check"] for k in b["expected_findings"]}); kinds[b["kind"]] += 1; pages.append(b["pages"]); clean += not want; lines += len(b["lines"])
print(f"{len(pages)} bills, {clean} with no errors, {lines} lines, {sum(pages)} pages, {min(pages)} to {max(pages)} pages each"); print(dict(kinds))
print("Bills containing each error:", dict(sorted(per.items())))
print("FAILED" if bad else "All answer keys agree with the recomputed checks."); sys.exit(bool(bad))
