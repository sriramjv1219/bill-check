import { describe, expect, test } from "vitest";
import { toBill } from "../bill";
import { items } from "../items";
import { newBill, newPage } from "../reading";
import { pageOf, type Cells } from "./made-up-page";
import { readPdfPage } from "./read-pdf";
import { readPhotoPage } from "./read-photo";
import { firstPage } from "./rows";

// The lines below the last charge of a bill: its totals, what was paid and what is due. Everything here is invented.

const head: (Cells | string)[] = [
  "Lantern Hill Hospital",
  {
    no: "#",
    date: "Date",
    name: "Particulars",
    qty: "Qty",
    rate: "Rate",
    amount: "Amount",
  },
];
const item = (no: string, name: string, rate: string, amount: string) => ({
  no,
  date: "02-10-26",
  name,
  qty: "2",
  rate,
  amount,
});
const charges = [
  item("1", "Room Rent", "3,000.00", "6,000.00"),
  item("2", "Nursing", "500.00", "1,000.00"),
];
const gross = { name: "Gross Amount", amount: "7,000.00" };

const read = (...below: Cells[]) => {
  const text = pageOf([...head, ...charges, ...below]);
  const pdf = readPdfPage(text, firstPage);
  const page = {
    ...newPage(1, 1, "pdf"),
    pdf,
    results: { P1: { ok: true, why: null } },
  };
  return { text, pdf, bill: toBill(newBill("test"), [page], items) };
};
const names = (...below: Cells[]) =>
  read(...below).bill.pages[0]!.lines.map((line) => line.text);
const photo = (...below: Cells[]) => {
  const { text } = read(...below);
  return readPhotoPage({ paddle: text, tesseract: text }, null, firstPage);
};
const photoRows = (...below: Cells[]) => photo(...below).rows.length;
const photoWhy = (...below: Cells[]) => photo(...below).why;

describe("a total that prints more than its amount", () => {
  test.each(["Total", "Grand Total", "Gross Amount"])(
    "S22.1 %s with the sum of the quantities is no charge",
    (name) => {
      const total = { name, qty: "4", amount: "7,000.00" };
      expect(names(total)).toEqual(["Room Rent", "Nursing"]);
      expect(read(total).bill.total?.value).toBe(700_000);
      // The sum of the quantities is not a number that was lost, so the page needs no AI.
      expect(read(total).pdf.why).toBeNull();
      expect(photoRows(total)).toBe(2);
      expect(photoWhy(total)).toBeNull();
    },
  );

  test("S22.1 also with the sum of the rates", () => {
    const total = { name: "Total", rate: "3,500.00", amount: "7,000.00" };
    expect(names(total)).toEqual(["Room Rent", "Nursing"]);
    expect(read(total).bill.total?.value).toBe(700_000);
    expect(read(total).pdf.why).toBeNull();
  });

  test("S22.1 a subtotal with a quantity is no charge", () => {
    const sub = { name: "Sub Total", qty: "4", amount: "7,000.00" };
    expect(names(sub, gross)).toEqual(["Room Rent", "Nursing"]);
    expect(read(sub, gross).pdf.why).toBeNull();
  });

  test.each([
    { name: "Total", qty: "4" },
    { name: "Total", rate: "3,500.00" },
    { name: "Sub Total", qty: "4" },
  ])("S22.1 without its amount, $name is no total of money", (total) => {
    expect(read(total).bill.total).toBeNull();
    expect(read(total).pdf.why).toBeNull();
    expect(names(total)).toEqual(["Room Rent", "Nursing"]);
    // And the amount that is printed below it still counts.
    expect(read(total, gross).bill.total?.value).toBe(700_000);
  });

  const underRate = [
    { name: "Total Amount", rate: "7,000.00" },
    { name: "Discount", rate: "500.00" },
    { name: "Net Payable", rate: "6,500.00" },
  ];
  test("S22.1 totals of money that are printed under the rates count", () => {
    const { bill, pdf } = read(...underRate);
    expect(bill.totals).toMatchObject({
      gross: { value: 700_000 },
      discount: { value: 50_000 },
      net: { value: 650_000 },
    });
    expect(bill.total?.value).toBe(700_000);
    expect(pdf.why).toBeNull();
    expect(names(...underRate)).toEqual(["Room Rent", "Nursing"]);
    expect(photo(...underRate).totals.map(({ name }) => name)).toEqual([
      "gross",
      "discount",
      "net",
    ]);
  });

  test.each([
    { name: "Total", rate: "7,000.00" },
    { name: "Total", qty: "7,000.00" },
    { name: "Net Payable", rate: "7,000.00" },
  ])("S22.1 $name alone under another heading is the total", (total) => {
    expect(read(total).bill.total?.value).toBe(700_000);
  });

  test("S22.1 a sum of the rates stays out beside totals that are in their place", () => {
    const below = [
      { name: "Total", rate: "3,500.00" },
      gross,
      { name: "Discount", amount: "500.00" },
      { name: "Net Amount", amount: "6,500.00" },
    ];
    expect(read(...below).bill.totals).toMatchObject({
      gross: { value: 700_000 },
      net: { value: 650_000 },
    });
  });

  test("S19.2 a charge whose name only begins like a total stays", () => {
    const charge = {
      name: "Total Knee Support",
      qty: "1",
      rate: "900.00",
      amount: "900.00",
    };
    expect(names(charge)).toContain("Total Knee Support");
    // With a day and a number it is a row of the table, whatever it is called.
    expect(names(item("3", "Total", "100.00", "200.00"))).toContain("Total");
  });
});

describe("what was paid and what is due", () => {
  test("S33.3 the deposit and what is due are totals, and no charges", () => {
    const below = [
      gross,
      { name: "Total Deposit", amount: "5,000.00" },
      { name: "Total Due", amount: "2,000.00" },
    ];
    expect(names(...below)).toEqual(["Room Rent", "Nursing"]);
    expect(read(...below).bill.totals).toMatchObject({
      credited: { value: 500_000 },
      balance: { value: 200_000 },
    });
  });

  test.each([
    "Paid by Patient",
    "Paid by TPA",
    "Patient Payable",
    "Insurance Approved Amount",
  ])("S22.1 %s says who pays, and is no charge", (name) => {
    const line = { name, amount: "2,000.00" };
    expect(names(gross, line)).toEqual(["Room Rent", "Nursing"]);
    expect(photoRows(gross, line)).toBe(2);
  });

  test("S19.2 a charge for the patient stays", () => {
    const charge = { name: "Patient Kit", amount: "300.00" };
    expect(names(charge, gross)).toContain("Patient Kit");
  });

  test.each(["Patient Care", "Patient Shave", "Patient Chart"])(
    "S22.1 on a photo, %s is a charge, although it looks like Patient Share",
    (name) => {
      const charge = { name, amount: "500.00" };
      const total = { name: "Gross Amount", amount: "7,500.00" };
      expect(photoRows(charge, total)).toBe(3);
      const share = { name: "Patient Share", amount: "500.00" };
      expect(photoRows(gross, share)).toBe(2);
      // Another label with one wrong letter is still known.
      const paid = { name: "Pald by Patient", amount: "500.00" };
      expect(photoRows(gross, paid)).toBe(2);
    },
  );

  test.each(["500.00", "(500.00)", "-500.00", "500.00-", "Rs. 500.00/-"])(
    "S33.3 a refund printed as %s is shown below zero",
    (amount) => {
      const below = [gross, { name: "Refund Due", amount }];
      expect(read(...below).bill.totals.balance?.value).toBe(-50_000);
    },
  );
});

const admitted = (value: string) =>
  readPdfPage(pageOf([{ no: `Admission Date : ${value}` }]), firstPage).page
    .header?.admitted ?? null;

test.each([
  "02-10-2026 10:30 AM",
  "02.10.2026 10.30",
  "02-10-2026 (10:30 AM)",
  "02-10-2026 - 10:30",
  "02-10-2026 | 10:30",
  "02-10-2026 at 10:30",
  "02 Oct 2026 - 10.30 Hrs",
])("S19.2 the time behind a date is no part of it: %s", (value) => {
  expect(admitted(value)).toBe("2026-10-02");
});

test("S19.2 two dates on one label are not taken for a date and its time", () => {
  expect(admitted("02-10-2026 - 12-10-2026")).toBeNull();
});
