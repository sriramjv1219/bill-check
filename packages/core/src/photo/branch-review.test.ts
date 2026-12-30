import { describe, expect, test } from "vitest";
import { items } from "../items";
import { nextStep } from "../next-step";
import { newBill, type BillRecord, type PageRecord } from "../reading";
import type { ReadPage } from "../schema";
import { billStateOf } from "./after-looks";
import { cutOutOf } from "./cut-outs";
import { judge } from "./judge";
import {
  photoRecord,
  readOf,
  type MadeUpPage,
  type MadeUpRow,
  type MadeUpTotal,
} from "./made-up-photo";
import { isTrusted } from "./votes";

// What the review of the whole branch of F5 found. Every bill is made up.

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
const bed = (qty: number, rate: number, more: MadeUpRow = {}) =>
  row("Private Ward Bed", qty, rate, { section: "Room", ...more });
type Stay = { admitted: string; discharged: string };
const stay = { admitted: "2026-03-01", discharged: "2026-03-07" };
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

describe("1. S51.1 one receipt that stands on two photos is one payment", () => {
  const summary = (at: number, of: string | null, otherOf?: string) =>
    photo(
      {
        rows: [],
        totals: [
          { name: "gross", value: 11000 },
          { name: "net", value: 11000 },
          {
            ...{ name: "receipt", of: of ?? "", value: 5000 },
            ...(otherOf && { otherOf }),
          },
          { name: "credited", value: 5000 },
          { name: "balance", value: 6000 },
        ],
      },
      undefined,
      at,
      3,
    );
  const first = photo(
    { rows: [row("Bandage", 10, 1000), row("Gauze", 10, 100)] },
    undefined,
    1,
    3,
  );
  test.each([["RO121"], ["RO121", "R0121"], [""]])(
    "the second photo has %s",
    (...numbers) => {
      const [of, otherOf] = numbers as [string, string?];
      const pages = [first, summary(2, "R0121"), summary(3, of, otherOf)];
      expect(shown(...pages)).not.toContain("CAL-06");
      expect(open(...pages)).toContain("CAL-06 total");
    },
  );
  test("a date that one reader misread makes no second payment", () => {
    const dated = (at: number, date: string, ...numbers: [string, string?]) => {
      const page = summary(at, ...numbers);
      for (const total of page.photo!.totals)
        if (total.name === "receipt") total.date = date;
      return page;
    };
    for (const pages of [
      [
        dated(2, "2026-03-01", "R0121"),
        dated(3, "2026-03-07", "R0127", "R0721"),
      ],
      [dated(2, "2026-03-01", ""), dated(3, "2026-03-07", "")],
    ]) {
      expect(shown(first, ...pages)).not.toContain("CAL-06");
      expect(open(first, ...pages)).toContain("CAL-06 total");
    }
  });
  describe("two of the same amount on two days are two payments", () => {
    const paid = (one: MadeUpTotal, other: MadeUpTotal) =>
      photo({
        rows: [row("Bandage", 10, 1000), row("Gauze", 10, 100)],
        totals: [
          { name: "gross", value: 11000 },
          one,
          other,
          { name: "credited", value: 5000 },
          { name: "balance", value: 6000 },
        ],
      });
    const on = (date: string, of = "", otherOf?: string): MadeUpTotal => ({
      ...{ name: "receipt", value: 5000, of, date },
      ...(otherOf && { otherOf }),
    });
    test("with no numbers", () => {
      expect(shown(paid(on("2026-03-01"), on("2026-03-04")))).toEqual([
        "CAL-06",
      ]);
    });
    test("with a number that one reader misread", () => {
      const page = paid(
        on("2026-03-01", "R0121"),
        on("2026-03-04", "R0345", "R0845"),
      );
      expect(shown(page)).toEqual(["CAL-06"]);
    });
    test("AI settles the number and the date that the readers have in two ways", () => {
      const page = paid(
        on("2026-03-01", "R0121"),
        on("2026-03-04", "R0345", "R0845"),
      );
      delete page.photo!.totals[2]!.dateTwice;
      expect(shown(page)).toEqual([]);
      const { evidence } = judged([page]);
      const [target] = evidence.pages.get(1)!.targets;
      page.crops = [
        {
          ...{ ...target!, around: target!.ids },
          page: readOf([], {
            receipts: [
              { ref: "R0121", date: "2026-03-01", amount: "5000.00" },
              { ref: "R0345", date: "2026-03-04", amount: "5000.00" },
            ],
          }),
        },
      ];
      expect(shown(page)).toEqual(["CAL-06"]);
    });
  });
  test("two receipts with two clear numbers are two payments", () => {
    expect(shown(first, summary(2, "R0121"), summary(3, "R0345"))).toContain(
      "CAL-06",
    );
  });
});

describe("2. S47.1 quantity x rate proves nothing on a line with its own tax", () => {
  test("a rate misread as the amount with tax is no second rate of a bed", () => {
    const page = photo(
      {
        rows: [
          bed(1, 5000, { tax: 900, amount: 5900, ...once("rate", 5900) }),
          bed(5, 5000, { tax: 4500, amount: 29500 }),
        ],
        totals: [{ name: "gross", value: 35400 }],
      },
      [stay, stay],
    );
    const { seen, findings, evidence } = judged([page]);
    expect(isTrusted(seen![0]!.rows[0]!.figures.rate)).toBe(false);
    expect(findings).toEqual([]);
    expect(evidence.pages.get(1)!.targets).toContainEqual(
      expect.objectContaining({ want: "rows", ids: ["1.p0"] }),
    );
  });
  test("nor is it a rate above the MRP", () => {
    const page = photo({
      rows: [
        row("Tab Dolo 650mg", 1, 50, {
          ...{ mrp: 55, tax: 9, amount: 59 },
          ...once("rate", 59),
        }),
      ],
    });
    expect(shown(page)).toEqual([]);
    expect(open(page)).toContain("RX-01 rate");
  });
});

test("3. S49.5 S49.8 a second look at the totals makes no copies of them, and ends", () => {
  const ids: Record<string, string> = {
    ...{ "1.t0": "Pharmacy", "1.t1": "Consumables", "1.t2": "gross" },
    ...{ "1.t3": "credited", "1.t4": "receipt", "1.t5": "net" },
    "1.t6": "balance",
  };
  const answer = (subtotal: string, credited: string): Partial<ReadPage> => ({
    subtotals: [
      { section: "Pharmacy", amount: "10000.00" },
      { section: "Consumables", amount: subtotal },
    ],
    totals: {
      gross: "10150.00",
      net: "10150.00",
      credited,
      balance: "6150.00",
    },
    receipts: [{ ref: "R0121", date: null, amount: "5000.00" }],
  });
  /** AI sees only what the cut-out holds. */
  const within = (page: ReadPage, around: string[]): ReadPage => {
    const has = new Set(around.map((id) => ids[id]));
    return {
      ...page,
      subtotals: page.subtotals.filter(({ section }) => has.has(section!)),
      totals: Object.fromEntries(
        Object.entries(page.totals).filter(([name]) => has.has(name)),
      ),
      receipts: has.has("receipt") ? page.receipts : [],
    };
  };
  const record = photo({
    rows: [
      row("Bandage", 10, 1000),
      row("Gauze", 2, 75, { section: "Consumables" }),
    ],
    totals: [
      { name: "subtotal", of: "Pharmacy", value: 10000 },
      { name: "subtotal", of: "Consumables", value: 156, second: 1500 },
      { name: "gross", value: 10150 },
      { name: "credited", value: 3006, second: 4000 },
      { name: "receipt", of: "R0121", value: 5000 },
      { name: "net", value: 10150 },
      { name: "balance", value: 6150 },
    ],
  });
  const rows = [
    {
      ...{ name: "Bandage", section: "Pharmacy", qty: "10" },
      ...{ rate: "1000.00", amount: "10000.00" },
    },
    {
      ...{ name: "Gauze", section: "Consumables", qty: "2" },
      ...{ rate: "75.00", amount: "150.00" },
    },
  ];
  const pages: PageRecord[] = [
    {
      ...record,
      asked: true,
      reserved: true,
      ai: readOf(rows, answer("15.00", "400.00")),
      results: { ...record.results, O3: { ok: true, why: null } },
    },
  ];
  let bill: BillRecord = { ...newBill("t"), extraLooks: 8 };
  for (;;) {
    const now = judged(pages, bill);
    expect(now.seen![0]!.totals).toHaveLength(7);
    const step = nextStep(billStateOf(bill, pages, now));
    if (step.do !== "look") break;
    const [target] = step.targets;
    const cut = cutOutOf(now.seen![0]!, pages[0]!, target!, items, now.seen!);
    expect(cut.parts).not.toBeNull();
    bill = {
      ...bill,
      looksUsed: bill.looksUsed + 1,
      looks: [
        ...(bill.looks ?? []),
        {
          ...{ ...target!, file: 0, at: 1, look: step.look },
          ...{ around: cut.around, state: "read" },
          reading: within(readOf([], answer("150.00", "4000.00")), cut.around),
        },
      ],
    };
  }
  expect(bill.looksUsed).toBeLessThanOrEqual(3);
  expect(judged(pages, bill).findings.map(({ checkId }) => checkId)).toContain(
    "CAL-06",
  );
});

test("3. two subtotals of one name in one answer stay two", () => {
  const record = photo({ rows: [row("Gauze", 2, 75)] });
  record.ai = readOf(
    [{ name: "Gauze", qty: "2", rate: "75.00", amount: "150.00" }],
    {
      subtotals: [
        { section: "Pharmacy", amount: "150.00" },
        { section: "Pharmacy", amount: "80.00" },
      ],
    },
  );
  record.results.O3 = { ok: true, why: null };
  expect(judged([record]).seen![0]!.totals).toHaveLength(2);
});

test.each([[["80.00", "150.00"]], [["150.00", "80.00"]]])(
  "3. a later look that sees one more of them adds only that one: %s",
  (seen) => {
    const record = photo({ rows: [row("Gauze", 2, 75)] });
    const answer = (amounts: string[]) => ({
      subtotals: amounts.map((amount) => ({ section: "Pharmacy", amount })),
    });
    record.ai = readOf(
      [{ name: "Gauze", qty: "2", rate: "75.00", amount: "150.00" }],
      answer(["150.00"]),
    );
    record.results.O3 = { ok: true, why: null };
    const look = (amounts: string[]) => ({
      ...{ file: 0, at: 1, page: 1, want: "totals", why: "total_doubtful" },
      ...{ look: "check", ids: ["1.a0.s0"], around: [], state: "read" },
      reading: readOf([], answer(amounts)),
    });
    const looks = [look(["150.00"]), look(seen)] as BillRecord["looks"];
    const { seen: pages } = judged([record], { ...newBill("t"), looks });
    expect(pages![0]!.totals.map(({ figure }) => figure.value).sort()).toEqual([
      15000, 8000,
    ]);
  },
);

describe("4. S52.1 days that are too many for the stay, with the dates and the row misread by different readers", () => {
  const wide = [
    { admitted: "2026-03-01", discharged: "2026-03-17" },
    { admitted: "2026-02-01", discharged: "2026-03-07" },
  ];
  test("each reader has another date wrong", () => {
    const page = photo({ rows: [bed(9, 5000)] }, wide);
    expect(shown(page)).toEqual([]);
    expect(open(page)).toContainEqual(expect.stringMatching(/^LOS-01/));
    expect(judged([page]).evidence.pages.get(1)!.targets).toContainEqual(
      expect.objectContaining({ want: "dates" }),
    );
  });
  test.each([0, 1])("reader %s has the name of the bed wrong", (at) => {
    const page = photo(
      { rows: [bed(9, 5000)] },
      at ? [wide[0]!, stay] : [stay, wide[0]!],
    );
    page.photo!.rows[0]!.text[at]!.value = "Pr1v4te W0rq B3d";
    page.photo!.rows[0]!.section = null;
    expect(open(page)).toContainEqual(expect.stringMatching(/^LOS-01/));
  });
});

test.each([
  ["qty", 20],
  ["amount", 2.51],
])(
  "5. S52.1 a rate above the MRP is named, although the %s is misread",
  (field, value) => {
    const page = photo({
      rows: [
        row("Tab Dolo 650mg", 2, 12.55, { mrp: 10.04, ...once(field, value) }),
      ],
    });
    expect(shown(page)).toEqual([]);
    expect(open(page)).toContain(`RX-01 ${field}`);
  },
);

describe("6. S51.10 a row that can take the point away has to be clear", () => {
  const name = "Inj Monocef 1g";
  test("RX-01: a return whose name both readers have wrong", () => {
    const page = photo({
      rows: [
        row("Tab Dolo 650mg", 2, 20, { mrp: 15 }),
        row("Tab Dolo 650mg", -1, 20, { mrp: 15 }),
      ],
    });
    page.photo!.rows[1]!.text[0]!.value = "Tab Dolo 650xg";
    page.photo!.rows[1]!.text[1]!.value = "TabzDolo 650mg";
    expect(shown(page)).toEqual([]);
    expect(open(page)).toContain("RX-01 text");
  });
  test("RX-03: a return whose amount nobody read", () => {
    const page = photo({
      rows: [
        row(name, 5, 190),
        row(name, 3, 100),
        row(name, -1, 100, { amount: null }),
      ],
    });
    expect(shown(page)).toEqual([]);
    expect(open(page)).toContain("RX-03 amount");
  });
  test("RX-03: another row of the medicine, whose rate nobody read", () => {
    const page = photo({
      rows: [
        row(name, 3, 160),
        row(name, 10, 260),
        row(name, 2, 50, { rate: null }),
      ],
    });
    expect(shown(page)).not.toContain("RX-03");
    expect(open(page)).toContain("RX-03 rate");
  });
  test("two clear rates are still a point", () => {
    expect(
      shown(photo({ rows: [row(name, 3, 160), row(name, 10, 260)] })),
    ).toEqual(["RX-03"]);
  });
});

test("7. S51.5 a row that only AI has twice is no charge that was made twice", () => {
  const line = { from: "2026-03-04", serial: 1 };
  const record = photo({
    rows: [row("Gauze", 2, 75, line), row("Cotton", 1, 20)],
  });
  const read = {
    ...{ name: "Gauze", section: "Pharmacy", serial: 1, from: "2026-03-04" },
    ...{ to: "2026-03-04", qty: "2", rate: "75.00", amount: "150.00" },
  };
  const other = { name: "Cotton", qty: "1", rate: "20.00", amount: "20.00" };
  record.ai = readOf([read, read, other]);
  record.results.O3 = { ok: true, why: null };
  const { id } = judged([record]).seen![0]!.rows.find(({ readers }) =>
    readers.every((reader) => reader.startsWith("ai")),
  )!;
  const looks = [
    {
      ...{ file: 0, at: 1, page: 1, want: "rows", why: "rows_disagree" },
      ...{ look: "check", ids: [id], around: [id], state: "read" },
      reading: readOf([read]),
    },
  ] as BillRecord["looks"];
  const bill = { ...newBill("t"), secondReader: "other" as const, looks };
  const { findings, unconfirmed } = judged([record], bill);
  expect(findings).toEqual([]);
  expect(unconfirmed.map(({ checkId }) => checkId)).toContain("DUP-01");
});

test("7. S51.5 on a page where the phone found no row, two readings of AI are enough", () => {
  const record = photo({ rows: [] });
  const line = (serial: number) => ({
    ...{ name: "Gauze", section: "Pharmacy", serial, from: "2026-03-04" },
    ...{ qty: "2", rate: "75.00", amount: "150.00" },
  });
  const both = readOf([line(1), line(2)]);
  Object.assign(record.photo!, { why: "no_columns" });
  record.results = {
    O1: { ok: false, why: "no_columns" },
    O3: { ok: true, why: null },
  };
  record.ai = both;
  const ids = judged([record]).seen![0]!.rows.map(({ id }) => id);
  const looks = [
    {
      ...{ file: 0, at: 1, page: 1, want: "rows", why: "rows_disagree" },
      ...{ look: "check", ids, around: ids, state: "read", reading: both },
    },
  ] as BillRecord["looks"];
  const bill = { ...newBill("t"), secondReader: "other" as const, looks };
  expect(judged([record], bill).findings.map(({ checkId }) => checkId)).toEqual(
    ["DUP-01"],
  );
});

test("3. a subtotal of another section with the same amount is not taken for it", () => {
  const record = photo({ rows: [row("Gauze", 2, 75)] });
  const answer = (...all: [string, string][]) => ({
    subtotals: all.map(([section, amount]) => ({ section, amount })),
  });
  record.ai = readOf(
    [{ name: "Gauze", qty: "2", rate: "75.00", amount: "150.00" }],
    answer(["Pharmacy", "150.00"], ["Laboratory", "80.00"]),
  );
  record.results.O3 = { ok: true, why: null };
  const look = (...all: [string, string][]) => ({
    ...{ file: 0, at: 1, page: 1, want: "totals", why: "total_doubtful" },
    ...{ look: "check", ids: ["1.a0.s0"], around: [], state: "read" },
    reading: readOf([], answer(...all)),
  });
  const looks = [
    look(["Pharmacy", "150.00"]),
    look(["Pharmacy", "80.00"], ["Pharmacy", "150.00"]),
  ] as BillRecord["looks"];
  const { seen } = judged([record], { ...newBill("t"), looks });
  expect(
    seen![0]!.totals.map(({ of, figure }) => `${of} ${figure.value}`).sort(),
  ).toEqual(["Laboratory 8000", "Pharmacy 15000", "Pharmacy 8000"]);
});
