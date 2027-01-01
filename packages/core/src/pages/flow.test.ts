import { describe, expect, test } from "vitest";
import { toCheckBill } from "../checks/input";
import { items } from "../items";
import { newBill, newPage, type BillRecord, type PageRecord } from "../reading";
import type { ReadPage } from "../schema";
import { inBill, marksFor } from "./apply";
import { openQuestion, orderFound, replyTo } from "./flow";

/** A page of a PDF with one row of its own, unless said otherwise. */
function page(at: number, more: Partial<ReadPage> = {}, name = `Item ${at}`) {
  const read = {
    header: {
      hospital: null,
      city: null,
      admitted: null,
      discharged: null,
      billDate: null,
      billType: null,
    },
    billNumber: null,
    printedPage: null,
    printedPages: null,
    rows: [
      {
        section: "Pharmacy",
        serial: null,
        text: name,
        from: null,
        to: null,
        qty: "1",
        unit: null,
        rate: `${at}0.00`,
        mrp: null,
        amount: `${at}0.00`,
        discount: null,
        tax: null,
        top: 10,
        bottom: 12,
      },
    ],
    subtotals: [],
    totals: {},
    discountPercent: null,
    receipts: [],
    unread: [],
    ...more,
  } as ReadPage;
  return {
    ...newPage(1, at, "pdf"),
    results: { P1: { ok: true, why: null } },
    pdf: { page: read, noMoney: false } as PageRecord["pdf"],
  } as PageRecord;
}

const bill = newBill("test");
const places = (pages: { at: number }[]) => pages.map(({ at }) => at);
/** The bill and its pages after an answer, as the app keeps them. */
function answer(
  records: PageRecord[],
  reply: Parameters<typeof replyTo>[4],
  before: BillRecord = bill,
) {
  const question = openQuestion(before, records, items)!;
  const { bill: changes, keep } = replyTo(
    before,
    records,
    items,
    question,
    reply,
  );
  const next = { ...before, ...changes };
  const pages = inBill(records, next).map((one) =>
    keep?.at === one.at ? { ...one, keptAnyway: true } : one,
  );
  return { bill: next, pages, open: openQuestion(next, pages, items) };
}

describe("S55.3 and S55.10 an answer is kept, and its question does not come back", () => {
  test("S56.3 one bill of two is chosen, and the others leave", () => {
    const records = [
      page(1, { billNumber: "IP100" }),
      page(2),
      page(3, { billNumber: "OP999", printedPage: 1 }),
    ];
    const after = answer(records, { ask: "two_bills", choose: 1 });
    expect(places(after.pages)).toEqual([3]);
    expect(after.bill.removed).toEqual([
      { file: 1, at: 1, why: "other_bill", printedPage: null },
      { file: 1, at: 2, why: "other_bill", printedPage: null },
    ]);
    expect(after.open).toBeNull();
    const one = answer(records, { ask: "two_bills", choose: "one" });
    expect(places(one.pages)).toEqual([1, 2, 3]);
    expect(one.open).toBeNull();
  });

  const twice = [page(1), page(2), page(3, { rows: page(2).pdf!.page!.rows })];

  test("S57.2 one copy is kept, or both", () => {
    expect(places(answer(twice, { ask: "same_page", keep: 0 }).pages)).toEqual([
      1, 2,
    ]);
    expect(places(answer(twice, { ask: "same_page", keep: 1 }).pages)).toEqual([
      1, 3,
    ]);
    const both = answer(twice, { ask: "same_page", keep: "both" });
    expect(places(both.pages)).toEqual([1, 2, 3]);
    expect(both.open).toBeNull();
  });

  test("S58.4 'I do not have it' answers every number of the gap", () => {
    const records = [
      page(1, { printedPage: 1, printedPages: 4 }),
      page(2, { printedPage: 4, printedPages: 4 }),
    ];
    const after = answer(records, { ask: "missing" });
    expect(after.bill.answers).toHaveLength(2);
    expect(after.open).toBeNull();
  });

  test("S59.3 the chosen page moves to the front, and stays there", () => {
    const records = [
      page(1, { totals: { gross: "900.00" } }),
      page(2, {
        header: { ...page(2).pdf!.page!.header!, admitted: "2026-01-02" },
      }),
    ];
    const after = answer(records, { ask: "order", first: 1 });
    expect(places(after.pages)).toEqual([2, 1]);
    expect(after.open).toBeNull();
    expect(orderFound(after.bill, after.pages, items)).toBeNull();
  });

  test("S59.1 printed numbers give the order without a question", () => {
    const records = [page(1, { printedPage: 2 }), page(2, { printedPage: 1 })];
    const order = orderFound(bill, records, items)!;
    expect(places(order)).toEqual([2, 1]);
    expect(places(inBill(records, { order }))).toEqual([2, 1]);
    expect(orderFound(bill, inBill(records, { order }), items)).toBeNull();
  });

  const letter: PageRecord = {
    ...page(2, { rows: [] }),
    pdf: {
      page: { ...page(2).pdf!.page!, rows: [], printedPage: 2 },
      noMoney: true,
    } as unknown as PageRecord["pdf"],
  };

  test("S61.2 a page is removed, or kept, and its number counts as present (F4 Q16)", () => {
    const records = [
      page(1, { printedPage: 1, printedPages: 3 }),
      letter,
      page(3, { printedPage: 3, printedPages: 3 }),
    ];
    const removed = answer(records, { ask: "not_bill", remove: true });
    expect(places(removed.pages)).toEqual([1, 3]);
    expect(removed.open).toBeNull();
    const kept = answer(records, { ask: "not_bill", remove: false });
    expect(places(kept.pages)).toEqual([1, 2, 3]);
    expect(kept.open).toBeNull();
  });

  test("S60.2 a summary bill that is continued is not asked again", () => {
    const summary = [
      page(1, {
        rows: [],
        subtotals: [
          { section: "Room charges", amount: "500.00" },
          { section: "Pharmacy", amount: "700.00" },
        ],
      }),
    ];
    expect(answer(summary, { ask: "summary_bill" }).open).toBeNull();
  });
});

test("S64.6 marks follow their page, and go with a page that is gone", () => {
  const before = [1, 2, 3].map((at) => ({ file: 1, at }));
  const after = [before[2]!, before[0]!];
  expect(
    marksFor(
      {
        "CAL-03 Gross total": "ask",
        "CAL-01 x@1.2,3.1": "ask",
        "CAL-01 y@2.1": "not_pursuing",
      },
      before,
      after,
    ),
  ).toEqual({ "CAL-03 Gross total": "ask", "CAL-01 x@2.2,1.1": "ask" });
});

test("S57.2 one of two copies with a printed number is kept: no page is missing", () => {
  const of = (at: number, printedPage: number) =>
    page(at, { printedPage, printedPages: 3 }, `Item ${printedPage}`);
  const records = [of(1, 1), of(2, 2), { ...of(2, 2), at: 3 }, of(4, 3)];
  const next = answer(records, { ask: "same_page", keep: 0 });
  expect(toCheckBill(next.bill, next.pages, items)!.pageNumbersSkip).toBe(
    false,
  );
});
