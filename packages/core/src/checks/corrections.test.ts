import { describe, expect, test } from "vitest";
import { toBill } from "../bill";
import { lineEdit, typedOf, withEdit, type TypedLine } from "../correction";
import { items } from "../items";
import { newBill, newPage, type BillRecord, type PageRecord } from "../reading";
import type { ReadPage, ReadRow } from "../schema";
import { toCheckBill } from "./input";
import { runChecks } from "./run";

const row = (
  serial: number,
  section = "Pharmacy",
  more: Partial<ReadRow> = {},
): ReadRow => ({
  section,
  serial,
  text: "Paracetamol 650mg Tab",
  from: "2026-03-02",
  to: null,
  qty: "2",
  unit: null,
  rate: "5.00",
  mrp: null,
  amount: "10.00",
  discount: null,
  tax: null,
  top: 10 + serial,
  bottom: 11 + serial,
  ...more,
});

const page = (rows: ReadRow[], more: Partial<ReadPage> = {}): ReadPage => ({
  isBill: true,
  printedPage: null,
  printedPages: null,
  header: null,
  billNumber: null,
  pdfCheck: "passed",
  rows,
  subtotals: [],
  discountPercent: null,
  totals: {},
  receipts: [],
  unread: [],
  ...more,
});

const records = (...pages: ReadPage[]): PageRecord[] =>
  pages.map((read, i) => ({
    ...newPage(1, i + 1, "pdf"),
    pdf: {
      why: null,
      page: read,
      noMoney: false,
      carry: {
        above: null,
        columns: null,
        after: 0,
        section: null,
        serial: null,
        linesPaise: 0,
      } as never,
    },
    results: { P1: { ok: true, why: null } },
  }));

/** Changes what the family typed for one line, and keeps it in the record. */
function correct(
  record: BillRecord,
  pages: PageRecord[],
  place: number,
  typed: Partial<TypedLine>,
): BillRecord {
  const line = toBill(record, pages, items).pages[0]!.lines[place - 1]!;
  const made = lineEdit(pages[0]!, line, { ...typedOf(line), ...typed });
  if (!("edit" in made)) throw new Error(made.wrong);
  return { ...record, edits: withEdit(record.edits ?? [], made.edit) };
}

const run = (record: BillRecord, pages: PageRecord[]) =>
  runChecks(toCheckBill(record, pages, items)!).findings;

// Row 1 charges 12.00 for 2 at 5.00.
const wrong = records(
  page(
    [
      row(1, "Pharmacy", { amount: "12.00" }),
      row(2, "Pharmacy", { text: "Syringe 5 ml" }),
    ],
    {
      totals: { gross: "99.00" },
    },
  ),
);

describe("S44 correct a line and check again", () => {
  test("S44.5 a reading that differs only in the quantity or rate drops the correction", () => {
    const record = correct(newBill("t"), wrong, 1, { amount: "10.00" });
    for (const more of [{ qty: "3" }, { rate: "6.00" }]) {
      const again = records(
        page([row(1, "Pharmacy", { amount: "12.00", ...more })]),
      );
      expect(toBill(record, again, items).pages[0]!.lines[0]!).toMatchObject({
        amountPaise: 1200,
      });
    }
  });

  test("S44.1 the text, quantity, rate and amount can be set right", () => {
    const record = correct(newBill("t"), wrong, 1, {
      text: "Crocin 650mg Tab",
      qty: "3",
      rate: "4",
      amount: "12",
    });
    const line = toBill(record, wrong, items).pages[0]!.lines[0]!;
    expect(line).toMatchObject({
      text: "Crocin 650mg Tab",
      qtyMilli: 3000,
      ratePaise: 400,
      amountPaise: 1200,
      corrected: { text: "Paracetamol 650mg Tab", amountPaise: 1200 },
    });
  });

  test.each([
    ["text", " "],
    ["qty", "two"],
    ["rate", "5.000"],
    ["amount", ""],
  ] as const)("S44.1 a %s that cannot be taken is named", (field, value) => {
    const line = toBill(newBill("t"), wrong, items).pages[0]!.lines[0]!;
    expect(
      lineEdit(wrong[0]!, line, { ...typedOf(line), [field]: value }),
    ).toEqual({ wrong: field });
  });

  test("S44.1 a return keeps its sign, and a box that was empty can stay empty", () => {
    const pages = records(
      page([row(1, "Pharmacy", { qty: "-2", rate: null, amount: "-10.00" })]),
    );
    const line = toBill(newBill("t"), pages, items).pages[0]!.lines[0]!;
    const made = lineEdit(pages[0]!, line, {
      ...typedOf(line),
      text: "Paracetamol",
    });
    expect("edit" in made && made.edit).toMatchObject({
      text: "Paracetamol",
      qtyMilli: line.qtyMilli,
      ratePaise: null,
      amountPaise: -1000,
    });
  });

  test("S44.2 a point that no longer holds disappears", () => {
    expect(run(newBill("t"), wrong).map(({ checkId }) => checkId)).toContain(
      "CAL-01",
    );
    const record = correct(newBill("t"), wrong, 1, { amount: "10.00" });
    expect(run(record, wrong).map(({ checkId }) => checkId)).not.toContain(
      "CAL-01",
    );
  });

  test("S44.3 a point on a corrected line is Worth asking at most", () => {
    const before = run(newBill("t"), wrong);
    expect(before.find((f) => f.checkId === "CAL-01")!.class).toBe(
      "likely_error",
    );
    const record = correct(newBill("t"), wrong, 1, { amount: "13.00" });
    expect(run(record, wrong).find((f) => f.checkId === "CAL-01")!.class).toBe(
      "worth_asking",
    );
  });

  test("S44.3 Q18 a point about a total is Worth asking after any correction, and a point on another line is not", () => {
    const record = correct(newBill("t"), wrong, 2, { amount: "30.00" });
    const found = run(record, wrong);
    expect(
      found.find((f) => f.checkId === "CAL-01" && f.lineIds[0] === "1.1")!
        .class,
    ).toBe("likely_error");
    for (const finding of found.filter((f) => !f.lineIds.length))
      expect(finding.class).toBe("worth_asking");
    expect(found.some((f) => !f.lineIds.length)).toBe(true);
  });

  test("S44.5 a correction stays for the same reading, and is dropped if the page is read again", () => {
    const record = correct(newBill("t"), wrong, 1, { amount: "10.00" });
    const amount = (pages: PageRecord[]) =>
      toBill(record, pages, items).pages[0]!.lines[0]!.amountPaise;
    expect(amount(wrong)).toBe(1000);
    // A clearer photo is another file.
    expect(amount([{ ...wrong[0]!, file: 2 }])).toBe(1200);
    // AI read it again.
    const again: PageRecord = {
      ...wrong[0]!,
      results: { ...wrong[0]!.results, P2: { ok: true, why: null } },
      ai: wrong[0]!.pdf!.page,
    };
    expect(amount([again])).toBe(1200);
  });

  test("S44.3 saving with nothing changed is no correction, and typing the old figure back ends one", () => {
    expect(correct(newBill("t"), wrong, 1, {}).edits).toEqual([]);
    const changed = correct(newBill("t"), wrong, 1, { amount: "10.00" });
    expect(changed.edits).toHaveLength(1);
    expect(correct(changed, wrong, 1, { amount: "12.00" }).edits).toEqual([]);
  });

  test("S41.9 correcting one row does not hide that a page is here twice", () => {
    const sheet = page([row(1), row(2)]);
    const twice = records(sheet, sheet);
    const record = correct(newBill("t"), twice, 1, { qty: "3" });
    expect(toCheckBill(record, twice, items)!.repeatedPages).toBe(true);
  });

  test("S44.1 a box that was empty as read can be emptied again", () => {
    const pages = records(page([row(1, "Pharmacy", { rate: null })]));
    const typed = correct(newBill("t"), pages, 1, { rate: "5" });
    expect(correct(typed, pages, 1, { rate: "" }).edits).toEqual([]);
  });
});
