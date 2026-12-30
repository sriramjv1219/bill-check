import { describe, expect, test } from "vitest";
import { items } from "../items";
import { newBill, type BillRecord, type PageRecord } from "../reading";
import type { Header } from "../schema";
import { sayUnconfirmed } from "../wording/second-look";
import { lineEdit, typedOf, type TypedLine } from "../correction";
import { toBill } from "../bill";
import { readPhotoPage } from "../device-reading/read-photo";
import { firstPage } from "../device-reading/rows";
import { pageOf } from "../device-reading/made-up-page";
import { judge } from "./judge";
import {
  photoRecord,
  readOf,
  type MadeUpPage,
  type MadeUpRow,
  type MadeUpTotal,
} from "./made-up-photo";

// What the review of Stage 5 of F5 found in the points of photos. Each of these gave a wrong point on a correct bill, or
// kept a real one back without a word. Every bill is made up.

const row = (
  name: string,
  qty: number,
  rate: number,
  more: MadeUpRow = {},
) => ({
  name,
  section: "Pharmacy",
  qty,
  rate,
  amount: Math.round(qty * rate * 100) / 100,
  ...more,
});
type Head = { paddle: Partial<Header>; tesseract: Partial<Header> };
function photo(
  page: MadeUpPage,
  head: Partial<Head> = {},
  at = 1,
  of = 1,
): PageRecord {
  const record = photoRecord(page, at);
  for (const { reader, page: top } of record.photo!.headers)
    Object.assign(top, {
      ...{ printedPage: at, printedPages: of },
      header: {
        ...{ hospital: null, admitted: null, discharged: null },
        ...{ billDate: null, billType: null },
        ...head[reader as keyof Head],
      },
    });
  return record;
}
/** What only one reader has, and it is wrong. The other missed it. */
const once = (field: string, value: number): MadeUpRow => ({
  paddle: { [field]: value },
  tesseract: { [field]: null },
});
const judged = (records: PageRecord[], bill: BillRecord = newBill("t")) =>
  judge(bill, records, items)!;
const shown = (...records: PageRecord[]) =>
  judged(records).findings.map(({ checkId }) => checkId);
const open = (...records: PageRecord[]) =>
  judged(records).unconfirmed.map(({ checkId, what }) => `${checkId} ${what}`);
const both = (stay: Partial<Header>) => ({ paddle: stay, tesseract: stay });

describe("1. S51.1 S51.9 the tax of a line is a part of what a total may come to", () => {
  const cases: [string, MadeUpTotal[], string?][] = [
    ["CAL-02", [{ name: "subtotal", of: "Pharmacy", value: 11_057 }]],
    ["CAL-03", [{ name: "gross", value: 11_057 }]],
    [
      "CAL-07",
      [
        { name: "gross", value: 10_150 },
        { name: "net", value: 11_057 },
      ],
    ],
    [
      "CAL-04",
      [
        { name: "gross", value: 11_057 },
        { name: "discount", value: 1015 },
      ],
      "10%",
    ],
  ];
  test.each(cases)("%s", (checkId, totals, percent) => {
    // The amounts have the tax in them where the discount is of what they are without it.
    const [bandage, gauze] = percent ? [10_900, 157] : [10_000, 150];
    const page = (more: MadeUpRow) =>
      photo({
        rows: [
          row("Bandage", 10, 1000, { tax: 900, amount: bandage, ...more }),
          row("Gauze", 2, 75, { tax: 7, amount: gauze }),
        ],
        totals,
        ...(percent && { percent }),
      });
    expect(shown(page({}))).not.toContain(checkId);
    const doubtful = page(once("tax", 90));
    expect(shown(doubtful)).not.toContain(checkId);
    expect(open(doubtful)).toContain(`${checkId} tax`);
    // Printed, and read by nobody.
    expect(shown(page({ tax: null }))).not.toContain(checkId);
  });
});

describe("2. S51.1 S51.5 another MRP is another batch", () => {
  const name = "Inj Monocef 1g";
  test("RX-03", () => {
    const page = (more: MadeUpRow, first = 100 as number | null) =>
      photo({
        rows: [
          row(name, 2, 90, { mrp: first }),
          row(name, 2, 110, { mrp: 120, ...more }),
          row("Gauze", 1, 20, { mrp: 30 }),
        ],
      });
    expect(shown(page({}))).toEqual([]);
    expect(shown(page(once("mrp", 100)))).toEqual([]);
    expect(open(page(once("mrp", 100)))).toContain("RX-03 mrp");
    expect(shown(page({ mrp: null }, null))).toEqual([]);
  });
  test("DUP-01", () => {
    const one = (serial: number, more: MadeUpRow) =>
      row(name, 1, 85, { from: "2026-03-04", serial, mrp: 100, ...more });
    expect(shown(photo({ rows: [one(1, {}), one(2, { mrp: 120 })] }))).toEqual(
      [],
    );
    expect(
      shown(photo({ rows: [one(1, {}), one(2, once("mrp", 100))] })),
    ).toEqual([]);
  });
  test("a blood test has none, so an empty cell hides no repeat", () => {
    const test = (serial: number) =>
      row("Complete Blood Count", 1, 350, {
        ...{ section: "Laboratory", from: "2026-03-04", serial },
      });
    const gauze = row("Gauze", 1, 20, { mrp: 30, serial: 3 });
    expect(shown(photo({ rows: [test(1), test(2), gauze] }))).toEqual([
      "DUP-01",
    ]);
  });
});

test("3. one page photographed twice is no list of repeated charges", () => {
  const page = (at: number, syringe: string) =>
    photo(
      {
        rows: [
          row("Dressing", 1, 85, { from: "2026-03-04", serial: 1 }),
          row(syringe, 2, 12, { from: "2026-03-04", serial: 2 }),
          row("Gauze", 2, 75, { from: "2026-03-05", serial: 3 }),
        ],
      },
      {},
      at,
      2,
    );
  const { findings, notRun } = judged([
    page(1, "Syringe 5 ml"),
    page(2, "Syringe 5ml"),
  ]);
  expect(findings).toEqual([]);
  expect(notRun.map(({ reason }) => reason)).toContain("repeated_page");
  // A second page of the same things on other days is a page of its own.
  const next = page(2, "Syringe 5ml");
  for (const one of next.photo!.rows)
    for (const vote of one.dates.from) vote.value = "2026-03-09";
  expect(
    judged([page(1, "Syringe 5 ml"), next]).notRun.map(({ reason }) => reason),
  ).not.toContain("repeated_page");
});

test("4. S51.4 the stay ends on the date that two readings have, not on one that a page before it has alone", () => {
  // Only AI has this page, and nothing speaks against its date.
  const first: PageRecord = {
    ...photo({ rows: [] }),
    photo: null,
    results: { O1: { ok: false, why: null }, O3: { ok: true, why: null } },
    ai: readOf([{ name: "Gauze", qty: "2", rate: "75.00", amount: "150.00" }], {
      ...{ printedPage: 1, printedPages: 2 },
      header: {
        ...{ hospital: null, city: null, billDate: null, billType: null },
        ...{ admitted: "2026-03-01", discharged: "2026-03-03" },
      },
    }),
  };
  const stay = { admitted: "2026-03-01", discharged: "2026-03-05" };
  const second = photo(
    { rows: [row("Private Ward Bed", 5, 5000, { section: "Room" })] },
    both(stay),
    2,
    2,
  );
  expect(toBill(newBill("t"), [first, second], items)).toMatchObject({
    discharged: { value: "2026-03-05", clear: true },
    nights: 4,
  });
  expect(shown(first, second)).toEqual([]);
});

test.each(["6 hrs", "6"])(
  "5. S51.10 hours are hours, whichever reader saw the unit: %s",
  (second) => {
    const page = (qty: string) =>
      pageOf([
        {
          ...{ no: "#", name: "Particulars", qty: "Qty", rate: "Rate" },
          amount: "Amount",
        },
        "ROOM CHARGES",
        {
          ...{ no: "1", name: "ICU Bed Charges", qty, rate: "500.00" },
          amount: "3000.00",
        },
      ]);
    const other = second === "6" ? "6 hrs" : "6";
    const record = photo(
      { rows: [] },
      both({
        admitted: "2026-03-01",
        discharged: "2026-03-04",
      }),
    );
    const { headers, notes } = record.photo!;
    record.photo = {
      ...readPhotoPage(
        { paddle: page(other), tesseract: page(second) },
        null,
        firstPage,
      ),
      headers,
      notes,
    };
    const { findings, notRun } = judged([record]);
    expect(findings).toEqual([]);
    expect(notRun).toContainEqual(
      expect.objectContaining({ checkId: "LOS-01", reason: "hours" }),
    );
  },
);

describe("6. S51.1 the other rooms of the bill", () => {
  const stay = both({ admitted: "2026-03-01", discharged: "2026-03-07" });
  const bed = (name: string, days: number, rate: number, more: MadeUpRow) =>
    row(name, days, rate, { section: "Room", ...more });

  test("ROOM-OVERLAP: the days of a third row", () => {
    const page = (more: MadeUpRow, days = 1) => {
      const record = photo(
        {
          rows: [
            bed("ICU Bed", 3, 9000, { from: "2026-03-01" }),
            bed("General Ward Bed", 3, 2000, { from: "2026-03-03" }),
            bed("General Ward Bed", days, 2000, more),
          ],
        },
        stay,
      );
      const ends = ["2026-03-03", "2026-03-05"];
      for (const [i, end] of ends.entries())
        for (const vote of record.photo!.rows[i]!.dates.to) vote.value = end;
      return record;
    };
    // Two days more than nights, seen by both.
    expect(shown(page({}, 2))).toContain("ROOM-OVERLAP");
    expect(shown(page(once("qty", 2)))).not.toContain("ROOM-OVERLAP");
  });

  test("DAILY-EXCESS: a move that shows in the rate of a room", () => {
    const nursing = (days: number) =>
      row("Nursing Charges", days, 500, { section: "Nursing" });
    const page = (more: MadeUpRow, rate = 8000) =>
      photo(
        {
          rows: [
            bed("Private Ward Bed", 2, 5000, {}),
            bed("Private Ward Bed", 2, rate, more),
            nursing(4),
            nursing(4),
          ],
        },
        stay,
      );
    expect(shown(page({}, 5000))).toContain("DAILY-EXCESS");
    expect(shown(page({}))).not.toContain("DAILY-EXCESS");
    expect(shown(page(once("rate", 5000)))).not.toContain("DAILY-EXCESS");
  });
});

test("7. S51.10 two readers differ on the number of a receipt, and another has the same amount", () => {
  const page = (first: Partial<MadeUpTotal>, second = 50) =>
    photo({
      rows: [row("Gauze", 2, 75)],
      totals: [
        { name: "receipt", of: "R101", value: 50, ...first },
        { name: "receipt", of: "R101", value: second },
        { name: "credited", value: 50 },
      ],
    });
  expect(shown(page({}))).toEqual([]);
  const doubtful = page({ of: "R107", otherOf: "R101" });
  expect(shown(doubtful)).toEqual([]);
  expect(open(doubtful)).toContain("CAL-06 total");
  // Another amount is another receipt.
  expect(shown(page({ of: "R107", otherOf: "R102" }, 60))).toEqual(["CAL-06"]);
});

test("8. S51.1 what was paid for each is the amount, after a discount on the line", () => {
  const name = "Tab Paracetamol 650mg";
  const page = (more: MadeUpRow) =>
    photo({
      rows: [
        row(name, 2, 90),
        row(name, 2, 110, { discount: 40, amount: 180, ...more }),
      ],
    });
  expect(shown(page({}))).not.toContain("RX-03");
  const doubtful = page({
    paddle: { amount: 220 },
    tesseract: { amount: null },
  });
  expect(shown(doubtful)).not.toContain("RX-03");
  expect(open(doubtful)).toContain("RX-03 amount");
});

test("9. S51.10 a return silences a point, also if one reader has its name and the other its sign", () => {
  const dressing = (serial: number) =>
    row("Dressing", 1, 85, { from: "2026-03-04", serial });
  const page = photo({
    rows: [
      dressing(1),
      dressing(2),
      row("Dressing Return", 1, 85, {
        ...{ serial: 3, from: "2026-03-05" },
        ...{ paddle: { amount: 85 }, tesseract: { amount: -85 } },
      }),
    ],
  });
  page.photo!.rows[2]!.text[1]!.value = "Dre55lnq Rtvrn";
  expect(shown(page)).toEqual([]);
  expect(open(page)).toContain("DUP-01 amount");
  // Without it, the repeat is a point.
  page.photo!.rows.pop();
  expect(shown(page)).toEqual(["DUP-01"]);
});

describe("10. S52.1 a real point about two rows is named, also if each reader has another row wrong", () => {
  test("DUP-01", () => {
    const page = photo({
      rows: [1, 2].map((serial) =>
        row("Dressing", 1, 85, { from: "2026-03-04", serial }),
      ),
    });
    page.photo!.rows[0]!.text[1]!.value = "Dre55lnq";
    page.photo!.rows[1]!.dates.from[0]!.value = "2026-03-01";
    expect(shown(page)).toEqual([]);
    expect(judged([page]).unconfirmed.map(({ checkId }) => checkId)).toContain(
      "DUP-01",
    );
  });
  test("RX-03", () => {
    const name = "Tab Paracetamol 650mg";
    const page = photo({
      rows: [
        row(name, 10, 5, { paddle: { rate: 9, amount: 90 } }),
        row(name, 10, 9, { tesseract: { rate: 5, amount: 50 } }),
      ],
    });
    expect(shown(page)).not.toContain("RX-03");
    expect(judged([page]).unconfirmed.map(({ checkId }) => checkId)).toContain(
      "RX-03",
    );
  });
  test("LOS-01: more days than each reader has by itself", () => {
    const ward = (days: number, other: MadeUpRow) =>
      row("Private Ward Bed", days, 5000, { section: "Room", ...other });
    const page = photo(
      {
        rows: [
          ward(4, { paddle: { qty: 1 } }),
          ward(4, { tesseract: { qty: 1 } }),
        ],
      },
      both({ admitted: "2026-03-01", discharged: "2026-03-06" }),
    );
    expect(shown(page)).not.toContain("LOS-01");
    expect(judged([page]).unconfirmed.map(({ checkId }) => checkId)).toContain(
      "LOS-01",
    );
  });
});

test("11. S48.5 a name that the family set right is no longer one that we could not read", () => {
  const page = photo({
    rows: [row("Tab Dolo 650mg", 2, 9, { mrp: 5 }), row("Gauze", 1, 20)],
  });
  page.photo!.rows[0]!.text[1]!.value = "Tqb Oolc 65Omq";
  expect(shown(page)).toEqual([]);
  const line = toBill(newBill("t"), [page], items).pages[0]!.lines[0]!;
  const change: Partial<TypedLine> = { text: "Tab Dolo 650 mg" };
  const done = lineEdit(page, line, { ...typedOf(line), ...change });
  if (!("edit" in done)) throw new Error("not a correction");
  const { findings, unconfirmed, evidence } = judged([page], {
    ...newBill("t"),
    edits: [done.edit],
  });
  expect(findings.map(({ checkId }) => checkId)).toContain("RX-01");
  expect(unconfirmed.map(sayUnconfirmed).join()).not.toContain("description");
  expect(evidence.pages.get(1)!.targets).toEqual([]);
});

test('5% and "5.00 %" are one tax', () => {
  const page = photo({ rows: [row("Gauze", 2, 75, { tax: 1 })] });
  const { numbers } = page.photo!.rows[0]!;
  numbers.tax![0]!.value = "5%";
  numbers.tax![1]!.value = "5.00%";
  const { figures } = judged([page]).seen![0]!.rows[0]!;
  expect(figures.tax).toMatchObject({ trust: "read_twice" });
});
