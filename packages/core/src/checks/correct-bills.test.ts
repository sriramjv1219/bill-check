import { describe, expect, test } from "vitest";
import { pageOf, type Cells } from "../device-reading/made-up-page";
import { readPdfPage } from "../device-reading/read-pdf";
import { firstPage } from "../device-reading/rows";
import { items } from "../items";
import { newBill, newPage, type PageRecord } from "../reading";
import { toCheckBill } from "./input";
import { rulesFile } from "./rules";
import { runChecks } from "./run";
import { emptyBill, line } from "./test-bill";
import type { CheckBill, CheckId, RulesFile } from "./types";

// Correct bills on which a check once raised a point, found by review. All of them are made up.

const live: RulesFile = {
  ...rulesFile,
  rules: rulesFile.rules.map((rule) => ({ ...rule, setting: "live" })),
};
const points = (bill: CheckBill, id: CheckId) =>
  runChecks(bill, live).findings.filter(({ checkId }) => checkId === id);

const heading: Cells = {
  no: "No",
  date: "Date",
  name: "Particulars",
  qty: "Qty",
  rate: "Rate",
  amount: "Amount",
};
const charge = (no: string, name: string, amount: string): Cells => ({
  no,
  date: "02-03-2026",
  name,
  qty: "1",
  rate: amount,
  amount,
});
const total = (name: string, amount: string): Cells => ({ name, amount });

/** A bill of one PDF page, as the phone reads it. */
function read(...lines: (Cells | string)[]) {
  const record: PageRecord = {
    ...newPage(1, 1, "pdf"),
    results: { P1: { ok: true, why: null } },
    pdf: readPdfPage(
      pageOf(["LANTERN HILL HOSPITAL", heading, ...lines]),
      firstPage,
    ),
  };
  expect(record.pdf!.why).toBeNull();
  const bill = toCheckBill(newBill("r"), [record], items)!;
  expect(bill.lines).toHaveLength(1);
  return bill;
}

const stay = charge("1", "Private Room", "17000.00");
const paid = (ref: string, amount: string): Cells => ({
  date: "02-03-2026",
  name: ref,
  amount,
});

describe("CAL-06 says nothing about", () => {
  const bill = [stay, total("Gross Total", "17000.00")];
  const receipts = ["Advance Receipts", paid("R101", "5000.00")];

  test("S37.5 two lines of advance that add up", () => {
    const found = read(
      ...bill,
      total("Advance Paid", "5000.00"),
      total("Deposit", "3000.00"),
      total("Balance", "9000.00"),
      ...receipts,
      paid("R102", "3000.00"),
    );
    expect(points(found, "CAL-06")).toEqual([]);
  });

  test("S37.4 a bill that also gives money back", () => {
    const found = read(
      ...bill,
      total("Advance Adjusted", "8000.00"),
      total("Refund", "2000.00"),
      "Advance Receipts",
      paid("R101", "10000.00"),
    );
    expect(points(found, "CAL-06")).toEqual([]);
  });

  test("S37.4 a receipt that stands in no list of advances", () => {
    const found = read(
      ...bill,
      total("Less Advance", "5000.00"),
      total("Balance", "12000.00"),
      ...receipts,
      "Payment Details",
      paid("R245", "12000.00"),
    );
    expect(points(found, "CAL-06")).toEqual([]);
  });

  test("S37.1 but a receipt of the list that is not credited is still a point", () => {
    const found = read(
      ...bill,
      total("Less Advance", "5000.00"),
      total("Balance", "12000.00"),
      ...receipts,
      paid("R102", "3000.00"),
    );
    expect(points(found, "CAL-06")).toHaveLength(1);
  });
});

const row = (amountPaise: number, at = 1, section = "Pharmacy") =>
  line({ at, section, qtyMilli: 1000, ratePaise: amountPaise, amountPaise });

describe("the totals of a correct bill", () => {
  const lines = [row(1_000_000)];

  test("S37.5 a grand total after the discount is not discounted again", () => {
    const totals = { gross: 900_000, discount: 100_000, net: 900_000 };
    expect(points(emptyBill({ lines, totals }), "CAL-07")).toEqual([]);
  });

  test("S37.1 a discount that is printed and not taken off is still a point", () => {
    const totals = { gross: 1_000_000, discount: 100_000, net: 1_000_000 };
    expect(points(emptyBill({ lines, totals }), "CAL-07")).toHaveLength(1);
  });

  test("S37.5 the percentage is not taken of a total that has the tax in it", () => {
    const totals = {
      gross: 1_062_000,
      discount: 100_000,
      tax: 162_000,
      net: 1_062_000,
    };
    const bill = emptyBill({ lines, totals, discountBasisPoints: 1000 });
    expect(points(bill, "CAL-04")).toEqual([]);
    expect(points(bill, "CAL-07")).toEqual([]);
  });

  test("S37.5 one subtotal under the last heading that holds the whole bill", () => {
    const bill = emptyBill({
      lines: [row(500_000, 1, "Room Charges"), row(100_000, 2)],
      subtotals: [{ section: "Pharmacy", paise: 600_000, page: 1 }],
      totals: { gross: 550_000 },
    });
    expect(points(bill, "CAL-02")).toEqual([]);
  });

  test("S37.5 amounts after a line discount, under totals before it", () => {
    const bill = emptyBill({
      lines: [
        { ...row(100_000), amountPaise: 90_000, discount: { paise: 10_000 } },
      ],
      subtotals: [{ section: "Pharmacy", paise: 100_000, page: 1 }],
      totals: { gross: 100_000, discount: 10_000, net: 90_000 },
      discountInLines: true,
    });
    expect(points(bill, "CAL-02")).toEqual([]);
    expect(points({ ...bill, subtotals: [] }, "CAL-03")).toEqual([]);
  });

  test("S37.5 totals with the tax of the lines, over amounts without it", () => {
    const bill = emptyBill({
      lines: [{ ...row(100_000), tax: { paise: 5000 } }],
      subtotals: [{ section: "Pharmacy", paise: 105_000, page: 1 }],
      totals: { gross: 105_000, net: 105_000 },
    });
    expect(points(bill, "CAL-02")).toEqual([]);
    expect(points({ ...bill, subtotals: [] }, "CAL-03")).toEqual([]);
    expect(
      points({ ...bill, totals: { gross: 100_000, net: 105_000 } }, "CAL-07"),
    ).toEqual([]);
  });

  test("S37.5 a bare figure under a discount or tax heading can be a percentage", () => {
    for (const [changes, amountPaise] of [
      [{ tax: { paise: 500, basisPoints: 500 } }, 525_000],
      [{ discount: { paise: 1000, basisPoints: 1000 } }, 450_000],
    ] as const) {
      const lines = [{ ...row(500_000), ...changes, amountPaise }];
      expect(points(emptyBill({ lines }), "CAL-01")).toEqual([]);
    }
  });

  test("S37.4 tax in two lines, of which one is read", () => {
    const totals = { gross: 1_000_000, tax: 25_000, net: 1_085_000 };
    const bill = emptyBill({ lines, totals, taxUnclear: true });
    expect(points(bill, "CAL-07")).toEqual([]);
  });

  test("S37.4 money to be given back, printed as a balance", () => {
    const totals = { net: 800_000, credited: 1_000_000, balance: 200_000 };
    expect(points(emptyBill({ totals }), "CAL-07")).toEqual([]);
  });
});

describe("found by the second review", () => {
  test("S37.5 an amount to pay that is printed after the advance", () => {
    const totals = {
      gross: 1_700_000,
      net: 1_200_000,
      credited: 500_000,
      balance: 1_200_000,
    };
    expect(points(emptyBill({ totals }), "CAL-07")).toEqual([]);
  });

  test("S37.1 but an advance that is not taken off the balance is a point", () => {
    const totals = {
      gross: 1_700_000,
      net: 1_700_000,
      credited: 500_000,
      balance: 1_700_000,
    };
    expect(points(emptyBill({ totals }), "CAL-07")).toHaveLength(1);
  });

  test("S37.4 a total with tax of which only one line was read", () => {
    const bill = emptyBill({
      lines: [row(1_000_000)],
      subtotals: [{ section: "Pharmacy", paise: 1_110_000, page: 1 }],
      totals: { gross: 1_110_000, tax: 50_000 },
      taxUnclear: true,
    });
    expect(points(bill, "CAL-02")).toEqual([]);
    expect(points({ ...bill, subtotals: [] }, "CAL-03")).toEqual([]);
  });

  test("S37.5 a subtotal of the whole bill, with a room above any heading", () => {
    const bill = emptyBill({
      lines: [{ ...row(500_000), section: null }, row(100_000, 2)],
      subtotals: [{ section: "Pharmacy", paise: 600_000, page: 1 }],
    });
    expect(points(bill, "CAL-02")).toEqual([]);
  });

  test("S37.5 a subtotal of the whole bill, before the discounts of the lines", () => {
    const bill = emptyBill({
      lines: [
        row(500_000, 1, "Room Charges"),
        {
          ...row(100_000, 2),
          amountPaise: 90_000,
          discount: { paise: 10_000 },
        },
      ],
      subtotals: [
        { section: "Room Charges", paise: 500_000, page: 1 },
        { section: "Pharmacy", paise: 600_000, page: 1 },
      ],
    });
    expect(points(bill, "CAL-02")).toEqual([]);
  });

  test("S37.5 a discount on the total is of the lines before their tax", () => {
    const bill = emptyBill({
      lines: [
        row(900_000),
        {
          ...row(100_000, 2),
          amountPaise: 112_000,
          tax: { basisPoints: 1200 },
        },
      ],
      totals: { gross: 1_012_000, discount: 100_000 },
      discountBasisPoints: 1000,
    });
    expect(points(bill, "CAL-04")).toEqual([]);
  });

  test("S37.6 no more is at stake than was charged above the MRP", () => {
    const bill = emptyBill({
      lines: [
        line({
          qtyMilli: 10_000,
          ratePaise: 1200,
          mrpPaise: 1000,
          amountPaise: 10_500,
          discount: { paise: 1500 },
        }),
      ],
    });
    expect(points(bill, "RX-01")[0]!.atStakePaise).toBe(500);
  });

  test("S37.1 a small discount in rupees does not hide a total that is too high", () => {
    const bill = emptyBill({
      lines: [
        {
          ...row(905_000),
          amountPaise: 900_000,
          discount: { paise: 5000, basisPoints: 5000 },
        },
      ],
      totals: { gross: 1_200_000 },
    });
    expect(points(bill, "CAL-03")).toHaveLength(1);
  });
});

describe("what the phone marks for CAL-06 and the tax", () => {
  const bill = [stay, total("Gross Total", "17000.00")];
  const less = total("Less Advance", "5000.00");
  const first = ["Advance Receipts", paid("R101", "5000.00")];

  test("S37.4 a receipt for money that was given back", () => {
    const found = read(
      ...bill,
      total("Advance Adjusted", "8000.00"),
      "Advance Receipts",
      paid("Advance RCP-101", "10000.00"),
      paid("Advance Refund RCP-102", "2000.00"),
    );
    expect(points(found, "CAL-06")).toEqual([]);
  });

  test("S37.4 the same receipt with no number, listed twice", () => {
    const found = read(
      ...bill,
      less,
      "Advance Receipts",
      paid("Advance", "5000.00"),
      "Advance Receipts",
      paid("Advance", "5000.00"),
    );
    expect(points(found, "CAL-06")).toEqual([]);
  });

  test("S37.1 a refund of nothing does not stop CAL-06", () => {
    const found = read(
      ...bill,
      less,
      total("Refund", "0.00"),
      ...first,
      paid("R102", "3000.00"),
    );
    expect(points(found, "CAL-06")).toHaveLength(1);
  });

  test("S37.1 a line about tax that has no amount of money marks nothing", () => {
    for (const note of ["Tax Invoice No 4521", "GST Reg No 4521"]) {
      const found = read(note, ...bill, total("Net Payable", "19000.00"));
      expect(found.taxUnclear, note).toBe(false);
    }
  });
});

describe("found by the third review", () => {
  test("S37.5 a subtotal with the tax that is read as the bill's tax", () => {
    const bill = emptyBill({
      lines: [row(100_000)],
      subtotals: [{ section: "Pharmacy", paise: 105_000, page: 1 }],
      totals: { gross: 105_000, tax: 5000 },
    });
    expect(points(bill, "CAL-02")).toEqual([]);
  });

  test("S37.5 an amount to pay after the advance, with tax or no gross total", () => {
    const after = { net: 650_000, credited: 400_000, balance: 650_000 };
    for (const totals of [{ ...after, gross: 1_000_000, tax: 50_000 }, after])
      expect(
        points(emptyBill({ lines: [row(1_000_000)], totals }), "CAL-07"),
      ).toEqual([]);
  });

  test("S37.4 a balance after a part of the advance was given back", () => {
    const totals = {
      gross: 2_000_000,
      net: 2_000_000,
      credited: 1_000_000,
      balance: 1_200_000,
    };
    const bill = emptyBill({ totals, advanceUnclear: true });
    expect(points(bill, "CAL-07")).toEqual([]);
  });

  test("S37.5 S37.6 a medicine that was given back is not counted as charged", () => {
    const lines = [
      line({ ratePaise: 15_000, mrpPaise: 12_000, amountPaise: 30_000 }),
      line({
        at: 2,
        qtyMilli: null,
        ratePaise: 15_000,
        mrpPaise: 12_000,
        amountPaise: -30_000,
      }),
    ];
    expect(points(emptyBill({ lines }), "RX-01")).toEqual([]);
  });

  test("S37.5 the sentence speaks of a discount only where one was counted", () => {
    const lines = [line({ discount: { paise: 100 }, amountPaise: 1500 })];
    const bill = emptyBill({ lines, totals: { discount: 100 } });
    expect(points(bill, "CAL-01")[0]!.cases[0]!.template).toBe("quantityRate");
  });
});
