import { describe, expect, test } from "vitest";
import { toBill } from "../bill";
import { toBreakdown } from "../breakdown";
import { toCheckBill } from "../checks/input";
import { runChecks } from "../checks/run";
import { lineEdit, typedOf, withEdit, type TypedLine } from "../correction";
import { readPhotoPage } from "../device-reading/read-photo";
import { firstPage } from "../device-reading/rows";
import { items } from "../items";
import { newBill, type LineEdit, type PageRecord } from "../reading";
import type { ReadPage } from "../schema";
import {
  photoRecord,
  readOf,
  seenOf,
  settled,
  short,
  type MadeUpPage,
  type MadeUpRow,
  withFirstRowByAi,
} from "./made-up-photo";
import type { AiReading } from "./types";
import { seeBill } from "./whole-bill";

// What the second review of Stage 3 of F5 found. Each of these gave another answer before.

const row = (name: string, amount: number, more: MadeUpRow = {}) => ({
  name,
  section: "Pharmacy",
  amount,
  ...more,
});
const times = (name: string, qty: number, rate: number, amount = qty * rate) =>
  row(name, amount, { qty, rate });
const byAi = (page: MadeUpPage, ai: ReadPage): PageRecord => ({
  ...photoRecord(page),
  ai,
  results: {
    O1: { ok: true, why: null },
    O3: { ok: true, why: null },
  },
});
const billOf = (records: PageRecord[], edits: LineEdit[] = []) =>
  toBill({ ...newBill("t"), edits }, records, items);
const pointsOf = (records: PageRecord[]) =>
  runChecks(toCheckBill(newBill("t"), records, items)!).findings.map(
    ({ checkId }) => checkId,
  );
const whole = (page: ReadPage): AiReading => ({
  reader: "ai_1",
  page,
  only: null,
});

test("1. a page that the phone could not read has noted nothing about tax", () => {
  const nothing = readPhotoPage(
    { paddle: null, tesseract: null },
    null,
    firstPage,
  );
  const record: PageRecord = {
    ...photoRecord({ rows: [] }),
    photo: nothing,
    ai: readOf([{ name: "Gauze", qty: "5", rate: "100.00", amount: "560.00" }]),
    results: {
      O1: { ok: false, why: "reader_failed" },
      O3: { ok: true, why: null },
    },
  };
  expect(toCheckBill(newBill("t"), [record], items)).toMatchObject({
    taxUnclear: true,
    otherPayments: true,
  });
  expect(pointsOf([record])).toEqual([]);
});

test("2. the number of a receipt is known as either reader has it", () => {
  const page = {
    rows: [row("Gauze", 500)],
    totals: [
      { name: "receipt" as const, of: "R107", otherOf: "R101", value: 500 },
    ],
  };
  const ai = readOf([{ name: "Gauze", amount: "500.00" }], {
    receipts: [{ ref: "R101", date: null, amount: "500.00" }],
  });
  const [seen] = settled([page], [whole(ai)]);
  expect(seen!.totals.map(({ figure }) => short(figure))).toEqual([
    "500 read_twice",
  ]);
});

test("3. AI has another discount than the parts come to: neither is sure", () => {
  const page = {
    rows: [row("Gauze", 5000)],
    totals: [100, 150].map((value, i) => ({
      name: "discount" as const,
      part: `Part ${i}`,
      value,
    })),
  };
  const ai = readOf([{ name: "Gauze", amount: "5000.00" }], {
    totals: { discount: "300.00" },
  });
  const [seen] = settled([page], [whole(ai)]);
  expect(seen!.totals.map(({ figure }) => figure.trust)).toEqual([
    "disputed",
    "disputed",
  ]);
  expect(billOf([byAi(page, ai)]).totals.discount?.clear).toBe(false);
});

test.each(["4 hours", "4 half days"])("4. %s is no number of days", (qty) => {
  const ai = readOf([
    { name: "ICU Bed Charges", qty, rate: "900.00", amount: "3600.00" },
  ]);
  const record = byAi({ rows: [] }, ai);
  const { lines } = toCheckBill(newBill("t"), [record], items)!;
  expect(lines[0]!.unit).toMatch(/hour|half day/);
});

test("5. one reader says final: the stay is not cut short", () => {
  for (const [first, second] of [
    ["interim", "final"],
    ["final", "interim"],
  ] as const) {
    const record = photoRecord({ rows: [row("Gauze", 5)] });
    record.photo!.headers.forEach((one, i) => {
      one.page.header = {
        hospital: null,
        city: null,
        admitted: "2026-06-01",
        discharged: "2026-06-06",
        billDate: "2026-06-03",
        billType: i ? second : first,
      };
    });
    expect(toCheckBill(newBill("t"), [record], items)!.billType).toBe("final");
  }
});

test("6. AI that repeats itself does not prove the row numbers", () => {
  const numbered = (serials: (number | null)[]) => {
    const page = readOf([
      { name: "Gauze swab", amount: "5.00" },
      { name: "Cotton roll", amount: "7.00" },
    ]);
    page.rows.forEach((row, i) => (row.serial = serials[i]!));
    return page;
  };
  const twice = (second: (number | null)[]) => {
    const [seen] = seenOf(
      [{ rows: [] }],
      [
        whole(numbered([1, 2])),
        {
          reader: "ai_2",
          page: numbered(second),
          only: { want: "rows", ids: ["1.a0.0", "1.a0.1"] },
        },
        {
          reader: "ai_3",
          page: numbered([1, 2]),
          only: { want: "rows", ids: ["1.a0.0", "1.a0.1"] },
        },
      ],
    );
    return seen!.rows.map(({ serialTwice }) => serialTwice);
  };
  expect(twice([null, null])).toEqual([false, false]);
  expect(twice([1, 2])).toEqual([true, true]);
});

/** The family changes the line with this name. */
const typed = (
  records: PageRecord[],
  edits: LineEdit[],
  name: string,
  change: Partial<TypedLine>,
  which = 0,
) => {
  const line = billOf(records, edits).pages[0]!.lines.filter(
    ({ text }) => text === name,
  )[which]!;
  const found = lineEdit(records[0]!, line, { ...typedOf(line), ...change });
  if ("wrong" in found) throw new Error(found.wrong);
  return withEdit(edits, found.edit);
};
const linesOf = (records: PageRecord[], edits: LineEdit[]) =>
  billOf(records, edits).pages[0]!.lines.map(
    ({ text, amountPaise }) => `${text} ${amountPaise! / 100}`,
  );
const subtotal = (value: number) => ({
  name: "subtotal" as const,
  of: "Pharmacy",
  value,
});

describe("what the family set right", () => {
  test("7. a row that they gave another name is not taken for one read twice", () => {
    const records = [
      photoRecord({
        rows: [row("Cotton", 79), row("Syringe", 20), row("Syringe", 20)],
        totals: [subtotal(117)],
      }),
    ];
    let edits = typed(records, [], "Syringe", { text: "Bandage" }, 1);
    edits = typed(records, edits, "Cotton", { amount: "97.00" });
    expect(linesOf(records, edits)).toEqual([
      "Cotton 97",
      "Syringe 20",
      "Bandage 20",
    ]);
  });

  test("10. a second correction holds, also of a line that the first one moved", () => {
    const records = [
      withFirstRowByAi(
        photoRecord({
          rows: [times("Gauze", 5, 11.7, 53.5), times("Cotton", 2, 10, 26)],
          totals: [subtotal(78.5)],
        }),
        ...(["Gauze", "5", "11.70", "53.50"] as const),
      ),
    ];
    let edits = typed(records, [], "Cotton", { amount: "20.00" });
    expect(linesOf(records, edits)).toEqual(["Gauze 58.5", "Cotton 20"]);
    edits = typed(records, edits, "Gauze", { text: "Gauze swab" });
    expect(linesOf(records, edits)[0]).toMatch(/^Gauze swab /);
  });

  test("11. a correction stays with its row when a row above it comes back", () => {
    const records = [
      photoRecord({
        rows: [
          row("Cotton", 97),
          row("Syringe", 20),
          row("Syringe", 20),
          row("Mask", 30),
        ],
        totals: [subtotal(147)],
      }),
    ];
    let edits = typed(records, [], "Mask", { text: "Face mask" });
    edits = typed(records, edits, "Cotton", { amount: "77.00" });
    edits = typed(records, edits, "Syringe", { text: "Syringe 2" }, 1);
    expect(linesOf(records, edits)).toEqual([
      "Cotton 77",
      "Syringe 20",
      "Syringe 2 20",
      "Face mask 30",
    ]);
  });
});

test("8. a new row at the edge of a cut-out leaves a gap", () => {
  const [seen] = seenOf(
    [
      {
        rows: [
          times("Gauze swab", 1, 5),
          times("Cotton roll", 1, 7),
          times("Pantoprazole 40", 1, 90),
        ],
      },
    ],
    [
      {
        reader: "ai_2",
        page: readOf([
          { name: "Gauze swab", qty: "1", rate: "5.00", amount: "5.00" },
          { name: "Cotton roll", qty: "1", rate: "7.00", amount: "7.00" },
          { name: "Paracetamol 650", qty: "7", rate: "3.00", amount: "21.00" },
        ]),
        only: { want: "rows", ids: ["1.p0", "1.p1"] },
      },
    ],
  );
  expect(seen!.gaps).toEqual([{ after: "1.p1", reason: "other" }]);
});

test("9. the phone has only the start of a name: still one row", () => {
  const page = { rows: [times("Room Rent", 5, 1000)] };
  const ai = (name: string) =>
    readOf([{ name, qty: "5", rate: "1000.00", amount: "5000.00" }], {
      totals: { gross: "5000.00" },
    });
  const bill = billOf([byAi(page, ai("Room Rent Twin Sharing Room No 204"))]);
  expect(bill.pages[0]!.lines).toHaveLength(1);
  expect(toBreakdown(bill).gapPaise).toBe(0);
  // Another thing at the same price is a row of its own.
  expect(
    billOf([byAi(page, ai("Nebuliser mask"))]).pages[0]!.lines,
  ).toHaveLength(2);
});

test("12. two headings that differ in one long word are two sections", () => {
  const ai = readOf([
    { name: "X-ray", section: "Radiology Charges", amount: "300.00" },
    { name: "Echo", section: "Cardiology Charges", amount: "900.00" },
  ]);
  const [seen] = settled([{ rows: [] }], [whole(ai)]);
  expect(seen!.rows.map(({ section }) => section.value)).toEqual([
    "Radiology Charges",
    "Cardiology Charges",
  ]);
});

test("13. a figure that was worked out from what one reading has is not clear", () => {
  const ai = readOf(
    [
      { name: "Gauze", qty: "5", rate: "11.70", amount: "53.50" },
      { name: "Cotton", qty: "2", rate: "10.00", amount: "20.00" },
    ].map((one) => ({ ...one, section: "Pharmacy" })),
    { subtotals: [{ section: "Pharmacy", amount: "78.50" }] },
  );
  const [line] = billOf([byAi({ rows: [] }, ai)]).pages[0]!.lines;
  expect(line).toMatchObject({
    amountPaise: 5850,
    readAs: { amount: 5350 },
    notClear: ["amount"],
  });
});

test("15. a discount that only one reader of the phone has does not hide the total of AI", () => {
  const page = {
    rows: [row("Gauze", 5000)],
    totals: [{ name: "discount" as const, value: 200, second: null }],
  };
  const ai = readOf([{ name: "Gauze", amount: "5000.00" }], {
    totals: { net: "5000.00" },
  });
  expect(billOf([byAi(page, ai)]).total?.value).toBe(500_000);
});

test.each(["-", "Nil", "0.00"])(
  "16. %s in the discount column takes nothing off",
  (discount) => {
    const ai = readOf([
      { name: "Gauze", qty: "5", rate: "11.70", amount: "91.50", discount },
    ]);
    const record = byAi({ rows: [times("Gauze", 5, 11.7, 91.5)] }, ai);
    expect(pointsOf([record])).toEqual(["CAL-01"]);
  },
);

test("17. what only AI has is shown without a mark, also where the phone saw the page", () => {
  const ai = readOf([{ name: "Gauze", amount: "5.00" }], {
    header: {
      hospital: null,
      city: null,
      admitted: "2026-06-01",
      discharged: null,
      billDate: null,
      billType: null,
    },
  });
  const record = byAi({ rows: [row("Gauze", 5)] }, ai);
  expect(billOf([record]).admitted).toEqual({
    value: "2026-06-01",
    clear: true,
  });
});

test("17. a line knows that it is charged by the day by its item, whatever name is shown", () => {
  const page = { rows: [times("Room Rent", 5, 1000)] };
  const ai = readOf([
    {
      name: "Room Rent Deluxe Rm 204",
      qty: "5",
      rate: "1000.00",
      amount: "5000.00",
    },
  ]);
  const { lines } = toCheckBill(newBill("t"), [byAi(page, ai)], items)!;
  expect(lines).toHaveLength(1);
  expect(lines[0]).toMatchObject({ itemId: "room-rent", perDay: true });
});

test("the row of a line is the one that seeBill gives", () => {
  const records = [photoRecord({ rows: [row("Gauze", 5)] })];
  const [page] = seeBill(newBill("t"), records, items)!;
  expect(billOf(records).pages[0]!.lines[0]!.row?.id).toBe(page!.rows[0]!.id);
});
