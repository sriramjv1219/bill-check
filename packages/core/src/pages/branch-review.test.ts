import { describe, expect, test } from "vitest";
import { toCheckBill } from "../checks/input";
import { items } from "../items";
import { seePage } from "../photo/see-page";
import { newBill, newPage, type PageRecord } from "../reading";
import type { ReadPage, VotedTotal } from "../schema";
import { openQuestion } from "./flow";
import { pageViews } from "./views";

const bill = newBill("test");

/** A page with rows of these row numbers, each for Rs 100. */
function page(
  file: number,
  at: number,
  serials: (number | null)[],
  more: Partial<ReadPage> = {},
): PageRecord {
  const read = {
    header: null,
    billNumber: null,
    printedPage: null,
    printedPages: null,
    rows: serials.map((serial, i) => ({
      section: "Pharmacy",
      serial,
      text: `Item ${serial ?? i}`,
      from: null,
      to: null,
      qty: "1",
      unit: null,
      rate: "100.00",
      mrp: null,
      amount: "100.00",
      discount: null,
      tax: null,
      top: i * 5,
      bottom: i * 5 + 2,
    })),
    subtotals: [],
    totals: {},
    discountPercent: null,
    receipts: [],
    unread: [],
    ...more,
  } as unknown as ReadPage;
  return {
    ...newPage(file, at, "pdf"),
    results: { P1: { ok: true, why: null } },
    pdf: { page: read, noMoney: false } as PageRecord["pdf"],
  };
}
const added = (record: PageRecord) => ({ ...record, added: true as const });
const unread = (file: number) => added(newPage(file, 1, "pdf"));
const total = { totals: { gross: "900.00" } };

describe("an added page that is not read proves nothing", () => {
  test("S64.4 rows and a total from added pages do not prove the bill", () => {
    const records = [
      page(1, 1, [1, 2]),
      added(page(2, 1, [], total)),
      unread(3),
    ];
    expect(toCheckBill(bill, records, items)?.pagesProven).toBe(false);
  });

  test("S64.4 what was proven before stays proven", () => {
    const records = [page(1, 1, [1, 2]), page(1, 2, [3], total), unread(2)];
    expect(toCheckBill(bill, records, items)?.pagesProven).toBe(true);
  });
});

describe("a removed copy that printed another number", () => {
  const numbered = (at: number, printedPage: number) =>
    // The first page has two rows and the second one, so that they are not asked about as one page.
    page(1, at, at === 1 ? [null, null] : [null], {
      printedPage,
      printedPages: 3,
      ...(at === 2 && total),
    });

  test("S57.3 its number does not count as present", () => {
    const records = [numbered(1, 1), numbered(2, 2)];
    const removed = {
      ...bill,
      removed: [{ file: 1, at: 3, why: "copy" as const, printedPage: 3 }],
    };
    expect(toCheckBill(removed, records, items)?.pagesProven).toBe(false);
    expect(openQuestion(removed, records, items)).toMatchObject({
      ask: "missing",
      printedPages: [3],
    });
  });
});

describe("S59.4 on a photo", () => {
  test("a bare subtotal goes with the page that now stands before", () => {
    const subtotal: VotedTotal = {
      carried: true,
      name: "subtotal",
      of: "PHARMACY",
      date: null,
      top: 10,
      bottom: 12,
      votes: [{ reader: "paddle", value: 10000 }],
      clear: true,
    };
    const record = {
      ...newPage(1, 1, "photo"),
      photo: {
        rows: [],
        totals: [subtotal],
        gaps: [],
        headers: [],
        notes: [],
      } as unknown as PageRecord["photo"],
    };
    const seen = seePage(1, record, [], "LABORATORY", () => true);
    expect(seen.totals[0]?.of).toBe("LABORATORY");
  });
});

describe("S59.3 a page that AI read from its text", () => {
  test("a first row under no heading goes on from the page before", () => {
    const read = page(1, 1, [null]).pdf!.page;
    const record: PageRecord = {
      ...newPage(1, 1, "pdf"),
      results: { P2: { ok: true, why: null } },
      ai: {
        ...read,
        isBill: true,
        rows: [{ ...read.rows[0]!, section: null }],
      },
    };
    expect(pageViews(bill, [record], items)[0]?.carriesOn).toBe(true);
  });
});
