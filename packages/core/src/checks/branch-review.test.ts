import { describe, expect, test } from "vitest";
import { pageOf, type Cells } from "../device-reading/made-up-page";
import { readPdfPage } from "../device-reading/read-pdf";
import { firstPage } from "../device-reading/rows";
import { items } from "../items";
import type { Word } from "../schema";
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

/** Twelve rows, the first with tax of 5% under the headings given, read from the text of a PDF page. */
function taxed(headings: Cells, change = (words: Word[]) => words) {
  const extra = Object.keys(headings);
  const rows: Cells[] = Array.from({ length: 12 }, (_, i) => ({
    no: String(i + 1),
    date: "07-10-26",
    name: `Item ${String.fromCharCode(65 + i)}`,
    qty: "1",
    rate: "6000.00",
    ...Object.fromEntries(
      extra.map((key) => [key, i ? "0%" : `${5 / extra.length}%`]),
    ),
    amount: i ? "6000.00" : "6300.00",
  }));
  const top = {
    no: "#",
    date: "Date",
    name: "Particulars",
    qty: "Qty",
    rate: "Rate",
    ...headings,
    amount: "Amount",
  };
  const text = pageOf([top, ...rows]);
  const { page, why, carry } = readPdfPage(
    { ...text, words: change(text.words) },
    firstPage,
  );
  const record: PageRecord = {
    ...newPage(1, 1, "pdf"),
    pdf: { why, page, noMoney: false, carry },
    results: { P1: { ok: true, why: null } },
  };
  return { page, why, bill: toCheckBill(newBill("t"), [record], items)! };
}

test.each<Cells>([
  { mrp: "CGST %", extra: "SGST %" },
  { mrp: "CGST", extra: "SGST" },
  { mrp: "IGST%", extra: "Cess %" },
  { mrp: "GST Rate" },
  { mrp: "Tax Rate" },
  { mrp: "C.G.S.T", extra: "S.G.S.T" },
  { mrp: "CGSTAmt%", extra: "SGSTAmt%" },
])("S37.1 Q21 a row with tax under %o is no point", (headings) => {
  const { page, why, bill } = taxed(headings);
  expect(why).toBe(null);
  expect(page.taxUnclear).toBe(true);
  const { findings, notRun } = runChecks(bill);
  expect(findings.filter(({ checkId }) => checkId === "CAL-01")).toEqual([]);
  expect(notRun).toContainEqual(
    expect.objectContaining({ checkId: "CAL-01", reason: "totals_unclear" }),
  );
});

/** The word of the heading, replaced by these words at these places. */
const instead =
  (word: string, ...by: [string, number, number][]) =>
  (words: Word[]) =>
    words.flatMap((one) =>
      one.text === word
        ? by.map(([text, left, right]) => ({ ...one, text, left, right }))
        : [one],
    );

test.each([
  ["two texts", instead("GST Rate", ["GST", 74.8, 77.5], ["Rate", 78.6, 82])],
  [
    "one text with the rate beside it",
    (words: Word[]) =>
      instead("Rate", ["Rate GST Rate", 69, 82])(
        words.filter((one) => one.text !== "GST Rate"),
      ),
  ],
])("S37.1 Q21 a GST Rate heading that comes as %s is read", (_, change) => {
  const { page, why, bill } = taxed({ mrp: "GST Rate" }, change);
  expect(why).toBe(null);
  expect(page.rows).toHaveLength(12);
  expect(page.rows[0]!.rate).toBe("6000.00");
  expect(page.taxUnclear).toBe(true);
  expect(
    runChecks(bill).findings.filter(({ checkId }) => checkId === "CAL-01"),
  ).toEqual([]);
});

test("S37.1 Q21 a tax of 28% that was rounded up is no point", () => {
  const result = of("CAL-01", {
    lines: [line({ qtyMilli: 1000, ratePaise: 9999, amountPaise: 12800 })],
    taxUnclear: true,
  });
  expect(result).toEqual({ found: [], reasons: ["totals_unclear"] });
});

test("S37.1 Q21 with tax that is not read, a row far above any tax is still a point", () => {
  const { found } = of("CAL-01", {
    lines: [line({ amountPaise: 2000 })],
    taxUnclear: true,
  });
  expect(found).toHaveLength(1);
});

test("S38.2 an item returned under a heading of its own is not asked about", () => {
  const item = {
    category: "consumables" as const,
    text: "Zed Cannula",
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
        section: "Sales Return",
        category: "admin_other",
        text: "Zed Cannula Return",
        mrpPaise: null,
        amountPaise: -3000,
      }),
    ],
  });
  expect(result.found).toEqual([]);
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
