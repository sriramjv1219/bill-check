# /// script
# requires-python = ">=3.11"
# dependencies = ["pypdfium2"]
# ///
"""Recompute every check from the printed values and compare with the answer keys.

It shares no code with the generators or the app, so a mistake in one shows up here.
The rules are those of docs/features/F3-see-what-to-question.md and 04-checks.md of the design.
Run:  uv run test-bills/verify.py
"""
import json, re, sys
from collections import Counter, defaultdict
from datetime import date
from fractions import Fraction
from pathlib import Path

import pypdfium2 as pdfium

HERE = Path(__file__).parent
RUPEE = 100   # the allowance of the sum checks, in paise

# The kind of room a name says. None: a room, but not which one. An attendant's bed is not here.
ROOMS = {"ICU Bed": "icu", "ICU Charges": "icu", "NICU Bed": "newborn", "Private Ward Bed": "private", "General Ward Bed": "general", "Semi Private Room": "semi", "Room Rent": None, "Room Charges": None, "Bed Charges": None}
DAILY = {"Nursing Charge per day", "Nursing Charges", "ICU Nursing Charges", "RMO Charges"}
CONSUMABLES = {"Syringe 5ml", "Syringe 10ml", "IV Cannula 20G", "IV Infusion Set", "Surgical Gloves 7.5", "Micropore Tape 1in", "Gauze Swab Pack", "Urine Bag", "ECG Electrode", "Three-way Stopcock"}
MEDICINES = {"Paracetamol 650mg Tab", "Pantoprazole 40mg Inj", "Ceftriaxone 1g Inj", "Ondansetron 4mg Inj", "Amoxiclav 1.2g Inj", "Normal Saline 500ml", "Ringer Lactate 500ml",
             "Tramadol 50mg Inj", "Enoxaparin 40mg Inj", "Metronidazole 100ml Inf", "Dexamethasone 4mg Inj", "Potassium Chloride Inj"}
VAGUE = {s.lower() for s in ("Miscellaneous", "Miscellaneous Charges", "Misc Charges", "Misc", "Sundry", "Sundries", "Sundry Items", "Sundry Charges", "Other", "Others", "Other Charges",
                             "Other Expenses", "Hospital Charges", "Hospital Service Charge", "Service Charge", "Service Charges", "General Charges", "Additional Charges",
                             "Extra Charges", "Miscellaneous Expenses")}


def part_of(value, base):
    """A line discount or tax: paise, or "10%" of the base."""
    if value is None: return 0
    return Fraction(base * Fraction(value[:-1]), 100) if isinstance(value, str) else value


def day(text): return date.fromisoformat(text)


def gap_sections(b):
    """Sections of the rows on both sides of a page that is not there."""
    have, out = b.get("printed_page_numbers"), set()
    if not have: return out
    for i, n in enumerate(have, 1):      # i is the page of the file, n the number printed on it
        before = have[i - 2] if i > 1 else 0
        if n != before + 1:
            out |= {l["section"] for l in [l for l in b["lines"] if l["page"] < i][-1:] + [l for l in b["lines"] if l["page"] >= i][:1]}
    return out


def run(b):
    """Return ({(check, line number or None, where)}, {checks that do not run on the bill}) for one bill."""
    found, off, L, h, t = set(), set(), b["lines"], b["header"], b["totals"]
    flag = lambda check, line=None, where=None: found.add((check, line, where))
    missing = bool(b.get("printed_page_numbers")) and len(b["printed_page_numbers"]) < b["printed_page_count"]

    # the stay
    start = day(h["admitted"])
    last = h.get("bill_date") if h.get("bill_type") == "interim" else h.get("discharged")
    end = day(last) if last else None
    nights = (end - start).days if end else None
    if end is None: off |= {"LOS-01", "LOS-03", "DAILY-EXCESS"}

    # arithmetic of the rows
    for l in L:
        if "unit" not in l or l["unit"] == "hrs":
            gross = l["qty"] * l["rate"]; after = gross - part_of(l.get("discount"), gross); tax = part_of(l.get("tax"), after) + l.get("cgst", 0) + l.get("sgst", 0)
            if min(l["amount"] - (after + tax), l["amount"] - after) > RUPEE: flag("CAL-01", l["no"])

    # repeats, dates, price, vague names
    seen, lowest, daily = set(), {}, defaultdict(list)
    medicine = lambda l: l["section"] == "Pharmacy" or l["item"] in MEDICINES
    consumable = lambda l: not medicine(l) and (l["section"] == "Consumables" or l["item"] in CONSUMABLES)
    for l in L:
        if medicine(l): lowest[l["item"]] = min(l["rate"], lowest.get(l["item"], l["rate"]))
    if not any(l["mrp"] for l in L): off |= {"RX-01", "CON-04"}
    # something given back: nothing is asked about an item whose name is in the name of a return, or holds it
    plain = lambda name: re.sub(r"[^a-z0-9]", "", re.sub(r"(?i)\b(return(ed)?|refund|reversal)\b", "", name).lower())
    given = [plain(l["item"]) for l in L if l["amount"] < 0 and plain(l["item"])]
    back = lambda l: any(g in plain(l["item"]) or plain(l["item"]) in g for g in given)
    dated = [l for l in L if l["date"] and l["amount"] > 0]
    outside = [l for l in dated if end and (day(l["date"]) < start or day(l["end_date"]) > end)]
    doubted = len(outside) > 1 and len(outside) * 2 > len(dated)
    if doubted: off.add("LOS-03")
    for l in L:
        n = l["no"]
        if back(l): continue
        if l["date"]:
            key = (l["item"], l["date"], l["end_date"], l["qty"], l["rate"])
            if key in seen: flag("DUP-01", n)
            seen.add(key)
            if not doubted and l in outside: flag("LOS-03", n)
        above = l["mrp"] and l["rate"] > l["mrp"] and l["amount"] > l["qty"] * l["mrp"]
        if above and medicine(l): flag("RX-01", n)
        if above and consumable(l): flag("CON-04", n)
        if medicine(l) and l["rate"] * 100 > lowest[l["item"]] * 101: flag("RX-03", n)
        if l["item"].strip().lower() in VAGUE or re.search(r"\b(miscellaneous|misc|sundry|sundries)\b", l["item"], re.I): flag("UNEXPLAINED", n)
        if l["item"] in DAILY and "unit" not in l: daily[l["item"]].append(l)
    if end:
        turns = lambda values: sum(a != b for a, b in zip(values, values[1:]))
        moves = turns([(l["item"], l["rate"]) for l in L if l["item"] in ROOMS])
        for rows in daily.values():      # the day of a move can be charged in both rooms
            if sum(l["qty"] for l in rows) > nights + 1 + max(moves if len(rows) > 1 else 0, turns([l["rate"] for l in rows])): flag("DAILY-EXCESS", rows[-1]["no"])

    # rooms
    rooms = [l for l in L if l["item"] in ROOMS]
    days = sum(l["qty"] for l in rooms if "unit" not in l)
    # one kind of room under two names, or a newborn beside another room
    twice_named = {ROOMS[a["item"]] for a in rooms for z in rooms if ROOMS[a["item"]] and ROOMS[a["item"]] == ROOMS[z["item"]] and a["item"] != z["item"]}
    kinds_here = {ROOMS[l["item"]] for l in rooms}
    unsure = bool(twice_named) or ("newborn" in kinds_here and len(kinds_here) > 1)
    if unsure: off |= {"LOS-01", "ROOM-OVERLAP"}
    if twice_named: off.add("RM-02")
    if end and not unsure and days > nights + 1: flag("LOS-01", [l for l in rooms if "unit" not in l][-1]["no"])
    cheapest = {}
    for l in rooms:
        kind = ROOMS[l["item"]]
        if kind: cheapest[kind] = min(l["rate"], cheapest.get(kind, l["rate"]))
    taken = []
    for l in rooms:
        kind = ROOMS[l["item"]]
        if not kind: continue
        # a day or two at half another rate or less can be parts of days
        same = [o for o in rooms if ROOMS[o["item"]] == kind]
        part = any(sum(o["qty"] for o in same if o["rate"] == a["rate"]) <= 2 and any(a["rate"] * 2 <= z["rate"] for z in same) for a in same)
        if kind not in twice_named and not part and l["rate"] > cheapest[kind]: flag("RM-02", l["no"])
        if not l["date"]: continue
        span = (day(l["end_date"]) - day(l["date"])).days
        count = l["qty"] if l["qty"] in (span, span + 1) else None
        if count is None: continue
        mine = set(range(day(l["date"]).toordinal(), day(l["date"]).toordinal() + count))
        if end and not unsure and days > nights and any(other != kind and mine & theirs for other, theirs in taken): flag("ROOM-OVERLAP", l["no"])
        taken.append((kind, mine))

    # subtotals and total
    sums = Counter()
    for l in L: sums[l["section"]] += l["amount"]
    gaps = gap_sections(b)
    # a row number that is skipped: a row that nobody could read
    skipped = False
    for a, z in zip(L, L[1:]):
        if z["no"] != a["no"] + 1 and not missing:
            skipped = True; gaps |= {a["section"], z["section"]}
    repeated, groups = b.get("repeated_subtotals", {}), b.get("group_totals", [])
    nested = {s for g in groups for s in g["sections"]}
    for s in set(repeated) | nested | (gaps if skipped else set()): off.add(f"CAL-02 {s}")
    gaps |= nested
    for section, printed in b["subtotals"].items():
        if section not in gaps and printed - sums[section] > RUPEE: flag("CAL-02", where=section)
    if missing: off |= {"CAL-02", "CAL-03", "CAL-06"}
    elif "gross" in t:
        rows = sum(sums.values()); under = {**b["subtotals"], **{s: sum(v) for s, v in repeated.items()}}
        subs = sum(under.get(s, v) for s, v in sums.items())      # a section without a subtotal counts by its rows
        covered = under and all(s in under for s in sums) and not groups
        if not under and skipped: off.add("CAL-03"); wrong = False
        elif not under: wrong = t["gross"] - rows > RUPEE
        elif covered: wrong = t["gross"] - subs > RUPEE
        else: wrong = t["gross"] - subs > RUPEE and t["gross"] - rows > RUPEE
        if wrong: flag("CAL-03", where="Gross total")

    # discount, final figures, advances
    several = len(t.get("discounts", [])) > 1
    on_part = any(re.search(r"%\s+on\b", row) for row in b.get("_text", "").splitlines())
    if several or t.get("discount_in_lines") or on_part: off.add("CAL-04")
    elif t.get("discount_percent") and "discount" in t:
        if Fraction(t["gross"] * t["discount_percent"], 100) - t["discount"] > RUPEE: flag("CAL-04", where="Discount")
    if "net" in t:
        plain = t["gross"] - (0 if t.get("discount_in_lines") else t.get("discount", 0))
        tax, ro = t.get("tax", 0), t.get("round_off", 0)
        bases = [plain] + ([t["gross"]] if t.get("discount_in_lines") else [])
        right = [base + x + r for base in bases for x in (0, tax) for r in (ro, -ro)]
        if all(abs(t["net"] - v) > RUPEE for v in right) and t["net"] - (plain + tax + ro) > RUPEE: flag("CAL-07", where="Amount to pay")
    payments = t.get("payments", [])
    if any(not p["label"].startswith("Paid by") for p in payments): off.add("CAL-07 balance")
    elif "balance" in t and t["balance"] - (t["net"] - t["advance_credited"] - sum(p["amount"] for p in payments)) > RUPEE: flag("CAL-07", where="Balance")
    receipts = t.get("receipts", [])
    refs = [r["no"] for r in receipts]
    if len(set(refs)) < len(refs) or any(r["amount"] < 0 for r in receipts) or "advance_credited" not in t: off.add("CAL-06")
    if "CAL-06" not in off and receipts:
        short = sum(r["amount"] for r in receipts) - t["advance_credited"]
        if short > RUPEE: flag("CAL-06", where="Advance credited")
        elif short < -RUPEE: off.add("CAL-06")      # more credit than receipts: it can be an insurer's money
    return found, off


def rupees(p):
    sign, p = ("-" if p < 0 else ""), abs(p)
    s = str(p // 100); a, z = s[:-3], s[-3:]
    while a: z, a = a[-2:] + "," + z, a[:-2]
    return f"{sign}{z}.{p % 100:02d}"


bad = 0
def fail(*what):
    global bad
    bad += 1; print(*what)


def check(folder, files):
    per, kinds, pages, clean, lines = Counter(), Counter(), [], 0, 0
    for p in sorted((HERE / folder).glob("*.json")):
        b = json.loads(p.read_text())
        for name in b["files"]:
            if not (HERE / files / name).is_file(): fail("MISSING", name)
        text = []
        if b["kind"] == "pdf":
            doc = pdfium.PdfDocument(HERE / files / b["files"][0]); text = [pg.get_textpage().get_text_bounded() for pg in doc]; doc.close()
            if len(text) != b["pages"]: fail("PAGES", b["bill"], len(text))
        b["_text"] = "\n".join(text)
        got, off = run(b)
        want = {(k["check"], k.get("line"), None if k.get("line") else k.get("where")) for k in b["expected_findings"]}
        diff = {x for x in got ^ want if x[0] not in b["may_also_flag"]}
        if diff: fail("MISMATCH", b["bill"], "found only:", got - want, "key only:", want - got)
        if not set(b.get("expected_not_run", [])) <= off: fail("NOT RUN", b["bill"], set(b["expected_not_run"]) - off)
        for u in b.get("unchecked_lines", []):     # the line really lacks what the check needs
            l = next(x for x in b["lines"] if x["no"] == u["line"])
            if u["check"] in ("RX-01", "CON-04"): lacks = l["mrp"] is None
            elif u["check"] == "DAILY-EXCESS": lacks = "unit" in l
            else: lacks = l["date"] is None or l["qty"] - (day(l["end_date"]) - day(l["date"])).days not in (0, 1)
            if not lacks: fail("UNCHECKED", b["bill"], u)
        if text:    # the printed pages must show what the key says
            for l in b["lines"]:
                if l["item"] not in text[l["page"] - 1] or rupees(l["amount"]) not in text[l["page"] - 1]: fail("NOT PRINTED", b["bill"], l["no"])
            all_ = b["_text"]; t = b["totals"]
            printed = list(b["subtotals"].items()) if folder == "checks-answers" else []
            printed += [(s, v) for s, vs in b.get("repeated_subtotals", {}).items() for v in vs] + [(g["label"], g["amount"]) for g in b.get("group_totals", [])]
            printed += [(k, abs(t[k]) if k == "balance" else t[k]) for k in ("gross", "discount", "tax", "round_off", "net", "advance_credited", "balance") if k in t]
            for name, v in printed:
                if name == "discount" and ("discounts" in t or t.get("discount_percent") == 0 and not v): continue
                if rupees(v) not in all_: fail("NOT PRINTED", b["bill"], name, rupees(v))
        per.update({k["check"] for k in b["expected_findings"]}); kinds[b["kind"]] += 1; pages.append(b["pages"]); clean += not want; lines += len(b["lines"])
    if not pages: fail("NO KEYS in", folder); return
    print(f"{folder}: {len(pages)} bills, {clean} with no errors, {lines} lines, {sum(pages)} pages, {min(pages)} to {max(pages)} pages each", dict(kinds))
    print("Bills containing each error:", dict(sorted(per.items())))


check("answers", "bills")
check("checks-answers", "checks")
print("FAILED" if bad else "All answer keys agree with the recomputed checks."); sys.exit(bool(bad))
