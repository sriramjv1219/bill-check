# /// script
# requires-python = ">=3.11"
# dependencies = ["reportlab", "pypdfium2", "pillow"]
# ///
"""Make the harder made-up bills that the first 60 do not cover: scans, Hindi rows, a protected PDF, other layouts.

Every name, hospital and price is invented. Run:  npm run test-bills
"""
import json, random, shutil
from datetime import date
from io import BytesIO
from pathlib import Path

import pypdfium2 as pdfium
from PIL import Image
from reportlab.lib.colors import HexColor
from reportlab.lib.pagesizes import A4, landscape
from reportlab.lib.utils import ImageReader
from reportlab.pdfbase import pdfmetrics
from reportlab.pdfbase.ttfonts import TTFError, TTFont
from reportlab.pdfgen.canvas import Canvas

import generate as g

SEED = 4127
OUT = Path(__file__).parent
FILES, ANSWERS = OUT / "more", OUT / "more-answers"
PASSWORD = "made-up-1234"
SANS, SERIF, MONO = ("Helvetica", "Helvetica-Bold"), ("Times-Roman", "Times-Bold"), ("Courier", "Courier-Bold")
HINDI = [("ड्रेसिंग शुल्क", 45000), ("मरीज़ का भोजन", 62000)]

# key, heading, x, right-aligned
BASIC = [("no", "Sl No", 36, 0), ("date", "Date", 62, 0), ("item", "Description", 158, 0), ("qty", "Qty", 370, 1), ("rate", "Rate", 455, 1), ("amount", "Amount", 556, 1)]
NO_RATE = [("no", "S.No", 36, 0), ("date", "Date", 62, 0), ("item", "Service Name", 158, 0), ("qty", "Units", 420, 1), ("amount", "Amount (Rs)", 556, 1)]
RULED = [("no", "No", 40, 0), ("item", "Item", 72, 0), ("batch", "Batch No", 235, 0), ("exp", "Expiry", 300, 0), ("mrp", "MRP", 392, 1), ("qty", "Qty", 424, 1), ("rate", "Rate", 484, 1), ("amount", "Total", 554, 1)]
LINES = (36, 68, 231, 296, 340, 396, 428, 488, 558)
DOTS = [("date", "DATE", 36, 0), ("item", "DESCRIPTION", 156, 0), ("qty", "QTY", 355, 1), ("rate", "RATE", 440, 1), ("amount", "AMT", 545, 1)]
WIDE = [("no", "#", 40, 0), ("date", "Date", 70, 0), ("item", "Particulars", 160, 0), ("qty", "Qty", 480, 1), ("rate", "Rate", 580, 1), ("mrp", "MRP", 680, 1), ("amount", "Amount", 800, 1)]


def hindi_font():
    """The fonts for Hindi come with the computer. Without one, these bills cannot be made."""
    for path, index in [("/System/Library/Fonts/Supplemental/Devanagari Sangam MN.ttc", 0), ("/System/Library/Fonts/Supplemental/ITFDevanagari.ttc", 0),
                        ("/System/Library/Fonts/Devanagari Sangam MN.ttc", 0), ("/System/Library/Fonts/ITFDevanagari.ttc", 0), ("/System/Library/Fonts/DevanagariMT.ttc", 0),
                        ("/usr/share/fonts/truetype/noto/NotoSansDevanagari-Regular.ttf", 0), ("/usr/share/fonts/truetype/lohit-devanagari/Lohit-Devanagari.ttf", 0)]:
        try:
            pdfmetrics.registerFont(TTFont("Hindi", path, subfontIndex=index)); return "Hindi"
        except (OSError, TTFError): continue
    raise SystemExit("No Hindi font was found. On Linux: apt install fonts-noto-core")


class Page:
    """Draws one bill of one or more pages, and remembers what is on it and where."""

    def __init__(self, seed, *, cols=BASIC, f=SANS, size=8.6, gap=19, per_page=26, pages=1, wide=False, ruled=False, dots=False, ink="#1d3b53", text="#111111", mrp=False, hindi=False,
                 heads=True, sections=True, subtotals=True, totals=("gross", "discount", "net", "advance", "balance"), hospital="Lantern Hill Test Hospital", encrypt=None,
                 shade=False, two_lines=False, stamp=False):
        r = self.r = random.Random(SEED + seed); b = g.Bill(700 + seed, random.Random(SEED * 7 + seed), {"RX-01"} if mrp else set()); b.mrp = mrp
        self.size_pt = landscape(A4) if wide else A4; W, H = self.size_pt; self.pdf = BytesIO(); self.places = []
        c = Canvas(self.pdf, pagesize=self.size_pt, invariant=1, encrypt=encrypt); c.setTitle("Synthetic test bill"); right = W - 36
        pool = [l for l in b.lines if not ruled or l["section"] in ("Pharmacy", "Consumables")]
        names = list(dict.fromkeys(l["section"] for l in pool)); want = per_page * pages - 2 * len(names) * (not ruled); picked = []
        for n, s in enumerate(names):
            mine = [l for l in pool if l["section"] == s]; k = min(len(mine), max(1, round((want - len(picked)) / (len(names) - n))))
            at = r.randrange(len(mine) - k + 1); picked += mine[at:at + k]
        self.lines = [dict({k: v for k, v in l.items() if k not in ("top", "bottom")}, no=i, mrp=l["mrp"] if mrp else None) for i, l in enumerate(picked, 1)]
        for l in self.lines:
            if ruled: l["section"] = ""
        self.unread = []; self.subtotals = {}; self.pages = 1; y = 0; pick = set()
        if hindi: pick = {4, len(self.lines) // 2}
        up = str.upper if dots else str; ink, black = HexColor(ink), HexColor(text)

        def put(x, rt, s, y): (c.drawRightString if rt else c.drawString)(x, y, up(s))
        def place(what, y, size): self.places.append((what, self.pages, y + .75 * size, y - .22 * size))
        def footer():
            if dots:                                             # thin white lines break the letters up
                c.setStrokeColor(HexColor("#ffffff")); c.setLineWidth(.3); yy = 40
                while yy < H - 25: c.line(30, yy, W - 30, yy); yy += 1.3
            c.setFillColor(HexColor("#555555")); c.setFont("Helvetica", 7); c.drawString(36, 22, "SYNTHETIC TEST SAMPLE. NOT A REAL BILL. All names and prices are invented.")
        def top():
            nonlocal y
            c.setFillColor(ink); c.setFont(f[1], 14); c.drawString(36, H - 42, up(hospital)); c.setFillColor(black); c.setFont(f[0], 9); y = H - 58
            if self.pages == 1:
                c.drawString(36, y, up("Patient: Test Patient")); c.drawString(330, y, up("Bill Type: Final")); y -= 13
                c.drawString(36, y, up(f"Admitted: {b.admit:%d-%m-%Y}")); c.drawString(330, y, up(f"Discharged: {b.leave:%d-%m-%Y}")); y -= 13
            y -= 8; c.setStrokeColor(ink); c.setLineWidth(.6); self.table_top = y + 12
            if heads:
                c.line(36, y + 12, right, y + 12); c.setFont(f[1], size)
                for k, h, x, rt in cols: put(x, rt, h, y)
                y -= 6; c.line(36, y, right, y); y -= gap * .7
        def grid():
            if ruled:
                for x in LINES: c.line(x, self.table_top, x, y + gap - 5)
        def room(n):
            nonlocal y
            if y - n * gap < 50: grid(); footer(); c.showPage(); self.pages += 1; top()
        top(); section = None; total = 0
        def subtotal(s):
            nonlocal y
            if not subtotals or not sections: return
            room(1); v = sum(l["amount"] for l in self.lines if l["section"] == s) + sum(u["amount"] for u in self.unread if u["section"] == s); self.subtotals[s] = v
            c.setFillColor(black); c.setFont(f[1], size); put(cols[-2][2], 1, f"Sub Total - {s}", y); put(cols[-1][2], 1, g.rs(v), y); y -= gap
        for l in self.lines:
            if l["section"] != section and sections and l["section"]:
                if section: subtotal(section)
                section = l["section"]; room(3); c.setFillColor(ink); c.setFont(f[1], size + .8); c.drawString(36, y, section.upper()); y -= gap * .8
            room(1); l["page"] = self.pages
            if shade and l["no"] % 2: c.setFillColor(HexColor("#d4d4d4")); c.rect(36, y - .35 * gap, right - 36, gap, stroke=0, fill=1)
            c.setFillColor(black); c.setFont(f[0], size); a, z = date.fromisoformat(l["date"]), date.fromisoformat(l["end_date"])
            for k, h, x, rt in cols:
                s = {"date": f"{a:%d-%m-%y}" + (f" to {z:%d-%m-%y}" if z != a else ""), "batch": f"{r.choice('BKTX')}{r.randint(1000, 9999)}", "exp": f"{r.randint(1, 12):02d}/{r.randint(27, 29)}"}.get(k)
                if s is None: s = g.rs(l[k]) if k in ("rate", "mrp", "amount") and l[k] else str(l[k] if l[k] is not None else "")
                put(x, rt, s, y)
            place(l, y, size)
            if two_lines and l["no"] % 3 == 1:                    # a long name goes on below, with nothing else on its line
                more = r.choice(("for the ward", "as advised by doctor", "per patient")); l["item"] += f" {more}"; c.drawString(next(x for k, _, x, _ in cols if k == "item"), y - 9.5, more)
                self.places[-1] = (l, self.pages, y + .75 * size, y - 9.5 - .22 * size)
            if ruled: c.setStrokeColor(ink); c.setLineWidth(.4); c.line(36, y - 5, right, y - 5)
            y -= gap
            if l["no"] in pick:                                  # a row that no English reader can read
                name, paise = HINDI[len(self.unread) % 2]; room(1); u = dict(after=l["no"], section=l["section"], page=self.pages, text=name, amount=paise); self.unread.append(u)
                c.setFont("Hindi", size + 1); c.drawString(158, y, name); c.setFont(f[0], size); put(cols[-3][2], 1, "1", y); put(cols[-2][2], 1, g.rs(paise), y); put(cols[-1][2], 1, g.rs(paise), y)
                place(u, y, size + 1); y -= gap
        if section: subtotal(section)
        if stamp:                                                # over the figures of some rows
            c.saveState(); c.translate(478, H * .55); c.rotate(16); violet = HexColor("#5a3fa0"); c.setStrokeColor(violet); c.setFillColor(violet); c.setStrokeAlpha(.75); c.setFillAlpha(.75)
            c.setLineWidth(1.8); c.ellipse(-66, -24, 66, 26); c.setFont("Helvetica-Bold", 13); c.drawCentredString(0, 2, "TEST STAMP"); c.setFont("Helvetica-Bold", 8); c.drawCentredString(0, -10, "NOT A REAL BILL"); c.restoreState()
        grid(); gross = sum(l["amount"] for l in self.lines) + sum(u["amount"] for u in self.unread)
        self.totals = finish(c, y, right, f, black, gross, totals, room=lambda: None) if totals else {}
        footer(); c.showPage(); c.save()
        self.header = dict(hospital=hospital, admitted=b.admit.isoformat(), discharged=b.leave.isoformat(), nights=b.nights, mrp_printed=mrp)

    def picture(self, page, scale=2.1): return pdfium.PdfDocument(self.pdf.getvalue())[page - 1].render(scale=scale).to_pil().convert("RGB")

    def answer(self, name, kind, files, moves=None):
        W, H = self.size_pt
        for l, page, top, bottom in self.places:
            move = moves[page - 1] if moves else lambda x, y: (x, y)
            ys = [100 * move(x / W, 1 - y / H)[1] for x in (36, W - 36) for y in (top, bottom)]; l["top"], l["bottom"] = round(min(ys), 2), round(max(ys), 2)
        return dict(bill=name, synthetic=True, kind=kind, files=files, pages=self.pages, amounts_in="paise", header=self.header, lines=self.lines, subtotals=self.subtotals, totals=self.totals, unread=self.unread)


def finish(c, y, right, f, black, gross, names, room=None):
    disc = (gross * 5 + 50) // 100; adv = 1500000; net = gross - disc; all_ = dict(gross=gross, discount=disc, net=net, advance=adv, balance=net - adv)
    if names == ("grand",): all_, names = dict(gross=gross), ("gross",); label = {"gross": "Grand Total"}
    else: label = dict(gross="Gross Total", discount="Less: Discount (5%)", net="Net Amount", advance="Less: Advance Paid", balance="Balance Due" if net >= adv else "Refund Due")
    y -= 6; c.setFillColor(black)
    for n in names:
        c.setFont(f[1] if n in ("gross", "net", "balance") else f[0], 9.5); c.drawString(300, y, label[n]); c.drawRightString(right - 3, y, g.rs(abs(all_[n]))); y -= 14
    assert y > 30, y
    return dict(all_, discount_percent=5 if "discount" in names else 0)


def save(name, kind, page, files, moves=None, answers=ANSWERS): (answers / f"{name}.json").write_text(json.dumps(page.answer(name, kind, files, moves), indent=1, ensure_ascii=False))


def pdf(name, page, data=None): (FILES / f"{name}.pdf").write_bytes(data or page.pdf.getvalue()); save(name, "pdf", page, [f"{name}.pdf"])


def photos(name, page, seed, poor=False, turn=0, files_in=FILES, answers=ANSWERS):
    """Turn is how far the paper lies turned in the photo, in degrees against the clock. Then the rows have no top and bottom."""
    files, moves = [], []
    for n in range(1, page.pages + 1):
        im, move = g.photo(page.picture(n), random.Random(SEED + seed * 100 + n), poor); moves.append(move)
        if turn: im = im.rotate(turn, expand=True)
        im.save(files_in / f"{name}-page-{n:02d}.jpg", quality=66); files.append(f"{name}-page-{n:02d}.jpg")
    if turn: page.places = []
    save(name, "poor-photo" if poor else "good-photo", page, files, moves, answers)


def scan(page, name, hidden_pages, moves=None):
    """A PDF from a scanning app: a picture of each page, with hidden text behind it that holds wrong digits."""
    out = BytesIO(); W, H = page.size_pt; c = Canvas(out, pagesize=page.size_pt, invariant=1); source = pdfium.PdfDocument(page.pdf.getvalue()); r = random.Random(SEED)
    for n in hidden_pages:
        jpeg = BytesIO(); page.picture(n).save(jpeg, "JPEG", quality=60); jpeg.seek(0); c.drawImage(ImageReader(jpeg), 0, 0, W, H); t = source[n - 1].get_textpage()
        for i in range(t.count_rects()):
            x0, y0, x1, y1 = t.get_rect(i); s = t.get_text_bounded(x0, y0, x1, y1).strip()
            if not s: continue
            if "." in s and s[0].isdigit() and r.random() < .3: s = s.replace("8", "3").replace("1", "7")
            o = c.beginText(x0, y0); o.setFont("Helvetica", 8); o.setTextRenderMode(3); o.textOut(s); c.drawText(o)
        c.showPage()
    c.save(); return out.getvalue()


def main():
    for d in (FILES, ANSWERS): shutil.rmtree(d, ignore_errors=True); d.mkdir()
    hindi_font()
    p = Page(1, pages=2); pdf("scan-with-hidden-text", p, scan(p, "scan", [1, 2]))
    p = Page(2, pages=3)                                         # pages 1 and 3 are digital, page 2 is a scan
    a, b = pdfium.PdfDocument(p.pdf.getvalue()), pdfium.PdfDocument(scan(p, "scan", [2])); both = pdfium.PdfDocument.new()
    both.import_pages(a, [0]); both.import_pages(b, [0]); both.import_pages(a, list(range(2, p.pages))); o = BytesIO(); both.save(o); pdf("digital-and-scanned", p, o.getvalue())
    pdf("hindi-rows", Page(3, hindi=True)); photos("hindi-rows-photo", Page(4, hindi=True), 4)
    from reportlab.lib.pdfencrypt import StandardEncryption
    pdf("protected", Page(5, encrypt=StandardEncryption(PASSWORD, ownerPassword=PASSWORD, strength=128)))
    pdf("no-rate-column", Page(6, cols=NO_RATE)); photos("no-rate-column-photo", Page(7, cols=NO_RATE), 7)
    pdf("no-rate-no-headings", Page(8, cols=NO_RATE, heads=False, sections=False, totals=("grand",)))
    pdf("only-a-grand-total", Page(9, subtotals=False, totals=("grand",))); photos("only-a-grand-total-photo", Page(10, subtotals=False, totals=("grand",)), 10)
    pdf("ruled-table", Page(11, cols=RULED, ruled=True, mrp=True, size=8, gap=17, per_page=32)); photos("ruled-table-photo", Page(12, cols=RULED, ruled=True, mrp=True, size=8, gap=17, per_page=32), 12)
    photos("dot-matrix-photo", Page(13, cols=DOTS, f=("Courier", "Courier"), size=9, gap=16, per_page=30, dots=True, ink="#333333", text="#333333"), 13)
    photos("faint-photo", Page(14, f=SERIF, size=9, ink="#8c8c8c", text="#949494"), 14)
    photos("sideways-photo", Page(15, cols=WIDE, wide=True, mrp=True, per_page=16, totals=()), 15, turn=90); photos("sideways-left-photo", Page(16, cols=WIDE, wide=True, mrp=True, per_page=16, totals=()), 16, turn=270)
    photos("upside-down-photo", Page(17), 17, turn=180)
    for name, make in (("summary-page", lambda p: pdf("summary-page", p)), ("summary-page-photo", lambda p: photos("summary-page-photo", p, 18))): make(summary())
    print(f"Made {len(list(ANSWERS.glob('*.json')))} harder bills in {FILES}")


def summary():
    """The last page of a bill: totals for each section, and receipts, but no lines."""
    p = Page.__new__(Page); p.size_pt = A4; p.pdf = BytesIO(); W, H = A4; c = Canvas(p.pdf, pagesize=A4, invariant=1); f = SANS; c.setTitle("Synthetic test bill"); black = HexColor("#111111")
    c.setFont(f[1], 14); c.drawString(36, H - 42, "Lantern Hill Test Hospital"); c.setFont(f[0], 9); c.drawString(36, H - 60, "Admitted: 03-06-2026"); c.drawString(330, H - 60, "Discharged: 11-06-2026")
    p.subtotals = {"Room charges": 4960000, "Nursing and daily care": 1064000, "Professional fees": 1350000, "Investigations": 1189000, "Pharmacy": 2017450, "Consumables": 962300}; y = H - 100
    c.setFont(f[1], 10); c.drawString(150, y, "BILL SUMMARY"); y -= 18
    for s, v in p.subtotals.items(): c.setFont(f[0], 9.5); c.drawString(150, y, s); c.drawRightString(W - 39, y, g.rs(v)); y -= 16
    p.totals = finish(c, y, W - 36, f, black, sum(p.subtotals.values()), ("gross", "discount", "net", "advance", "balance")); y -= 100
    c.setFont(f[1], 10); c.drawString(150, y, "ADVANCE RECEIPTS"); y -= 16; c.setFont(f[0], 9.5); p.totals["receipts"] = []
    for no, d, v in (("R0711", "2026-06-03", 1000000), ("R0745", "2026-06-06", 500000)):
        c.drawString(150, y, f"{no}  {date.fromisoformat(d):%d-%m-%Y}"); c.drawRightString(W - 39, y, g.rs(v)); y -= 16; p.totals["receipts"].append(dict(no=no, date=d, amount=v))
    c.setFillColor(HexColor("#555555")); c.setFont(f[0], 7); c.drawString(36, 22, "SYNTHETIC TEST SAMPLE. NOT A REAL BILL. All names and prices are invented."); c.showPage(); c.save()
    p.lines, p.unread, p.places, p.pages = [], [], [], 1; p.header = dict(hospital="Lantern Hill Test Hospital", admitted="2026-06-03", discharged="2026-06-11", nights=8, mrp_printed=False); return p


if __name__ == "__main__":
    main()
