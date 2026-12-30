# /// script
# requires-python = ">=3.11"
# dependencies = ["reportlab", "pypdfium2", "pillow"]
# ///
"""Make small PDF bills that test one rule of the 16 checks each.

Every name, hospital and price is invented. The numbers never change. Run:  npm run test-bills
"""
import json, random, shutil
from datetime import date, timedelta
from pathlib import Path

from reportlab.lib.colors import HexColor
from reportlab.lib.pagesizes import A4
from reportlab.pdfgen.canvas import Canvas

from generate import rs

OUT = Path(__file__).parent
FILES, ANSWERS = OUT / "checks", OUT / "checks-answers"
HOSPITAL = "Copper Fern Test Hospital"
ADMIT = date(2026, 3, 2)
W, H = A4


def day(n): return ADMIT + timedelta(days=n)


def share(base, value):
    """A discount or tax in paise: a number is paise, "10%" is a share of the base."""
    if value is None: return 0
    if isinstance(value, str):
        out, rest = divmod(base * int(value[:-1]), 100); assert not rest, (base, value); return out
    return value


def L(item, qty, rate, start=0, end=None, *, mrp=None, disc=None, tax=None, gst=None, unit=None, batch=None, expiry=None, off=0, flag=None):
    """One row. "off" is added to the right amount, to print a wrong sum. "flag" is the check that should point at it."""
    gross = qty * rate; less = share(gross, disc); amount = gross - less + share(gross - less, tax) + off
    half = share(gross - less, gst) // 2 if gst else 0      # "gst" is printed as two columns, CGST and SGST
    amount += 2 * half
    out = dict(item=item, qty=qty, rate=rate, amount=amount, mrp=mrp, date=None if start is None else day(start).isoformat(),
               end_date=None if start is None else day(start if end is None else end).isoformat())
    for key, value in (("discount", disc), ("tax", tax), ("unit", unit), ("batch", batch), ("expiry", expiry)):
        if value is not None: out[key] = value
    if gst: out["cgst"] = out["sgst"] = half
    if flag: out["_flag"] = flag.split()
    return out


# ---- rows that many bills share ----
def room(nights=4, name="Private Ward Bed", rate=500000, **kw): return ("Room charges", [L(name, nights, rate, 0, nights - 1, **kw)])
def nursing(nights=4): return ("Nursing and daily care", [L("Nursing Charge per day", nights, 85000, 0, nights - 1), L("Diet Charge per day", nights, 48000, 0, nights - 1)])
def doctors(): return ("Professional fees", [L("Consultant Visit - Dr Test One", 1, 90000, 0), L("Consultant Visit - Dr Test One", 1, 90000, 1)])
def tests(): return ("Investigations", [L("Complete Blood Count", 1, 42000, 0), L("Serum Creatinine", 1, 28000, 1)])
def pharmacy(): return ("Pharmacy", [L("Ceftriaxone 1g Inj", 4, 6000, 0, mrp=7000), L("Pantoprazole 40mg Inj", 2, 5000, 1, mrp=6000), L("Normal Saline 500ml", 3, 4000, 2, mrp=4500)])
def consumables(): return ("Consumables", [L("Syringe 5ml", 5, 800, 0, mrp=1000), L("IV Infusion Set", 1, 12000, 1, mrp=15000)])
def usual(): return [room(), nursing(), doctors(), tests(), pharmacy(), consumables()]


class Bill:
    def __init__(self, name, why, sections, *, nights=4, interim=None, discharged=True, mrp_column=True, subtotals=True, grand_only=False,
                 numbers=True, page_numbers=True, breaks=(), omit=(), subtotal_off=None, partial_subtotals=None, gross_off=0, percent=None,
                 discount=None, discounts=None, discount_in_lines=False, tax=None, round_off=None, net_off=0, receipts=(1000000, 500000),
                 receipt_refs=None, credited=None, payments=(), balance_off=0, balance=None, errors=(), may=(), not_run=(), unchecked=(), classes=(),
                 group_total=None, block_off=None, hidden=(), printed_total=None):
        self.__dict__.update({k: v for k, v in locals().items() if k != "self"})
        self.lines = []
        for section, rows in sections:
            for l in rows: self.lines.append(dict(section=section, **l))
        for i, l in enumerate(self.lines, 1): l["no"] = i
        for i in hidden: self.lines[i - 1]["_hidden"] = True      # in the sums, and its number is used, but not printed
        sums = {}
        for l in self.lines: sums[l["section"]] = sums.get(l["section"], 0) + l["amount"]
        self.subtotals = {s: v + (subtotal_off or {}).get(s, 0) for s, v in sums.items() if subtotals and not grand_only and (partial_subtotals is None or s in partial_subtotals)}
        base = sum(self.subtotals.get(s, v) for s, v in sums.items())
        # A section in two blocks has a subtotal under each. They are not in "subtotals".
        blocks = []
        for l in self.lines:
            if not blocks or blocks[-1][0] != l["section"]: blocks.append([l["section"], 0])
            blocks[-1][1] += l["amount"]
        names = [s for s, _ in blocks]
        self.repeated = {s: [v + (block_off or {}).get(s, (0, 0))[i] for i, v in enumerate(v for n, v in blocks if n == s)] for s in sums if names.count(s) > 1}
        for s in self.repeated: self.subtotals.pop(s, None)
        # A total of several sections, printed below their own subtotals.
        self.group = None if group_total is None else dict(label=group_total[0], sections=list(group_total[1]), amount=sum(sums[s] for s in group_total[1]))
        t = self.totals = dict(gross=base + gross_off)
        if grand_only: return
        gross = t["gross"]
        if percent is not None:           # percent: the discount that is stated, discount: what is given
            t["discount_percent"] = percent
            t["discount"] = share(gross, f"{percent}%") if discount is None else discount
        elif discount is not None:
            t["discount_percent"] = 0; t["discount"] = discount
        if discounts:
            t["discounts"] = [dict(label=a, amount=b) for a, b in discounts]; t["discount"] = sum(b for _, b in discounts)
        if discount_in_lines: t["discount_in_lines"] = True
        if tax is not None: t["tax"] = tax
        due = gross - (0 if discount_in_lines else t.get("discount", 0)) + (tax or 0)
        if round_off == "up": t["round_off"] = -due % 100; due += t["round_off"]
        t["net"] = due + net_off
        refs = receipt_refs or [f"R90{k}" for k in range(1, len(receipts) + 1)]
        t["receipts"] = [dict(no=no, date=day(k).isoformat(), amount=v) for k, (no, v) in enumerate(zip(refs, receipts))]
        if credited is not False: t["advance_credited"] = sum(receipts) if credited is None else credited
        if payments: t["payments"] = [dict(label=a, amount=b) for a, b in payments]
        if credited is not False: t["balance"] = balance if balance is not None else t["net"] - t["advance_credited"] - sum(b for _, b in payments) + balance_off

    # ---- drawing ----
    def columns(self):
        """Money and count columns, from the right edge."""
        has = lambda k: any(k in l for l in self.lines)
        cols = [("amount", "Amount", 64)]
        if has("tax"): cols.append(("tax", "GST", 46))
        if has("cgst"): cols += [("sgst", "SGST Amt", 56), ("cgst", "CGST Amt", 56)]
        if has("discount"): cols.append(("discount", "Disc", 46))
        if self.mrp_column: cols.append(("mrp", "MRP", 46))
        cols += [("rate", "Rate", 48), ("qty", "Qty", 42)]
        x, out = W - 36, []
        for key, head, width in cols: out.append((key, head, x)); x -= width
        return out

    def draw(self, path):
        font, bold, size = "Helvetica", "Helvetica-Bold", 8
        c = Canvas(str(path), pagesize=A4, invariant=1); c.setTitle(f"Synthetic test bill {self.name}")
        batch = any("batch" in l for l in self.lines)
        cols = self.columns()
        printed, file_page, y = 1, 1, 0
        total_pages = (self.printed_total or self.count) if self.page_numbers else 0

        def on(): return printed not in self.omit

        def footer():
            if not on(): return
            c.setFillColor(HexColor("#555555")); c.setFont(font, 7)
            c.drawString(36, 24, "SYNTHETIC TEST SAMPLE. NOT A REAL BILL. All names and prices are invented.")
            if self.page_numbers: c.drawRightString(W - 36, 24, f"Page {printed} of {total_pages}")

        def top():
            nonlocal y
            y = H - 60
            if not on(): return
            c.setFillColor(HexColor("#123a63")); c.setFont(bold, 15 if printed == 1 else 11); c.drawString(36, H - 44, HOSPITAL)
            c.setFillColor(HexColor("#111111")); c.setFont(font, 9)
            if printed == 1:
                left = [("Patient: Test Patient", "Bill No: TEST/C01"), ("UHID: TEST00000", f"Bill Type: {'Interim' if self.interim is not None else 'Final'}")]
                second = f"Bill Date: {day(self.interim):%d-%m-%Y}" if self.interim is not None else (f"Discharged: {day(self.nights):%d-%m-%Y}" if self.discharged else "")
                left.append((f"Admitted: {ADMIT:%d-%m-%Y}", second))
                for a, b in left: c.drawString(36, y, a); c.drawString(330, y, b); y -= 13
            y -= 8

        def heads():
            nonlocal y
            if on():
                c.setStrokeColor(HexColor("#123a63")); c.line(36, y + 10, W - 36, y + 10); c.setFont(bold, size)
                if self.numbers: c.drawString(36, y, "#")
                c.drawString(58, y, "Date"); c.drawString(146, y, "Particulars")
                if batch: c.drawString(262, y, "Batch"); c.drawString(304, y, "Expiry")
                for _, head, x in cols: c.drawRightString(x, y, head)
                c.line(36, y - 5, W - 36, y - 5)
            y -= 17

        def turn():
            nonlocal printed, file_page
            footer()
            if on(): c.showPage(); file_page += 1
            printed += 1; top()

        def need(height, table=True):
            if y - height < 44:
                turn()
                if table: heads()

        def cell(l, key):
            v = l.get(key)
            if v is None: return ""
            if key == "qty": return f"{v} {l['unit']}" if "unit" in l else str(v)
            return v if isinstance(v, str) else rs(v)

        def money_line(label, value, f=font):
            nonlocal y
            need(14, False)
            if on(): c.setFont(f, 9.5); c.drawString(250, y, label); c.drawRightString(W - 36, y, value)
            y -= 14

        top(); heads(); section = None
        queue = {s: list(v) for s, v in self.repeated.items()}
        def total_line(label, value):
            nonlocal y
            need(18)
            if on(): c.setFont(bold, size); c.drawRightString(W - 120, y, label); c.drawRightString(W - 36, y, rs(value))
            y -= 18
        def subtotal(s):
            if s in queue: total_line(f"Sub Total - {s}", queue[s].pop(0))
            elif s in self.subtotals: total_line(f"Sub Total - {s}", self.subtotals[s])
            if self.group and s == self.group["sections"][-1]: total_line(self.group["label"], self.group["amount"])
        for l in self.lines:
            if l["no"] in self.breaks: turn(); heads()
            if l["section"] != section:
                if section: subtotal(section)
                section = l["section"]; need(34)
                if on(): c.setFont(bold, size + .8); c.drawString(36, y, section.upper())
                y -= 14
            need(17)
            l["page"] = file_page
            if l.get("_hidden"): continue
            if on():
                c.setFont(font, size)
                if self.numbers: c.drawString(36, y, str(l["no"]))
                if l["date"]:
                    a, b = date.fromisoformat(l["date"]), date.fromisoformat(l["end_date"])
                    c.drawString(58, y, f"{a:%d-%m-%y}" + (f" to {b:%d-%m-%y}" if b != a else ""))
                c.drawString(146, y, l["item"])
                if batch: c.drawString(262, y, l.get("batch", "")); c.drawString(304, y, l.get("expiry", ""))
                for key, _, x in cols: c.drawRightString(x, y, cell(l, key))
            else: l["_omitted"] = True
            y -= 17
        subtotal(section)

        t = self.totals
        need((9 + len(t.get("receipts", [])) + len(t.get("discounts", [])) + len(t.get("payments", []))) * 14, False)
        self.summary_page = file_page
        y -= 6
        if self.grand_only: money_line("Grand Total", rs(t["gross"]), bold)
        else:
            money_line("Gross Total", rs(t["gross"]), bold)
            if "discounts" in t:
                for d in t["discounts"]: money_line(f"Less: {d['label']}", rs(d["amount"]))
            elif "discount" in t:
                label = self.discount_label if hasattr(self, "discount_label") else (f"Less: Discount ({t['discount_percent']}%)" if t["discount_percent"] else "Less: Discount")
                money_line(label, rs(t["discount"]))
            if "tax" in t: money_line("GST", rs(t["tax"]))
            if "round_off" in t: money_line("Round Off", rs(t["round_off"]))
            money_line("Net Amount", rs(t["net"]), bold)
            if t["receipts"]:
                y -= 4; money_line("ADVANCE RECEIPTS", "", bold)
                for r in t["receipts"]: money_line(f"{r['no']}  {date.fromisoformat(r['date']):%d-%m-%Y}" + ("  Refund" if r["amount"] < 0 else ""), rs(r["amount"]))
            if "advance_credited" in t: money_line("Less: Advance Paid", rs(t["advance_credited"]))
            for p in t.get("payments", []): money_line(p["label"], rs(p["amount"]))
            if "balance" in t: money_line("Balance Due" if t["balance"] >= 0 else "Refund Due", rs(abs(t["balance"])), bold)
        footer(); c.showPage(); c.save()
        return file_page, self.printed_total or printed

    def make(self):
        # A first round finds out how many pages there are, for "Page N of M".
        self.count = 1
        _, self.count = self.draw(FILES / f"{self.name}.pdf")
        pages, printed = self.draw(FILES / f"{self.name}.pdf")
        unread = [dict(no=l["no"], section=l["section"], amount=l["amount"]) for l in self.lines if l.pop("_hidden", False)]
        here = [l for l in self.lines if not l.pop("_omitted", False) and l["no"] not in {u["no"] for u in unread}]
        findings = []
        for l in here:
            for check in l.pop("_flag", []): findings.append(dict(check=check, line=l["no"], page=l["page"]))
        for check, where in self.errors: findings.append(dict(check=check, line=None, where=where, page=self.summary_page))
        for f in findings:
            for check, kind in self.classes:
                if f["check"] == check: f["class"] = kind
        header = dict(hospital=HOSPITAL, admitted=ADMIT.isoformat(), discharged=None if self.interim is not None or not self.discharged else day(self.nights).isoformat(),
                      nights=(self.interim if self.interim is not None else self.nights if self.discharged else None),
                      mrp_printed=self.mrp_column and any(l["mrp"] for l in here),
                      bill_type="interim" if self.interim is not None else "final", bill_date=None if self.interim is None else day(self.interim).isoformat())
        key = dict(bill=self.name, synthetic=True, kind="pdf", files=[f"{self.name}.pdf"], pages=pages, why=self.why, amounts_in="paise",
                   header=header, lines=here, subtotals=self.subtotals, totals=self.totals, expected_findings=findings, may_also_flag=list(self.may))
        if self.omit:
            key["printed_page_count"] = printed; key["printed_page_numbers"] = [n for n in range(1, printed + 1) if n not in self.omit]
        if self.repeated: key["repeated_subtotals"] = self.repeated
        if self.group: key["group_totals"] = [self.group]
        if unread: key["unread_rows"] = unread
        if self.not_run: key["expected_not_run"] = list(self.not_run)
        if self.unchecked: key["unchecked_lines"] = [dict(check=a, line=b, reason=r) for a, b, r in self.unchecked]
        (ANSWERS / f"{self.name}.json").write_text(dump(key) + "\n")


def dump(v, indent=0, lead=0):
    """JSON as Prettier writes it, so that the format check of the repository passes."""
    pad = "  " * (indent + 1)
    if isinstance(v, dict) and v:
        rows = [f"{pad}{json.dumps(k)}: {dump(x, indent + 1, len(json.dumps(k)) + 2)}" for k, x in v.items()]
        return "{\n" + ",\n".join(rows) + "\n" + "  " * indent + "}"
    if isinstance(v, list) and v:
        if not any(isinstance(x, (dict, list)) for x in v):
            one = "[" + ", ".join(json.dumps(x) for x in v) + "]"
            if len(pad) - 2 + lead + len(one) + 1 <= 80: return one
        return "[\n" + ",\n".join(pad + dump(x, indent + 1) for x in v) + "\n" + "  " * indent + "]"
    return json.dumps(v)


def with_rows(name, rows):
    """The usual bill, with one section replaced."""
    return [(s, rows if s == name else r) for s, r in usual()]


def bills():
    B = Bill
    yield B("usual-correct", "A plain correct bill. Two visits of one doctor on different days.", usual(), percent=5)

    # tax and discount on each line, and round-off
    cons = [L("Syringe 5ml", 10, 800, 0, mrp=1000, disc=800, tax=360), L("IV Infusion Set", 2, 12000, 1, mrp=15000, disc=1000, tax=1200)]
    yield B("line-discount-tax-rupees", "Discount and GST in rupees on each line, taken into the amount.", with_rows("Consumables", cons))
    cons = [L("Syringe 5ml", 10, 800, 0, mrp=1000, disc="10%", tax="5%"), L("IV Infusion Set", 2, 12000, 1, mrp=15000, disc="5%", tax="12%")]
    yield B("line-discount-tax-percent", "Discount and GST in % on each line. GST is on the amount after the discount.", with_rows("Consumables", cons))
    cons = [L("Syringe 5ml", 10, 800, 0, mrp=1000, disc="10%", tax="5%"), L("IV Infusion Set", 2, 12000, 1, mrp=15000, disc="5%", tax="12%", off=5000, flag="CAL-01")]
    yield B("line-percent-wrong", "One line with % discount and GST charges Rs 50 more than its own figures.", with_rows("Consumables", cons))
    cons = [L("Surgical Gloves 7.5", 3, 6200, 0, mrp=5800, disc=1200), L("Syringe 5ml", 5, 800, 1, mrp=1000)]
    yield B("discount-brings-to-mrp", "Rate is above MRP, but the line discount brings the amount to quantity x MRP or less.", with_rows("Consumables", cons))
    meds = [L("Ceftriaxone 1g Inj", 3, 6013, 0, mrp=7000), L("Pantoprazole 40mg Inj", 2, 5000, 1, mrp=6000)]
    yield B("round-off", "Net amount is rounded up to whole rupees, with the round-off printed.", with_rows("Pharmacy", meds), round_off="up", tax=12500)
    yield B("refund", "Advances are more than the net amount. A refund is printed.", usual(), receipts=(3000000, 2000000))

    # discounts on the total
    b = B("discount-on-part", "Discount is 10% on the room only. CAL-04 must not run.", usual(), percent=10, discount=200000, not_run=["CAL-04"])
    b.discount_label = "Less: Discount (10% on Room)"; yield b
    yield B("two-discounts", "Two discounts, one of them with a %. CAL-04 must not run.", usual(),
            discounts=[("Hospital Discount", 50000), ("Senior Citizen Discount (5%)", 40000)], not_run=["CAL-04"])
    meds = [L("Ceftriaxone 1g Inj", 4, 6000, 0, mrp=7000, disc="10%"), L("Pantoprazole 40mg Inj", 2, 5000, 1, mrp=6000, disc="10%")]
    yield B("discount-already-in-lines", "The discount is already taken off in the lines, and named again below the total. It is not taken off twice.",
            with_rows("Pharmacy", meds), percent=10, discount=3400, discount_in_lines=True, not_run=["CAL-04"])

    # totals
    yield B("grand-total-only", "No subtotals, only a grand total. Correct.", usual(), grand_only=True)
    yield B("grand-total-wrong", "No subtotals, only a grand total that is Rs 500 more than the rows.", usual(), grand_only=True, gross_off=50000, errors=[("CAL-03", "Gross total")])
    long = ("Investigations", [L(n, 1, r, d) for d in range(4) for n, r in (("Complete Blood Count", 42000), ("Serum Creatinine", 28000), ("Liver Function Test", 95000),
            ("Serum Electrolytes", 64000), ("Chest X-ray", 55000), ("CRP", 72000), ("Blood Sugar Random", 12000), ("Urine Routine", 18000))])
    yield B("no-row-or-page-numbers", "Two pages with no row numbers and no page numbers. One whole PDF with its own text proves the pages. The total is Rs 1,000 too high.",
            [room(), nursing(), doctors(), long, pharmacy()], numbers=False, page_numbers=False, gross_off=100000, errors=[("CAL-03", "Gross total")])
    mixed = ("Medicines and Consumables", [L("Ceftriaxone 1g Inj", 4, 6000, 0, mrp=7000), L("Syringe 5ml", 5, 800, 0, mrp=1000),
             L("Normal Saline 500ml", 3, 4000, 1, mrp=4500), L("IV Cannula 20G", 1, 11000, 1, mrp=9800, flag="CON-04"), L("Pantoprazole 40mg Inj", 2, 6500, 2, mrp=6000, flag="RX-01")])
    yield B("mixed-section", "Medicines and consumables under one heading. One of each is above its MRP.", [room(), nursing(), doctors(), mixed])
    yield B("partial-subtotals", "Only two sections have a subtotal. Correct.", usual(), partial_subtotals=["Pharmacy", "Consumables"])
    yield B("differences-for-the-family", "A line, a subtotal, the discount, the net amount and the balance are all wrong in the family's favour. No point.",
            with_rows("Consumables", [L("Syringe 5ml", 5, 800, 0, mrp=1000, off=-1000), L("IV Infusion Set", 1, 12000, 1, mrp=15000)]),
            percent=5, discount=250000, subtotal_off={"Pharmacy": -10000}, net_off=-5000, balance_off=-5000)

    # advances
    yield B("advance-more-credit", "More advance is credited than the receipts show. CAL-06 must not run.", usual(), receipts=(500000,), credited=1000000,
            not_run=["CAL-06"])
    yield B("advance-repeated-number", "Two receipts have the same number, and one is not credited. CAL-06 must not run.", usual(),
            receipt_refs=["R901", "R901"], credited=1000000, not_run=["CAL-06"])
    paid = [("Paid by TPA", 1200000), ("Paid by Patient", 100000)]
    yield B("payments-before-balance", "Insurer and patient payment lines stand before the balance, and the balance takes them off. No point.",
            usual(), payments=paid)
    yield B("payments-balance-too-high", "The balance is Rs 2,000 more than what is left after the advance and the payments. Worth asking.",
            usual(), payments=paid, balance_off=200000, errors=[("CAL-07", "Balance")])
    yield B("payments-only-approved", "An amount that the insurer approved is no payment yet. The balance is not checked.",
            usual(), payments=[("Insurance Approved Amount", 1200000)], balance=1000000, not_run=["CAL-07 balance"])

    # pages
    rows = [L(n, 1 + i % 3, r, i % 4, mrp=round(r * 1.2)) for i, (n, r) in enumerate([("Paracetamol 650mg Tab", 200), ("Ceftriaxone 1g Inj", 6000), ("Pantoprazole 40mg Inj", 5000),
            ("Ondansetron 4mg Inj", 1200), ("Normal Saline 500ml", 4000), ("Ringer Lactate 500ml", 5000), ("Tramadol 50mg Inj", 2500), ("Enoxaparin 40mg Inj", 40000)] * 3)]
    yield B("missing-page", "Page 2 of 3 is left out. The total and one subtotal are higher than the rows shown, and a receipt is not credited. CAL-02 for Pharmacy, CAL-03 and CAL-06 must not run.",
            [room(), ("Pharmacy", rows), consumables()], breaks=(8, 18), omit=(2,), receipts=(1000000, 500000), credited=1000000, not_run=["CAL-02", "CAL-03", "CAL-06"])

    # rooms and days
    stay = [("Room charges", [L("ICU Bed", 2, 1200000, 0, 1), L("Private Ward Bed", 2, 500000, 2, 3)]), nursing(), doctors()]
    yield B("transfer-last-night", "ICU then ward. The last date of each room line is the last night.", stay)
    stay = [("Room charges", [L("ICU Bed", 2, 1200000, 0, 2), L("Private Ward Bed", 2, 500000, 2, 4)]), nursing(), doctors()]
    yield B("transfer-day-of-leaving", "ICU then ward. The last date of each room line is the day of leaving, so both show the transfer day.", stay)
    stay = [("Room charges", [L("Private Ward Bed", 4, 500000, 0, 3), L("Attendant Bed", 4, 50000, 0, 3)]), nursing(), doctors()]
    yield B("attendant-bed", "An attendant bed beside the room for the same days. It is not a room day.", stay)
    stay = [("Room charges", [L("Room Rent", 4, 500000, 0, 3), L("Bed Charges", 4, 100000, 0, 3, flag="LOS-01")]), nursing(), doctors()]
    yield B("room-rent-and-bed-charges", "Room Rent and Bed Charges for the same dates: 8 room days for 4 nights. Neither says which room, so no overlap, no rate change, no repeat.",
            stay, classes=[("LOS-01", "Worth asking")])
    visits = ("Professional fees", [L("Consultant Visit - Dr Test One", 1, 90000, 0), L("Consultant Visit - Dr Test Two", 1, 90000, 0)])
    yield B("two-doctors-same-price", "Two doctors at the same price on one day. Not a repeat.", [room(), nursing(), visits, tests()])
    oxygen = ("Oxygen", [L("Oxygen Charges", 96, 5000, 0, 3)])
    yield B("oxygen-many-units", "Oxygen charged by 96 units in a 4 night stay. Not a daily charge.", [room(), nursing(), doctors(), oxygen])
    care = ("Nursing and daily care", [L("Nursing Charge per day", 4, 85000, 0, 3), L("Nursing Service Charge", 1, 60000, 3)])
    yield B("nursing-service-charge", "\"Nursing Service Charge\" says what it is. It is not a vague name.", [room(), care, doctors()])
    care = ("Nursing and daily care", [L("Nursing Charge per day", 96, 3500, 0, 3, unit="hrs"), L("Diet Charge per day", 4, 48000, 0, 3)])
    yield B("hours-on-daily-charge", "A per-day nursing charge billed as 96 hours. DAILY-EXCESS does not run on that line.", [room(), care, doctors()])

    # price
    meds = [L("Ceftriaxone 1g Inj", 4, 21000, 0, mrp=7000, flag="RX-01"), L("Pantoprazole 40mg Inj", 2, 5000, 1, mrp=6000)]
    yield B("rate-three-times-mrp", "Rate is 3 times the MRP. Ask about the pack size, only \"Worth asking\".", with_rows("Pharmacy", meds), classes=[("RX-01", "Worth asking")])
    meds = [L("Ceftriaxone 1g Inj", 4, 6000, 0, mrp=7000), L("Pantoprazole 40mg Inj", 2, 5000, 1), L("Normal Saline 500ml", 3, 4000, 2, mrp=4500)]
    base = with_rows("Pharmacy", meds); no = 1 + sum(len(r) for s, r in base[:4]) + 1
    yield B("mrp-missing-on-one-row", "One medicine has no MRP. It is listed as not checked.", base, unchecked=[("RX-01", no, "not_printed")])
    bare = [(s, [{k: (None if k == "mrp" else v) for k, v in l.items()} for l in r]) for s, r in usual()]
    yield B("no-mrp-column", "The bill prints no MRP at all. The price checks say so once.", bare, mrp_column=False, not_run=["RX-01", "CON-04"])
    meds = [L("Ceftriaxone 1g Inj", 4, 10000, 0, mrp=12000), L("Ceftriaxone 1g Inj", 2, 10100, 1, mrp=12000), L("Pantoprazole 40mg Inj", 2, 5000, 1, mrp=6000)]
    yield B("rate-within-one-percent", "The same medicine at rates 1% apart, on two days.", with_rows("Pharmacy", meds))
    meds = [L("Ceftriaxone 1g Inj", 4, 6000, 0, mrp=7000, batch="BT4821", expiry="08/27"), L("Pantoprazole 40mg Inj", 2, 6500, 1, mrp=6000, batch="KX1093", expiry="11/28", flag="RX-01"),
            L("Normal Saline 500ml", 3, 4000, 2, mrp=4500, batch="TR7750", expiry="03/27")]
    yield B("batch-and-expiry", "Batch and expiry columns. One medicine is above its MRP.", with_rows("Pharmacy", meds))

    # interim and missing discharge
    early = [("Room charges", [L("Private Ward Bed", 4, 500000, 0, 3)]), nursing(), doctors(), tests()]
    yield B("interim-correct", "Interim bill with a bill date and no discharge date. Correct.", early, interim=4)
    late = [("Room charges", [L("Private Ward Bed", 4, 500000, 0, 3)]), nursing(), doctors(), ("Investigations", [L("Complete Blood Count", 1, 42000, 0), L("Serum Creatinine", 1, 28000, 6, flag="LOS-03")])]
    yield B("interim-line-after-bill-date", "Interim bill with one line dated after the bill date.", late, interim=4)
    yield B("final-without-discharge", "A final bill with no discharge date. The stay checks cannot run.", usual(), discharged=False, not_run=["LOS-01", "LOS-03", "DAILY-EXCESS"])

    # subtotals that cannot be compared one by one
    yield B("nested-subtotals", "Pharmacy and Consumables have subtotals and also one total for both. The Pharmacy subtotal is Rs 90 too high. CAL-02 must not run there, and the rows agree with the total, so no CAL-03.",
            usual(), subtotal_off={"Pharmacy": 9000}, group_total=("Total Medicines and Consumables", ["Pharmacy", "Consumables"]),
            gross_off=-9000, not_run=["CAL-02 Pharmacy", "CAL-02 Consumables"])
    again = ("Pharmacy", [L("Ondansetron 4mg Inj", 2, 1500, 3, mrp=2000), L("Tramadol 50mg Inj", 1, 3000, 3, mrp=3500)])
    yield B("section-in-two-blocks", "Pharmacy stands in two blocks, each with a subtotal. The second is Rs 90 too high. CAL-02 must not run for Pharmacy. The total is right.",
            [room(), pharmacy(), tests(), again, consumables()], block_off={"Pharmacy": (0, 9000)}, not_run=["CAL-02 Pharmacy"])

    # pages and rows that are not there
    yield B("last-page-missing", "Pages are printed 1 of 3 and 2 of 3, and page 3 is absent. The total is Rs 2,000 more than the rows, and a receipt is not credited. CAL-03 and CAL-06 must not run.",
            usual(), breaks=(6,), printed_total=3, omit=(3,), gross_off=200000, credited=1000000, not_run=["CAL-03", "CAL-06"])
    meds = [L("Ceftriaxone 1g Inj", 4, 6000, 0, mrp=7000), L("Pantoprazole 40mg Inj", 2, 5000, 1, mrp=6000), L("Normal Saline 500ml", 3, 4000, 2, mrp=4500)]
    base = with_rows("Pharmacy", meds); gone = sum(len(r) for _, r in base[:4]) + 2
    yield B("row-number-jump", "One row number of Pharmacy is skipped, and its subtotal holds that amount. CAL-02 must not run for Pharmacy.",
            base, hidden=(gone,), not_run=["CAL-02 Pharmacy"])
    yield B("row-number-jump-no-subtotals", "No subtotals and one row number is skipped. The total holds that amount. CAL-03 must not run.",
            base, hidden=(gone,), grand_only=True, not_run=["CAL-03"])

    # the founder's answers, and the rules where the design is silent
    meds = [L("Ceftriaxone 1g Inj", 4, 21000, 0, mrp=7000), L("Ceftriaxone 1g Inj Return", -4, 21000, 0), L("Pantoprazole 40mg Inj", 2, 5000, 1, mrp=6000)]
    yield B("returned-medicine", "A medicine above its MRP is given back in full. It is not asked about.", with_rows("Pharmacy", meds))
    cons = [L("Syringe 5ml", 100, 800, 0, mrp=1000, gst="18%"), L("IV Infusion Set", 2, 12000, 1, mrp=15000, gst="18%")]
    yield B("tax-in-two-columns", "GST stands in a CGST and an SGST column, and the amounts have it in them. Correct.", with_rows("Consumables", cons))
    stay = [("Room charges", [L("Private Ward Bed", 4, 500000, 0, 3), L("NICU Bed", 4, 900000, 0, 3)]), nursing(), doctors()]
    yield B("mother-and-newborn", "A newborn's intensive care beside the mother's room. Not added together.", stay)
    care = ("Nursing and daily care", [L("Nursing Charge per day", 4, 85000, 0, 3), L("Diet Meals", 12, 16000, 0, 3)])
    yield B("meals-by-the-meal", "Twelve meals in a 4 night stay. Meals are not a daily charge.", [room(), care, doctors()])
    care = ("Nursing and daily care", [L("Nursing Charge per day", 4, 85000, 0, 3), L("Diet Charges", 8, 24000, 0, 3)])
    yield B("diet-by-the-meal-unsaid", "Eight diet charges in a 4 night stay, two meals a day, and the bill does not say so. Not asked about.", [room(), care, doctors()])
    stay = [("Room charges", [L("ICU Bed", 2, 1200000, 0, 1), L("Private Ward Bed", 2, 500000, 2, 3)]),
            ("Nursing and daily care", [L("Nursing Charge per day", 3, 150000, 0, 2), L("Nursing Charge per day", 3, 85000, 2, 4)]), doctors()]
    yield B("nursing-on-the-day-of-a-move", "Nursing at both rates on the day of the move, and on the day of leaving: 6 days in 4 nights. Correct.", stay)
    other = ("Other", [L("Ward Sundries Kit", 1, 40000, 1, flag="UNEXPLAINED")])
    yield B("vague-word-in-a-name", "A name that holds \"Sundries\" among other words.", [*usual(), other], classes=[("UNEXPLAINED", "Worth asking")])
    stay = [("Room charges", [L("ICU Bed", 4, 1200000, 0, 3), L("ICU Charges", 4, 200000, 0, 3)]), nursing(), doctors()]
    yield B("room-under-two-names", "One intensive care room under two names on the same days. One can be a fee: no room check runs.", stay)
    stay = [("Room charges", [L("Private Ward Bed", 3, 500000, 0, 2), L("Private Ward Bed", 1, 250000, 3, 3)]), nursing(), doctors()]
    yield B("half-day-at-half-rate", "The last day at half the rate. A part of a day, not a change of rate.", stay)
    outside = ("Investigations", [L("Complete Blood Count", 1, 42000, 9), L("Serum Creatinine", 1, 28000, 10)])
    yield B("most-dates-outside", "Both dated tests and nothing else stand outside the stay, against one inside. The dates of the stay are doubted: no LOS-03.",
            [("Room charges", [L("Private Ward Bed", 4, 500000, None)]), outside, ("Pharmacy", [L("Normal Saline 500ml", 1, 4000, 1, mrp=4500)])], not_run=["LOS-03"])

    # advances
    yield B("advance-refund-receipt", "A refund stands among the receipts, and less is credited than they add up to. CAL-06 must not run.",
            usual(), receipts=(1000000, 500000, -200000), credited=1000000, not_run=["CAL-06"])
    yield B("advance-no-credit-line", "Receipts are listed, and no line takes an advance off. CAL-06 must not run.", usual(), credited=False, not_run=["CAL-06"])

    # repeats, part days, dates of a room line
    cons = [L("Syringe 5ml", 5, 800, None, mrp=1000), L("Syringe 5ml", 5, 800, None, mrp=1000)]
    yield B("repeat-with-no-date", "The same row twice with no date. Never a repeat.", with_rows("Consumables", cons))
    care = [("Nursing and daily care", [L("Nursing Charge per day", 12, 14000, 0, 3, unit="half days"), L("Diet Charge per day", 4, 48000, 0, 3)])]
    no = 2
    yield B("half-days-on-daily-charge", "A per-day nursing charge of 12 half days in 4 nights. DAILY-EXCESS does not run on that line.",
            [room(), *care, doctors()], unchecked=[("DAILY-EXCESS", no, "hours_or_half_days")])
    stay = [("Room charges", [L("ICU Bed", 2, 1200000, 0, 1), L("Private Ward Bed", 3, 500000, 1, 2)]), nursing(), doctors()]
    yield B("room-quantity-fits-no-dates", "The ward line has 3 days for dates 1 apart. Its nights are unknown, so no overlap with ICU can be told. 5 room days for 4 nights is no LOS-01.",
            stay, unchecked=[("ROOM-OVERLAP", 2, "dates_unknown")])

    yield long_bill()


def long_bill():
    """200 rows with wrong sums in rows, two subtotals, the total and the balance."""
    r = random.Random(20261230); nights = 10
    drugs = [("Paracetamol 650mg Tab", 200), ("Pantoprazole 40mg Inj", 5000), ("Ceftriaxone 1g Inj", 6000), ("Ondansetron 4mg Inj", 1200), ("Normal Saline 500ml", 4000),
             ("Ringer Lactate 500ml", 5000), ("Tramadol 50mg Inj", 2500), ("Enoxaparin 40mg Inj", 40000), ("Metronidazole 100ml Inf", 2200), ("Dexamethasone 4mg Inj", 1100)]
    things = [("Syringe 5ml", 800), ("Syringe 10ml", 1200), ("IV Cannula 20G", 9000), ("IV Infusion Set", 12000), ("Surgical Gloves 7.5", 6000),
              ("Micropore Tape 1in", 5000), ("Gauze Swab Pack", 7500), ("Urine Bag", 14000), ("ECG Electrode", 2000)]
    checks = [("Complete Blood Count", 42000), ("Serum Creatinine", 28000), ("Liver Function Test", 95000), ("Serum Electrolytes", 64000), ("CRP", 72000), ("Blood Sugar Random", 12000)]
    by = {"Investigations": [], "Pharmacy": [], "Consumables": []}
    for d in range(nights):
        for section, pool, k in (("Investigations", checks, 4), ("Pharmacy", drugs, 8), ("Consumables", things, 6)):
            for name, rate in r.sample(pool, k):
                mrp = None if section == "Investigations" else rate * 12 // 10
                by[section].append(L(name, 1 if section == "Investigations" else r.randint(1, 5), rate, d, mrp=mrp))
    sections = [room(nights), nursing(nights), *by.items()]
    spare = 200 - sum(len(rows) for _, rows in sections)
    assert 0 <= spare
    by_day = ("Professional fees", [L(("Consultant Visit - Dr Test One", "Consultant Visit - Dr Test Two")[i // nights], 1, 90000, i % nights) for i in range(spare)])
    sections.insert(2, by_day)
    for section, at, off in (("Investigations", 7, 10000), ("Pharmacy", 3, 5000), ("Pharmacy", 61, 1000), ("Consumables", 20, 45000), ("Consumables", 46, 2000)):
        l = by[section][at]; l["amount"] += off; l["_flag"] = ["CAL-01"]
    return Bill("long-200-rows", "200 rows: five wrong rows, two wrong subtotals, a wrong total and a wrong balance.", sections, nights=nights,
                subtotal_off={"Pharmacy": 90000, "Consumables": 27000}, gross_off=100000, balance_off=150000, receipts=(2000000, 2500000),
                errors=[("CAL-02", "Pharmacy"), ("CAL-02", "Consumables"), ("CAL-03", "Gross total"), ("CAL-07", "Balance")])


def main():
    for d in (FILES, ANSWERS): shutil.rmtree(d, ignore_errors=True); d.mkdir()
    for b in bills(): b.make()
    print(f"Made {len(list(ANSWERS.glob('*.json')))} bills for the checks in {FILES}")


if __name__ == "__main__":
    main()
