import { describe, expect, test } from "vitest";
import type { PageText } from "../schema";
import { shown, shownName } from "./compare";
import { pageOf, type Cells } from "./made-up-page";
import { spell } from "./photo-text";
import { readPhotoPage, type Ink } from "./read-photo";
import { firstPage } from "./rows";

// S22, on small made-up pages. photos.test.ts in apps/web does the same with what the real readers saw.

const headings: Cells = {
  no: "#",
  date: "Date",
  name: "Particulars",
  qty: "Qty",
  rate: "Rate",
  amount: "Amount",
};
const row = (
  no: number,
  name: string,
  qty: string,
  rate: string,
  amount: string,
  date = "07-10-26",
): Cells => ({ no: String(no), date, name, qty, rate, amount });

const rows = [
  row(1, "Syringe 10 ml", "2", "12.00", "24.00"),
  row(2, "Gauze Swab", "1", "150.50", "150.50"),
  row(3, "Urine Bag", "3", "100.00", "300.00"),
  row(4, "Surgical Gloves", "2", "62.00", "124.00"),
  row(5, "Cotton Roll", "1", "40.00", "40.00"),
  row(6, "Face Mask", "2", "5.00", "10.00"),
  row(7, "Bandage", "1", "35.00", "35.00"),
];
const bill = [
  headings,
  "CONSUMABLES",
  ...rows,
  { name: "Subtotal CONSUMABLES", amount: "683.50" },
  { name: "Gross Total", amount: "683.50" },
];

const change = (at: number, cells: Cells) =>
  pageOf(
    bill.map((line, i) =>
      i === at + 2 && typeof line === "object" ? { ...line, ...cells } : line,
    ),
  );
const read = (
  paddle: PageText | null,
  tesseract: PageText | null,
  ink: Ink | null = null,
  carry = firstPage,
) => readPhotoPage({ paddle, tesseract }, ink, carry);

/** Ink everywhere where the page has text. */
const inkOf = ({ words }: PageText): Ink => {
  const bits = Array.from({ length: 400 }, (_, y) =>
    Array.from({ length: 100 }, (_, x) =>
      words.some(
        (word) =>
          x + 1 > word.left &&
          x < word.right &&
          (y + 1) / 4 > word.top &&
          y / 4 < word.bottom,
      )
        ? "1"
        : "0",
    ).join(""),
  ).join("");
  return { across: 100, down: 400, bits };
};

const page = pageOf(bill);

test("two readings that agree make every figure clear", () => {
  const { why, missingRows, noMoney, rows, totals } = read(page, page);
  expect({ why, missingRows, noMoney }).toEqual({
    why: null,
    missingRows: false,
    noMoney: false,
  });
  expect(
    rows.map((row) => [
      row.serial,
      shownName(row),
      shown(row.numbers.qty),
      shown(row.numbers.amount),
    ]),
  ).toEqual([
    [1, "Syringe 10 ml", 2000, 2400],
    [2, "Gauze Swab", 1000, 15050],
    [3, "Urine Bag", 3000, 30000],
    [4, "Surgical Gloves", 2000, 12400],
    [5, "Cotton Roll", 1000, 4000],
    [6, "Face Mask", 2000, 1000],
    [7, "Bandage", 1000, 3500],
  ]);
  for (const { clear, section } of rows) {
    expect(clear).toEqual(
      expect.arrayContaining(["qty", "rate", "amount", "from", "to", "text"]),
    );
    expect(section).toBe("CONSUMABLES");
  }
  expect(
    totals.map(({ name, votes, clear }) => [name, shown(votes), clear]),
  ).toEqual([
    ["subtotal", 68350, true],
    ["gross", 68350, true],
  ]);
});

describe("S22.3", () => {
  test("a figure that the readers see differently keeps both, and is not clear", () => {
    const { rows } = read(page, change(1, { amount: "160.50" }));
    expect(rows[1]!.numbers.amount).toEqual([
      { reader: "paddle", value: 15050 },
      { reader: "tesseract", value: 16050 },
    ]);
    expect(rows[1]!.clear).not.toContain("amount");
    expect(rows[1]!.clear).toContain("rate");
  });

  test("one reader alone never makes a figure clear", () => {
    for (const alone of [read(page, null), read(null, page)]) {
      expect(alone.why).toBe("reader_failed");
      expect(alone.rows).toHaveLength(7);
      expect(alone.rows.flatMap(({ clear }) => clear)).toEqual([]);
    }
  });

  test("a quantity that one reader missed counts if it fits, and not otherwise", () => {
    const missed = change(0, { qty: "" });
    expect(read(page, missed).rows[0]!.clear).toContain("qty");
    const wrong = change(0, { qty: "7" });
    expect(read(wrong, missed).rows[0]!.clear).not.toContain("qty");
  });

  test("a row that only one reader saw stays, without any trust", () => {
    const without = pageOf(bill.filter((line) => line !== rows[1]));
    // Its lines have moved up, so the others are put back where they were.
    for (const word of without.words) if (word.top >= 16) word.top += 2;
    for (const word of without.words) word.bottom = word.top + 1;
    const found = read(page, without).rows;
    expect(found).toHaveLength(7);
    expect(found[1]!.clear).toEqual([]);
  });

  test("a line that a reader returned twice is one row", () => {
    const twice = pageOf(bill);
    twice.words.push(
      ...twice.words
        .filter(({ top }) => top === 16)
        .map((word) => ({
          ...word,
          top: word.top + 0.8,
          bottom: word.bottom + 0.8,
        })),
    );
    expect(read(twice, page).rows).toHaveLength(7);
  });
});

test("columns that one reader could not name come from the other", () => {
  const blurred = pageOf([
    { ...headings, rate: "~", amount: "Arnt xx" },
    ...bill.slice(1),
  ]);
  const none = pageOf([{}, ...bill.slice(1)]);
  for (const reading of [read(blurred, page), read(page, none)]) {
    expect(reading.why).toBeNull();
    expect(reading.rows.every(({ clear }) => clear.includes("amount"))).toBe(
      true,
    );
  }
});

describe("S22.7 a row that nobody read is noticed", () => {
  const without = (text: PageText, top: number): PageText => ({
    ...text,
    words: text.words.filter((word) => word.top !== top),
  });
  const withoutNumbers = (lines: (Cells | string)[]) =>
    pageOf(
      lines.map((line) => {
        if (typeof line === "string") return line;
        const cells = { ...line };
        delete cells.no;
        return cells;
      }),
    );
  const numberless = withoutNumbers(bill);

  test("by a jump in the row numbers", () => {
    const less = without(page, 16);
    expect(read(less, less).missingRows).toBe(true);
  });

  test("by the first number of the bill", () => {
    const less = without(page, 14);
    expect(read(less, less).missingRows).toBe(true);
  });

  test("by its ink, or by the gap, if the rows have no numbers", () => {
    const less = without(numberless, 16);
    expect(read(numberless, numberless, inkOf(page)).missingRows).toBe(false);
    expect(read(less, less, inkOf(page)).missingRows).toBe(true);
    expect(read(less, less).missingRows).toBe(true);
  });

  test("by row numbers whose heading was not read", () => {
    const text = pageOf(bill);
    text.words = text.words.filter(({ text }) => text !== "#");
    expect(read(text, text).missingRows).toBe(false);
    const less = without(text, 16);
    expect(read(less, less).missingRows).toBe(true);
  });

  test("but a number that one reader misread is no gap", () => {
    expect(read(page, change(2, { no: "88" })).missingRows).toBe(false);
  });

  test("on the next page too", () => {
    const { carry } = read(page, page);
    const next = (no: number) =>
      pageOf([
        headings,
        row(no, "Gown", "1", "40.00", "40.00"),
        row(no + 1, "Cap", "2", "5.00", "10.00"),
      ]);
    expect(read(next(8), next(8), null, carry).missingRows).toBe(false);
    expect(read(next(9), next(9), null, carry).missingRows).toBe(true);
  });

  test("a row in letters that the readers do not know", () => {
    const hindi = change(1, { name: "~ ^" });
    expect(read(hindi, page).missingRows).toBe(true);
  });
});

test("a page without a row, a known total or enough text cannot be used", () => {
  const loose = pageOf([
    { name: "A line that we do not know at all, with a sum", amount: "20.00" },
    { name: "And another one that means nothing to anybody", amount: "30.00" },
  ]);
  expect(read(loose, loose).why).toBe("no_columns");
  const nothing: PageText = { words: [], shape: 0.7 };
  expect(read(nothing, nothing).why).toBe("no_columns");
});

test("a page with only named totals is read, and one without any amount too", () => {
  const summary = pageOf([
    { name: "Gross Total", amount: "683.50" },
    { name: "Discount (10%)", amount: "68.35" },
    { name: "Net Payable", amount: "615.15" },
    { name: "Thank you for choosing our hospital, get well soon" },
  ]);
  const found = read(summary, summary);
  expect(found).toMatchObject({ why: null, noMoney: false, rows: [] });
  expect(found.totals.map(({ name }) => name)).toEqual([
    "gross",
    "discount",
    "net",
  ]);
  const letter = pageOf([
    "Discharge summary of the stay in the hospital",
    "The patient should rest for two weeks",
  ]);
  expect(read(letter, letter)).toMatchObject({ why: null, noMoney: true });
});

test("S22 how a photo reader spells numbers", () => {
  const spelled = {
    "1,2OO.OO": "1200.00",
    "36,000,00": "36000.00",
    "l2.5O": "12.50",
    "450:75": "450.75",
    "24.00|": "24.00",
    "Rs. 80.00": "80.00",
    "(12.50)": "(12.50)",
    "- 12.50": "-12.50",
    "12 500.00": "12500.00",
    // Not a number, so it is left as it is.
    "1-2-3": "1-2-3",
    Total: "Total",
  };
  expect(
    Object.fromEntries(Object.keys(spelled).map((text) => [text, spell(text)])),
  ).toEqual(spelled);
});

test("dates that a reader changed a little are read in the column of the dates", () => {
  for (const date of [
    "07.10.26",
    "0710-26",
    "07-10~26",
    "07-10-26T008-10-26",
  ]) {
    const [first] = read(change(0, { date }), page).rows;
    expect(first!.dates.from[0]!.value, date).toBe("2026-10-07");
  }
  // This one has a second day, so the row did not end on the first.
  const [row] = read(change(0, { date: "07-10-26T008-10-26" }), page).rows;
  expect(row!.dates.to[0]!.value).toBe("2026-10-08");
  expect(row!.clear).not.toContain("to");
});

describe("S31.4: an amount that lost its point", () => {
  const items = [
    ["Syringe 10 ml", "24.00"],
    ["Gauze Swab", "150.50"],
    ["Urine Bag", "300.00"],
    ["Surgical Gloves", "124.00"],
    ["Cotton Roll", "40.00"],
  ];
  /** A bill with only names and amounts. "lost" gives the lines that are printed without a point. */
  const short = (lost: Record<string, string> = {}) =>
    pageOf([
      { name: "Particulars", amount: "Amount" },
      ...[...items, ["Gross Total", "638.50"]].map(([name, amount]) => ({
        name,
        amount: lost[name!] ?? amount,
      })),
    ]);

  test("in both readers, the row is named as missing and not added to the name above", () => {
    const text = short({ "Urine Bag": "300" });
    const { missingRows, gaps, rows } = read(text, text);
    expect({ missingRows, gaps }).toEqual({ missingRows: true, gaps: [2] });
    expect(rows.map(shownName)).toEqual([
      "Syringe 10 ml",
      "Gauze Swab",
      "Surgical Gloves",
      "Cotton Roll",
    ]);
  });

  test("in one reader only, the other one's row counts", () => {
    const { missingRows, rows } = read(short({ "Urine Bag": "300" }), short());
    expect(missingRows).toBe(false);
    expect(rows).toHaveLength(5);
    expect(shown(rows[2]!.numbers.amount)).toBe(30000);
  });

  test("on a total, no row is missing", () => {
    const text = short({ "Gross Total": "638" });
    expect(read(text, text).missingRows).toBe(false);
  });
});

test("S51.10 a line printed across the page is no heading, although one reader makes letters of it", () => {
  const goesOn = { ...firstPage, section: "CONSUMABLES" };
  const page = (heading: string) => pageOf([headings, heading, ...rows]);
  const sections = (heading: string) =>
    read(page("CONSUMABLES"), page(heading), null, goesOn).rows[0]!.sections;
  for (const line of ["EEEE==—=————", "RORRERRRDD=—D=———"])
    expect(sections(line)).toEqual([
      { reader: "paddle", value: "CONSUMABLES" },
      { reader: "tesseract", value: "CONSUMABLES" },
    ]);
  // One that only this reader saw still counts, so the row is doubtful.
  expect(sections("DRESSINGS — WARD")![1]!.value).toBe("DRESSINGS — WARD");
});
