import { describe, expect, test } from "vitest";
import { stayLines } from "../device-reading/header";
import { firstPage } from "../device-reading/rows";
import { lineEdit, typedOf } from "../correction";
import { items } from "../items";
import { toBill } from "../bill";
import { newBill, newPage, type BillRecord, type PageRecord } from "../reading";
import { afterLooks } from "./after-looks";
import { cutOutOf } from "./cut-outs";
import { judge } from "./judge";
import { totalsBehind } from "./needs";
import type { Finding } from "../checks/types";
import {
  photoRecord,
  readOf,
  type MadeUpPage,
  type MadeUpRow,
  type MadeUpTotal,
} from "./made-up-photo";

// What the last review of Stages 4 to 6 of F5 found. The numbers are those of the review. Every bill is made up.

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
type Stay = { admitted: string; discharged: string };
function photo(
  page: MadeUpPage,
  stays: (Stay | null)[] = [null, null],
  at = 1,
  of = 1,
): PageRecord {
  const record = photoRecord(page, at);
  for (const [i, { page: top }] of record.photo!.headers.entries())
    Object.assign(top, {
      ...{ printedPage: at, printedPages: of },
      header: {
        ...{ hospital: null, admitted: null, discharged: null },
        ...{ billDate: null, billType: null },
        ...stays[i],
      },
    });
  return record;
}
/** Only one reader has it, and it is wrong. */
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
const stay = { admitted: "2026-03-01", discharged: "2026-03-07" };
const bed = (name: string, days: number, rate: number, more: MadeUpRow = {}) =>
  row(name, days, rate, { section: "Room", ...more });

describe("S51.1 a total is wrong only if all that it is made of is sure", () => {
  const withSubtotal = (more: MadeUpRow) =>
    photo({
      rows: [
        row("Bandage", 10, 1000, { tax: 900, ...more }),
        row("Gauze", 2, 75, { tax: 7 }),
      ],
      totals: [
        { name: "subtotal", of: "Pharmacy", value: 10150 },
        { name: "gross", value: 11057 },
      ],
    });

  test("1. the tax of a line, beside a subtotal", () => {
    expect(shown(withSubtotal({}))).toEqual([]);
    const page = withSubtotal(once("tax", 90));
    expect(shown(page)).toEqual([]);
    expect(open(page)).toEqual(["CAL-03 tax"]);
  });

  test("1. a real error beside a subtotal is still shown", () => {
    const page = withSubtotal({});
    for (const vote of page.photo!.totals[1]!.votes) vote.value = 1905700;
    expect(shown(page)).toContain("CAL-03");
  });

  test("2. a tax in % needs the amount that it is of", () => {
    const page = photo({
      rows: [
        row("Bandage", 10, 1000, {
          tax: 1,
          paddle: { amount: 1000, qty: null },
          tesseract: { amount: null, qty: null },
        }),
        row("Gauze", 2, 75, { tax: 1 }),
      ],
      totals: [
        { name: "gross", value: 10150 },
        { name: "net", value: 11977 },
      ],
    });
    for (const { numbers } of page.photo!.rows)
      for (const vote of numbers.tax!) vote.value = "18%";
    expect(shown(page)).toEqual([]);
    expect(open(page)).toContain("CAL-07 amount");
  });

  describe("3. a row or a page that nobody read can have a tax too", () => {
    const totals: MadeUpTotal[] = [
      { name: "gross", value: 10150 },
      { name: "net", value: 11977 },
    ];
    const gauze = row("Gauze", 2, 75, { tax: 27 });
    test("a row", () => {
      const page = photo({ rows: [gauze], gaps: [0], totals });
      expect(shown(page)).toEqual([]);
      expect(open(page)).toEqual(["CAL-07 slip"]);
    });
    test("a page", () => {
      const failed = photo({ rows: [] }, undefined, 1, 2);
      failed.photo = null;
      failed.results = {
        O1: { ok: false, why: null },
        O3: { ok: false, why: null, error: "UNREADABLE" },
      };
      const last = photo({ rows: [gauze], totals }, undefined, 2, 2);
      expect(shown(failed, last)).toEqual([]);
      expect(open(failed, last)).toEqual(["CAL-07 slip"]);
    });
  });
});

describe("F5 Q21: whether two photos are of one page", () => {
  const short = (at: number, more: MadeUpRow = {}) =>
    photo(
      {
        rows: [
          row("Dressing", 1, 85, { from: "2026-03-04", serial: 1 }),
          row("Syringe 5 ml", 2, 12, {
            ...{ from: "2026-03-04", serial: 2 },
            ...more,
          }),
        ],
      },
      undefined,
      at,
      2,
    );
  test("4. a short page twice, with one row misread", () => {
    expect(shown(short(1), short(2, { amount: 42, rate: 21 }))).toEqual([]);
  });
  test("4. a page of one row twice", () => {
    const one = (at: number, name: string) =>
      photo(
        { rows: [row(name, 2, 12, { from: "2026-03-04", serial: 1 })] },
        undefined,
        at,
        2,
      );
    expect(shown(one(1, "Syringe 5 ml"), one(2, "Syringe 5ml"))).toEqual([]);
  });
  test.each([
    [null, null],
    ["2026-03-01", "2026-03-02"],
  ])("5. two days with the same two services, dated %s", (first, second) => {
    const day = (at: number, from: string | null, last: MadeUpRow) =>
      photo(
        {
          rows: [
            row("Doctor Consultation", 1, 500, { section: "Services", from }),
            row("Nursing Charges", 1, 800, { section: "Services", from }),
            { ...last, from },
          ],
        },
        undefined,
        at,
        2,
      );
    const pages = [
      day(1, first, row("Tab Dolo 650mg", 10, 9, { mrp: 5 })),
      day(2, second, row("X-Ray Chest", 1, 1200, { section: "Services" })),
    ];
    expect(shown(...pages)).toContain("RX-01");
  });
});

describe("6. S51.9 an empty or dashed cell that AI saw too is no tax", () => {
  const page = photo({
    rows: [
      row("Syringe 5 ml", 2, 100, { tax: 10, amount: 210 }),
      row("Gauze", 2, 75, { tax: null }),
    ],
    totals: [
      { name: "gross", value: 360 },
      { name: "net", value: 860 },
    ],
  });
  test("the phone alone is not enough", () => {
    expect(shown(page)).toEqual([]);
    expect(open(page)).toEqual(["CAL-07 tax"]);
  });
  test.each(["-", null])("AI saw %s", (tax) => {
    const ids = judged([page]).seen![0]!.rows.map(({ id }) => id);
    const answer = readOf([
      {
        ...{ name: "Syringe 5 ml", qty: "2", rate: "100.00" },
        ...{ tax: "10.00", amount: "210.00" },
      },
      { name: "Gauze", qty: "2", rate: "75.00", tax, amount: "150.00" },
    ]);
    const crop = { want: "rows", why: "rows_disagree" } as const;
    const asked: PageRecord = {
      ...page,
      crops: [{ ...crop, ids: [ids[1]!], around: ids, page: answer }],
    };
    expect(shown(asked)).toEqual(["CAL-07"]);
    expect(open(asked)).toEqual([]);
  });
});

test("7. S51.8 what a PDF row does not say is sure, also beside a photo", () => {
  const line = (serial: number) => ({
    ...{ section: "Pharmacy", serial, text: "Inj Monocef 1g" },
    ...{ from: "2026-03-04", to: null, qty: "1", unit: null },
    ...{ rate: "85.00", mrp: "-", amount: "85.00" },
    ...{ discount: null, tax: null, top: null, bottom: null },
  });
  const pdf: PageRecord = {
    ...newPage(1, 1, "pdf"),
    results: { P1: { ok: true, why: null } },
    pdf: {
      page: { ...readOf([]), rows: [line(1), line(2)] },
      carry: firstPage,
      noMoney: false,
      why: null,
    },
  };
  const other = photo({ rows: [row("Gauze", 1, 20)] }, undefined, 2, 2);
  expect(shown(pdf)).toEqual(["DUP-01"]);
  expect(shown(pdf, other)).toEqual(["DUP-01"]);
});

test("8. S51.1 one row of nursing for too many days does not need the room", () => {
  const page = photo(
    {
      rows: [
        bed("Private Ward Bed", 6, 5000, { tesseract: { rate: 6000 } }),
        row("Nursing Charges", 9, 500, { section: "Nursing" }),
      ],
    },
    [stay, stay],
  );
  expect(shown(page)).toEqual(["DAILY-EXCESS"]);
});

describe("9. S51.10 a point about two rows that no reader has by itself", () => {
  test("RM-02", () => {
    const page = photo(
      {
        rows: [
          bed("Private Ward Bed", 3, 5000, {
            paddle: { rate: 8000, amount: 24000 },
          }),
          bed("Private Ward Bed", 3, 8000, {
            tesseract: { rate: 5000, amount: 15000 },
          }),
        ],
      },
      [stay, stay],
    );
    expect(shown(page)).toEqual([]);
    expect(open(page)).toContain("RM-02 rate");
  });
  test.each([9, 50])("RX-03, with a slip to 0.90 and one to %s", (rate) => {
    const name = "Tab Paracetamol 650mg";
    const page = photo({
      rows: [
        row(name, 10, 5, { paddle: { rate, amount: rate * 10 } }),
        row(name, 10, 9, { tesseract: { rate: 0.9, amount: 9 } }),
      ],
    });
    expect(shown(page)).toEqual([]);
    expect(open(page)).toContain("RX-03 rate");
  });
  test("DUP-01, with a row of another heading between the two", () => {
    const visit = (section: string, serial: number) =>
      row("Doctor Visit", 1, 700, { section, from: "2026-03-04", serial });
    const page = photo({
      rows: [
        visit("Consultation", 1),
        visit("ICU", 2),
        visit("Consultation", 3),
      ],
    });
    page.photo!.rows[0]!.text[1]!.value = "D0ct0r V1s1t";
    page.photo!.rows[2]!.dates.from[0]!.value = "2026-03-01";
    expect(open(page)).toContain("DUP-01 text");
  });
});

describe("10. S53.7 a failed look is settled when its figure is known", () => {
  const bill = { ...newBill("t"), extraLooks: 3 };
  const withFailedLook = (
    page: PageRecord,
    crop: Omit<NonNullable<PageRecord["crops"]>[number], "page">,
  ): PageRecord => ({
    ...page,
    asked: true,
    results: {
      ...page.results,
      O2: { ok: false, why: null, error: "BAD_READING" },
    },
    crops: [{ ...crop, page: null }],
  });

  test("the dates, typed by the family", () => {
    const page = withFailedLook(
      photo(
        { rows: [bed("Private Ward Bed", 9, 5000, { from: "2026-03-01" })] },
        [stay, { ...stay, discharged: "2026-03-01" }],
      ),
      { want: "dates", why: "dates_doubtful", ids: ["stay"], around: [] },
    );
    const before = judged([page], bill);
    expect(afterLooks(bill, [page], before).failed).toBe(true);
    const typed = { ...bill, corrected: stay };
    const after = afterLooks(typed, [page], judged([page], typed));
    expect(after).toMatchObject({ failed: false, canRetry: false });
  });

  test("a total that is trusted by now", () => {
    const page = withFailedLook(
      photo({
        rows: [row("Bandage", 10, 1000)],
        totals: [
          { name: "gross", value: 10000 },
          { name: "net", value: 15000, second: 12000 },
        ],
      }),
      {
        ...{ want: "totals", why: "total_doubtful" },
        ...{ ids: ["1.t1"], around: ["1.t1"] },
      },
    );
    expect(afterLooks(bill, [page], judged([page], bill)).failed).toBe(true);
    page.photo!.totals[1]!.votes[1]!.value = 1500000;
    expect(afterLooks(bill, [page], judged([page], bill)).failed).toBe(false);
  });
});

test("11. S49.11 a name that the family typed is never sent to AI", () => {
  const page = photo({
    rows: [row("Dressng Lrg", 2, 9, once("amount", 81)), row("Gauze", 1, 20)],
  });
  const line = toBill(newBill("t"), [page], items).pages[0]!.lines[0]!;
  const done = lineEdit(page, line, {
    ...typedOf(line),
    text: "Dressing for Ramesh Kumar bed 12",
  });
  if (!("edit" in done)) throw new Error("not a correction");
  const { seen, evidence } = judged([page], {
    ...newBill("t"),
    edits: [done.edit],
  });
  const [target] = evidence.pages.get(1)!.targets;
  expect(cutOutOf(seen![0]!, page, target!, items, seen!).items).toEqual([
    "Dressng Lrg",
  ]);
});

const linesOf = (text: string) => {
  const [top, bottom] = [5, 6];
  const pieces = [{ text, left: 5, right: 40, top, bottom }];
  return stayLines({ lines: [{ pieces, top, bottom }], tables: [] } as never);
};
test.each(["07-Oct-2026", "07-Oet-2026", "07-Ju1-2026", "O7-1O-2O26"])(
  "12. S49.8 a misread date after Admission is still a date: %s",
  (date) => {
    expect(linesOf(`Admission: ${date}`)).toHaveLength(1);
  },
);
test("12. a number after Admission is none", () => {
  expect(linesOf("Admission: No. IP/2231")).toEqual([]);
});

test("13. S48.3 a total that a rule set right keeps what was read, for the point", () => {
  const page = photo({
    rows: [row("Bandage", 10, 1000), row("Gauze", 2, 75)],
    totals: [
      { name: "subtotal", of: "Pharmacy", value: 10150 },
      { name: "gross", value: 70150, second: 16150 },
      { name: "net", value: 10150 },
    ],
  });
  const { checkBill } = judged([page]);
  expect(checkBill.totals.gross).toBe(1015000);
  expect(checkBill.totalsReadAs).toEqual({ gross: 7015000 });
});

test("13. S48.3 only the totals that a point compares belong to it", () => {
  const of = (checkId: Finding["checkId"], key: string = checkId) =>
    totalsBehind({ checkId, key });
  expect(of("CAL-04")).toEqual(["gross", "discount"]);
  expect(of("CAL-07", "CAL-07 Balance")).toEqual([
    "net",
    "credited",
    "balance",
  ]);
  expect(of("CAL-07", "CAL-07 Amount to pay")).not.toContain("balance");
  expect(of("DUP-01")).toEqual([]);
});
