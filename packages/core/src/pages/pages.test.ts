import { describe, expect, test } from "vitest";
import type { Line } from "../bill";
import {
  pageQuestion,
  sortedPages,
  type PageAnswer,
  type PageView,
} from "./index";
import { areTwoNumbers } from "./two-bills";

const line = (
  text: string,
  amountPaise: number,
  serial: number | null = null,
): Line => ({
  page: 1,
  place: 1,
  serial,
  text,
  section: null,
  category: "admin_other",
  itemId: null,
  unit: null,
  qtyMilli: 1000,
  ratePaise: amountPaise,
  amountPaise,
  notClear: [],
});

/** A page of a bill with nothing special on it: two rows of its own. */
function page(number: number, more: Partial<PageView> = {}): PageView {
  return {
    file: 1,
    at: number,
    number,
    read: true,
    isPhoto: false,
    lines: [
      line(`Item ${number}A`, number * 100),
      line(`Item ${number}B`, number * 100 + 7),
    ],
    subtotals: [],
    printed: null,
    sawNumber: false,
    billNumber: null,
    totals: {},
    hasStayDates: false,
    header: { hospital: null, admitted: null, billDate: null },
    hasQtyOrRate: true,
    firstSerial: null,
    lastSerial: null,
    serialsGoUp: false,
    carriesOn: false,
    noMoney: false,
    kept: false,
    ...more,
  };
}

const numbered = (at: number, printed: number, of: number | null = null) =>
  page(at, { printed: { page: printed, of }, sawNumber: true });
const rows = (at: number, first: number, last: number) =>
  page(at, { firstSerial: first, lastSerial: last, serialsGoUp: true });
const place = (at: number) => ({ file: 1, at });
const ask = (pages: PageView[], answers?: PageAnswer[], aside?: number[]) =>
  pageQuestion(pages, answers, aside)?.ask ?? null;

describe("S55 questions about pages", () => {
  test("S55.1 pages with nothing wrong are asked nothing", () => {
    expect(ask([page(1), page(2), page(3)])).toBeNull();
    expect(ask([numbered(1, 1, 2), numbered(2, 2, 2)])).toBeNull();
    expect(ask([])).toBeNull();
  });

  test("S55.2 two bills are asked before the same page", () => {
    const pages = [
      page(1, { billNumber: "IP100" }),
      page(2, { billNumber: "OP999" }),
      page(3, { billNumber: "OP999", lines: page(2).lines }),
    ];
    expect(ask(pages)).toBe("two_bills");
  });
});

describe("S56 two bills", () => {
  test("S56.1 two sure bill numbers that differ by more than one character (F4 Q2)", () => {
    expect(areTwoNumbers("IP2024/118", "IP2024/118")).toBe(false);
    expect(areTwoNumbers("IP2024/118", "IP2024/113")).toBe(false);
    expect(areTwoNumbers("IP2024/118", "IP2024118")).toBe(false);
    expect(areTwoNumbers("IP2024118", "IP2024/118")).toBe(false);
    expect(areTwoNumbers("IP100", "IP210")).toBe(true);
    expect(areTwoNumbers("IP100", "IP10045")).toBe(true);
    const question = pageQuestion([
      page(1, { billNumber: "IP100", totals: { gross: 5000 } }),
      page(2),
      page(3, {
        billNumber: "OP999",
        header: { hospital: "Elm", admitted: null, billDate: "2026-02-01" },
        totals: { net: 700 },
      }),
    ]);
    expect(question).toMatchObject({
      ask: "two_bills",
      // F4 Q13: the page without a number goes with the one before it.
      bills: [
        { numbers: [1, 2], totalPaise: 5000 },
        { numbers: [3], hospital: "Elm", date: "2026-02-01", totalPaise: 700 },
      ],
    });
  });

  const restart = (second: Partial<PageView> = {}) => [
    numbered(1, 1),
    { ...numbered(2, 2), totals: { gross: 9000 } },
    { ...numbered(3, 1), totals: { gross: 4000 }, ...second },
  ];

  test("S56.1 page numbers that start again after a total, with another total (F4 Q3)", () => {
    expect(ask(restart())).toBe("two_bills");
  });

  test.each<[string, PageView[]]>([
    [
      "no total before",
      [
        numbered(1, 1),
        numbered(2, 2),
        { ...numbered(3, 1), totals: { gross: 1 } },
      ],
    ],
    ["no total of its own", restart({ totals: {} })],
    ["a total of another kind", restart({ totals: { net: 4000 } })],
    ["the same total again", restart({ totals: { gross: 9000 } })],
    ["a total that is a row before", restart({ totals: { gross: 100 } })],
  ])(
    "S56.4 page numbers that start again with %s are not asked",
    (_, pages) => {
      expect(ask(pages)).toBeNull();
    },
  );

  test("S56.4 a restart whose first page is a copy of an earlier one is not another bill", () => {
    const pages = restart({ lines: numbered(1, 1).lines });
    expect(ask(pages)).not.toBe("two_bills");
  });

  test("S56.4 one sure bill number on both parts is one bill", () => {
    const pages = restart().map((one) => ({ ...one, billNumber: "IP100" }));
    expect(ask(pages)).toBeNull();
  });

  test("S56.6 'These are one bill' is not asked again, until a page is added", () => {
    const pages = [
      page(1, { billNumber: "IP100" }),
      page(2, { billNumber: "OP999" }),
    ];
    const answers: PageAnswer[] = [
      { ask: "two_bills", answer: "one_bill", pages: [place(1), place(2)] },
    ];
    expect(ask(pages, answers)).toBeNull();
    expect(ask([...pages, page(3, { billNumber: "XY555" })], answers)).toBe(
      "two_bills",
    );
  });
});

describe("S57 the same page twice", () => {
  const twice = [page(1), page(2), page(3, { lines: page(2).lines })];

  test("S57.1 a page with the same rows as another", () => {
    expect(pageQuestion(twice)).toEqual({
      ask: "same_page",
      pages: [place(2), place(3)],
      numbers: [2, 3],
    });
  });

  test("S57.1 pages with other rows, or with none, are not the same (F4 Q15)", () => {
    expect(ask([page(1, { lines: [] }), page(2, { lines: [] })])).toBeNull();
    expect(
      ask([page(1), page(2, { lines: page(1).lines.slice(1) })]),
    ).toBeNull();
  });

  test("S57.3 two days with the same services, and two pages with one printed number, are not one page", () => {
    const day = (at: number, paise: number) =>
      page(at, {
        printed: { page: 1, of: null },
        lines: [line("Nursing Charge", 100), line(`Day ${at}`, paise)],
      });
    expect(ask([day(1, 100), day(2, 200)])).not.toBe("same_page");
  });

  test("S57.2 'These are different pages' is not asked again", () => {
    expect(
      ask(twice, [
        { ask: "same_page", answer: "different", pages: [place(2), place(3)] },
      ]),
    ).toBeNull();
  });
});

describe("S58 a missing page", () => {
  test("S58.1 a printed page number is absent", () => {
    expect(pageQuestion([numbered(1, 1, 3), numbered(2, 3, 3)])).toMatchObject({
      ask: "missing",
      printedPages: [2],
      of: 3,
      before: { number: 1, printed: 1 },
      after: { number: 2, printed: 3 },
    });
  });

  test("S58.1 the first pages and the last page can be the missing ones", () => {
    expect(pageQuestion([numbered(1, 3, 4)])).toMatchObject({
      printedPages: [1, 2],
      before: null,
      after: { printed: 3 },
    });
    expect(pageQuestion([numbered(1, 1, 3), numbered(2, 2, 3)])).toMatchObject({
      printedPages: [3],
      after: null,
    });
  });

  test.each<[string, PageView[], number[]?]>([
    [
      "no 'of' on the pages, and the last one",
      [numbered(1, 1), numbered(2, 2)],
    ],
    ["a page without a number", [numbered(1, 1, 3), page(2)]],
    ["two pages with one number", [numbered(1, 1, 3), numbered(2, 1, 3)]],
    ["totals of pages that disagree", [numbered(1, 1, 3), numbered(2, 3, 4)]],
    ["a number above the count", [numbered(1, 3, 2)]],
    [
      "the number on a page that is set aside",
      [numbered(1, 1, 3), numbered(2, 3, 3)],
      [2],
    ],
  ])("S58.3 no question with %s (F4 Q17)", (_, pages, aside) => {
    expect(ask(pages, [], aside)).toBeNull();
  });

  const unread = (at: number) => page(at, { read: false });

  test("S58.1 a page that is not read does not hide a missing number (F4 Q17)", () => {
    expect(
      pageQuestion([numbered(1, 1, 3), { ...numbered(2, 3, 3), read: false }]),
    ).toMatchObject({ printedPages: [2] });
    // Its own number could not be read either.
    expect(
      pageQuestion([numbered(1, 1, 3), unread(2), numbered(3, 3, 3)]),
    ).toMatchObject({ printedPages: [2], of: 3 });
    expect(ask([numbered(1, 1), numbered(2, 2), unread(3)])).toBeNull();
    expect(ask([unread(1), unread(2)])).toBeNull();
    // Row numbers say nothing then: the rows can be on that page.
    expect(ask([rows(1, 1, 20), rows(2, 26, 30), unread(3)])).toBeNull();
  });

  test("S58.2 five or more row numbers are absent between two pages (F4 Q6)", () => {
    expect(pageQuestion([rows(1, 1, 20), rows(2, 26, 30)])).toMatchObject({
      ask: "missing",
      printedPages: [],
      rows: { last: 20, next: 26 },
      before: { number: 1 },
    });
    expect(ask([rows(1, 1, 20), rows(2, 25, 30)])).toBeNull();
    // Numbers that start again in a section say nothing.
    expect(ask([rows(1, 1, 20), rows(2, 1, 5)])).toBeNull();
    // A page number on any page is what counts then.
    expect(
      ask([rows(1, 1, 20), { ...rows(2, 26, 30), sawNumber: true }]),
    ).toBeNull();
    expect(ask([rows(1, 1, 20), page(2), rows(3, 40, 45)])).toBeNull();
  });

  test("S58.4 'I do not have it' is not asked again", () => {
    expect(
      ask(
        [numbered(1, 1, 3), numbered(2, 3, 3)],
        [
          {
            ask: "missing",
            printedPage: 2,
            afterPage: place(1),
            answer: "do_not_have",
          },
        ],
      ),
    ).toBeNull();
    expect(
      ask(
        [rows(1, 1, 20), rows(2, 26, 30)],
        [
          {
            ask: "missing",
            printedPage: null,
            afterPage: place(1),
            answer: "do_not_have",
          },
        ],
      ),
    ).toBeNull();
  });
});

describe("S59 the order of the pages", () => {
  const order = (pages: PageView[]) =>
    sortedPages(pages)?.map(({ at }) => at) ?? null;

  test("S59.1 sure printed numbers sort the pages without a question", () => {
    expect(order([numbered(1, 3), numbered(2, 1), numbered(3, 2)])).toEqual([
      2, 3, 1,
    ]);
    expect(order([numbered(1, 1), numbered(2, 1)])).toBeNull();
    expect(order([numbered(1, 2), page(2)])).toBeNull();
    expect(order([{ ...numbered(1, 2), read: false }, numbered(2, 1)])).toBe(
      null,
    );
  });

  test("S59.2 row numbers that do not overlap sort them too", () => {
    expect(order([rows(1, 21, 30), rows(2, 1, 20)])).toEqual([2, 1]);
    expect(order([rows(1, 1, 20), rows(2, 15, 30)])).toBeNull();
    expect(order([rows(1, 1, 20), rows(2, 1, 5)])).toBeNull();
    expect(order([rows(1, 21, 30), page(2)])).toBeNull();
    expect(
      order([rows(1, 21, 30), { ...rows(2, 1, 20), sawNumber: true }]),
    ).toBeNull();
  });

  test("S59.2 a page that was kept stays at the end", () => {
    const kept = page(1, { noMoney: true, kept: true, lines: [] });
    expect(order([kept, numbered(2, 2), numbered(3, 1)])).toEqual([3, 2, 1]);
  });

  const wrong = [
    page(1, { totals: { gross: 900 } }),
    page(2, { hasStayDates: true }),
  ];

  test("S59.3 asks if the page with the total stands before the one with the stay dates (F4 Q7)", () => {
    expect(pageQuestion(wrong)).toEqual({
      ask: "order",
      pages: [place(1), place(2)],
      numbers: [1, 2],
    });
    expect(ask(wrong, [{ ask: "order", pages: [place(2), place(1)] }])).toBe(
      null,
    );
  });

  test.each<[string, PageView[]]>([
    ["they stand right", [wrong[1]!, wrong[0]!]],
    [
      "a section goes on",
      [
        wrong[0]!,
        {
          ...wrong[1]!,
          carriesOn: true,
          lines: [{ ...line("a", 1), section: "Pharmacy" }],
        },
      ],
    ],
    [
      "the total page has the dates too",
      [{ ...wrong[0]!, hasStayDates: true }, wrong[1]!],
    ],
    ["the total page has no rows", [{ ...wrong[0]!, lines: [] }, wrong[1]!]],
    ["no page has stay dates", [wrong[0]!, page(2)]],
    ["no page has the total", [page(1), wrong[1]!]],
    ["a page is not read", [wrong[0]!, { ...wrong[1]!, read: false }]],
    [
      "rows have numbers",
      [{ ...wrong[0]!, lines: [line("a", 1, 1)] }, wrong[1]!],
    ],
    ["a page has a number", [{ ...wrong[0]!, sawNumber: true }, wrong[1]!]],
  ])("S59.3 no question when %s", (_, pages) => {
    expect(ask(pages)).toBeNull();
  });
});

describe("S60 a summary bill", () => {
  const summary = (more: Partial<PageView> = {}) =>
    page(1, {
      lines: [line("Room charges", 500), line("Pharmacy", 700)],
      hasQtyOrRate: false,
      ...more,
    });

  test("S60.1 totals for each section and no items (F4 Q9)", () => {
    expect(ask([summary()])).toBe("summary_bill");
    expect(
      ask([
        summary({
          lines: [],
          subtotals: [
            { section: "Room charges", paise: 500 },
            { section: "Pharmacy", paise: 700 },
          ],
        }),
      ]),
    ).toBe("summary_bill");
  });

  test.each<[string, PageView[]]>([
    ["a quantity or rate column", [summary({ hasQtyOrRate: true })]],
    [
      "a row that is an item",
      [
        summary({
          lines: [line("Room charges", 1), line("Paracetamol 650", 2)],
        }),
      ],
    ],
    ["only one section", [summary({ lines: [line("Pharmacy", 700)] })]],
    ["a page not read", [summary({ read: false })]],
    ["no page", []],
  ])("S60.3 no question with %s", (_, pages) => {
    expect(ask(pages)).toBeNull();
  });

  test("S60.2 it is asked once", () => {
    expect(
      ask([summary()], [{ ask: "summary_bill", answer: "seen" }]),
    ).toBeNull();
  });
});

describe("S61 a page that is not a bill", () => {
  const letter = (more: Partial<PageView> = {}) =>
    page(2, { lines: [], noMoney: true, ...more });

  test("S61.1 a page with text and no money is asked about", () => {
    expect(pageQuestion([page(1), letter()])).toEqual({
      ask: "not_bill",
      page: place(2),
      number: 2,
    });
  });

  test("S61.2 a kept page is not asked again, and counts for no page number (F4 Q16)", () => {
    expect(ask([page(1), letter({ kept: true })])).toBeNull();
    expect(
      ask([numbered(1, 1, 2), numbered(2, 2, 2), letter({ kept: true })]),
    ).toBeNull();
  });
});
