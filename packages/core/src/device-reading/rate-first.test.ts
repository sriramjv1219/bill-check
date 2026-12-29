import { describe, expect, test } from "vitest";
import type { PageText, Word } from "../schema";
import { readPdfPage } from "./read-pdf";
import { readPhotoPage } from "./read-photo";
import { firstPage, type Carry } from "./rows";

// S19 and S22 on a layout that was misread on 29 December 2026: the rate stands before the quantity, there is a
// discount, and the totals of a group stand above its rows, on two levels. The hospital and all rows are invented.

const places = {
  date: 6,
  code: 15,
  name: 25,
  rate: 68,
  discount: 78,
  qty: 86,
  amount: 97,
};
type Cells = Partial<Record<keyof typeof places, string>>;
/** A line of cells, or the total of a group: its name and amount in bold. */
type Printed = Cells | [name: string, amount: string];

const page = (lines: Printed[], bold = true): PageText => {
  const word = (text: string, at: number, row: number, strong = false) => {
    const wide = text.length * 0.8;
    const top = 10 + row * 2;
    const [left, right] = at >= 60 ? [at - wide, at] : [at, at + wide];
    const word: Word = {
      text,
      left,
      right,
      top,
      bottom: top + 1,
      score: null,
      bold: strong,
    };
    return word;
  };
  return {
    shape: 0.7,
    words: lines.flatMap((line, row) =>
      Array.isArray(line)
        ? [
            word(line[0], places.date, row, bold),
            word(line[1], places.amount, row, bold),
          ]
        : Object.entries(line).map(([name, text]) =>
            word(text, places[name as keyof Cells], row),
          ),
    ),
  };
};
const headings: Cells = {
  date: "Date",
  code: "Service Code",
  name: "Services / Investigation",
  rate: "Rate",
  discount: "Discount",
  qty: "Exc.Qty",
  amount: "Exc.Amt",
};
const row = (name: string, rate: number, qty: number, discount = 0): Cells => ({
  date: "11-Nov-26",
  code: "ZZ0101",
  name,
  rate: String(rate),
  discount: String(discount),
  qty: String(qty),
  amount: (rate * qty - discount).toFixed(2),
});
const without = (cells: Cells, ...names: (keyof Cells)[]): Cells =>
  Object.fromEntries(
    Object.entries(cells).filter(([name]) => !names.includes(name as never)),
  );
const read = (lines: Printed[], carry: Carry = firstPage) =>
  readPdfPage(page(lines), carry);
const photo = (lines: Printed[]) =>
  readPhotoPage(
    { paddle: page(lines, false), tesseract: page(lines, false) },
    null,
    firstPage,
  );
const figures = (rows: { qty: string | null; rate: string | null }[]) =>
  rows.map(({ qty, rate }) => [qty, rate]);

const drugs = [
  row("Gauze Swab", 34, 5),
  row("Urine Bag", 105, 2),
  row("Syringe", 70, 12),
  row("Glove Pair", 26, 3),
];
const right = [
  ["5", "34"],
  ["2", "105"],
  ["12", "70"],
  ["3", "26"],
];

describe("S19.2 the rate before the quantity", () => {
  test("the headings of this layout are known", () => {
    const { why, page } = read([headings, ...drugs]);
    expect(why).toBeNull();
    expect(figures(page.rows)).toEqual(right);
    expect(page.rows[0]).toMatchObject({
      text: "Gauze Swab",
      from: "2026-11-11",
      discount: "0",
      amount: "170.00",
    });
  });

  // The heading of the amounts is one that nobody knows, so the columns come from the sums.
  const strange = { ...headings, discount: "Less", amount: "Payable Rs" };

  test("a heading above them says which is which", () => {
    for (const known of [
      strange,
      { ...strange, qty: "Issued" },
      { ...strange, rate: "Each" },
    ]) {
      const { why, page } = read([known, ...drugs]);
      expect(why).toBeNull();
      expect(figures(page.rows)).toEqual(right);
      const { rows } = photo([known, ...drugs]);
      expect(rows[0]!.numbers.qty![0]!.value).toBe(5000);
      expect(rows[0]!.numbers.rate![0]!.value).toBe(3400);
    }
  });

  test("without such a heading, only the rate has paise", () => {
    const paise = drugs.map((cells) => ({
      ...without(cells, "discount"),
      rate: `${Number(cells.rate) - 1}.50`,
      amount: ((Number(cells.rate) - 0.5) * Number(cells.qty)).toFixed(2),
    }));
    const { why, page } = read(paise);
    expect(why).toBeNull();
    expect(figures(page.rows)[0]).toEqual(["5", "33.50"]);
  });

  test("without anything else, the first and smaller one is the quantity, also beside 1,200.00", () => {
    const lines = [
      ["1,200.00", "2", "2,400.00"],
      ["900.00", "1", "900.00"],
      ["1,500.00", "3", "4,500.00"],
    ].map(([rate, qty, amount]): Cells => ({
      name: "Private Room",
      rate: qty!, // the first of the two
      qty: rate!,
      amount: amount!,
    }));
    const { why, page } = read(lines);
    expect(why).toBeNull();
    expect(figures(page.rows)).toEqual([
      ["2", "1,200.00"],
      ["1", "900.00"],
      ["3", "1,500.00"],
    ]);
  });

  test("if nothing says which is which, neither is shown, and the page counts as not complete", () => {
    const bare = drugs.map((cells) => without(cells, "discount"));
    const { why, page } = read(bare);
    expect(why).toBe("incomplete_text");
    expect(page.rows.map(({ amount }) => amount)).toEqual(
      drugs.map(({ amount }) => amount),
    );
    expect(figures(page.rows)).toEqual(drugs.map(() => [null, null]));
    for (const { numbers, clear } of photo(bare).rows) {
      expect(numbers.amount).toBeDefined();
      expect([numbers.qty, numbers.rate]).toEqual([undefined, undefined]);
      expect(clear).not.toContain("qty");
    }
  });

  test("a discount of zero beside a quantity of one is no second answer", () => {
    const ones = [340, 1050, 700, 2600].map((rate) => row("Dressing", rate, 1));
    const { why, page } = read([strange, ...ones]);
    expect(why).toBeNull();
    expect(figures(page.rows)[0]).toEqual(["1", "340"]);
  });
});

describe("S19.2 headings that are hard to read", () => {
  test("headings that are printed without a space between them", () => {
    const tight = {
      ...without(headings, "name", "discount"),
      code: "Service CodeServices / Investigation",
      qty: "DiscountExc.Qty",
    };
    const { why, page } = read([tight, ...drugs]);
    expect(why).toBeNull();
    expect(page.rows[0]).toMatchObject({
      text: "Gauze Swab",
      qty: "5",
      rate: "34",
      discount: "0",
    });
  });

  test("the names under a heading that nobody knows are still the names", () => {
    for (const lines of [
      [{ ...headings, name: "Details of Care" }, ...drugs],
      // A photo reader can see one heading as two.
      [{ ...headings, code: "Ci@iervices", name: "Investigatn" }, ...drugs],
    ]) {
      const { why, page } = read(lines);
      expect(why).toBeNull();
      expect(page.rows.map(({ text }) => text)).toEqual(
        drugs.map(({ name }) => expect.stringContaining(name!)),
      );
      const { rows, missingRows } = photo(lines);
      expect(rows[0]!.text[0]!.value).toContain("Gauze Swab");
      // Without a name, the app would say that the line is in a regional language.
      expect(missingRows).toBe(false);
    }
  });

  test("S31.4 a short name halfway between two headings is a name, and no regional language", () => {
    const lines = [{ ...headings, code: "Code" }, ...drugs, row("ECG", 200, 1)];
    // The heading of the codes goes from 15 to 18.2, and the one of the names begins at 25.
    const text = page(lines, false);
    for (const word of text.words)
      if (word.text === "ECG") Object.assign(word, { left: 20.4, right: 22.8 });
    for (const word of text.words)
      if (word.text === "ZZ0101" && word.top > 19) word.right = 17;
    const { rows, missingRows } = readPhotoPage(
      { paddle: text, tesseract: text },
      null,
      firstPage,
    );
    expect(rows.at(-1)!.text.map(({ value }) => value)).toEqual(["ECG", "ECG"]);
    expect(missingRows).toBe(false);
    expect(readPdfPage(text, firstPage).page.rows.at(-1)!.text).toBe("ECG");
  });

  test("a page where no line has a name is not complete", () => {
    const { why } = read([
      without(headings, "name"),
      ...drugs.map((cells) => without(cells, "name")),
    ]);
    expect(why).toBe("incomplete_text");
  });

  test("a discount of zero beside the quantity is not the quantity, if its heading cannot be read", () => {
    const lines = [
      { ...without(headings, "discount"), amount: "Payable Rs" },
      ...drugs,
    ];
    const text = page(lines, false);
    for (const word of text.words)
      if (word.text === "0") {
        word.left += 4;
        word.right += 4;
      }
    expect(figures(readPdfPage(text, firstPage).page.rows)).toEqual(right);
    // The first reader misses all headings.
    const paddle = { ...text, words: text.words.filter(({ top }) => top > 11) };
    const { rows } = readPhotoPage(
      { paddle, tesseract: text },
      null,
      firstPage,
    );
    expect(
      rows.map(({ numbers }) => numbers.qty!.map(({ value }) => value)),
    ).toEqual([5000, 2000, 12000, 3000].map((n) => [n, n]));
  });

  test("a discount of 0 close to a quantity of 12 is not 0.12", () => {
    const text = page([{ ...headings, qty: "Qty" }, ...drugs], false);
    for (const word of text.words)
      if (["0", "Discount"].includes(word.text)) {
        word.left += 5.5;
        word.right += 5.5;
      }
    const { rows } = readPhotoPage(
      { paddle: text, tesseract: text },
      null,
      firstPage,
    );
    expect(rows[2]!.numbers.qty!.map(({ value }) => value)).toEqual([
      12000, 12000,
    ]);
  });
});

describe("S19.2 money with one decimal", () => {
  const half = [8.5, 12.5, 3.5].map((rate) => row("Tablet", rate, 4));

  test("a rate of 8.5 is 8.50", () => {
    const { why, page } = read([headings, ...half, ...drugs]);
    expect(why).toBeNull();
    // As it is printed.
    expect(figures(page.rows).slice(0, 3)).toEqual([
      ["4", "8.5"],
      ["4", "12.5"],
      ["4", "3.5"],
    ]);
    expect(page.rows[0]!.text).toBe("Tablet");
  });

  test("so are a discount and an amount", () => {
    const less = { ...row("Tablet", 10, 4, 0.5), amount: "39.5" };
    const { why, page } = read([headings, less, ...drugs]);
    expect(why).toBeNull();
    expect(page.rows[0]).toMatchObject({ discount: "0.5", amount: "39.5" });
  });

  test("and its sum is checked", () => {
    const wrong = half.map((cells) => ({ ...cells, amount: "999.00" }));
    expect(read([headings, ...wrong]).why).toBe("incomplete_text");
  });

  test("in a photo, the reader can have lost a digit, so it is not clear", () => {
    const paise = drugs.map((cells) => ({
      ...cells,
      rate: `${cells.rate}.00`,
    }));
    const { rows } = photo([headings, ...half.slice(0, 1), ...paise]);
    expect(rows[0]!.numbers.rate!.map(({ value }) => value)).toEqual([
      null,
      null,
    ]);
    expect(rows[0]!.clear).not.toContain("rate");
  });
});

describe("S19.4 a discount in the row", () => {
  test("many rows with a discount are no wrong sums", () => {
    const { why, page } = read([
      headings,
      row("Private Room", 9900, 1, 900),
      row("Private Room", 9900, 1, 900),
      row("Private Room", 9900, 1, 900),
    ]);
    expect(why).toBeNull();
    expect(page.rows[0]).toMatchObject({
      rate: "9900",
      discount: "900",
      amount: "9000.00",
    });
  });

  test("a percentage too", () => {
    const some = [100, 200, 300].map((rate) => ({
      ...row("Tablet", rate, 2),
      discount: "10%",
      amount: (rate * 1.8).toFixed(2),
    }));
    expect(read([headings, ...some]).why).toBeNull();
  });

  test("but figures under the wrong heading are still found", () => {
    const wrong = [100, 200, 300].map((rate) => ({
      ...row("Tablet", rate, 2, 10),
      amount: (rate * 3).toFixed(2),
    }));
    expect(read([headings, ...wrong]).why).toBe("incomplete_text");
  });
});

describe("S19.2 the total of a group above its rows", () => {
  const visits: Printed[] = [
    ["Consultation Charges", "5000.00"],
    ["CARDIOLOGY", "3000.00"],
    row("Dr. Invented One", 1500, 1),
    row("Dr. Invented One", 1500, 1),
    ["PULMONOLOGY", "2000.00"],
    row("Dr. Invented Two", 2000, 1),
    ["Ward Charges", "8000.00"],
    ["ROOM CHARGES", "8000.00"],
    row("Private Room", 4000, 2),
  ];

  test("on two levels: they are no charges, and the rows go under the name that we know", () => {
    const { why, page } = read([headings, ...visits]);
    expect(why).toBeNull();
    expect(page.rows.map(({ text, section }) => [text, section])).toEqual([
      ["Dr. Invented One", "Consultation Charges"],
      ["Dr. Invented One", "Consultation Charges"],
      ["Dr. Invented Two", "Consultation Charges"],
      ["Private Room", "ROOM CHARGES"],
    ]);
    expect(page.subtotals.map(({ section }) => section)).toEqual([
      "Consultation Charges",
      "CARDIOLOGY",
      "PULMONOLOGY",
      "Ward Charges",
      "ROOM CHARGES",
    ]);
  });

  test("in a photo, where nobody knows what is bold", () => {
    const { rows, totals } = photo([headings, ...visits]);
    // "CARDIOLOGY" is much like "RADIOLOGY", but these are visits and no scans.
    expect(rows.map(({ section }) => section)).toEqual([
      "Consultation Charges",
      "Consultation Charges",
      "Consultation Charges",
      "ROOM CHARGES",
    ]);
    expect(totals.filter(({ name }) => name === "subtotal")).toHaveLength(5);
  });

  test("a group that goes on on the next page", () => {
    const first = read([
      headings,
      ...visits,
      ["Investigation Charges", "900.00"],
      ["BIOCHEMISTRY", "700.00"],
      row("Serum Test", 300, 1),
    ]);
    expect(first.why).toBeNull();
    const next = read(
      [
        headings,
        row("Serum Test", 400, 1),
        ["HAEMATOLOGY", "200.00"],
        row("Blood Count", 100, 1),
        row("Blood Count", 100, 1),
        ["Diet Charges", "50.00"],
        row("Soup", 50, 1),
      ],
      first.carry,
    );
    expect(next.why).toBeNull();
    expect(next.page.rows.map(({ section }) => section)).toEqual([
      "Investigation Charges",
      "Investigation Charges",
      "Investigation Charges",
      "Diet Charges",
    ]);
  });

  test("a wrong total of a group is what the hospital printed", () => {
    const { why, page } = read([
      headings,
      ...visits,
      ["ROBOTICS", "999.00"],
      row("Robot Arm", 500, 1),
    ]);
    expect(why).toBeNull();
    expect(page.rows).toHaveLength(5);
    expect(page.subtotals.at(-1)).toEqual({
      section: "ROBOTICS",
      amount: "999.00",
    });
  });

  test("a charge that has only a name and an amount stays a charge", () => {
    const fee: Cells = { name: "Registration Fee", amount: "500.00" };
    const visit = row("Visit", 500, 1);
    for (const lines of [
      [headings, fee, visit, row("Dressing", 80, 1)],
      [
        without(headings, "date"),
        fee,
        without(visit, "date"),
        without(row("Dressing", 80, 1), "date"),
      ],
    ]) {
      const { why, page } = read(lines);
      expect(why).toBeNull();
      expect(page.rows).toHaveLength(3);
      expect(photo(lines).rows).toHaveLength(3);
    }
  });
});
