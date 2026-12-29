import { describe, expect, test } from "vitest";
import { pageOf, type Cells } from "./made-up-page";
import { firstPage, type Carry } from "./rows";
import { readPdfPage } from "./read-pdf";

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

const read = (lines: (Cells | string)[], carry: Carry = firstPage) =>
  readPdfPage(pageOf(lines), carry);

describe("S19.2 what is printed is read as printed", () => {
  test("Indian and Western numbers, a rupee sign and amounts below zero", () => {
    const { why, page } = read([
      headings,
      row(1, "Implant", "1", "1,25,000.00", "1,25,000.00"),
      row(2, "Stent", "1", "125,000.00", "₹125,000.00"),
      row(3, "Returned gloves", "2", "62.00", "(124.00)"),
      row(4, "Returned tape", "1", "54.00", "-54.00"),
      row(5, "Oxygen", "2.5", "100.00", "250.00"),
      row(6, "Stay", "2 days", "300.00", "600.00"),
    ]);
    expect(why).toBe(null);
    expect(
      page.rows.map(({ qty, unit, amount }) => [qty, unit, amount]),
    ).toEqual([
      ["1", null, "1,25,000.00"],
      ["1", null, "₹125,000.00"],
      ["2", null, "(124.00)"],
      ["1", null, "-54.00"],
      ["2.5", null, "250.00"],
      ["2", "days", "600.00"],
    ]);
  });

  test("dates come with the day first, and one that cannot exist stays empty", () => {
    const { why, page } = read([
      headings,
      row(1, "ECG", "1", "350.00", "350.00", "07/10/2026"),
      row(2, "CRP", "1", "720.00", "720.00", "13-25-26"),
      row(3, "X-ray", "1", "550.00", "550.00", "07 Oct 2026"),
      {
        ...row(4, "", "3", "100.00", "300.00", "07-10-26 to 09-10-26"),
        name: "Diet",
      },
      row(5, "Lab", "1", "100.00", "100.00", "31.02.26"),
    ]);
    expect(why).toBe(null);
    expect(page.rows.map(({ from, to }) => [from, to])).toEqual([
      ["2026-10-07", "2026-10-07"],
      [null, null],
      ["2026-10-07", "2026-10-07"],
      ["2026-10-07", "2026-10-09"],
      [null, null],
    ]);
  });

  test("a name on two lines is one name, and a number in it stays in it", () => {
    const { why, page } = read([
      headings,
      "PHARMACY",
      row(1, "Enoxaparin 40mg", "4", "418.00", "1,672.00"),
      { name: "Injection prefilled" },
      row(2, "Syringe 5 ml", "3", "8.40", "25.20"),
      "CONSUMABLES",
      row(3, "Gloves", "2", "62.00", "124.00"),
    ]);
    expect(why).toBe(null);
    expect(page.rows.map(({ text, section }) => [text, section])).toEqual([
      ["Enoxaparin 40mg Injection prefilled", "PHARMACY"],
      ["Syringe 5 ml", "PHARMACY"],
      ["Gloves", "CONSUMABLES"],
    ]);
  });

  test("a section, the columns and the serial numbers go on on the next page", () => {
    const first = read([
      "Made-up Hospital",
      headings,
      "PHARMACY",
      row(1, "Tablet", "4", "10.00", "40.00"),
    ]);
    const second = read(
      ["Made-up Hospital", row(2, "Syrup", "1", "90.00", "90.00")],
      first.carry,
    );
    expect(second.why).toBe(null);
    expect(second.page.rows).toMatchObject([
      { text: "Syrup", section: "PHARMACY", qty: "1", amount: "90.00" },
    ]);
    // A number that is missing between two pages is noticed too.
    const jump = read([row(3, "Drip", "1", "90.00", "90.00")], first.carry);
    expect(jump.why).toBe("incomplete_text");
  });

  test("a heading on two lines, and two headings that came as one text", () => {
    const { page, why } = readPdfPage(
      pageOf([
        {
          no: "Sl No Date",
          name: "Description",
          qty: "No of",
          rate: "Unit",
          amount: "Net",
        },
        { qty: "days", rate: "price", amount: "amount" },
        row(1, "Room", "3", "500.00", "1,500.00"),
      ]),
      firstPage,
    );
    expect(why).toBe(null);
    expect(page.rows).toMatchObject([
      {
        serial: 1,
        from: "2026-10-07",
        qty: "3",
        rate: "500.00",
        amount: "1,500.00",
      },
    ]);
  });

  test("a patient's name, number and phone are not kept", () => {
    const { page } = read([
      { no: "Patient: Test Person", qty: "Bill No: 77/12" },
      { no: "UHID: TEST0001", qty: "Phone: 9000000000" },
      { no: "Admitted: 05-10-2026", qty: "Bill Type: Interim" },
      headings,
      row(1, "ECG", "1", "350.00", "350.00"),
    ]);
    expect(page.header).toMatchObject({
      admitted: "2026-10-05",
      billType: "interim",
    });
    expect(JSON.stringify(page)).not.toMatch(/Test Person|TEST0001|9000000000/);
  });
});

describe("S19.4 a wrong sum is what the hospital printed", () => {
  test("one wrong row and a wrong subtotal are read as they are", () => {
    const { why, page } = read([
      headings,
      "PHARMACY",
      row(1, "Tablet", "4", "10.00", "40.00"),
      row(2, "Syrup", "2", "90.00", "270.00"),
      row(3, "Drip", "1", "80.00", "80.00"),
      row(4, "Cream", "1", "60.00", "60.00"),
      row(5, "Drops", "1", "50.00", "50.00"),
      { rate: "Sub Total - Pharmacy", amount: "999.00" },
      { rate: "Grand Total", amount: "999.00" },
    ]);
    expect(why).toBe(null);
    expect(page.rows[1]).toMatchObject({
      qty: "2",
      rate: "90.00",
      amount: "270.00",
    });
    expect(page.subtotals).toEqual([{ section: "Pharmacy", amount: "999.00" }]);
    expect(page.totals).toEqual({ gross: "999.00" });
  });

  test("but many wrong rows in a section that does not add up are figures under the wrong heading", () => {
    const { why } = read([
      headings,
      "PHARMACY",
      row(1, "Tablet", "4", "10.00", "41.50"),
      row(2, "Syrup", "2", "90.00", "270.00"),
      row(3, "Drip", "1", "80.00", "95.00"),
      { rate: "Sub Total - Pharmacy", amount: "999.00" },
    ]);
    expect(why).toBe("incomplete_text");
  });
});

describe("a page that is not complete is not used", () => {
  test("money that belongs to no column", () => {
    const { why } = read([
      headings,
      row(1, "Tablet", "4", "10.00", "40.00"),
      { name: "Deposit slip", mrp: "77.00 " },
      { ...row(2, "Syrup", "1", "90.00", "90.00"), mrp: "12.50" },
    ]);
    expect(why).toBe("incomplete_text");
  });

  test("no columns at all", () => {
    const { why, noMoney } = read([
      { name: "Something", mrp: "77.00" },
      { name: "Another", qty: "12.50" },
    ]);
    expect(why).toBe("no_columns");
    expect(noMoney).toBe(false);
  });

  test("a page with text and no money has nothing on it to check", () => {
    const { why, noMoney, page } = read([
      "Terms and conditions",
      { name: "Thank you" },
    ]);
    expect([why, noMoney, page.rows, page.isBill]).toEqual([
      null,
      true,
      [],
      false,
    ]);
  });
});

test("without headings, the columns come from quantity x rate = amount", () => {
  const bare = [
    row(1, "Tablet", "4", "10.00", "40.00"),
    row(2, "Syrup", "2", "90.00", "180.00"),
    row(3, "Drip", "3", "80.00", "240.00"),
  ];
  const { why, page } = read(bare);
  expect(why).toBe(null);
  expect(page.rows).toMatchObject([
    { serial: 1, text: "Tablet", qty: "4", rate: "10.00", amount: "40.00" },
    { serial: 2, text: "Syrup", qty: "2", rate: "90.00", amount: "180.00" },
    { serial: 3, text: "Drip", qty: "3", rate: "80.00", amount: "240.00" },
  ]);
});

test("without a rate and headings, the amounts have to add up to a printed total", () => {
  const rows: Cells[] = [
    { name: "Tablet", qty: "4", amount: "40.00" },
    { name: "Syrup", qty: "2", amount: "180.00" },
  ];
  const right = read([...rows, { rate: "Grand Total", amount: "220.00" }]);
  expect(right.why).toBe(null);
  expect(right.page.rows).toMatchObject([
    { qty: "4", rate: null, amount: "40.00" },
    { qty: "2", rate: null, amount: "180.00" },
  ]);
  const wrong = read([...rows, { rate: "Grand Total", amount: "300.00" }]);
  expect(wrong.why).toBe("no_columns");
});

test("the end of a bill: totals, receipts and a refund", () => {
  const { why, page } = read([
    "BILL SUMMARY",
    { rate: "Room charges", amount: "500.00" },
    { rate: "Gross Total", amount: "1,000.00" },
    { rate: "Less: Discount (5%)", amount: "50.00" },
    { rate: "Net Amount", amount: "950.00" },
    { rate: "R0121 07-10-2026", amount: "2,000.00" },
    { rate: "Less: Advance Paid", amount: "2,000.00" },
    { rate: "Refund Due", amount: "1,050.00" },
  ]);
  expect(why).toBe(null);
  expect(page).toMatchObject({
    discountPercent: "5",
    totals: {
      gross: "1,000.00",
      discount: "50.00",
      net: "950.00",
      credited: "2,000.00",
      balance: "-1,050.00",
    },
    receipts: [{ ref: "R0121", date: "2026-10-07", amount: "2,000.00" }],
    subtotals: [{ section: "Room charges", amount: "500.00" }],
  });
});

describe("lines that look like something else", () => {
  const three: Cells = { date: "Date", name: "Particulars", amount: "Amount" };
  const charge = (name: string, amount: string): Cells => ({
    date: "12-09-26",
    name,
    amount,
  });

  test("a charge with a code or the word advance is no receipt", () => {
    const charges = [
      charge("Dolo-650 Tablet", "30.00"),
      charge("Dolo-650", "30.00"),
      charge("Advance Life Support Ambulance", "5,000.00"),
      charge("Ward-302 Bed Charges", "2,000.00"),
    ];
    const { why, page } = read([three, ...charges]);
    expect(why).toBeNull();
    expect(page.rows.map(({ text }) => text)).toEqual(
      charges.map(({ name }) => name),
    );
    expect(page.receipts).toEqual([]);
  });

  test("receipts are still receipts", () => {
    const { page } = read([
      three,
      charge("ECG", "300.00"),
      { name: "RCP-2291 07-10-2026", amount: "500.00" },
      { name: "Advance paid by UPI on 08-10-2026", amount: "600.00" },
      { name: "Deposit receipt no 004512/26", amount: "700.00" },
    ]);
    expect(page.receipts.map(({ ref, amount }) => [ref, amount])).toEqual([
      ["RCP-2291", "500.00"],
      ["", "600.00"],
      ["004512/26", "700.00"],
    ]);
    expect(page.rows).toHaveLength(1);
  });

  test("a payment is never a charge, whoever it was paid with", () => {
    const { page } = read([
      three,
      charge("ECG", "300.00"),
      { name: "Advance receipt R0121 HDFC Bank", amount: "5,000.00" },
      { name: "Advance R0122 against admission Mr Test", amount: "400.00" },
      { name: "Advance paid by PhonePe on 07 October 2026", amount: "600.00" },
      { name: "Deposit received 08-Oct-2026 GPay", amount: "700.00" },
      { name: "Receipt no 004513/26 from the family", amount: "800.00" },
    ]);
    expect(page.rows.map(({ text }) => text)).toEqual(["ECG"]);
    expect(page.receipts.map(({ ref }) => ref)).toEqual([
      "R0121",
      "R0122",
      "",
      "",
      "004513/26",
    ]);
  });

  test("the total of a page and what is carried forward are no charges", () => {
    const { why, page } = read([
      headings,
      { name: "Brought Forward", amount: "500.00" },
      row(1, "Gloves", "2", "10.00", "20.00"),
      row(2, "Gauze Swab", "3", "10.00", "30.00"),
      { name: "Page Total", amount: "50.00" },
      { rate: "Total Carried Forward", amount: "550.00" },
    ]);
    expect(why).toBeNull();
    expect(page.rows.map(({ text }) => text)).toEqual(["Gloves", "Gauze Swab"]);
    expect(page.totals).toEqual({});
  });

  test("the printed net amount counts, also after two gross totals", () => {
    const lines = [
      headings,
      row(1, "Bed", "1", "10,000.00", "10,000.00"),
      { rate: "Total", amount: "10,000.00" },
      { rate: "Gross Total", amount: "10,000.00" },
    ];
    expect(read(lines).page.totals.net).toBe("10,000.00");
    expect(
      read([...lines, { rate: "Net Payable", amount: "9,000.00" }]).page.totals,
    ).toEqual({ gross: "10,000.00", net: "9,000.00" });
  });

  test("what is left to pay after an advance is the balance, also if it is called net", () => {
    const { page } = read([
      headings,
      row(1, "Bed", "1", "10,000.00", "10,000.00"),
      { rate: "Total", amount: "10,000.00" },
      { rate: "Discount", amount: "1,000.00" },
      { rate: "Grand Total", amount: "9,000.00" },
      { rate: "Advance", amount: "5,000.00" },
      { rate: "Net Payable", amount: "4,000.00" },
    ]);
    expect(page.totals).toEqual({
      gross: "10,000.00",
      discount: "1,000.00",
      net: "9,000.00",
      credited: "5,000.00",
      balance: "4,000.00",
    });
  });

  test("From and To are the two ends of one stretch", () => {
    const words = (cells: [string, number, number][], top: number) =>
      cells.map(([text, left, right]) => ({
        text,
        left,
        right,
        top,
        bottom: top + 1,
        score: null,
      }));
    const { why, page } = readPdfPage(
      {
        shape: 0.7,
        words: [
          ...words(
            [
              ["From", 2, 6],
              ["To", 12, 15],
              ["Particulars", 25, 37],
              ["Qty", 55, 60],
              ["Rate", 65, 72],
              ["Amount", 85, 95],
            ],
            10,
          ),
          ...words(
            [
              ["12-09-26", 2, 9],
              ["15-09-26", 12, 19],
              ["Private Ward", 25, 38],
              ["4", 59, 60],
              ["100.00", 66, 72],
              ["400.00", 89, 95],
            ],
            13,
          ),
        ],
      },
      firstPage,
    );
    expect(why).toBeNull();
    expect(page.rows).toMatchObject([
      { text: "Private Ward", from: "2026-09-12", to: "2026-09-15" },
    ]);
  });

  test("an admission number does not hide the date of admission", () => {
    const { page } = read([
      "Admission No: IP12345",
      "Discharge Type: Normal",
      "Admission Date: 12-09-26",
      "Discharge Date: 15-09-26",
      headings,
      row(1, "Gloves", "2", "10.00", "20.00"),
    ]);
    expect(page.header).toMatchObject({
      admitted: "2026-09-12",
      discharged: "2026-09-15",
    });
  });
});
