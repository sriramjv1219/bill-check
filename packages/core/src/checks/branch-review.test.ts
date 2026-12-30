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
  const made = pageOf([top, ...rows]);
  // Two columns of the tax need more room than the made page leaves between its last columns.
  const moved: Record<number, number> = { 87: 2, 94: 6 };
  const text = {
    ...made,
    words: made.words.map((word) => {
      const by = extra.includes("extra") ? (moved[word.right] ?? 0) : 0;
      return { ...word, left: word.left + by, right: word.right + by };
    }),
  };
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
  // The percent sign in the cells says what they hold.
  { mrp: "CGST", extra: "SGST" },
  { mrp: "C.G.S.T", extra: "S.G.S.T" },
  { mrp: "IGST%", extra: "Cess %" },
  { mrp: "GST Rate" },
  { mrp: "Tax Rate" },
  { mrp: "CGSTAmt%", extra: "SGSTAmt%" },
])("S37.5 Q21 a row with tax under %o is read and is no point", (headings) => {
  const { page, why, bill } = taxed(headings);
  expect(why).toBe(null);
  const { findings } = runChecks(bill);
  expect(findings.filter(({ checkId }) => checkId === "CAL-01")).toEqual([]);
  // Heading names with "amount" in them hold rupees, so these percentages do not make sense there.
  if (!headings.mrp!.includes("Amt")) expect(page.taxUnclear).toBeFalsy();
});

test.each<Cells>([{ mrp: "CGST %" }])(
  "S37.5 Q21 a tax under %o that cannot be added up is no point",
  (headings) => {
    const { page, why, bill } = taxed(headings);
    expect(why).toBe(null);
    expect(page.taxUnclear).toBe(true);
    expect(
      runChecks(bill).findings.filter(({ checkId }) => checkId === "CAL-01"),
    ).toEqual([]);
  },
);

test("S37.1 Q21 with the tax read, a row that is dearer by less than 28% is a point", () => {
  const { bill } = taxed({ mrp: "CGST %", extra: "SGST %" });
  bill.lines[1]!.amountPaise = 660_000;
  expect(
    runChecks(bill).findings.filter(({ checkId }) => checkId === "CAL-01"),
  ).toMatchObject([{ atStakePaise: 60_000 }]);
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
])("S37.5 Q21 a GST Rate heading that comes as %s is read", (_, change) => {
  const { page, why, bill } = taxed({ mrp: "GST Rate" }, change);
  expect(why).toBe(null);
  expect(page.rows).toHaveLength(12);
  expect(page.rows[0]!.rate).toBe("6000.00");
  expect(page.rows[0]!.tax).toBe("5%");
  expect(
    runChecks(bill).findings.filter(({ checkId }) => checkId === "CAL-01"),
  ).toEqual([]);
});

test("S37.5 Q21 a tax of 28% that was rounded up is no point", () => {
  const result = of("CAL-01", {
    lines: [line({ qtyMilli: 1000, ratePaise: 9999, amountPaise: 12800 })],
    taxUnclear: true,
  });
  expect(result).toEqual({ found: [], reasons: ["totals_unclear"] });
});

test("S37.5 Q21 with tax that is not read, a row far above any tax is still a point", () => {
  const { found } = of("CAL-01", {
    lines: [line({ amountPaise: 2000 })],
    taxUnclear: true,
  });
  expect(found).toHaveLength(1);
});

test("S38.1 an item returned under a heading of its own is not asked about", () => {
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

test("S37.4 rows whose discount nobody read are not added up as nothing", () => {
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
  "S38.1 nothing is asked about an item that is returned as %s",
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

test("S39.1 Q23 a charge outside the stay that the bill reverses is not asked about", () => {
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
    "S43.1 %s is not money paid ahead",
    (text) => expect(withTerms(text)).toEqual([text]),
  );
});

test("S37.5 Q21 a tax with one decimal and no percent sign is kept", () => {
  const { page, bill } = taxed({ mrp: "CGST", extra: "SGST" }, (words) =>
    words.map((word) =>
      word.text === "2.5%" ? { ...word, text: "2.5" } : word,
    ),
  );
  expect(page.taxUnclear).toBe(true);
  expect(
    runChecks(bill).findings.filter(({ checkId }) => checkId === "CAL-01"),
  ).toEqual([]);
});

test("S37.5 Q21 a row with one half of the tax missing is no point", () => {
  const { page, bill } = taxed({ mrp: "CGST %", extra: "SGST %" }, (words) => {
    const gone = words.findLastIndex(
      (word) => word.text === "2.5%" && word.right > 85,
    );
    return words.toSpliced(gone < 0 ? words.length : gone, 1);
  });
  expect(page.rows[0]!.tax).toBe("2.5%");
  expect(page.taxUnclear).toBe(true);
  expect(
    runChecks(bill).findings.filter(({ checkId }) => checkId === "CAL-01"),
  ).toEqual([]);
});

test("S37.1 Q21 a tax heading close to Amount leaves the amount its column", () => {
  const { why, page } = taxed({ mrp: "IGST" }, (words) =>
    words.map((word) =>
      word.text === "Amount" ? { ...word, left: 82.9, right: 88.3 } : word,
    ),
  );
  expect(why).toBe(null);
  expect(page.rows).toHaveLength(12);
  expect(page.rows[0]!.tax).toBe("5%");
});

test("S37.5 Q21 CGST and Amt as two texts are the heading of one column", () => {
  const text = pageOf([
    {
      no: "#",
      date: "Date",
      name: "Particulars",
      qty: "Qty",
      rate: "Rate",
      mrp: "CGST",
      extra: "SGST",
      amount: "Amount",
    },
    ...Array.from({ length: 5 }, (_, i) => ({
      no: String(i + 1),
      date: "07-10-26",
      name: `Item ${String.fromCharCode(65 + i)}`,
      qty: "10",
      rate: "100.00",
      mrp: i ? "0" : "25",
      extra: i ? "0" : "25",
      amount: i ? "1000.00" : "1050.00",
    })),
  ]);
  // "Amt" stands a little after each tax, and the last columns move right to make room.
  const words = text.words.flatMap((word) => {
    const moved = { 87: 8, 94: 14 }[word.right] ?? 0;
    const one = { ...word, left: word.left + moved, right: word.right + moved };
    return ["CGST", "SGST"].includes(word.text)
      ? [
          one,
          {
            ...one,
            text: "Amt",
            left: one.right + 0.6,
            right: one.right + 3.3,
          },
        ]
      : [one];
  });
  const { page } = readPdfPage({ ...text, words }, firstPage);
  expect(page.rows[0]!.tax).toBe("50.00");
});
