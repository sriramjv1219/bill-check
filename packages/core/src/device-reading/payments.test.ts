import { describe, expect, test } from "vitest";
import { toBill } from "../bill";
import { items } from "../items";
import { newBill, newPage, type PageRecord } from "../reading";
import type { PageText, Word } from "../schema";
import { headingOf } from "./columns";
import { readPdfPage } from "./read-pdf";
import { readPhotoPage } from "./read-photo";
import { firstPage } from "./rows";

// S22 on a page behind a bill that was not read on 29 December 2026: a list of advances with several amounts on each
// line. Everything here is invented.

/** Texts from left to right, at these places. */
const line = (texts: string[], row: number): Word[] =>
  texts.map((text, i) => {
    const left = [7, 20, 34, 46, 56, 66, 76][i]!;
    const top = 10 + row * 2;
    return {
      text,
      left,
      right: left + text.length * 0.7,
      top,
      bottom: top + 1,
      score: null,
      bold: false,
    };
  });
const page = (...lines: string[][]): PageText => ({
  shape: 0.7,
  words: [
    ["LANTERN HILL HOSPITAL"],
    ["Patient Name", "Invented Person"],
    ["Bill No", "LH0001"],
    ...lines,
    ["Prepared By", "Invented Clerk"],
  ].flatMap(line),
});
const paid = (last = "Advance") => [
  "Counter",
  "07-10-2026",
  "5000",
  "0.00",
  "0.00",
  "0.00",
  last,
];
const total = ["Total", "0.00"];
const pdf = (text: PageText) => readPdfPage(text, firstPage).why;
const photo = (text: PageText) =>
  readPhotoPage({ paddle: text, tesseract: text }, null, firstPage);

describe("a page with a list of advances", () => {
  test("S19.2 S22.1 is read, and its payments are no charges", () => {
    for (const last of [
      "Advance",
      "Advance Receipt",
      "Deposit",
      "12345 IP Advance",
    ]) {
      const text = page(paid(last), paid(last), total);
      expect(pdf(text), last).toBeNull();
      const { why, rows } = photo(text);
      expect(why, last).toBeNull();
      expect(rows).toEqual([]);
    }
  });

  test("S22.1 a time that is read as 10.55 behind a date is no money", () => {
    const text = page(paid(), total);
    const at = (row: string, left: number): Word => ({
      ...line([row], 9)[0]!,
      left,
      right: left + row.length * 0.7,
    });
    text.words.push(at("Printed On", 30), at("07-10-2026", 44));
    expect(
      photo({ ...text, words: [...text.words, at("10.55", 51.5)] }).why,
    ).toBeNull();
    // Further away, or more than a clock can show, it can be money.
    for (const money of [at("10.55", 70), at("30.55", 51.5)])
      expect(photo({ ...text, words: [...text.words, money] }).why).toBe(
        "no_columns",
      );
  });

  test("S31.1 nothing of it is among the lines of the bill", () => {
    const record: PageRecord = {
      ...newPage(1, 1, "photo"),
      photo: photo(page(paid(), paid(), total)),
      results: { O1: { ok: true, why: null } },
    };
    const { pages } = toBill(newBill("r"), [record], items);
    expect(pages[0]).toMatchObject({
      status: "read",
      lines: [],
      unread: [],
      hasTotals: true,
    });
  });

  test("S19.2 zeros that add up to a total of zero do not say where the amounts are", () => {
    const text = page(paid("Ambulance"), paid("Oxygen"), total);
    expect(readPdfPage(text, firstPage)).toMatchObject({
      why: "no_columns",
      page: { rows: [] },
    });
    expect(photo(text)).toMatchObject({ why: "no_columns", rows: [] });
  });

  test("a charge is never taken for a payment", () => {
    for (const charge of [
      paid("Advance Life Support"),
      paid("Ambulance"),
      ["Counter", "Advance", "5000.00", "0.00"], // no date
    ]) {
      const text = page(paid(), charge, total);
      expect(pdf(text), charge.join()).not.toBeNull();
      expect(photo(text).why, charge.join()).toBe("no_columns");
    }
  });
});

describe("S37 the mark that somebody else pays", () => {
  const charge = [
    "07-10-2026",
    "Insurance Processing Charges",
    "1",
    "500.00",
    "500.00",
  ];
  const heading = ["Date", "Particulars", "Qty", "Rate", "Amount"];
  const marked = (...lines: string[][]) =>
    readPdfPage(page(heading, ...lines), firstPage).page.otherPayments ?? false;

  test("is not set by a charge or a printed total", () => {
    expect(marked(charge, ["Gross Total", "500.00"])).toBe(false);
    expect(
      marked(
        charge,
        ["Gross Total", "500.00"],
        ["Less: Amount Received", "200.00"],
      ),
    ).toBe(false);
  });

  test("Q11 the amounts are kept only if every such line says what was paid", () => {
    const paid = (...lines: string[][]) =>
      readPdfPage(
        page(heading, charge, ["Gross Total", "500.00"], ...lines),
        firstPage,
      ).page.payments;
    expect(
      paid(["Paid by TPA", "200.00"], ["Paid by Patient", "100.00"]),
    ).toEqual(["200.00", "100.00"]);
    for (const lines of [
      [["TPA Approved Amount", "200.00"]],
      [["Patient Payable", "200.00"]],
      [["Paid by TPA (approved)", "200.00"]],
      [["Not paid by Insurance", "200.00"]],
      [
        ["Paid by TPA", "200.00"],
        ["Patient Share", "100.00"],
      ],
      [
        ["Paid by TPA", "200.00"],
        ["Paid by TPA", "200.00"],
      ],
    ])
      expect(paid(...lines), lines.join()).toBeUndefined();
  });

  test("is set by a line that says who pays", () => {
    expect(
      marked(charge, ["Gross Total", "500.00"], ["Paid by TPA", "200.00"]),
    ).toBe(true);
  });
});

test("a number of the insurance is no payment", () => {
  const heading = ["Date", "Particulars", "Qty", "Rate", "Amount"];
  const charge = ["07-10-2026", "Dressing Kit", "1", "500.00", "500.00"];
  const read = (...above: string[][]) =>
    readPdfPage(
      page(...above, heading, charge, ["Gross Total", "500.00"]),
      firstPage,
    ).page.otherPayments;
  expect(read(["Insurance No", "4455667"])).toBeUndefined();
  expect(read(["TPA Name: Made Up TPA", "445566"])).toBeUndefined();
  expect(read(["Paid by TPA", "200"])).toBe(true);
  expect(read(["Policy No", "4455667"])).toBeUndefined();
  expect(read(["TPA Approved Amount", "200.00"])).toBe(true);
  // A payment above the table can be printed without paise.
  expect(read(["TPA Approved", "50000"])).toBe(true);
  expect(read(["Insurer Approved", "50000"])).toBe(true);
});

test("S39.1 a column of expiry dates is no column of charge dates", () => {
  for (const heading of ["Exp Date", "Exp. Date", "Exp Dt", "Expiry Dt"])
    expect(headingOf(heading, true), heading).toBe("expiry");
});

test("S39.1 an expiry date and a quantity in one heading keep the quantity", () => {
  expect(headingOf("Exp Date Qty", false)).not.toBe("expiry");
});
