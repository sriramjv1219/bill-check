import { describe, expect, test } from "vitest";
import type { Reader, Vote } from "../schema";
import { readOf, settled, short, type MadeUpRow } from "./made-up-photo";
import { matchRows } from "./match-ai";
import type { AiReading } from "./types";
import { isTrusted, resolve } from "./votes";

const votes = (all: Partial<Record<Reader, number | null>>): Vote<number>[] =>
  Object.entries(all).map(([reader, value]) => ({
    reader: reader as Reader,
    value,
  }));
const said = (all: Partial<Record<Reader, number | null>>) => {
  const { value, trust } = resolve(votes(all));
  return `${value} ${trust}`;
};

/** What the first row of a page is, after AI has looked at it. */
const first = (row: MadeUpRow, ai: AiReading[] = []) =>
  settled([{ rows: [{ name: "Gauze swab", ...row }, plain] }], ai)[0]!.rows[0]!;
const plain: MadeUpRow = { name: "Syringe", qty: 2, rate: 10, amount: 20 };
const whole = (
  rows: Parameters<typeof readOf>[0],
  reader: AiReading["reader"] = "ai_1",
  more: Parameters<typeof readOf>[1] = {},
): AiReading => ({ reader, page: readOf(rows, more), only: null });
const cutOut = (
  rows: Parameters<typeof readOf>[0],
  ids = ["1.p0", "1.p1"],
  reader: "ai_2" | "ai_3" = "ai_2",
): AiReading => ({ reader, page: readOf(rows), only: { want: "rows", ids } });
const syringe = { name: "Syringe", qty: "2", rate: "10.00", amount: "20.00" };

describe("S46.1 two different readings make a figure trusted", () => {
  test("the two readers of the phone", () => {
    expect(said({ paddle: 5, tesseract: 5 })).toBe("5 read_twice");
    expect(said({ paddle: 5, tesseract: 6 })).toBe("5 disputed");
  });

  test("one reader alone never does", () => {
    expect(said({ paddle: 5 })).toBe("5 read_once");
    expect(said({ paddle: 5, tesseract: null })).toBe("5 read_once");
    expect(isTrusted(resolve(votes({ paddle: null })))).toBe(false);
  });

  test("a reader of the phone and AI, and two looks of AI", () => {
    expect(said({ paddle: 5, tesseract: 6, ai_2: 6 })).toBe("6 read_twice");
    expect(said({ ai_1: 5, ai_2: 5 })).toBe("5 read_twice");
  });

  test("a quantity that one reader missed counts if rate and amount agree and the sum fits exactly", () => {
    const row = first({
      rate: 11.7,
      amount: 58.5,
      paddle: { qty: 5 },
      tesseract: { qty: null },
    });
    expect(short(row.figures.qty, 1000)).toBe("5 read_twice");
    const off = first({
      rate: 11.7,
      amount: 58.51,
      paddle: { qty: 5 },
      tesseract: { qty: null },
    });
    expect(short(off.figures.qty, 1000)).toBe("5 read_once");
  });
});

describe("S46.2 a cut-out", () => {
  test("any two of three win", () => {
    expect(said({ paddle: 5, tesseract: 6, ai_2: 5 })).toBe("5 read_twice");
    expect(said({ paddle: 5, tesseract: 6, ai_2: 7 })).toBe("7 disputed");
  });

  test("both readers of the phone agree and AI differs: the phone's value stays", () => {
    expect(said({ paddle: 5, tesseract: 5, ai_2: 7 })).toBe("5 read_twice");
  });
});

describe("S46.3 S46.4 a whole page and the looks after it", () => {
  test("both readers of the phone agree and AI's whole page differs: disputed", () => {
    expect(said({ paddle: 5, tesseract: 5, ai_1: 7 })).toBe("7 disputed");
    expect(said({ paddle: 5, tesseract: 5, ai_1: null })).toBe("5 read_twice");
  });

  test("the printed total can settle it", () => {
    const [page] = settled(
      [
        {
          rows: [
            { name: "Gauze swab", qty: 5, rate: 11.7, amount: 58.5 },
            plain,
          ],
          totals: [{ name: "gross", value: 78.5 }],
        },
      ],
      [
        whole(
          [
            { name: "Gauze swab", qty: "5", rate: "11.70", amount: "53.50" },
            syringe,
          ],
          "ai_1",
          { totals: { gross: "78.50" } },
        ),
      ],
    );
    expect(short(page!.rows[0]!.figures.amount)).toBe(
      "58.5 adds_up by product",
    );
  });

  test("after the second look, two votes win if no other value also has two", () => {
    expect(said({ paddle: 5, tesseract: 5, ai_1: 7, ai_2: 5 })).toBe(
      "5 read_twice",
    );
    expect(said({ paddle: 5, tesseract: 5, ai_1: 7, ai_2: 7 })).toBe(
      "7 disputed",
    );
    expect(said({ paddle: 5, tesseract: 6, ai_1: 7, ai_2: 7 })).toBe(
      "7 read_twice",
    );
    expect(said({ ai_1: 7, ai_2: 8 })).toBe("8 disputed");
  });

  test("the first and the third look come from one AI and are one vote", () => {
    expect(said({ ai_1: 7, ai_2: 8, ai_3: 7 })).toBe("7 disputed");
    expect(said({ ai_1: 7, ai_2: 8, ai_3: 8 })).toBe("8 read_twice");
  });
});

describe("S46.5 a row that not every reading has", () => {
  test("both readers of the phone saw it and AI's whole page lacks it: it stays, and its group is blocked", () => {
    const rows = [
      { name: "Gauze swab", section: "Pharmacy", qty: 3, rate: 7, amount: 21 },
      {
        name: "Cotton roll",
        section: "Pharmacy",
        qty: 1,
        rate: 30,
        // The total could prove this amount.
        paddle: { amount: 30 },
        tesseract: { amount: null },
        amount: 30,
      },
      { name: "Bandage", section: "Pharmacy", qty: 2, rate: 10, amount: 20 },
    ];
    const totals = [{ name: "subtotal" as const, of: "Pharmacy", value: 71 }];
    const ai = [
      {
        name: "Gauze swab",
        section: "Pharmacy",
        qty: "3",
        rate: "7.00",
        amount: "21.00",
      },
      { name: "Bandage", qty: "2", rate: "10.00", amount: "20.00" },
    ];
    const [page] = settled([{ rows, totals }], [whole(ai)]);
    expect(page!.rows.map(({ text }) => text.value)).toEqual([
      "Gauze swab",
      "Cotton roll",
      "Bandage",
    ]);
    expect(page!.rows[1]!.lackedBy).toEqual(["ai_1"]);
  });

  test("a row that only a cut-out has stays as read once, at its place", () => {
    const [page] = settled(
      [
        {
          rows: [
            { name: "Gauze swab", qty: 5, rate: 11.7, amount: 58.5 },
            plain,
          ],
        },
      ],
      [
        cutOut([
          { name: "Gauze swab", qty: "5", rate: "11.70", amount: "58.50" },
          { name: "Cannula 20G", qty: "4", rate: "9.00", amount: "36.00" },
          syringe,
        ]),
      ],
    );
    expect(page!.rows.map(({ text }) => text.value)).toEqual([
      "Gauze swab",
      "Cannula 20G",
      "Syringe",
    ]);
    const added = page!.rows[1]!;
    expect(short(added.figures.amount)).toBe("36 read_once");
    expect(added.lackedBy).toEqual(["paddle", "tesseract"]);
  });

  test("a row at the edge of a cut-out is cut off, so it is not added", () => {
    const [page] = settled(
      [
        {
          rows: [
            { name: "Gauze swab", qty: 5, rate: 11.7, amount: 58.5 },
            plain,
          ],
        },
      ],
      [cutOut([{ name: "Cannula 20G", amount: "36.00" }, syringe], ["1.p1"])],
    );
    expect(page!.rows).toHaveLength(2);
  });

  test("the third look of a second AI can confirm it", () => {
    const only = [
      { name: "Cannula 20G", qty: "4", rate: "9.00", amount: "36.00" },
    ];
    const rows = [
      { name: "Gauze swab", qty: "5", rate: "11.70", amount: "58.50" },
      ...only,
      syringe,
    ];
    const seen = settled(
      [
        {
          rows: [
            { name: "Gauze swab", qty: 5, rate: 11.7, amount: 58.5 },
            plain,
          ],
        },
      ],
      [cutOut(rows), cutOut(rows, ["1.p0", "1.b0.1", "1.p1"], "ai_3")],
    )[0]!.rows[1]!;
    expect(short(seen.figures.amount)).toBe("36 read_twice");
  });
});

describe("S46.6 a figure that is empty", () => {
  test("no heading and no value on the page: not printed", () => {
    expect(short(first({ qty: 5, rate: 11.7, amount: 58.5 }).figures.mrp)).toBe(
      "not printed",
    );
  });

  test("one value in the column is enough: every empty figure is doubtful", () => {
    const [page] = settled([
      {
        rows: [
          { name: "Gauze swab", qty: 5, rate: 11.7, amount: 58.5 },
          { ...plain, paddle: { mrp: 12 }, tesseract: { mrp: null } },
        ],
      },
    ]);
    expect(short(page!.rows[0]!.figures.mrp)).toBe("- read_once");
  });
});

describe("S46.7 the rows of AI are matched by text and order, then by their figures", () => {
  const rows = settled([
    {
      rows: [
        { name: "Paracetamol 650", qty: 2, rate: 5, amount: 10 },
        { name: "Paracetamol 650", qty: 4, rate: 5, amount: 20 },
        { name: "Pantoprazole 40", qty: 1, rate: 90, amount: 90 },
        { name: "Ondansetron 4", qty: 3, rate: 15, amount: 45 },
      ],
    },
  ])[0]!.rows;
  const read = (all: [string, string | null][]) =>
    readOf(all.map(([name, amount]) => ({ name, amount }))).rows;

  test("two rows of one name are told apart by their amount", () => {
    expect(
      matchRows(
        rows,
        read([
          ["Paracetamol 650", "20.00"],
          ["Pantoprazole 40", "90.00"],
        ]),
      ),
    ).toEqual([1, 2]);
  });

  test("a printed row number never counts", () => {
    const wrong = read([["Pantoprazole 40", "90.00"]]).map((row) => ({
      ...row,
      serial: 1,
    }));
    expect(matchRows(rows, wrong)).toEqual([2]);
  });

  test("the order is kept, and a name can have a wrong letter", () => {
    expect(
      matchRows(
        rows,
        read([
          ["Paracetam0l 650", "10.00"],
          ["Pantoprazo1e 40", "96.00"],
          ["Ondansetron 4", "45.00"],
        ]),
      ),
    ).toEqual([0, 2, 3]);
  });

  test("a row that is read as something else is still the same row if as many are left on both sides, and a part of its name fits", () => {
    expect(
      matchRows(
        rows,
        read([
          ["Paracetamol 650", "10.00"],
          ["Paracetamol 650", "20.00"],
          ["Pantxxxxxle", "9.00"],
          ["Ondansetron 4", "45.00"],
        ]),
      ),
    ).toEqual([0, 1, 2, 3]);
  });

  test("a row that nobody else has is no row of the list", () => {
    expect(
      matchRows(
        rows,
        read([
          ["Paracetamol 650", "10.00"],
          ["Paracetamol 650", "20.00"],
          ["Room rent", "9.00"],
          ["Pantoprazole 40", "90.00"],
        ]),
      ),
    ).toEqual([0, 1, null, 2]);
  });
});

test("S46.8 a figure that is disputed to the end is shown with AI's value, otherwise the first reader's", () => {
  expect(said({ paddle: 5, tesseract: 6 })).toBe("5 disputed");
  expect(said({ paddle: 5, tesseract: 6, ai_2: 7 })).toBe("7 disputed");
});
