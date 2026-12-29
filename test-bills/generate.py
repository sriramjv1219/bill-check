# /// script
# requires-python = ">=3.11"
# dependencies = ["reportlab", "pypdfium2", "pillow"]
# ///
"""Make synthetic hospital bills with known errors.

Every name, hospital and price is invented. Each page is marked as a test sample.
The numbers never change, so the bills can be made again on any computer.
Run:  npm run test-bills
"""
import json, math, os, random, shutil
from concurrent.futures import ProcessPoolExecutor
from datetime import date, timedelta
from pathlib import Path

import pypdfium2 as pdfium
from PIL import Image, ImageChops, ImageFilter
from reportlab.lib.colors import HexColor
from reportlab.lib.pagesizes import A4
from reportlab.pdfgen.canvas import Canvas

SEED = 20261224
OUT = Path(__file__).parent
CHECKS = ["CAL-01", "CAL-02", "CAL-03", "CAL-04", "CAL-06", "CAL-07", "DUP-01", "LOS-01",
          "LOS-03", "RM-02", "RX-01", "RX-03", "CON-04",
          "ROOM-OVERLAP", "DAILY-EXCESS", "UNEXPLAINED"]
BILLS, CLEAN, PER_CHECK = 60, 15, 10

HOSPITALS = ["Neem Grove Hospital", "Blue Kite Medical Centre", "Riverstone Test Hospital", "Marigold Lane Hospital"]
PEOPLE = ["Test Patient A", "Test Patient B", "Test Patient C", "Test Patient D", "Test Patient E"]
CASES = ["Dengue fever", "Knee replacement", "Appendix removal", "Pneumonia", "Gallbladder removal"]
# name, rate in paise
DRUGS = [("Paracetamol 650mg Tab", 210), ("Pantoprazole 40mg Inj", 5480), ("Ceftriaxone 1g Inj", 6350),
         ("Ondansetron 4mg Inj", 1290), ("Amoxiclav 1.2g Inj", 13840), ("Normal Saline 500ml", 4260),
         ("Ringer Lactate 500ml", 5120), ("Tramadol 50mg Inj", 2475), ("Enoxaparin 40mg Inj", 41800),
         ("Metronidazole 100ml Inf", 2230), ("Dexamethasone 4mg Inj", 1140), ("Potassium Chloride Inj", 2860)]
CONSUMABLES = [("Syringe 5ml", 840), ("Syringe 10ml", 1170), ("IV Cannula 20G", 9400), ("IV Infusion Set", 11800),
               ("Surgical Gloves 7.5", 6200), ("Micropore Tape 1in", 5400), ("Gauze Swab Pack", 7600),
               ("Urine Bag", 14200), ("ECG Electrode", 1900), ("Three-way Stopcock", 8700)]
TESTS = [("Complete Blood Count", 42000), ("Serum Creatinine", 28000), ("Liver Function Test", 95000),
         ("Serum Electrolytes", 64000), ("Chest X-ray", 55000), ("ECG", 35000), ("Ultrasound Abdomen", 180000),
         ("CRP", 72000), ("Blood Sugar Random", 12000), ("Urine Routine", 18000)]
DOCTORS = [("Consultant Visit - Dr Test One", 90000), ("Consultant Visit - Dr Test Two", 120000), ("Physiotherapy Session", 60000)]
VAGUE = ["Miscellaneous Charges", "Other Charges", "Sundry Items", "Hospital Service Charge"]


def rs(p):
    """Paise to Indian-style rupees: 1234567 -> 12,345.67"""
    sign, p = ("-" if p < 0 else ""), abs(p)
    whole, dec = str(p // 100), p % 100
    head, tail = whole[:-3], whole[-3:]
    while head:
        tail, head = head[-2:] + "," + tail, head[:-2]
    return f"{sign}{tail}.{dec:02d}"


class Bill:
    def __init__(self, n, rng, errors):
        self.n, self.r, self.errors = n, rng, errors
        self.key, self.may, self.lines = [], [], []
        self.admit = date(2026, 1, 5) + timedelta(days=rng.randrange(300))
        self.nights = rng.randint(7, 14)
        self.leave = self.admit + timedelta(days=self.nights)
        self.mrp = rng.random() < .5 or "RX-01" in errors or "CON-04" in errors
        self.build()

    def add(self, section, item, qty, rate, start, end=None, mrp=None):
        line = dict(section=section, item=item, qty=qty, rate=rate, amount=qty * rate, date=start.isoformat(),
                    end_date=(end or start).isoformat(), mrp=mrp if self.mrp else None)
        self.lines.append(line)
        return line

    def error(self, check, line=None, **info):
        self.key.append(dict(check=check, line=line, **info))

    def build(self):
        r, e, day = self.r, self.errors, timedelta(days=1)
        # Rooms: ICU first for some stays, then the ward. One charge per night.
        icu = r.choice([0, 0, 2]) if "ROOM-OVERLAP" not in e else 2
        ward_rate, icu_rate = r.choice([450000, 620000, 780000]), r.choice([1250000, 1480000])
        ward_from = self.admit + icu * day
        ward_n = self.nights - icu
        if icu:
            self.add("Room charges", "ICU Bed", icu, icu_rate, self.admit, ward_from - day)
        if "ROOM-OVERLAP" in e:   # the ward is also charged for one ICU night
            l = self.add("Room charges", "Private Ward Bed", ward_n + 1, ward_rate, ward_from - day, self.leave - day)
            self.error("ROOM-OVERLAP", l, detail="Ward and ICU both charged for the same night")
            self.may.append("LOS-01")
        elif "LOS-01" in e:       # two extra days, so wrong under any day-counting rule
            l = self.add("Room charges", "Private Ward Bed", ward_n + 2, ward_rate, ward_from, self.leave - day)
            self.error("LOS-01", l, detail=f"{self.nights + 2} room days charged for {self.nights} nights")
        elif "RM-02" in e:
            a = max(1, ward_n // 2)
            self.add("Room charges", "Private Ward Bed", a, ward_rate, ward_from, ward_from + (a - 1) * day)
            l = self.add("Room charges", "Private Ward Bed", ward_n - a, ward_rate + 90000, ward_from + a * day, self.leave - day)
            self.error("RM-02", l, detail="Room rate rises during the stay")
        else:
            self.add("Room charges", "Private Ward Bed", ward_n, ward_rate, ward_from, self.leave - day)

        extra = 2 if "DAILY-EXCESS" in e else 0
        l = self.add("Nursing and daily care", "Nursing Charge per day", self.nights + extra, 85000, self.admit, self.leave - day)
        if extra:
            self.error("DAILY-EXCESS", l, detail=f"{self.nights + 2} daily charges for {self.nights} nights")
        self.add("Nursing and daily care", "Diet Charge per day", self.nights, 48000, self.admit, self.leave - day)

        for d in range(self.nights + 1):
            when = self.admit + d * day
            for name, rate in r.sample(DOCTORS, r.randint(1, 2)):
                self.add("Professional fees", name, 1, rate, when)
            for name, rate in r.sample(TESTS, r.randint(1, 4)):
                self.add("Investigations", name, 1, rate, when)
            # The same drug on many days is normal, and must not be called a duplicate.
            for name, rate in r.sample(DRUGS, r.randint(6, 10)):
                self.add("Pharmacy", name, r.randint(1, 6), rate, when, mrp=round(rate * 1.12))
            for name, rate in r.sample(CONSUMABLES, r.randint(4, 8)):
                self.add("Consumables", name, r.randint(1, 5), rate, when, mrp=round(rate * 1.2))

        used = set()
        def pick(section):
            l = r.choice([x for x in self.lines if x["section"] == section and id(x) not in used])
            used.add(id(l))
            return l
        def reprice(l, rate):
            l["rate"], l["amount"] = rate, rate * l["qty"]
        if "RX-03" in e:
            counts = {}
            for x in self.lines:
                if x["section"] == "Pharmacy": counts.setdefault(x["item"], []).append(x)
            l = r.choice([v for v in counts.values() if len(v) > 2])[-1]
            used.add(id(l)); reprice(l, round(l["rate"] * 1.08))
            self.error("RX-03", l, detail="Same drug charged at a higher rate on this date")
        for check, section in (("RX-01", "Pharmacy"), ("CON-04", "Consumables")):
            if check in e:
                name = pick(section)["item"]     # reprice every line, so the rate stays consistent
                hit = [x for x in self.lines if x["item"] == name]
                if check == "RX-01" and any(k["check"] == "RX-03" and k["line"]["item"] == name for k in self.key):
                    name = next(x["item"] for x in self.lines if x["section"] == section and x["item"] != name)
                    hit = [x for x in self.lines if x["item"] == name]
                for l in hit:
                    used.add(id(l)); reprice(l, round(l["mrp"] * 1.15))
                    self.error(check, l, detail="Rate is above the printed MRP")
        if "LOS-03" in e:
            l = self.add("Investigations", "Thyroid Profile", 1, 88000, self.leave + r.randint(2, 4) * day)
            self.error("LOS-03", l, detail="Dated after discharge")
        if "UNEXPLAINED" in e:
            l = self.add("Other", r.choice(VAGUE), 1, r.randint(8, 60) * 10000, self.leave)
            self.error("UNEXPLAINED", l, detail="No description of what was supplied")
        if "DUP-01" in e:
            src = pick("Investigations")
            l = dict(src); self.lines.insert(self.lines.index(src) + 1, l)
            self.error("DUP-01", l, detail="Same item, date, quantity and rate as the line above")
        if "CAL-01" in e:
            l = pick("Consumables")
            l["amount"] += r.choice([1000, 5000, 10000, 45000])
            self.error("CAL-01", l, expected=l["qty"] * l["rate"], detail="Quantity x rate does not equal amount")

        order = []
        for x in self.lines:
            if x["section"] not in order: order.append(x["section"])
        self.lines.sort(key=lambda x: order.index(x["section"]))
        for i, l in enumerate(self.lines, 1): l["no"] = i
        self.subtotals = {s: sum(x["amount"] for x in self.lines if x["section"] == s) for s in order}
        if "CAL-02" in e:
            s = r.choice(["Pharmacy", "Consumables", "Investigations"]); ok = self.subtotals[s]
            self.subtotals[s] += r.choice([10000, 27000, 90000])
            self.error("CAL-02", where=s, expected=ok, detail="Lines do not add up to the subtotal")
        gross = sum(self.subtotals.values()); self.gross = gross
        if "CAL-03" in e:
            self.gross += r.choice([50000, 100000, 250000])
            self.error("CAL-03", where="Gross total", expected=gross, detail="Subtotals do not add up to the gross total")
        self.pct = r.choice([5, 10]) if "CAL-04" in e else r.choice([0, 5, 10])
        ok = (self.gross * self.pct + 50) // 100; self.discount = ok
        if "CAL-04" in e:
            self.discount -= r.choice([50000, 120000])
            self.error("CAL-04", where="Discount", expected=ok, detail="Discount is less than the stated percentage")
        self.net = self.gross - self.discount
        self.receipts = [dict(no=f"R{self.n:03d}{k}", date=(self.admit + k * day).isoformat(), amount=r.choice([1000000, 2000000, 2500000]))
                         for k in range(r.randint(2, 3))]
        ok = sum(x["amount"] for x in self.receipts); self.credited = ok
        if "CAL-06" in e:
            self.credited -= self.receipts[-1]["amount"]
            self.error("CAL-06", where="Advance credited", expected=ok, detail="One advance receipt was not credited")
        ok = self.net - self.credited; self.balance = ok
        if "CAL-07" in e:
            self.balance += r.choice([20000, 150000])
            self.error("CAL-07", where="Balance", expected=ok, detail="Net minus advance does not equal the balance")

    # ---- drawing ----
    def draw(self, path):
        style = self.n % 4
        self.style = style
        ink = HexColor(["#123a63", "#222222", "#6a1b3a", "#0b5a4a"][style])
        font, bold = [("Helvetica", "Helvetica-Bold"), ("Times-Roman", "Times-Bold"), ("Courier", "Courier-Bold"), ("Helvetica", "Helvetica-Bold")][style]
        size, W, H = (7.6 if style == 2 else 8.6), *A4
        c = Canvas(str(path), pagesize=A4, invariant=1)
        c.setTitle(f"Synthetic test bill {self.n:03d}")
        names = [("Date", "Particulars", "Qty", "Rate", "MRP", "Amount"), ("Dt.", "Description of Service", "Units", "Unit Price", "M.R.P.", "Total (Rs.)"),
                 ("DATE", "ITEM", "QTY", "RATE", "MRP", "AMT"), ("Service Date", "Item Name", "Nos.", "Price", "MRP", "Net Amt")][style]
        xs = dict(no=36, date=60, item=150, qty=358, rate=425, mrp=482, amt=W - 36)
        page = 0; y = 0; self.places = []
        def new_page():
            nonlocal page, y
            if page: c.showPage()
            page += 1
            c.setFillColor(ink); c.setFont(bold, 15 if page == 1 else 11); c.drawString(36, H - 44, HOSPITALS[style])
            c.setFillColor(HexColor("#555555")); c.setFont(font, 7)
            c.drawString(36, 24, "SYNTHETIC TEST SAMPLE. NOT A REAL BILL. All names and prices are invented.")
            c.drawRightString(W - 36, 24, f"Page {page}")
            c.setFillColor(HexColor("#111111")); y = H - 62
            if page == 1:
                c.setFont(font, 9)
                rows = [(f"Patient: {PEOPLE[self.n % 5]}", f"Bill No: TEST/{self.n:03d}"), (f"UHID: TEST{self.n:05d}", "Bill Type: Final"),
                        (f"Admitted: {self.admit:%d-%m-%Y}", f"Discharged: {self.leave:%d-%m-%Y}"), (f"Reason: {CASES[self.n % 5]}", "Payment: Self")]
                for a, b in rows:
                    c.drawString(36, y, a); c.drawString(330, y, b); y -= 13
                y -= 4
            c.setStrokeColor(ink); c.line(36, y + 9, W - 36, y + 9)
        def heads():
            nonlocal y
            c.setFont(bold, size); c.drawString(xs["no"], y, "#"); c.drawString(xs["date"], y, names[0]); c.drawString(xs["item"], y, names[1])
            c.drawRightString(xs["qty"], y, names[2]); c.drawRightString(xs["rate"], y, names[3])
            if self.mrp: c.drawRightString(xs["mrp"], y, names[4])
            c.drawRightString(xs["amt"], y, names[5]); y -= 5; c.line(36, y, W - 36, y); y -= 12
        def room(n):
            if y < 48 + n * 20: new_page(); heads()
        new_page(); heads(); section = None
        def subtotal(s):
            nonlocal y
            room(1); c.setFont(bold, size); c.drawRightString(xs["mrp"], y, f"Sub Total - {s}"); c.drawRightString(xs["amt"], y, rs(self.subtotals[s])); y -= 20
        for l in self.lines:
            if l["section"] != section:
                if section: subtotal(section)
                section = l["section"]; room(3); c.setFillColor(ink); c.setFont(bold, size + .8); c.drawString(36, y, section.upper()); c.setFillColor(HexColor("#111111")); y -= 14
            room(1); l["page"] = page; c.setFont(font, size)
            self.places.append((l, y + .75 * size, y - .22 * size))   # where the letters start and end, in points from the bottom
            a, b = date.fromisoformat(l["date"]), date.fromisoformat(l["end_date"])
            c.drawString(xs["no"], y, str(l["no"])); c.drawString(xs["date"], y, f"{a:%d-%m-%y}" + (f" to {b:%d-%m-%y}" if b != a else ""))
            c.drawString(xs["item"], y, l["item"]); c.drawRightString(xs["qty"], y, str(l["qty"])); c.drawRightString(xs["rate"], y, rs(l["rate"]))
            if self.mrp and l["mrp"]: c.drawRightString(xs["mrp"], y, rs(l["mrp"]))
            c.drawRightString(xs["amt"], y, rs(l["amount"])); y -= 20
        subtotal(section)
        need = len(self.subtotals) + len(self.receipts) + 11
        if y < 48 + need * 14: new_page()
        def pair(a, b, f=font):
            nonlocal y
            c.setFont(f, 9.5); c.drawString(260, y, a); c.drawRightString(W - 36, y, b); y -= 14
        self.summary_page = page
        y -= 6; pair("BILL SUMMARY", "", bold)
        for s, v in self.subtotals.items(): pair(s, rs(v))
        pair("Gross Total", rs(self.gross), bold); pair(f"Less: Discount ({self.pct}%)", rs(self.discount)); pair("Net Amount", rs(self.net), bold)
        y -= 6; pair("ADVANCE RECEIPTS", "", bold)
        for x in self.receipts: pair(f"{x['no']}  {date.fromisoformat(x['date']):%d-%m-%Y}", rs(x["amount"]))
        pair("Less: Advance Paid", rs(self.credited)); pair("Balance Due" if self.balance >= 0 else "Refund Due", rs(abs(self.balance)), bold)
        if self.n % 3 == 0:
            c.saveState(); c.translate(130, y + 60); c.rotate(14); c.setStrokeColor(HexColor("#5a3fa0")); c.setFillColor(HexColor("#5a3fa0"))
            c.setLineWidth(1.6); c.ellipse(-62, -22, 62, 24); c.setFont(bold, 11); c.drawCentredString(0, -2, "TEST STAMP"); c.restoreState()
        c.save(); self.pages = page

    def answer(self, kind, files):
        key = [{**k, "line": k["line"]["no"], "page": k["line"]["page"]} if k["line"] else {**{a: b for a, b in k.items() if a != "line"}, "page": self.summary_page} for k in self.key]
        return dict(bill=f"bill-{self.n:03d}", synthetic=True, kind=kind, files=files, pages=self.pages, layout=self.style, amounts_in="paise",
                    header=dict(hospital=HOSPITALS[self.style], admitted=self.admit.isoformat(), discharged=self.leave.isoformat(), nights=self.nights, mrp_printed=self.mrp),
                    lines=self.lines, subtotals=self.subtotals,
                    totals=dict(gross=self.gross, discount_percent=self.pct, discount=self.discount, net=self.net, receipts=self.receipts, advance_credited=self.credited, balance=self.balance),
                    expected_findings=key, may_also_flag=self.may)


def photo(img, rng, poor):
    """Turn a clean page into something like a phone photo. Also returns where a point of the page ends up, from 0 to 1."""
    w, h = img.size; bg = Image.new("RGB", (w + 120, h + 120), (92, 74, 58)); bg.paste(img, (60, 60)); W, H = bg.size
    j = 46 if poor else 20
    q = [rng.randint(0, j) for _ in range(8)]
    bg = bg.transform((W, H), Image.QUAD, (q[0], q[1], q[2], H - q[3], W - q[4], H - q[5], W - q[6], q[7]), Image.BICUBIC)
    turn = rng.uniform(-1, 1) * (3.2 if poor else 1.2)
    bg = bg.rotate(turn, Image.BICUBIC, fillcolor=(92, 74, 58))
    lo = 105 if poor else 185
    shade = Image.linear_gradient("L").rotate(rng.choice([0, 90, 180, 270])).resize((W, H)).point(lambda v: lo + v * (255 - lo) // 255)
    bg = ImageChops.multiply(bg, Image.merge("RGB", (shade,) * 3))
    noise = Image.effect_noise((W, H), 22 if poor else 9)
    bg = Image.blend(bg, Image.merge("RGB", (noise,) * 3), .10 if poor else .04)

    def move(px, py):
        """QUAD says where each point comes from, so the way back is found in a few steps. Then the page is turned."""
        x = tx = 60 + px * w; y = ty = 60 + py * h
        for _ in range(20):
            u, v = x / W, y / H
            fx = q[0] * (1 - u) * (1 - v) + q[2] * (1 - u) * v + (W - q[4]) * u * v + (W - q[6]) * u * (1 - v)
            fy = q[1] * (1 - u) * (1 - v) + (H - q[3]) * (1 - u) * v + (H - q[5]) * u * v + q[7] * u * (1 - v)
            x += tx - fx; y += ty - fy
        a = math.radians(turn); dx, dy = x - W / 2, y - H / 2
        return (W / 2 + dx * math.cos(a) + dy * math.sin(a)) / W, (H / 2 - dx * math.sin(a) + dy * math.cos(a)) / H
    return bg.filter(ImageFilter.GaussianBlur(1.05 if poor else .45)), move


def plan(rng):
    """Spread each error over PER_CHECK bills. Room errors never share a bill, so each stays clear."""
    room = {"LOS-01", "ROOM-OVERLAP", "RM-02"}
    while True:
        bills = {n: set() for n in rng.sample(range(1, BILLS + 1), BILLS - CLEAN)}; ok = True
        for c in sorted(CHECKS, key=lambda c: c not in room):
            free = [n for n, e in bills.items() if not (c in room and e & room)]
            rng.shuffle(free); free.sort(key=lambda n: len(bills[n]))
            if len(free) < PER_CHECK: ok = False; break
            for n in free[:PER_CHECK]: bills[n].add(c)
        if ok and all(bills.values()): return bills


def make(n, errors, kind):
    r = random.Random(SEED * 1000 + n); b = Bill(n, r, errors)
    pdf = OUT / "bills" / f"bill-{n:03d}.pdf"; b.draw(pdf); files = [pdf.name]
    moves = [lambda x, y: (x, y)] * b.pages
    if kind != "pdf":
        files = []; doc = pdfium.PdfDocument(pdf)
        for i in range(len(doc)):
            f = OUT / "bills" / f"bill-{n:03d}-page-{i + 1:02d}.jpg"
            picture, moves[i] = photo(doc[i].render(scale=2.1).to_pil().convert("RGB"), r, kind == "poor-photo")
            picture.save(f, quality=62); files.append(f.name)
        doc.close(); pdf.unlink()
    W, H = A4
    for l, top, bottom in b.places:      # in % of the height of the page or photo
        ys = [100 * moves[l["page"] - 1](x / W, 1 - y / H)[1] for x in (36, W - 36) for y in (top, bottom)]
        l["top"], l["bottom"] = round(min(ys), 2), round(max(ys), 2)
    (OUT / "answers" / f"bill-{n:03d}.json").write_text(json.dumps(b.answer(kind, files), indent=1))


def main():
    rng = random.Random(SEED)
    for d in ("bills", "answers"):
        shutil.rmtree(OUT / d, ignore_errors=True); (OUT / d).mkdir()
    errors = plan(rng)
    kinds = ["pdf"] * 30 + ["good-photo"] * 20 + ["poor-photo"] * 10; rng.shuffle(kinds)
    with ProcessPoolExecutor(max_workers=min(8, os.cpu_count() or 4)) as pool:
        list(pool.map(make, range(1, BILLS + 1), [errors.get(n, set()) for n in range(1, BILLS + 1)], kinds))
    print(f"Made {BILLS} bills in {OUT}")


if __name__ == "__main__":
    main()
