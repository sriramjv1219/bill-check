import { describe, expect, test } from "vitest";
import { toCheckBill } from "../checks/input";
import { runChecks } from "../checks/run";
import { items } from "../items";
import { newBill, newPage, type BillRecord, type PageRecord } from "../reading";
import type { ReadPage } from "../schema";
import { openQuestion, replyTo } from "./flow";

/** A page of its own PDF file, with rows of these amounts in rupees. */
function page(
  file: number,
  amounts: number[],
  more: Partial<ReadPage> = {},
): PageRecord {
  const read = {
    header: null,
    billNumber: null,
    printedPage: null,
    printedPages: null,
    rows: amounts.map((amount, i) => ({
      section: "Pharmacy",
      serial: null,
      text: `Item ${file}-${i}`,
      from: null,
      to: null,
      qty: "1",
      unit: null,
      rate: `${amount}.00`,
      mrp: null,
      amount: `${amount}.00`,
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
    ...newPage(file, 1, "pdf"),
    results: { P1: { ok: true, why: null } },
    pdf: { page: read, noMoney: false } as PageRecord["pdf"],
  };
}

const bill = newBill("test");
/** The total is 100 more than the rows. */
const short = [
  page(1, [100, 200]),
  page(2, [300], { totals: { gross: "700.00" } }),
];
const whole = [
  page(1, [100, 200]),
  page(2, [300], { totals: { gross: "600.00" } }),
];

function after(answer: "yes" | "not_sure") {
  const question = openQuestion(bill, short, items)!;
  const { bill: changes } = replyTo(bill, short, items, question, {
    ask: "every_page",
    answer,
  });
  const next: BillRecord = { ...bill, ...changes };
  const checked = runChecks(toCheckBill(next, short, items)!);
  return {
    open: openQuestion(next, short, items),
    total: checked.findings.find(({ checkId }) => checkId === "CAL-03"),
    notRun: checked.notRun.find(({ checkId }) => checkId === "CAL-03"),
  };
}

describe("S63 is every page of the bill here", () => {
  test("S63.1 asked if a total is higher than its rows and nothing proves the pages", () => {
    expect(openQuestion(bill, short, items)).toEqual({ ask: "every_page" });
  });

  test("S63.2 never asked of a bill that adds up, or that is proven whole", () => {
    expect(openQuestion(bill, whole, items)).toBeNull();
    const oneFile = short.map((one, i) => ({ ...one, file: 1, at: i + 1 }));
    expect(openQuestion(bill, oneFile, items)).toBeNull();
  });

  test("S63.2 never asked with a page left out or not read", () => {
    const left = [...short, { ...page(3, []), leftOut: "family" as const }];
    expect(openQuestion(bill, left, items)).toBeNull();
    expect(openQuestion(bill, [...short, newPage(3, 1, "pdf")], items)).toBe(
      null,
    );
  });

  test("S63.3 'Yes' runs the total check, which only asks (F4 Q12)", () => {
    const { total, open } = after("yes");
    expect(total).toMatchObject({ class: "worth_asking" });
    expect(open).toBeNull();
  });

  test("S63.4 'I am not sure' leaves it at could not check", () => {
    const { total, notRun, open } = after("not_sure");
    expect(total).toBeUndefined();
    expect(notRun).toMatchObject({ reason: "pages_unproven" });
    expect(open).toBeNull();
  });
});

describe("S61.2 a kept or removed page counts against nothing (F4 Q16)", () => {
  const numbered = (at: number, amounts: number[]) => ({
    ...page(1, amounts, {
      printedPage: at,
      printedPages: 3,
      ...(at === 3 && { totals: { gross: "600.00" } }),
    }),
    at,
  });
  const records = [
    numbered(1, [100, 200]),
    numbered(2, []),
    numbered(3, [300]),
  ];

  test("a kept page between two", () => {
    const kept = records.with(1, { ...records[1]!, keptAnyway: true });
    expect(toCheckBill(bill, kept, items)).toMatchObject({
      pageNumbersSkip: false,
      pagesProven: true,
    });
  });

  test("a removed page", () => {
    const removed: BillRecord = {
      ...bill,
      removed: [{ file: 1, at: 2, why: "not_bill", printedPage: 2 }],
    };
    expect(
      toCheckBill(removed, [records[0]!, records[2]!], items),
    ).toMatchObject({ pageNumbersSkip: false, pagesProven: true });
  });

  test("a page that is simply not there still counts", () => {
    expect(toCheckBill(bill, [records[0]!, records[2]!], items)).toMatchObject({
      pageNumbersSkip: true,
      pagesProven: false,
    });
  });
});
