import { describe, expect, test } from "vitest";
import { newBill, newPage, type LookRecord, type PageRecord } from "../reading";
import type { ReadPage } from "../schema";
import { afterLooks, looksWanted } from "./after-looks";
import {
  firstRowByAi,
  photoRecord,
  readOf,
  seenOf,
  settled,
  short,
  type MadeUpPage,
  type MadeUpRow,
  type MadeUpTotal,
  withFirstRowByAi,
} from "./made-up-photo";
import { seePage } from "./see-page";
import { settleBill } from "./settle-bill";
import type { AiReading } from "./types";
import { items } from "../items";
import { judge } from "./judge";

const row = (
  name: string,
  qty: number,
  rate: number,
  more: MadeUpRow = {},
): MadeUpRow => ({
  name,
  section: "Pharmacy",
  qty,
  rate,
  amount: Math.round(qty * rate * 100) / 100,
  ...more,
});
const subtotal = (value: number, of = "Pharmacy", more = {}): MadeUpTotal => ({
  name: "subtotal",
  of,
  value,
  ...more,
});
/** Everything that the money rules changed, in short. */
const changes = (...pages: MadeUpPage[]) => changesWith([], pages);
const changesWith = (ai: AiReading[], pages: MadeUpPage[]) =>
  settled(pages, ai).flatMap(({ rows, totals, removed }) => [
    ...rows.flatMap(({ text, section, figures: { amount } }) => [
      ...(section.readAs === undefined
        ? []
        : [`${text.value}: ${section.readAs} > ${section.value}`]),
      ...(amount?.readAs === undefined
        ? []
        : [`${text.value}: ${Number(amount.readAs) / 100} > ${short(amount)}`]),
    ]),
    ...totals.flatMap(({ name, of, figure }) =>
      figure.readAs === undefined
        ? []
        : [`${of ?? name}: ${figure.readAs! / 100} > ${short(figure)}`],
    ),
    ...removed.map((above) => `removed below ${above}`),
  ]);

describe("S48.1 S48.2 M0, a missed heading", () => {
  const rows = [
    row("Gauze", 5, 10),
    row("Syringe", 2, 10),
    row("X-ray chest", 1, 400),
    row("CBC", 1, 300),
  ];
  const totals = (imaging: number) => [
    subtotal(70),
    subtotal(imaging, "Investigations"),
  ];

  test("the last rows move to the section that has a subtotal and no rows", () => {
    expect(changes({ rows, totals: totals(700) })).toEqual([
      "X-ray chest: Pharmacy > Investigations",
      "CBC: Pharmacy > Investigations",
    ]);
  });
  test("off by more than one rupee: nothing", () => {
    expect(changes({ rows, totals: totals(702) })).toEqual([]);
  });
  test("a missing row: nothing", () => {
    expect(changes({ rows, totals: totals(700), gaps: [1] })).toEqual([]);
  });
  test("two places where the heading could stand: nothing", () => {
    const free = row("Consent form", 1, 0);
    expect(
      changes({ rows: rows.toSpliced(2, 0, free), totals: totals(700) }),
    ).toEqual([]);
  });
});

describe("S48.1 S48.2 M1, a wrong amount", () => {
  const read = { amount: 53.5 };
  /** AI looked at the row, and it reads the same. */
  const afterAi = (page: MadeUpPage) =>
    changesWith([firstRowByAi("Gauze", "5", "11.70", "53.50")], [page]);
  const bill = (more: Partial<MadeUpPage> = {}): MadeUpPage => ({
    rows: [row("Gauze", 5, 11.7, read), row("Syringe", 2, 10)],
    totals: [subtotal(78.5)],
    ...more,
  });

  test("5 x 11.70 read as 53.50, and the section adds up with 58.50", () => {
    expect(afterAi(bill())).toEqual(["Gauze: 53.5 > 58.5 adds_up by money"]);
  });
  test("off by more than one rupee: nothing", () => {
    expect(afterAi(bill({ totals: [subtotal(80)] }))).toEqual([]);
  });
  test("a missing row: nothing", () => {
    expect(afterAi(bill({ gaps: [1] }))).toEqual([]);
  });
  test("two rows could explain the gap: nothing", () => {
    expect(
      afterAi(
        bill({
          rows: [
            row("Gauze", 5, 11.7, read),
            row("Swab", 5, 11.7, read),
            row("Syringe", 2, 10),
          ],
          totals: [subtotal(132)],
        }),
      ),
    ).toEqual([]);
  });
  test("a row and its subtotal could both explain it: nothing", () => {
    const room = { ...row("Bed", 1, 500), section: "Room" };
    const both = (gross: number) =>
      afterAi(
        bill({
          rows: [...bill().rows, room],
          totals: [
            subtotal(78.5),
            subtotal(500, "Room"),
            { name: "gross", value: gross },
          ],
        }),
      );
    expect(both(573.5)).toEqual([]);
    expect(both(578.5)).toEqual(["Gauze: 53.5 > 58.5 adds_up by money"]);
  });
  test("a discount of the row explains its amount: nothing", () => {
    expect(
      afterAi(
        bill({
          rows: [
            row("Gauze", 5, 11.7, { ...read, discount: 5 }),
            row("Syringe", 2, 10),
          ],
        }),
      ),
    ).toEqual([]);
  });
  test("Q3: worked out from a figure that one reader has is shown, and not trusted", () => {
    expect(
      changesWith(
        [firstRowByAi("Gauze", "5", null, "53.50")],
        [
          bill({
            rows: [
              row("Gauze", 5, 11.7, { ...read, tesseract: { rate: 11.2 } }),
              row("Syringe", 2, 10),
            ],
          }),
        ],
      ),
    ).toEqual(["Gauze: 53.5 > 58.5 read_once by money"]);
  });

  describe("F5 Q4 AI is asked first", () => {
    const amountAfter = (page: MadeUpPage, ai: AiReading[]) =>
      short(settled([page], ai)[0]!.rows[0]!.figures.amount);

    test("before it has answered, the amount stays as it was read and is not trusted", () => {
      expect(changes(bill())).toEqual([]);
      expect(amountAfter(bill(), [])).toBe("53.5 read_once");
    });
    test.each(["53.50", "58.50"])("it reads %s: corrected", (amount) => {
      expect(
        amountAfter(bill(), [firstRowByAi("Gauze", "5", "11.70", amount)]),
      ).toBe("58.5 adds_up by money");
    });
    test("it could not read the amount: still not corrected, and not trusted", () => {
      expect(
        amountAfter(bill(), [firstRowByAi("Gauze", "5", "11.70", null)]),
      ).toBe("53.5 read_once");
    });

    const judged = (amount: number, answer?: string) => {
      const page = photoRecord(
        bill({
          rows: [row("Gauze", 5, 11.7, { amount }), row("Syringe", 2, 10)],
          totals: [subtotal(78.5), { name: "gross", value: 78.5 }],
        }),
      );
      for (const { page: top } of page.photo!.headers)
        Object.assign(top, { printedPage: 1, printedPages: 1 });
      return judge(
        newBill("t"),
        [answer ? withFirstRowByAi(page, "Gauze", "5", "11.70", answer) : page],
        items,
      )!;
    };
    test.each([53.5, 88.5])(
      "read as %s: no point rests on it, it is asked about, and it is named",
      (amount) => {
        const { findings, unconfirmed, evidence } = judged(amount);
        expect(findings).toEqual([]);
        expect(unconfirmed.length).toBeGreaterThan(0);
        expect(evidence.pages.get(1)!.targets).toEqual([
          { want: "rows", why: "rows_disagree", ids: ["1.p0"] },
        ]);
      },
    );
    test.each([
      [53.5, "53.50"],
      [53.5, "58.50"],
      [88.5, "88.50"],
      [88.5, "58.50"],
    ])("read as %s, and AI reads %s: nothing is left", (amount, answer) => {
      const { findings, unconfirmed, evidence } = judged(amount, answer);
      expect([findings, unconfirmed]).toEqual([[], []]);
      expect(evidence.unsettled.size).toBe(0);
    });
  });
});

describe("F5 Q4 an amount that begins to wait after the cut-out of its page", () => {
  /** Both readers have 53.50 for Gauze. The other doubt hides that, until AI has settled it. */
  const rows = [
    row("Gauze", 5, 11.7, { amount: 53.5 }),
    ...["Cotton", "Mask", "Bandage", "Swab", "Syringe"].map((name, i) =>
      row(name, 2, 10 + i),
    ),
    row("Needle", 7, 131, { paddle: { amount: 911 } }),
  ];
  const total = 58.5 + 2 * (10 + 11 + 12 + 13 + 14) + 917;
  const page = photoRecord({
    rows,
    totals: [subtotal(total), { name: "gross", value: total }],
  });
  for (const { page: top } of page.photo!.headers)
    Object.assign(top, { printedPage: 1, printedPages: 1 });
  const needle = { name: "Needle", qty: "7", rate: "131.00" };
  const afterCut: PageRecord = {
    ...page,
    crops: [
      {
        want: "rows",
        why: "rows_disagree",
        ids: ["1.p6"],
        around: ["1.p3", "1.p4", "1.p5", "1.p6"],
        page: readOf([{ ...needle, amount: "917.00" }]),
      },
    ],
    results: { ...page.results, O2: { ok: true, why: null } },
  };
  const bill = { ...newBill("t"), extraLooks: 2 };
  const look = (reading: ReadPage | null): LookRecord => ({
    ...{ page: 1, want: "rows", why: "rows_disagree", look: "check" },
    ...{ file: 1, at: 1, ids: ["1.p0"], around: ["1.p0"] },
    state: reading ? "read" : "failed",
    reading,
  });
  const after = (record: PageRecord, looks: LookRecord[] = []) => {
    const now = { ...bill, looks };
    const judged = judge(now, [record], items)!;
    return {
      amount: short(judged.seen![0]!.rows[0]!.figures.amount),
      wanted: looksWanted(now, [record], judged).targets.map(({ ids }) => ids),
      ...afterLooks(now, [record], judged),
    };
  };

  test("the first cut-out does not hold it", () => {
    expect(after(page)).toMatchObject({
      amount: "53.5 read_twice",
      wanted: [["1.p6"]],
    });
  });
  test("then it is asked about in a look of its own", () => {
    expect(after(afterCut)).toMatchObject({
      amount: "53.5 read_once",
      wanted: [["1.p0"]],
      open: true,
      canRetry: true,
    });
  });
  test.each(["53.50", "58.50"])("AI reads %s: corrected", (amount) => {
    const gauze = { name: "Gauze", qty: "5", rate: "11.70", amount };
    expect(after(afterCut, [look(readOf([gauze]))])).toMatchObject({
      amount: "58.5 adds_up by money",
      wanted: [],
      open: false,
    });
  });
  test("that look fails: it is not sent again by itself, and can be tried again", () => {
    expect(after(afterCut, [look(null)])).toMatchObject({
      amount: "53.5 read_once",
      wanted: [],
      failed: true,
      canRetry: true,
    });
  });
});

describe("S48.1 S48.2 M2, a row read twice", () => {
  const again = row("Gauze", 5, 11.7);
  const bill = (
    total: number,
    rows = [again, again, row("Syringe", 2, 10)],
    gaps: number[] = [],
  ): MadeUpPage => ({ rows, totals: [subtotal(total)], gaps });

  test("the second of two equal rows goes if the group then adds up", () => {
    expect(changes(bill(78.5))).toEqual(["removed below 1.p0"]);
    expect(settled([bill(78.5)])[0]!.rows).toHaveLength(2);
  });
  test("off by more than one rupee: nothing", () => {
    expect(changes(bill(80))).toEqual([]);
  });
  test("a missing row: nothing", () => {
    expect(changes(bill(78.5, undefined, [2]))).toEqual([]);
  });
  test("two pairs of equal rows could explain it: nothing", () => {
    const swab = row("Swab", 5, 11.7);
    expect(changes(bill(195.5, [again, again, swab, swab]))).toEqual([]);
    expect(changes(bill(175.5, [again, again, swab, swab]))).toEqual([]);
  });
  test("two different row numbers are two printed rows", () => {
    expect(
      changes(
        bill(78.5, [
          { ...again, serial: 4 },
          { ...again, serial: 5 },
          row("Syringe", 2, 10),
        ]),
      ),
    ).toEqual([]);
  });
  test("both rows printed, and the total has both: they stay", () => {
    expect(changes(bill(137))).toEqual([]);
  });
});

describe("S48.1 S48.2 M3, a wrong subtotal", () => {
  const rows = [
    row("Gauze", 5, 10),
    row("Syringe", 2, 10),
    { ...row("Bed", 2, 500), section: "Room" },
  ];
  const totals = (pharmacy: number, gross: number) => [
    subtotal(pharmacy),
    subtotal(1000, "Room"),
    { name: "gross" as const, value: gross },
  ];

  test("the gross total works with the sum of the rows", () => {
    expect(changes({ rows, totals: totals(10, 1070) })).toEqual([
      "Pharmacy: 10 > 70 adds_up by money",
    ]);
  });
  test("off by more than one rupee: nothing", () => {
    expect(changes({ rows, totals: totals(10, 1072) })).toEqual([]);
  });
  test("a missing row: nothing", () => {
    expect(changes({ rows, totals: totals(10, 1070), gaps: [1] })).toEqual([]);
  });
  test("two subtotals could explain it: nothing", () => {
    const two = [
      row("Gauze", 5, 10),
      { ...row("Bed", 2, 500), section: "Room" },
    ];
    expect(
      changes({
        rows: two,
        totals: [
          subtotal(60),
          subtotal(1010, "Room"),
          { name: "gross", value: 1060 },
        ],
      }),
    ).toEqual([]);
  });
  test("S48.4 a real error in a subtotal that the gross carries stays", () => {
    expect(changes({ rows, totals: totals(100, 1100) })).toEqual([]);
  });
});

describe("S48.1 S48.2 M4, a wrong total of the bill", () => {
  const rows = [
    { ...row("Gauze", 5, 200), section: "Pharmacy" },
    { ...row("Bed", 2, 500), section: "Room" },
  ];
  type Finals = Partial<
    Record<
      "gross" | "discount" | "tax" | "net" | "credited" | "balance",
      number
    >
  >;
  const right: Finals = {
    gross: 2000,
    discount: 200,
    net: 1800,
    credited: 500,
    balance: 1300,
  };
  const receipts: MadeUpTotal[] = [
    { name: "receipt", of: "R1", value: 300 },
    { name: "receipt", of: "R2", value: 200 },
  ];
  const bill = (
    wrong: Finals,
    more: { gaps?: number[]; subs?: boolean; receipts?: MadeUpTotal[] } = {},
  ): MadeUpPage => ({
    rows,
    gaps: more.gaps ?? [],
    percent: "10",
    totals: [
      ...(more.subs === false ? [] : [subtotal(1000), subtotal(1000, "Room")]),
      ...Object.entries({ ...right, ...wrong }).map(
        ([name, value]): MadeUpTotal => ({
          name: name as "gross",
          value,
        }),
      ),
      ...(more.receipts ?? receipts),
    ],
  });

  test("a bill that is right stays as it is", () => {
    expect(changes(bill({}))).toEqual([]);
  });

  test("M4a: the subtotals come to the amount to pay, and not to the gross", () => {
    expect(changes(bill({ gross: 2600 }))).toEqual([
      "gross: 2600 > 2000 adds_up by money",
    ]);
  });
  test("M4a: off by more than one rupee, or no subtotals: nothing", () => {
    expect(changes(bill({ gross: 2600, net: 1802, balance: 1302 }))).toEqual(
      [],
    );
    expect(changes(bill({ gross: 2600 }, { subs: false }))).toEqual([]);
  });

  test("M4b: the stated percentage of the gross fills the gap", () => {
    expect(changes(bill({ discount: 260 }))).toEqual([
      "discount: 260 > 200 adds_up by money",
    ]);
  });
  test("M4b: off by more than one rupee: nothing", () => {
    expect(changes(bill({ discount: 260, net: 1803, balance: 1303 }))).toEqual(
      [],
    );
  });

  test("M4c: what follows from the figures above, less the advance, is the balance", () => {
    expect(changes(bill({ net: 1860 }))).toEqual([
      "net: 1860 > 1800 adds_up by money",
    ]);
  });
  test("M4c: off by more than one rupee: nothing", () => {
    expect(changes(bill({ net: 1860, balance: 1303 }))).toEqual([]);
  });

  test("M4d: the receipts come to what was taken off", () => {
    expect(changes(bill({ credited: 560 }))).toEqual([
      "credited: 560 > 500 adds_up by money",
    ]);
  });
  test("M4d: off by more than one rupee, or a receipt not read: nothing", () => {
    expect(changes(bill({ credited: 560, balance: 1303 }))).toEqual([]);
    expect(
      changes(bill({ credited: 560 }, { receipts: receipts.slice(0, 1) })),
    ).toEqual([]);
  });

  test("two totals could explain the gap: nothing", () => {
    // Either the amount to pay is wrong, or the advance and the discount are.
    expect(
      changes({
        ...bill({ net: 1860, balance: 1300 }),
        totals: [
          subtotal(1000),
          subtotal(1000, "Room"),
          { name: "gross", value: 2000 },
          { name: "discount", value: 200 },
          { name: "net", value: 1860 },
          { name: "credited", value: 500 },
          { name: "balance", value: 1300 },
          { name: "receipt", of: "R1", value: 560 },
        ],
      }),
    ).toEqual([]);
  });

  test("Q3: worked out from a total that one reader has is shown, and not trusted", () => {
    const page = bill({ net: 1860 });
    page.totals = page.totals!.map((one) =>
      one.name === "balance" ? { ...one, second: null } : one,
    );
    expect(changes(page)).toEqual(["net: 1860 > 1800 read_once by money"]);
  });
});

test("S48.5 a figure that the family set right is not changed, and the rest is worked out with it", () => {
  const pages = [
    {
      rows: [
        row("Gauze", 5, 11.7, { amount: 53.5 }),
        row("Syringe", 2, 10, { amount: 26 }),
      ],
      totals: [subtotal(78.5)],
    },
  ];
  const seen = seenOf(pages, [firstRowByAi("Gauze", "5", "11.70", "53.50")]);
  const before = settleBill(seen)[0]!.rows.map(({ figures }) =>
    short(figures.amount),
  );
  // Two amounts are wrong, so no rule can tell which.
  expect(before).toEqual(["53.5 read_twice", "26 read_twice"]);
  const fix = (id: string, qty: number, rate: number, amount: number) =>
    settleBill(
      seen,
      new Map([
        [
          id,
          {
            text: "Gauze",
            qtyMilli: qty,
            ratePaise: rate,
            amountPaise: amount,
            was: {
              text: "Gauze",
              qtyMilli: null,
              ratePaise: null,
              amountPaise: null,
            },
          },
        ],
      ]),
    )[0]!.rows.map(({ figures }) => short(figures.amount));
  expect(fix("1.p1", 2000, 1000, 2000)).toEqual([
    "58.5 adds_up by money",
    "20 corrected",
  ]);
  // What the family typed does not fit, and it stays.
  expect(fix("1.p0", 5000, 1170, 5350)).toEqual([
    "53.5 corrected",
    "26 read_twice",
  ]);
});

test("S46.9 S48.1 figures that are copied from PDF text are never changed", () => {
  const read = readOf(
    [
      { name: "Gauze", qty: "5", rate: "11.70", amount: "53.50" },
      { name: "Syringe", qty: "2", rate: "10.00", amount: "20.00" },
    ].map((one) => ({ ...one, section: "Pharmacy" })),
    { subtotals: [{ section: "Pharmacy", amount: "78.50" }] },
  );
  const page = seePage(
    1,
    {
      ...newPage(1, 1, "pdf"),
      pdf: { page: read } as PageRecord["pdf"],
      results: { P1: { ok: true, why: null } },
    },
    [],
    null,
    () => false,
  );
  const [settledPage] = settleBill([page]);
  expect(settledPage).toEqual(page);
  expect(short(page.rows[0]!.figures.amount)).toBe("53.5 exact_text");
});

test("S48.4 a real error on a row that the total carries is never repaired", () => {
  expect(
    changes({
      rows: [row("Gauze", 5, 11.7, { amount: 91.5 }), row("Syringe", 2, 10)],
      totals: [subtotal(111.5)],
    }),
  ).toEqual([]);
});
