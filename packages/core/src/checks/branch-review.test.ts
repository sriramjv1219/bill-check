import { describe, expect, test } from "vitest";
import { pageOf, type Cells } from "../device-reading/made-up-page";
import { readPdfPage } from "../device-reading/read-pdf";
import { firstPage } from "../device-reading/rows";
import { items } from "../items";
import { newBill, newPage, type PageRecord } from "../reading";
import { withTerms } from "../terms";
import { toCheckBill } from "./input";
import { runChecks } from "./run";
import { emptyBill, line } from "./test-bill";
import type { CheckBill, CheckId } from "./types";

// The findings of the review of the whole F3 branch.

const of = (id: CheckId, changes: Partial<CheckBill>) => {
  const { findings, notRun } = runChecks(emptyBill(changes));
  return {
    found: findings.filter(({ checkId }) => checkId === id),
    reasons: notRun
      .filter(({ checkId }) => checkId === id)
      .map(({ reason }) => reason),
  };
};

test.each([
  ["CGST %", "SGST %"],
  ["CGST", "SGST"],
  ["IGST%", "Cess %"],
])("S37.1 Q21 a row with tax under %s and %s is no point", (one, two) => {
  const rows: Cells[] = Array.from({ length: 12 }, (_, i) => {
    const taxed = i === 0;
    return {
      no: String(i + 1),
      date: "07-10-26",
      name: `Item ${String.fromCharCode(65 + i)}`,
      qty: "1",
      rate: "6000.00",
      mrp: taxed ? "2.5%" : "0%",
      extra: taxed ? "2.5%" : "0%",
      amount: taxed ? "6300.00" : "6000.00",
    };
  });
  const { page, why, carry } = readPdfPage(
    pageOf([
      {
        no: "#",
        date: "Date",
        name: "Particulars",
        qty: "Qty",
        rate: "Rate",
        mrp: one,
        extra: two,
        amount: "Amount",
      },
      ...rows,
    ]),
    firstPage,
  );
  expect(why).toBe(null);
  expect(page.taxUnclear).toBe(true);
  const record: PageRecord = {
    ...newPage(1, 1, "pdf"),
    pdf: { why, page, noMoney: false, carry },
    results: { P1: { ok: true, why: null } },
  };
  const bill = toCheckBill(newBill("t"), [record], items)!;
  const { findings, notRun } = runChecks(bill);
  expect(findings.filter(({ checkId }) => checkId === "CAL-01")).toEqual([]);
  expect(notRun).toContainEqual(
    expect.objectContaining({ checkId: "CAL-01", reason: "totals_unclear" }),
  );
});

test("S37.2 rows whose discount nobody read are not added up as nothing", () => {
  const result = of("CAL-02", {
    lines: [
      line({ at: 1, amountPaise: 100_000, discount: "unread" }),
      line({ at: 2, amountPaise: 50_000 }),
    ],
    subtotals: [{ section: "Pharmacy", paise: 150_000, page: 1 }],
  });
  expect(result).toEqual({ found: [], reasons: ["figure_not_read"] });
});

test.each(["Syringe 5ml Return", "Return - Syringe 5ml"])(
  "S38.2 nothing is asked about an item that is returned as %s",
  (name) => {
    const item = {
      category: "consumables" as const,
      text: "Syringe 5ml",
      mrpPaise: 1000,
      ratePaise: 1500,
      amountPaise: 3000,
    };
    const result = of("CON-04", {
      lines: [
        line({ ...item, at: 1 }),
        line({
          ...item,
          at: 2,
          text: name,
          mrpPaise: null,
          amountPaise: -3000,
        }),
      ],
    });
    expect(result.found).toEqual([]);
  },
);

test("S39.2 Q23 a charge outside the stay that the bill reverses is not asked about", () => {
  const scan = {
    text: "CT Scan Brain",
    category: "imaging" as const,
    from: "2026-03-09" as const,
    to: "2026-03-09" as const,
    amountPaise: 400_000,
  };
  const result = of("LOS-03", {
    lines: [
      line({ at: 1 }),
      line({ at: 2 }),
      line({ ...scan, at: 3 }),
      line({
        ...scan,
        at: 4,
        text: "CT Scan Brain Reversal",
        amountPaise: -400_000,
      }),
    ],
  });
  expect(result).toEqual({ found: [], reasons: ["totals_unclear"] });
});

describe("billing words", () => {
  test.each(["Advance Life Support Ambulance", "Advance cardiac monitor"])(
    "S45.4 %s is not money paid ahead",
    (text) => expect(withTerms(text)).toEqual([text]),
  );
});
