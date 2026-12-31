# /// script
# requires-python = ">=3.11"
# dependencies = ["reportlab", "pypdfium2", "pillow"]
# ///
"""Make the made-up photo bills that F5 needs: the hard page styles that more.py lacks, and a fresh set.

The fresh set has seeds and layouts that no reading rule was tuned on. Look at its results, and do not tune on it.
Every name, hospital and price is invented. Run:  npm run test-bills
"""
import json, shutil
from pathlib import Path

import more as m

OUT = Path(__file__).parent
FILES, ANSWERS = OUT / "photos", OUT / "photo-answers"
MRP = [("no", "Sl No", 36, 0), ("date", "Date", 62, 0), ("item", "Description", 158, 0), ("qty", "Qty", 350, 1), ("rate", "Rate", 420, 1), ("mrp", "MRP", 486, 1), ("amount", "Amount", 556, 1)]
# Layouts of the fresh set: other headings, another order, and one with no row numbers.
FRESH_A = [("no", "Sr.", 32, 0), ("item", "Particulars", 58, 0), ("date", "Dt.", 215, 0), ("qty", "Nos.", 345, 1), ("mrp", "M.R.P.", 412, 1), ("rate", "Price", 482, 1), ("amount", "Total (Rs.)", 558, 1)]
FRESH_B = [("date", "Service Date", 36, 0), ("item", "Item Name", 140, 0), ("qty", "Quantity", 360, 1), ("rate", "Unit Price", 452, 1), ("amount", "Net Amt", 556, 1)]
FRESH_C = [("no", "S.No", 36, 0), ("item", "Service Name", 66, 0), ("qty", "Units", 270, 1), ("date", "Date", 290, 0), ("rate", "Rate", 455, 1), ("amount", "Amount", 556, 1)]


def main():
    for d in (FILES, ANSWERS): shutil.rmtree(d, ignore_errors=True); d.mkdir()
    def photos(name, page, seed, poor=False): m.photos(name, page, seed, poor, files_in=FILES, answers=ANSWERS)
    photos("small-print-photo", m.Page(31, cols=MRP, size=6.4, gap=12.5, per_page=38, mrp=True), 31)
    photos("shaded-rows-photo", m.Page(32, cols=MRP, shade=True, mrp=True), 32)
    photos("names-on-two-lines-photo", m.Page(33, two_lines=True, gap=25, per_page=26), 33)
    photos("stamp-over-figures-photo", m.Page(34, stamp=True), 34)
    fresh = [(FRESH_A, dict(mrp=True, f=m.SERIF, size=9.2)), (FRESH_B, dict(size=9)), (FRESH_C, dict(size=8.8, gap=18)), (FRESH_A, dict(mrp=True, size=8.2, gap=17)),
             (FRESH_B, dict(f=m.SERIF, size=9.4)), (FRESH_C, dict(size=8.8))]
    for i, (cols, how) in enumerate(fresh, 1):
        photos(f"fresh-{i}", m.Page(9000 + 17 * i, cols=cols, pages=2, hospital="Paper Boat Test Hospital", **how), 60 + i, poor=i > 4)
    for path in ANSWERS.glob("*.json"):                          # what the generator charges above the MRP is a finding
        key = json.loads(path.read_text()); over = [l for l in key["lines"] if l["mrp"] and l["rate"] - l["mrp"] > 100]
        if over: key["expected_findings"] = [dict(check="RX-01" if l["section"] == "Pharmacy" else "CON-04", line=l["no"], detail="Rate is above the printed MRP", page=l["page"]) for l in over]
        path.write_text(json.dumps(key, indent=1, ensure_ascii=False))
    print(f"Made {len(list(ANSWERS.glob('*.json')))} photo bills in {FILES}")


if __name__ == "__main__":
    main()
