import { describe, expect, test } from "vitest";
import type { PageText } from "../schema";
import { pageOf, type Cells } from "./made-up-page";
import { readPdfPage } from "./read-pdf";
import { readPhotoPage } from "./read-photo";
import { firstPage, type Carry } from "./rows";

// S22 and S31 on a kind of bill that was misread on 29 December 2026: the hospital's software drops zeros at the end of
// a number. It prints 500, 12.5 and 12.55, and never 500.00. The bills here are invented.

const headings: Cells = {
  no: "#",
  name: "Particulars",
  qty: "Qty",
  rate: "Rate",
  amount: "Amount",
};
const row = (no: number, qty: number, rate: string, amount: string): Cells => ({
  no: String(no),
  name: `Invented Item ${"ABCDEFGHIJKLMNO"[no % 15]}`,
  qty: String(qty),
  rate,
  amount,
});
/** More than half with two decimals, so that the others look as if they lost their point. */
const dropped = [
  row(1, 1, "500", "500"),
  row(2, 1, "12.55", "12.55"),
  row(3, 5, "8.5", "42.5"),
  row(4, 1, "31.23", "31.23"),
  row(5, 2, "45.12", "90.24"),
  row(6, 3, "7.11", "21.33"),
  row(7, 1, "2600", "2600"),
  row(8, 1, "99.9", "99.9"),
  row(9, 1, "18.76", "18.76"),
];
const paise = [50000, 1255, 4250, 3123, 9024, 2133, 260000, 9990, 1876];

const photo = (
  lines: Cells[],
  carry: Carry = firstPage,
  second: PageText = pageOf(lines),
) =>
  readPhotoPage({ paddle: pageOf(lines), tesseract: second }, null, {
    ...carry,
    serial: null,
  });
const amounts = ({ rows }: ReturnType<typeof photo>) =>
  rows.map(({ numbers }) => numbers.amount?.[0]?.value ?? null);

describe("a photo of a bill that drops zeros", () => {
  test("S31.1 no line, rate or amount is lost, and all are clear", () => {
    const page = photo([headings, ...dropped]);
    expect(amounts(page)).toEqual(paise);
    expect(page.missingRows).toBe(false);
    expect(page.rows[2]!.numbers.rate!.map(({ value }) => value)).toEqual([
      850, 850,
    ]);
    for (const { clear } of page.rows)
      expect(clear).toEqual(expect.arrayContaining(["rate", "amount"]));
  });

  test("a next page without such a sign is read the same way", () => {
    const next = dropped.filter(({ rate }) => !/\.\d$/.test(rate!));
    const wanted = paise.filter((_, i) => next.includes(dropped[i]!));
    const { carry } = photo([headings, ...dropped]);
    expect(amounts(photo([headings, ...next], carry))).toEqual(wanted);
    // Nobody knows it if that page is the first.
    expect(amounts(photo([headings, ...next]))).not.toEqual(wanted);
  });

  test("also something that was given back, printed below zero", () => {
    const back = [
      row(10, 1, "12.5", "-12.5"),
      row(11, 1, "20.5", "(20.5)"),
      row(12, 1, "300", "-300"),
    ];
    const page = photo([headings, ...dropped, ...back]);
    expect(amounts(page).slice(-3)).toEqual([-1250, -2050, -30000]);
    expect(page.missingRows).toBe(false);
  });

  test("also above totals that are printed with their zeros", () => {
    const totals = (gross: string) => [
      { name: "Gross Total", amount: gross },
      { name: "Discount", amount: "0.00" },
      { name: "Balance", amount: "0.00" },
    ];
    const page = photo([headings, ...dropped, ...totals("3416.50")]);
    expect(amounts(page)).toEqual(paise);
    const grossOf = ({ totals }: typeof page) =>
      totals.find(({ name }) => name === "gross")?.votes[0]?.value;
    expect(grossOf(page)).toBe(341_650);
    // There, a number without a point has lost it.
    const lost = photo([headings, ...dropped, ...totals("341650")]);
    expect(amounts(lost)).toEqual(paise);
    expect(grossOf(lost)).toBeUndefined();
  });

  test("two readers that differ are still not clear", () => {
    const other = pageOf([
      headings,
      ...dropped.map((line) =>
        line.amount === "42.5" ? { ...line, amount: "42.3" } : line,
      ),
    ]);
    const { rows } = photo([headings, ...dropped], firstPage, other);
    expect(rows[2]!.clear).not.toContain("amount");
    expect(rows[3]!.clear).toContain("amount");
  });
});

describe("S31.4 on any other bill, a number that lost its point is still not shown", () => {
  const usual = [
    row(1, 1, "500.00", "500.00"),
    row(2, 1, "12.55", "12.55"),
    row(3, 1, "42.50", "42.50"),
    row(4, 1, "31.23", "31.23"),
    row(5, 1, "90.24", "90.24"),
    row(6, 1, "600.00", "60000"),
    row(7, 1, "75.50", "75.5"),
    row(8, 1, "80.50", "80.5"),
  ];
  const right = [50000, 1255, 4250, 3123, 9024];

  test("also if the reader lost the last digit of two others", () => {
    const page = photo([headings, ...usual]);
    expect(amounts(page).slice(0, 5)).toEqual(right);
    expect(amounts(page)).not.toContain(6_000_000);
    expect(amounts(page)).not.toContain(7550);
  });

  test("also if no other number happens to end in zero, without two that have one decimal", () => {
    const odd = usual.filter(({ amount }) => /[1-9]$|^60000$/.test(amount!));
    const page = photo([headings, ...odd.slice(0, 4)]);
    expect(amounts(page)).not.toContain(6_000_000);
  });

  test("also after pages of a bill that drops them, if this page does not", () => {
    const { carry } = photo([headings, ...dropped]);
    const page = photo([headings, ...usual], carry);
    expect(amounts(page)).not.toContain(6_000_000);
    expect(page.carry.dropsZeros ?? []).not.toContain("amount");
  });
});

describe("a PDF of a bill that drops zeros", () => {
  const read = (lines: Cells[]) =>
    readPdfPage(pageOf([headings, ...lines]), firstPage);

  test("S19.2 the total of a group with one decimal is no charge", () => {
    const day = { date: "07-10-26" };
    const { page, why } = read([
      { no: "Laboratory", amount: "542.5" },
      { ...dropped[0]!, ...day },
      { ...dropped[2]!, ...day, no: "2" },
    ]);
    expect(why).toBeNull();
    expect(page.rows.map(({ amount }) => amount)).toEqual(["500", "42.5"]);
    expect(page.subtotals).toEqual([
      { section: "Laboratory", amount: "542.5" },
    ]);
  });

  test("S19.2 nor is the total of a page, also in a photo", () => {
    const lines = [...dropped, { name: "Page Total", amount: "3416.5" }];
    expect(read(lines).page.rows).toHaveLength(dropped.length);
    expect(photo([headings, ...lines]).rows).toHaveLength(dropped.length);
  });

  test("S19.2 and so is a total", () => {
    const { page, why } = read([
      ...dropped,
      { name: "Gross Total", amount: "3416.5" },
      { name: "Sponsor Discount", amount: "10.5" },
      { name: "Hospital Discount", amount: "6" },
      { name: "Net Amount", amount: "3400" },
    ]);
    expect(why).toBeNull();
    expect(page.rows).toHaveLength(dropped.length);
    expect(page.totals).toEqual({
      gross: "3416.5",
      discount: "16.50",
      net: "3400",
    });
  });
});
