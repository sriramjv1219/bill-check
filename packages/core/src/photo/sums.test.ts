import { describe, expect, test } from "vitest";
import {
  readOf,
  settled,
  short,
  type MadeUpPage,
  type MadeUpRow,
} from "./made-up-photo";
import type { AiReading } from "./types";

const row = (name: string, qty: number, rate: number): MadeUpRow => ({
  name,
  section: "Pharmacy",
  qty,
  rate,
  amount: (qty * rate * 100) / 100,
});
/** No rate column, so only two readings or the total can prove an amount. */
const priced = (
  name: string,
  amount: number,
  more: MadeUpRow = {},
): MadeUpRow => ({ name, section: "Pharmacy", amount, ...more });
const subtotal = (value: number, more = {}) => ({
  name: "subtotal" as const,
  of: "Pharmacy",
  value,
  ...more,
});
const amounts = (pages: MadeUpPage[], ai: AiReading[] = []) =>
  settled(pages, ai).flatMap(({ rows }) =>
    rows.map(({ figures }) => short(figures.amount)),
  );
const figures = (one: MadeUpRow, ai: AiReading[] = []) => {
  const { qty, rate, amount } = settled([{ rows: [one] }], ai)[0]!.rows[0]!
    .figures;
  return [short(qty, 1000), short(rate), short(amount)];
};

describe("S47.1 one reading's quantity x rate", () => {
  test("proves its three figures if the other reader says nothing else", () => {
    expect(
      figures({
        paddle: { qty: 5, rate: 11.7, amount: 58.5 },
        tesseract: { qty: 5, rate: null, amount: null },
      }),
    ).toEqual([
      "5 read_twice",
      "11.7 adds_up by product",
      "58.5 adds_up by product",
    ]);
  });

  test("one paisa off proves nothing", () => {
    expect(
      figures({
        paddle: { qty: 5, rate: 11.7, amount: 58.51 },
        tesseract: { qty: 5, rate: null, amount: null },
      }),
    ).toEqual(["5 read_twice", "11.7 read_once", "58.51 read_once"]);
  });

  test("the other reader has a different number: nothing", () => {
    expect(
      figures({
        paddle: { qty: 5, rate: 11.7, amount: 58.5 },
        tesseract: { qty: 5, rate: null, amount: 53.5 },
      }),
    ).toEqual(["5 read_twice", "11.7 read_once", "58.5 disputed"]);
  });

  test("the other reader did not see the row: nothing", () => {
    expect(
      figures({
        paddle: { qty: 5, rate: 11.7, amount: 58.5 },
        tesseract: null,
      }),
    ).toEqual(["5 read_once", "11.7 read_once", "58.5 read_once"]);
  });
});

describe("S47.2 a quantity of 1, 10, 100 or 1,000", () => {
  test.each([1, 10, 100, 1000])(
    "%i: 1,170 read as 170 in rate and amount is not proven by its own sum",
    (qty) => {
      const one = {
        paddle: { qty, rate: 170, amount: 170 * qty },
        tesseract: { qty, rate: null, amount: null },
      };
      expect(figures(one)[2]).toBe(`${170 * qty} read_once`);
    },
  );

  test("the same rate in the other reader is enough", () => {
    expect(
      figures({
        paddle: { qty: 1, rate: 170, amount: 170 },
        tesseract: { qty: null, rate: 170, amount: null },
      }),
    ).toEqual([
      "1 adds_up by product",
      "170 read_twice",
      "170 adds_up by product",
    ]);
  });

  test("on the route of AI too", () => {
    const look = (
      reader: AiReading["reader"],
      rate: string | null,
      amount: string | null,
    ): AiReading => ({
      reader,
      page: readOf([{ name: "Stent", qty: "1", rate, amount }]),
      only: null,
    });
    const one = settled(
      [{ rows: [] }],
      [look("ai_1", "170.00", "170.00"), look("ai_2", null, null)],
    )[0]!.rows[0]!;
    expect(short(one.figures.amount)).toBe("170 read_once");
  });
});

describe("S47.3 all readings differ, and AI has looked", () => {
  const ai = (amount: string): AiReading[] => [
    {
      reader: "ai_2",
      page: readOf([
        { name: "Gauze", qty: "5", rate: "11.70", amount },
        { name: "Syringe", qty: "2", rate: "10.00", amount: "20.00" },
      ]),
      only: { want: "rows", ids: ["1.p0", "1.p1"] },
    },
  ];
  const gauze: MadeUpRow = {
    ...row("Gauze", 5, 11.7),
    tesseract: { amount: 53.5 },
  };
  const bill = (total: number, more = {}): MadeUpPage[] => [
    { rows: [gauze, row("Syringe", 2, 10)], totals: [subtotal(total, more)] },
  ];

  test("the reading that multiplies is used if the printed total supports it", () => {
    expect(amounts(bill(78.5), ai("56.50"))[0]).toBe("58.5 adds_up by product");
  });

  test("one_reading_multiplies_and_the_total_does_not_fit", () => {
    expect(amounts(bill(80), ai("56.50"))[0]).toBe("56.5 disputed");
  });

  test("a total that only one reading has supports nothing", () => {
    // The money rule still says what it would be. Nobody can be sure of it.
    expect(amounts(bill(78.5, { second: null }), ai("56.50"))[0]).toBe(
      "58.5 disputed by money",
    );
  });

  test("a missing row, or another amount that is not trusted, and it supports nothing", () => {
    const [page] = bill(78.5);
    expect(amounts([{ ...page!, gaps: [1] }], ai("56.50"))[0]).toBe(
      "56.5 disputed",
    );
    const other = {
      ...page!,
      rows: [gauze, { ...row("Syringe", 2, 10), paddle: null }],
    };
    const only = [
      {
        reader: "ai_2" as const,
        page: ai("56.50")[0]!.page,
        only: { want: "rows" as const, ids: ["1.p0"] },
      },
    ];
    expect(amounts([other], only)[0]).not.toContain("adds_up");
  });

  test("without a look of AI it is not used", () => {
    // Then one reader has every amount, and the total proves them all.
    expect(amounts(bill(78.5))[0]).toBe("58.5 adds_up by total");
  });
});

describe("S47.4 S47.5 total proof", () => {
  const lost = { tesseract: { amount: null } };

  test("all amounts found, exact sum, total read the same by two: the amounts add up, and nothing else of the rows", () => {
    const [page] = settled([
      {
        rows: [
          priced("Gauze", 60, { ...lost, paddle: { rate: 13 } }),
          priced("Syringe", 20),
        ],
        totals: [subtotal(80)],
      },
    ]);
    const [gauze, syringe] = page!.rows;
    expect(short(gauze!.figures.amount)).toBe("60 adds_up by total");
    expect(short(gauze!.figures.rate)).toBe("13 read_once");
    expect(short(syringe!.figures.amount)).toBe("20 read_twice");
  });

  test("off by one rupee: no proof", () => {
    expect(
      amounts([
        {
          rows: [priced("Gauze", 60, lost), priced("Syringe", 20)],
          totals: [subtotal(81)],
        },
      ])[0],
    ).toBe("60 read_once");
  });

  test("the total read by one reader only: no proof", () => {
    expect(
      amounts([
        {
          rows: [priced("Gauze", 60, lost), priced("Syringe", 20)],
          totals: [subtotal(80, { second: null })],
        },
      ])[0],
    ).toBe("60 read_once");
  });

  test("one amount missing: no proof, also if the gap is small", () => {
    expect(
      amounts([
        {
          rows: [
            priced("Gauze", 60, lost),
            priced("Swab", 0.5, { paddle: { amount: null }, ...lost }),
            priced("Syringe", 20),
          ],
          totals: [subtotal(80)],
        },
      ])[0],
    ).toBe("60 read_once");
  });

  test("a row that is known to be missing: no proof", () => {
    expect(
      amounts([
        {
          rows: [priced("Gauze", 60, lost), priced("Syringe", 20)],
          totals: [subtotal(80)],
          gaps: [1],
        },
      ])[0],
    ).toBe("60 read_once");
  });

  test("a real printed error on a row, carried into the total: trusted as printed, and never repaired", () => {
    const [page] = settled([
      {
        rows: [
          { ...row("Gauze", 5, 11.7), amount: 91.5 },
          row("Syringe", 2, 10),
        ],
        totals: [subtotal(111.5)],
      },
    ]);
    expect(short(page!.rows[0]!.figures.amount)).toBe("91.5 read_twice");
    expect(page!.rows[0]!.figures.amount!.readAs).toBeUndefined();
  });

  test("a real printed error in the total itself: no proof, and nothing is changed", () => {
    const [page] = settled([
      {
        rows: [priced("Gauze", 60, lost), priced("Syringe", 20)],
        totals: [subtotal(120)],
      },
    ]);
    expect(short(page!.rows[0]!.figures.amount)).toBe("60 read_once");
    expect(short(page!.totals[0]!.figure)).toBe("120 read_twice");
  });

  test("two misreads by one reader that cancel out are accepted: the known risk that is counted", () => {
    expect(
      amounts([
        {
          rows: [
            priced("Gauze", 160, { tesseract: { amount: null } }),
            priced("Swab", 40, { tesseract: { amount: null } }),
          ],
          totals: [subtotal(200)],
        },
      ]),
    ).toEqual(["160 adds_up by total", "40 adds_up by total"]);
  });

  test("two printed errors that cancel out: both amounts are trusted as printed", () => {
    const rows = [
      { ...row("Gauze", 2, 30), amount: 70 },
      { ...row("Swab", 2, 30), amount: 50 },
    ];
    expect(amounts([{ rows, totals: [subtotal(120)] }])).toEqual([
      "70 read_twice",
      "50 read_twice",
    ]);
  });

  test("neither reader's own amounts add up, but a mix would: no proof", () => {
    expect(
      amounts([
        {
          rows: [
            priced("Gauze", 60, { tesseract: { amount: 66 } }),
            priced("Syringe", 20, { paddle: { amount: 26 } }),
          ],
          totals: [subtotal(80)],
        },
      ]),
    ).toEqual(["60 disputed", "26 disputed"]);
  });

  test("both add up, with different amounts: nothing is proven", () => {
    expect(
      amounts([
        {
          rows: [
            priced("Gauze", 60, { tesseract: { amount: 50 } }),
            priced("Syringe", 20, { tesseract: { amount: 30 } }),
          ],
          totals: [subtotal(80)],
        },
      ]),
    ).toEqual(["60 disputed", "20 disputed"]);
  });

  test("the reader may have a row that the other lacks, and not the other way round", () => {
    const rows = (lacks: "paddle" | "tesseract") => [
      priced("Gauze", 60, { [lacks]: null }),
      priced("Syringe", 20, { [lacks]: { amount: null } }),
    ];
    for (const lacks of ["paddle", "tesseract"] as const)
      expect(amounts([{ rows: rows(lacks), totals: [subtotal(80)] }])).toEqual([
        "60 adds_up by total",
        "20 adds_up by total",
      ]);
    expect(
      amounts([
        {
          rows: [
            priced("Gauze", 60, { tesseract: null }),
            priced("Syringe", 20, { paddle: null }),
          ],
          totals: [subtotal(60)],
        },
      ]),
    ).toEqual(["60 read_once", "20 read_once"]);
  });

  describe("a discount or tax line between the rows and the total", () => {
    const bill = (total: number, discount: object) => [
      {
        rows: [
          priced("Gauze", 60, { section: null, ...lost }),
          priced("Syringe", 20, { section: null }),
        ],
        totals: [
          { name: "discount" as const, value: 8, ...discount },
          { name: "gross" as const, value: total },
        ],
      },
    ];

    test("read twice and exact with it: proven", () => {
      expect(amounts(bill(72, {}))[0]).toBe("60 adds_up by total");
    });
    test("read once: no proof", () => {
      expect(amounts(bill(72, { second: null }))[0]).toBe("60 read_once");
    });
    test("exact only without it: no proof", () => {
      expect(amounts(bill(80, {}))[0]).toBe("60 read_once");
    });
  });

  test("a section that crosses two pages is proven by the rows of both", () => {
    expect(
      amounts([
        { rows: [priced("Gauze", 60, lost)] },
        { rows: [priced("Syringe", 20)], totals: [subtotal(80)] },
      ]),
    ).toEqual(["60 adds_up by total", "20 read_twice"]);
  });
});

test("S47.6 total proof names itself, so that CAL-01 can leave it out", () => {
  const [page] = settled([
    {
      rows: [
        priced("Gauze", 60, { tesseract: { amount: null } }),
        priced("Syringe", 20),
      ],
      totals: [subtotal(80)],
    },
  ]);
  expect(page!.rows[0]!.figures.amount!.proof).toBe("total");
});
