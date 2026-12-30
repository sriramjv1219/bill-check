import { describe, expect, test } from "vitest";
import {
  readOf,
  seenOf,
  settled,
  short,
  type MadeUpPage,
  type MadeUpRow,
  type MadeUpTotal,
} from "./made-up-photo";
import { isSameHeading } from "./drafts";
import { settleBill } from "./settle-bill";
import type { AiReading } from "./types";

// What the reviews of Stage 3 of F5 found. Each of these gave another answer before.

const row = (
  name: string,
  amount: number,
  more: MadeUpRow = {},
): MadeUpRow => ({ name, section: "Pharmacy", amount, ...more });
const times = (name: string, qty: number, rate: number, more = {}) =>
  row(name, Math.round(qty * rate * 100) / 100, { qty, rate, ...more });
const subtotal = (value: number, of = "Pharmacy", more = {}): MadeUpTotal => ({
  name: "subtotal",
  of,
  value,
  ...more,
});
const list = (pages: MadeUpPage[], ai: AiReading[] = []) =>
  settled(pages, ai).flatMap(({ rows }) =>
    rows.map(({ text, figures }) => `${text.value} ${short(figures.amount)}`),
  );
const totals = (...pages: MadeUpPage[]) =>
  settled(pages).flatMap(({ totals }) =>
    totals.map(({ name, of, figure }) => `${of ?? name} ${short(figure)}`),
  );
const whole = (
  rows: Parameters<typeof readOf>[0],
  more: Parameters<typeof readOf>[1] = {},
): AiReading => ({ reader: "ai_1", page: readOf(rows, more), only: null });
const cutOut = (
  ids: string[],
  rows: Parameters<typeof readOf>[0],
  more: Parameters<typeof readOf>[1] = {},
): AiReading => ({
  reader: "ai_2",
  page: readOf(rows, more),
  only: { want: "rows", ids },
});

describe("S48.2 M2 takes out a row only if all else is sure", () => {
  const twice = [row("Syringe", 20), row("Syringe", 20)];

  test("one reader is right about every amount: nothing is taken out", () => {
    const bandage = row("Bandage", 0, {
      paddle: { amount: 60 },
      tesseract: { amount: 40 },
    });
    expect(
      list([{ rows: [bandage, ...twice], totals: [subtotal(80)] }]),
    ).toEqual([
      "Bandage 40 adds_up by total",
      "Syringe 20 read_twice",
      "Syringe 20 read_twice",
    ]);
  });

  test("another amount or the total is not sure: nothing is taken out", () => {
    const cotton = row("Cotton", 97);
    const doubtful = subtotal(117, "Pharmacy", { second: 136 });
    expect(
      list([{ rows: [cotton, ...twice], totals: [doubtful] }]),
    ).toHaveLength(3);
    const one = row("Cotton", 97, { tesseract: { amount: null } });
    expect(
      list([{ rows: [one, ...twice], totals: [subtotal(117)] }]),
    ).toHaveLength(3);
    expect(
      list([{ rows: [cotton, ...twice], totals: [subtotal(117)] }]),
    ).toHaveLength(2);
  });
});

describe("S48.2 a rupee can hide a real difference", () => {
  test("an amount that is printed rounded stays", () => {
    expect(
      list([
        {
          rows: [
            row("Gauze", 50, { qty: 1.5, rate: 33 }),
            times("Cotton", 5, 10),
          ],
          totals: [subtotal(98.8)],
        },
      ]),
    ).toEqual(["Gauze 50 read_twice", "Cotton 50 read_twice"]);
  });

  test("a figure that fits only almost is worked out, and is not sure", () => {
    expect(
      list(
        [
          {
            rows: [
              row("Gauze", 53, { qty: 5, rate: 11.7 }),
              times("Cotton", 2, 10),
            ],
            totals: [subtotal(78)],
          },
        ],
        [
          cutOut(
            ["1.p0"],
            [
              {
                name: "Gauze",
                section: "Pharmacy",
                qty: "5",
                rate: "11.70",
                amount: "53.00",
              },
            ],
          ),
        ],
      ),
    ).toEqual(["Gauze 58.5 read_once by money", "Cotton 20 read_twice"]);
  });
});

test("S48.2 M4a leaves a total that is right before the discount", () => {
  expect(
    totals({
      rows: [row("Gauze", 500), row("X-ray", 500, { section: "Imaging" })],
      totals: [
        subtotal(500),
        subtotal(500, "Imaging"),
        { name: "discount", value: 100 },
        { name: "gross", value: 900 },
        { name: "net", value: 900 },
      ],
    }),
  ).toContain("gross 900 read_twice");
});

describe("S46.5 S46.7 two rows are never made one because they stand in the same place", () => {
  const syringe = times("Syringe", 2, 10);
  const bandage = times("Bandage", 3, 10);
  const ai = (name: string, amount: string) => ({
    name,
    qty: "1",
    rate: amount,
    amount,
  });
  const around = (one: ReturnType<typeof ai>) =>
    whole([
      { name: "Syringe", qty: "2", rate: "10.00", amount: "20.00" },
      one,
      { name: "Bandage", qty: "3", rate: "10.00", amount: "30.00" },
    ]);

  test("the same figures under another name", () => {
    const names = list(
      [{ rows: [syringe, times("Cotton roll", 1, 50), bandage] }],
      [around(ai("Nebuliser mask", "50.00"))],
    );
    expect(names).toHaveLength(4);
    expect(names).toContain("Nebuliser mask 50 read_once");
    expect(names.join()).toContain("Cotton roll");
  });

  test("a name that the phone has badly wrong is still the same row", () => {
    expect(
      list(
        [{ rows: [syringe, times("Nebxxxser mxsk", 1, 50), bandage] }],
        [around(ai("Nebuliser mask", "50.00"))],
      ),
    ).toHaveLength(3);
  });
});

test("S47.1 another look of the same AI that says something else proves nothing", () => {
  const read = (rate: string, amount: string) =>
    readOf([{ name: "Gauze swab", qty: "5", rate, amount }]);
  const [page] = settled(
    [{ rows: [] }],
    [
      { reader: "ai_1", page: read("11.70", "58.50"), only: null },
      {
        reader: "ai_2",
        page: readOf([{ name: "Gauze swab", qty: "5" }]),
        only: { want: "rows", ids: ["1.a0.0"] },
      },
      {
        reader: "ai_3",
        page: read("11.20", "56.00"),
        only: { want: "rows", ids: ["1.a0.0"] },
      },
    ],
  );
  const { rate, amount } = page!.rows[0]!.figures;
  expect([rate!.trust, amount!.trust]).toEqual(["disputed", "disputed"]);
});

describe("S46.7 two headings that are much alike are two", () => {
  test.each([
    ["Ward A", "Ward B"],
    ["OT Charges", "CT Charges"],
    ["Radiology", "Cardiology"],
    ["Ward 1", "Ward 2"],
  ])("%s and %s", (a, b) => expect(isSameHeading(a, b)).toBe(false));
  test.each([
    ["Pharmacy", "PHARMACY"],
    ["Pharmacy", "Pharmecy"],
    ["Room charges", "Roorn charges"],
  ])("%s and %s are one", (a, b) => expect(isSameHeading(a, b)).toBe(true));

  test("a missed heading is still found by M0", () => {
    const at = (name: string, amount: number) =>
      row(name, amount, { section: "Ward A" });
    const [page] = settled([
      {
        rows: [at("Bed", 60), at("Food", 40), at("Bath", 90), at("Linen", 60)],
        totals: [subtotal(100, "Ward A"), subtotal(150, "Ward B")],
      },
    ]);
    expect(page!.rows.map(({ section }) => section.value)).toEqual([
      "Ward A",
      "Ward A",
      "Ward B",
      "Ward B",
    ]);
  });
});

test("S47.3 a row that only AI saw gets no proven quantity and rate", () => {
  const [page] = settled(
    [{ rows: [times("Syringe", 2, 10)], totals: [subtotal(78.5)] }],
    [
      whole(
        [
          { name: "Syringe", qty: "2", rate: "10.00", amount: "20.00" },
          { name: "Gauze swab", qty: "5", rate: "11.70", amount: "58.50" },
        ],
        { subtotals: [{ section: "Pharmacy", amount: "78.50" }] },
      ),
    ],
  );
  const { qty, rate } = page!.rows[1]!.figures;
  expect([short(qty, 1000), short(rate)]).toEqual([
    "5 read_once",
    "11.7 read_once",
  ]);
});

test("S48.5 a figure that the family did not change is as doubtful as it was", () => {
  const seen = seenOf([
    {
      rows: [
        times("Gauze", 5, 11.7, {
          paddle: { qty: 6 },
          tesseract: { qty: 6, rate: 11.2 },
        }),
      ],
    },
  ]);
  const was = {
    text: "Gauze",
    qtyMilli: 6000,
    ratePaise: 1170,
    amountPaise: 5850,
  };
  const [page] = settleBill(
    seen,
    new Map([["1.p0", { ...was, qtyMilli: 5000, was }]]),
  );
  const { qty, rate, amount } = page!.rows[0]!.figures;
  expect([qty!.trust, rate!.trust, amount!.trust]).toEqual([
    "corrected",
    "disputed",
    "read_twice",
  ]);
});

describe("S46.5 S50.6 a row that is known to be missing is not forgotten", () => {
  const numbered = (serial: number, name: string) =>
    times(name, 2, 10, { serial });
  const ai = (name: string) => ({
    name,
    qty: "2",
    rate: "10.00",
    amount: "20.00",
  });
  const rows = [numbered(1, "Syringe"), numbered(4, "Bandage")];

  test("two are missing, and AI found one of them", () => {
    const gapsOf = (...found: string[]) =>
      seenOf(
        [{ rows, gaps: [1] }],
        [whole([ai("Syringe"), ...found.map(ai), ai("Bandage")])],
      )[0]!.gaps;
    expect(gapsOf("Gauze swab")).toHaveLength(1);
    expect(gapsOf("Gauze swab", "Cotton roll")).toEqual([]);
  });

  test("a row below the last one of the page is kept", () => {
    const [page] = seenOf(
      [{ rows }],
      [cutOut(["1.p0", "1.p1"], [ai("Syringe"), ai("Bandage"), ai("Mask")])],
    );
    expect(page!.rows.map(({ text }) => text.value)).toEqual([
      "Syringe",
      "Bandage",
      "Mask",
    ]);
    expect(page!.rows[2]!.readers).toEqual(["ai_2"]);
  });

  test("at the edge of a cut-out, the next row of the page is no new one, and any other leaves a gap", () => {
    const three = [...rows, times("Gown", 1, 90)];
    const seen = (last: string) =>
      seenOf(
        [{ rows: three }],
        [cutOut(["1.p0", "1.p1"], [ai("Syringe"), ai("Bandage"), ai(last)])],
      )[0]!;
    expect(seen("Gown")).toMatchObject({ gaps: [], rows: { length: 3 } });
    expect(seen("Mask")).toMatchObject({
      gaps: [{ after: "1.p1", reason: "other" }],
      rows: { length: 3 },
    });
  });

  test("an unread row at the top of a cut-out is where the cut-out is", () => {
    const [page] = seenOf(
      [{ rows: [...rows, times("Gown", 1, 90)] }],
      [
        cutOut(["1.p1", "1.p2"], [ai("Bandage"), ai("Gown")], {
          unread: [{ afterRow: 0, reason: "blurred" }],
        }),
      ],
    );
    expect(page!.gaps).toEqual([{ after: "1.p0", reason: "other" }]);
  });

  test("a row between two of one section is of that section", () => {
    const [page] = seenOf(
      [{ rows, gaps: [1] }],
      [cutOut(["1.p0", "1.p1"], [ai("Syringe"), ai("Mask"), ai("Bandage")])],
    );
    expect(page!.rows[1]!.section).toMatchObject({
      value: "Pharmacy",
      trust: "read_once",
    });
  });
});

test("S46.7 what two readings of AI add has two names", () => {
  const receipts = (ref: string, amount: string): AiReading => ({
    reader: "ai_2",
    page: readOf([], { receipts: [{ ref, date: null, amount }] }),
    only: { want: "totals", ids: [] },
  });
  const [page] = seenOf(
    [{ rows: [] }],
    [receipts("R1", "500.00"), receipts("R9", "700.00")],
  );
  expect(new Set(page!.totals.map(({ id }) => id)).size).toBe(2);
});

describe("S48.2 what the rows of a group have to come to", () => {
  const twice = [row("Syringe", 20), row("Syringe", 20)];
  const bare = (rows: MadeUpRow[]) =>
    rows.map((one) => ({ ...one, section: null }));

  test("the full amount, also if the totals stand on a page before the last rows", () => {
    const bill = [
      {
        rows: bare([row("Gauze", 50)]),
        totals: [
          { name: "gross" as const, value: 100 },
          { name: "discount" as const, value: 20 },
          { name: "gross" as const, value: 80 },
        ],
      },
      { rows: bare([row("Drip", 10), ...twice]) },
    ];
    expect(list(bill)).toHaveLength(4);
  });

  test("a discount that has no place on the page: nothing is added up", () => {
    const ai = [
      { name: "Bandage", amount: "40.00" },
      { name: "Syringe", amount: "20.00" },
      { name: "Syringe", amount: "20.00" },
    ];
    const totals = { discount: "20.00", gross: "60.00" };
    expect(
      list(
        [{ rows: bare([row("Bandage", 40), ...twice]) }],
        [whole(ai, { totals })],
      ),
    ).toHaveLength(3);
  });

  test("each discount, and then what they come to", () => {
    const off = (value: number, part?: string): MadeUpTotal => ({
      name: "discount",
      value,
      ...(part && { part }),
    });
    const one = row("Gauze", 60, { tesseract: { amount: null } });
    expect(
      list([
        {
          rows: [one, row("Syringe", 20)],
          totals: [off(5, "a"), off(3, "b"), off(8), subtotal(72)],
        },
      ])[0],
    ).toBe("Gauze 60 adds_up by total");
  });

  test("a plain subtotal on a bill without headings is of the whole bill", () => {
    const one = row("Gauze", 50, { tesseract: { amount: null } });
    expect(
      list([
        {
          rows: bare([one, row("Syringe", 20)]),
          totals: [
            { name: "subtotal", value: 70 },
            { name: "discount", value: 7 },
            { name: "gross", value: 63 },
          ],
        },
      ])[0],
    ).toBe("Gauze 50 adds_up by total");
  });
});

test("S48.2 a receipt over nothing is not made the total of the bill", () => {
  const rows = [row("Gauze", 1000), row("X-ray", 1000, { section: "Imaging" })];
  const found = totals(
    { rows, totals: [subtotal(1000), subtotal(1000, "Imaging")] },
    { rows: [], totals: [{ name: "gross", value: 0 }] },
    {
      rows: [],
      totals: [
        { name: "gross", value: 2000 },
        { name: "net", value: 2000 },
      ],
    },
  );
  expect(found).toContain("gross 0 read_twice");
});

describe("S48.2 Q3 M0", () => {
  const at = (name: string, amount: number) => row(name, amount);
  const rows = [at("Gauze", 50), at("Syringe", 20), at("X-ray", 30)];
  const sectionsOf = (list: MadeUpTotal[]) =>
    settled([{ rows, totals: list }])[0]!.rows.map(
      ({ section }) => `${section.value} ${section.trust}`,
    );

  test("a line between that is not sure makes the move not sure", () => {
    const off: MadeUpTotal = { name: "discount", value: 8, second: null };
    expect(
      sectionsOf([off, subtotal(62), subtotal(30, "Imaging")]).at(-1),
    ).toBe("Imaging read_once");
  });

  test("the summary has the subtotal once more, and one reader missed it there", () => {
    expect(
      sectionsOf([
        subtotal(70),
        subtotal(30, "Imaging"),
        subtotal(30, "Imaging", { second: null }),
      ]).at(-1),
    ).toBe("Imaging adds_up");
  });
});

describe("S46.7 receipts", () => {
  const receiptsOf = (page: MadeUpPage, ai: AiReading[] = []) =>
    seenOf([page], ai)[0]!.totals.map(
      ({ of, figure }) => `${of} ${short(figure)}`,
    );
  const given = (ref: string): AiReading => ({
    reader: "ai_2",
    page: readOf([], { receipts: [{ ref, date: null, amount: "500.00" }] }),
    only: { want: "totals", ids: [] },
  });
  const one: MadeUpTotal = {
    name: "receipt",
    of: "R101",
    value: 500,
    second: null,
  };

  test("a receipt with another number is another one, also with the same amount", () => {
    expect(receiptsOf({ rows: [], totals: [one] }, [given("R102")])).toEqual([
      "R101 500 read_once",
      "R102 500 read_once",
    ]);
  });

  test("a letter for a digit is the same number", () => {
    expect(receiptsOf({ rows: [], totals: [one] }, [given("R1O1")])).toEqual([
      "R101 500 read_twice",
    ]);
  });

  test("two numbers on one printed line are one receipt", () => {
    const totals = [{ ...one, second: 500, otherOf: "R1O1" }];
    expect(receiptsOf({ rows: [], totals })).toEqual(["R101 500 read_twice"]);
  });
});
