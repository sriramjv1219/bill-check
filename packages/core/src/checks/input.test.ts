import { describe, expect, test } from "vitest";
import { saysWhoPays } from "../device-reading/labels";
import { items } from "../items";
import { newBill, newPage, type PageRecord } from "../reading";
import type { ReadPage, ReadRow } from "../schema";
import { points } from "../wording/points";
import { canCheck, toCheckBill } from "./input";
import { rulesFile } from "./rules";
import { runChecks } from "./run";
import { emptyBill, line } from "./test-bill";

const row = (
  serial: number,
  section = "Pharmacy",
  more: Partial<ReadRow> = {},
): ReadRow => ({
  section,
  serial,
  text: "Paracetamol 650mg Tab",
  from: "2026-03-02",
  to: null,
  qty: "2",
  unit: null,
  rate: "5.00",
  mrp: null,
  amount: "10.00",
  discount: null,
  tax: null,
  top: 10 + serial,
  bottom: 11 + serial,
  ...more,
});

const page = (rows: ReadRow[], more: Partial<ReadPage> = {}): ReadPage => ({
  isBill: true,
  printedPage: null,
  printedPages: null,
  header: null,
  billNumber: null,
  pdfCheck: "passed",
  rows,
  subtotals: [],
  discountPercent: null,
  totals: {},
  receipts: [],
  unread: [],
  ...more,
});

const bill = (...pages: ReadPage[]) => {
  const records: PageRecord[] = pages.map((read, i) => ({
    ...newPage(1, i + 1, "pdf"),
    pdf: {
      why: null,
      page: read,
      noMoney: false,
      carry: {
        above: null,
        columns: null,
        after: 0,
        section: null,
        serial: null,
        linesPaise: 0,
      } as never,
    },
    results: { P1: { ok: true, why: null } },
  }));
  return toCheckBill(newBill("test"), records, items)!;
};

describe("S41.9 pages are proven", () => {
  test("not when a printed page number is missing", () => {
    const found = bill(
      page([row(1)], { printedPage: 1, printedPages: 3 }),
      page([row(2)], {
        printedPage: 3,
        printedPages: 3,
        totals: { gross: "20.00" },
      }),
    );
    expect(found.pagesProven).toBe(false);
  });

  test("by row numbers from 1 and a total", () => {
    expect(
      bill(page([row(1), row(2)], { totals: { gross: "20.00" } })).pagesProven,
    ).toBe(true);
  });
});

describe("S37 discounts", () => {
  test.each(["0.00", "0%", "-", "0"])(
    "a line discount of %s takes nothing off",
    (discount) => {
      const found = bill(page([row(1, "Pharmacy", { discount })]));
      expect(found.lines[0]!.discount).toBeNull();
      expect(found.discountInLines).toBe(false);
    },
  );

  test("a second percentage or a part discount beside a total blocks CAL-04", () => {
    expect(
      bill(page([row(1)], { discountPercent: "10", partDiscount: true }))
        .partDiscount,
    ).toBe(true);
  });

  test("a percentage that names a part of the bill is no figure for the whole", () => {
    const found = bill(page([row(1)], { discountPercent: "10% on room" }));
    expect(found.discountBasisPoints).toBeNull();
    expect(found.partDiscount).toBe(true);
  });
});

describe("S37.4 rows that nobody read", () => {
  test("a jump between two sections blocks both", () => {
    const found = bill(page([row(1), row(2), row(4, "Consumables")]));
    expect(found.unreadRows.map(({ section }) => section)).toEqual([
      "Pharmacy",
      "Consumables",
    ]);
  });

  test("numbers that start after 1 mean a row is missing", () => {
    expect(bill(page([row(2), row(3)])).unreadRows).toHaveLength(1);
  });
});

test("S41.10 a quantity or rate that is printed but unreadable is not 'not printed'", () => {
  const found = bill(
    page([row(1, "Pharmacy", { qty: "2 x 10", rate: "Rs five" })]),
  );
  expect(found.lines[0]!.unreadFigures).toEqual(["qty", "rate"]);
});

test.each([
  "Less: Paid by TPA",
  "TPA Paid",
  "Paid by Insurer",
  "Amount Paid by Patient",
  "Insurance Approved",
  "Amount Received",
])("S37 '%s' says that somebody pays", (text) => {
  expect(saysWhoPays(text, false)).toBe(true);
});

test.each(["Less: Advance Paid", "Net Amount", "Balance Due", "Patient Care"])(
  "S37 '%s' says nothing of who pays",
  (text) => {
    expect(saysWhoPays(text, false)).toBe(false);
  },
);

test("S41.5 the places of a grouped point are in the order of the bill", () => {
  const lines = [line({ page: 1, at: 2 }), line({ page: 3, at: 1 })];
  const { findings } = runChecks(
    { ...emptyBill(), lines },
    { version: 1, rules: [{ ...rulesFile.rules[0]!, setting: "live" }] },
    {
      "CAL-01": () => ({
        found: ["3.1", "1.2"].map((id) => ({
          group: "a",
          lineIds: [id],
          perLine: {},
          atStakePaise: 1,
          template: "t",
          values: {},
        })),
        notRun: [],
      }),
    },
  );
  expect(findings[0]!.places.map(({ page }) => page)).toEqual([1, 3]);
});

describe("second review of Stage 2", () => {
  test.each(["(0.00)", "Rs 0.00", "₹0.00", "0.00/-"])(
    "S37 a line discount of %s takes nothing off",
    (discount) => {
      expect(
        bill(page([row(1, "Pharmacy", { discount })])).lines[0]!.discount,
      ).toBeNull();
    },
  );

  test("S41.10 an unreadable quantity is found on a row whose number was not read", () => {
    const found = bill(
      page([
        row(1),
        row(2, "Pharmacy", { serial: null, qty: "2 x 10" }),
        row(3),
      ]),
    );
    expect(found.lines[1]!.unreadFigures).toEqual(["qty"]);
  });

  test.each(["12 half days", "36 hrs", "2 hours"])(
    "S39.4 '%s' is hours or half days",
    (qty) => {
      const unit = bill(page([row(1, "Pharmacy", { qty })])).lines[0]!.unit;
      expect(unit).toMatch(/h/);
    },
  );
});

test.each(["As applicable", "incl.", "ten"])(
  "S41.10 a discount cell that says '%s' is unread, not nothing",
  (discount) => {
    expect(
      bill(page([row(1, "Pharmacy", { discount })])).lines[0]!.discount,
    ).toBe("unread");
  },
);

test("S37.4 an unread first row of a section blocks that section too", () => {
  const found = bill(
    page([row(1, "Room"), row(2, "Pharmacy")], {
      unread: [{ afterRow: 1, reason: "language" }],
    }),
  );
  expect(found.unreadRows.map(({ section }) => section)).toEqual(
    expect.arrayContaining(["Room", "Pharmacy"]),
  );
});

test("S41.1 a subtotal that a summary lists first is named on the page of its rows", () => {
  const subtotals = [{ section: "Pharmacy", amount: "10.00" }];
  const found = bill(page([], { subtotals }), page([row(1)], { subtotals }));
  expect(found.subtotals).toEqual([
    { section: "Pharmacy", paise: 1000, page: 2 },
  ]);
});

test("S41.6 two pages with the same rows are marked", () => {
  expect(bill(page([row(1)]), page([row(1)])).repeatedPages).toBe(true);
  expect(bill(page([row(1)]), page([row(2)])).repeatedPages).toBe(false);
});

describe("S42.3 a point about a total names the page that prints it", () => {
  const rows = [row(1), row(2)];
  const said = (...pages: ReadPage[]) => {
    const checkBill = bill(...pages);
    return runChecks(checkBill)
      .findings.flatMap(({ cases }) => cases)
      .filter(({ template }) => template === "totalOfRows")
      .map(({ values }) => points.totalOfRows.what(values));
  };

  test("the gross total on the second page", () => {
    expect(
      said(
        page(rows, { printedPage: 1, printedPages: 2 }),
        page([], {
          printedPage: 2,
          printedPages: 2,
          totals: { gross: "990.00" },
        }),
      ),
    ).toEqual([expect.stringMatching(/^Page 2: the rows add up to /)]);
  });

  test("printed on two pages, the last one is named", () => {
    const totals = { totals: { gross: "990.00" } };
    expect(bill(page(rows, totals), page([], totals)).totalPages.gross).toBe(2);
  });

  test("two pages with different figures: the page of the figure used", () => {
    const first = page(rows, { totals: { gross: "990.00" } });
    const second = page([], { totals: { gross: "20.00" } });
    const { totals, totalPages } = bill(first, second);
    expect(totalPages.gross).toBe(totals.gross === 99_000 ? 1 : 2);
  });

  test("a total that no page prints has no page", () => {
    expect(bill(page(rows)).totalPages).toEqual({});
    expect(points.totalOfRows.what({ sum: "₹1.00", printed: "₹2.00" })).toMatch(
      /^The rows add up to /,
    );
  });
});

test("a page saved before the checks noted what they need is not checked", () => {
  const { forChecks, ...old } = newPage(1, 1, "pdf");
  expect(forChecks).toBe(true);
  expect(canCheck([old])).toBe(false);
  expect(canCheck([newPage(1, 1, "pdf"), old])).toBe(false);
});
