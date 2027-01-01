import { describe, expect, test } from "vitest";
import { items } from "../items";
import {
  asDoubted,
  newBill,
  statusOf,
  type BillRecord,
  type PageRecord,
} from "../reading";
import { slipsOf } from "./guard";
import { judge } from "./judge";
import {
  photoRecord,
  readOf,
  type MadeUpPage,
  type MadeUpRow,
  type MadeUpTotal,
} from "./made-up-photo";

// Which points hold on a photo. Every figure is made up.

const row = (
  name: string,
  qty: number,
  rate: number,
  more: MadeUpRow = {},
) => ({
  name,
  section: "Pharmacy",
  qty,
  rate,
  amount: Math.round(qty * rate * 100) / 100,
  ...more,
});
const total = (
  name: MadeUpTotal["name"],
  value: number,
  more: Partial<MadeUpTotal> = {},
): MadeUpTotal => ({ name, value, ...more });
const judged = (
  pages: MadeUpPage[],
  bill: Partial<BillRecord> = {},
  passed?: boolean,
  change: (records: PageRecord[]) => PageRecord[] = (records) => records,
) =>
  judge(
    { ...newBill("t"), ...bill },
    change(pages.map((page, i) => photoRecord(page, i + 1))),
    items,
    passed,
  )!;
const shown = (...of: Parameters<typeof judged>) =>
  judged(...of).findings.map(
    ({ checkId, class: strength }) => `${checkId} ${strength}`,
  );
const open = (...of: Parameters<typeof judged>) =>
  judged(...of).unconfirmed.map(
    ({ checkId, what, page, row, total }) =>
      `${checkId} ${what} ${page}.${row?.at ?? total ?? ""}`,
  );

// 7 x 131.00 is 917.00. No single slip of a figure explains 1,463.00.
const wrongSum = row("Bandage", 7, 131, { amount: 1463 });
const others = [row("Syringe", 3, 40), row("Gauze", 2, 75)];

describe("S51.1 no point rests on a figure that is not trusted", () => {
  test("two readings agree on everything: the point is shown, as Worth asking (S51.7)", () => {
    expect(shown([{ rows: [wrongSum, ...others] }])).toEqual([
      "CAL-01 worth_asking",
    ]);
    expect(open([{ rows: [wrongSum, ...others] }])).toEqual([]);
  });

  test.each([
    ["quantity", { tesseract: { qty: 11 } }, "qty"],
    ["rate", { tesseract: { rate: 209 } }, "rate"],
    ["amount", { tesseract: { amount: 917 } }, "amount"],
  ])("the readers differ on the %s: only listed (S52.1)", (_, more, what) => {
    const page = { rows: [{ ...wrongSum, ...more }, ...others] };
    expect(shown([page])).toEqual([]);
    expect(open([page])).toEqual([`CAL-01 ${what} 1.1`]);
  });

  test("one reader alone never makes a point", () => {
    const page = { rows: [{ ...wrongSum, tesseract: null }, ...others] };
    expect(shown([page])).toEqual([]);
    expect(open([page]).length).toBeGreaterThan(0);
  });

  test("S52.2 a doubtful figure that no point needs is not listed", () => {
    const page = {
      rows: [row("Syringe", 3, 40, { tesseract: { rate: 41 } }), ...others],
    };
    expect(open([page])).toEqual([]);
  });

  test("S52.1 S53.4 the lists: no amount, and possible points may not leave", () => {
    const { unconfirmed, possible } = judged([
      { rows: [{ ...wrongSum, tesseract: { qty: 11 } }, ...others] },
    ]);
    expect(JSON.stringify(unconfirmed)).not.toMatch(
      /paise|rupee|131|1463|917/i,
    );
    expect(
      possible.map(({ checkId, mayLeave }) => [checkId, mayLeave]),
    ).toEqual([["CAL-01", false]]);
  });
});

describe("S51.2 one small misread that would explain a point of CAL-01", () => {
  test("of the quantity or rate: could not confirm", () => {
    // 3 x 40 printed as 8 x 40: "3" and "8" are easily taken for each other.
    const page = { rows: [row("Syringe", 3, 40, { amount: 320 }), ...others] };
    expect(shown([page])).toEqual([]);
    expect(open([page])).toEqual(["CAL-01 slip 1.1"]);
  });

  // Quantity 7, rate 131: 917.00 printed as 947.00. No other quantity or rate gives 947.
  const slip = row("Bandage", 7, 131, { amount: 947 });

  test("of the amount: asks for one more look, and shows nothing until then", () => {
    const { findings, evidence } = judged([{ rows: [slip, ...others] }]);
    expect(findings).toEqual([]);
    expect(evidence.toConfirm).toEqual([
      { page: 1, want: "rows", why: "confirm", ids: [expect.any(String)] },
    ]);
  });

  const looked = (amount: string, state: "sent" | "read" | "failed") => {
    const pages = [{ rows: [slip, ...others] }];
    const [first] = judged(pages).evidence.toConfirm;
    return judged(pages, {
      looks: [
        {
          ...first!,
          look: "again",
          file: 0,
          at: 1,
          around: [],
          state,
          reading:
            state === "read" ? readOf([{ name: slip.name, amount }]) : null,
        },
      ],
    });
  };
  test.each([
    ["the same amount: shown", "947.00", "read", 1, 0],
    ["another amount: could not confirm", "917.00", "read", 0, 1],
    ["the look failed: could not confirm", "", "failed", 0, 1],
  ] as const)("AI reads %s", (_, amount, state, points, left) => {
    const { findings, unconfirmed, evidence } = looked(amount, state);
    expect(findings).toHaveLength(points);
    expect(unconfirmed).toHaveLength(left);
    expect(evidence.toConfirm).toEqual([]);
  });
  test("a look that failed keeps back only the point that waits for it", () => {
    // The same row also charges more than its MRP, which needs no look.
    const rows = [{ ...slip, mrp: 100 }, ...others];
    const before = judged([{ rows }]);
    const proven = shown([{ rows }]);
    expect(proven).toHaveLength(1);
    const [first] = before.evidence.toConfirm;
    const after = judged([{ rows }], {
      looks: [
        {
          ...first!,
          look: "again",
          file: 0,
          at: 1,
          around: [],
          state: "failed",
          reading: null,
        },
      ],
    });
    expect(
      after.findings.map(
        ({ checkId, class: strength }) => `${checkId} ${strength}`,
      ),
    ).toEqual(proven);
    expect(after.unconfirmed.map(({ checkId }) => checkId)).toEqual(["CAL-01"]);
  });
  test("S50.1 a look that was only sent answers nothing", () => {
    expect(looked("", "sent").evidence.toConfirm).toHaveLength(1);
  });

  test("a group that comes to its printed total with that amount needs no look", () => {
    const rows = [slip, ...others];
    const sum = rows.reduce((all, { amount }) => all + amount!, 0);
    const page = {
      rows,
      totals: [total("subtotal", sum, { of: "Pharmacy" })],
    };
    expect(shown([page])).toEqual(["CAL-01 worth_asking"]);
  });

  test("the slips: a digit wrong, lost or added, or a point in another place", () => {
    const slips = slipsOf(12_50, 2);
    for (const one of [17_50, 2_50, 1_50, 125_00, 1_25, 112_50, 12_60])
      expect(slips).toContain(one);
    expect(slips).not.toContain(12_50);
    expect(slips).not.toContain(21_50);
  });
});

describe("S51.3 to S51.6 what each check needs", () => {
  test("S51.3 a subtotal needs every row of its section in two readings", () => {
    const rows = [row("Bandage", 7, 131), ...others];
    const totals = [
      total("subtotal", 1500, { of: "Pharmacy" }),
      total("gross", 1500),
    ];
    const whole = { rows, totals };
    const one = {
      rows: [rows[0]!, { ...rows[1]!, tesseract: null }, rows[2]!],
      totals,
    };
    for (const page of [whole, one])
      expect(shown([page]).filter((one) => one.includes("CAL-02"))).toEqual([]);
  });

  test("S51.6 an MRP that one reader found is no base, and is listed only below the rate", () => {
    const withMrp = (mrp: number) => ({
      rows: [
        row("Syringe", 3, 40, { mrp, tesseract: { mrp: null } }),
        row("Gauze", 2, 75, { mrp: 90 }),
      ],
    });
    expect(shown([withMrp(30)])).toEqual([]);
    expect(open([withMrp(30)])).toEqual([expect.stringContaining("mrp 1.1")]);
    expect(open([withMrp(50)])).toEqual([]);
  });

  test("S51.6 a figure that belongs to no column stops CAL-01 on that row", () => {
    const { findings, notRun } = judged([
      { rows: [{ ...wrongSum, leftOver: true }, ...others] },
    ]);
    expect(findings).toEqual([]);
    expect(notRun).toContainEqual(
      expect.objectContaining({
        checkId: "CAL-01",
        reason: "unplaced_figure",
        lineIds: ["1.1"],
      }),
    );
  });

  test("S50.6 a row nobody could read blocks its group", () => {
    const { findings } = judged([
      {
        rows: [row("Bandage", 7, 131), ...others],
        totals: [total("gross", 5000)],
        gaps: [1],
      },
    ]);
    expect(findings.filter(({ checkId }) => checkId === "CAL-03")).toEqual([]);
  });

  test("one doubtful line does not hold back the other lines of the same item", () => {
    const above = (more: MadeUpRow = {}) =>
      row("Syringe 5 ml", 1, 40, { mrp: 21.75, ...more });
    const { findings, unconfirmed } = judged([
      {
        rows: [
          above(),
          above({ tesseract: { mrp: null } }),
          row("Gauze", 2, 75),
        ],
      },
    ]);
    const [point] = findings.filter(({ checkId }) =>
      ["RX-01", "CON-04"].includes(checkId),
    );
    expect(point!.lineIds).toEqual(["1.1"]);
    expect(unconfirmed.map(({ row }) => row?.at)).toContain(2);
  });
});

describe("S51.10 a point holds in each reader's version", () => {
  test("a return that one reader has silences the repeated charge", () => {
    const twice = (serial: number) =>
      row("Dressing", 1, 85, { serial, from: "2026-03-04" });
    const points = (tesseract?: MadeUpRow["tesseract"]) =>
      shown([
        {
          rows: [
            twice(1),
            twice(2),
            row("Dressing", 1, 85, {
              from: "2026-03-05",
              serial: 3,
              tesseract,
            }),
          ],
        },
      ]);
    expect(points()).toEqual(["DUP-01 worth_asking"]);
    expect(points({ amount: -85 })).toEqual([]);
  });
});

describe("S51.7 Likely error, only when the photo test is passed", () => {
  const rows = [wrongSum, ...others];
  const sum = rows.reduce((all, { amount }) => all + amount!, 0);
  const pages = [
    { rows, totals: [total("subtotal", sum, { of: "Pharmacy" })] },
  ];

  test("the setting is off: no look is asked for", () => {
    const { findings, evidence } = judged(pages);
    expect(findings.map((one) => one.class)).toEqual(["worth_asking"]);
    expect(evidence.toConfirm).toEqual([]);
  });

  test("the setting is on: it needs a look, and then says Likely error", () => {
    const before = judged(pages, {}, true);
    expect(before.findings.map((one) => one.class)).toEqual(["worth_asking"]);
    const [first] = before.evidence.toConfirm;
    expect(first).toMatchObject({ want: "rows", why: "confirm" });
    const looks = [
      {
        ...first!,
        look: "again" as const,
        file: 0,
        at: 1,
        around: [],
        state: "read" as const,
        reading: readOf([
          { name: "Bandage", qty: "7", rate: "131.00", amount: "1463.00" },
        ]),
      },
    ];
    expect(
      judged(pages, { looks }, true).findings.map((one) => one.class),
    ).toEqual(["likely_error"]);
    expect(judged(pages, { looks }).findings.map((one) => one.class)).toEqual([
      "worth_asking",
    ]);
  });
});

describe("S51.7 the last figures of the bill are confirmed too", () => {
  const rows = [
    row("Syringe", 3, 40),
    ...others,
    row("Cotton Roll", 7, 131.3, { serial: 9 }),
  ];
  const sum = rows.reduce((all, { amount }) => all + amount!, 0);
  // The balance is 137 more than what is left after the advance.
  const pages = [
    {
      rows,
      totals: [
        total("subtotal", sum, { of: "Pharmacy" }),
        total("gross", sum),
        total("net", sum),
        total("credited", 500),
        total("balance", sum - 500 + 137),
      ],
    },
  ];
  const text = (value: number) => value.toFixed(2);
  const all = {
    net: text(sum),
    credited: "500.00",
    balance: text(sum - 500 + 137),
  };
  const after = (totals: Record<string, string>) => {
    const [first] = judged(pages, {}, true).evidence.toConfirm;
    expect(first).toMatchObject({ want: "totals", why: "confirm" });
    const looks = [
      {
        ...first!,
        ...{ look: "again" as const, file: 0, at: 1, around: [] },
        state: "read" as const,
        reading: readOf([], { totals }),
      },
    ];
    const { findings, unconfirmed } = judged(pages, { looks }, true);
    return [
      findings.map((one) => `${one.checkId} ${one.class}`),
      unconfirmed.map(({ checkId }) => checkId),
    ];
  };

  test("the same again: Likely error", () => {
    expect(after(all)).toEqual([["CAL-07 likely_error"], []]);
  });
  test("another figure: could not confirm", () => {
    expect(after({ ...all, balance: text(sum - 500) })).toEqual([
      [],
      ["CAL-07"],
    ]);
  });
  test("an answer without the figure confirms nothing, and speaks against nothing", () => {
    expect(after({ net: all.net })).toEqual([["CAL-07 worth_asking"], []]);
  });
});

describe("S49.1 what is doubtful on a page that the phone read", () => {
  const doubts = (page: MadeUpPage) => judged([page]).evidence.pages.get(1)!;

  test("a row on which the readers differ", () => {
    const { doubtful, rows, targets } = doubts({
      rows: [row("Syringe", 3, 40, { tesseract: { amount: 126 } }), ...others],
    });
    expect([doubtful, rows]).toEqual([1, 3]);
    expect(targets.map(({ want, why }) => [want, why])).toEqual([
      ["rows", "rows_disagree"],
    ]);
  });

  test("a figure in no column", () => {
    expect(
      doubts({ rows: [row("Syringe", 3, 40, { leftOver: true }), ...others] })
        .doubtful,
    ).toBe(1);
  });

  test("S49.3 nothing is doubtful: nothing is asked for", () => {
    expect(doubts({ rows: others })).toEqual({
      rows: 2,
      doubtful: 0,
      targets: [],
    });
  });

  test("S49.1 a total that no point needs is not asked for", () => {
    expect(
      doubts({
        rows: others,
        totals: [total("gross", 270, { second: 276 })],
      }).targets,
    ).toEqual([]);
  });
});

test("S51.13 the same readings always give the same answer", () => {
  const pages = [
    { rows: [{ ...wrongSum, tesseract: { qty: 11 } }, ...others] },
  ];
  expect(judged(pages)).toEqual(judged(pages));
});

test("F4 S64.4: a doubtful added page has the same doubts and status every time", () => {
  const row = (name: string, qty: number, more = {}) => ({
    name,
    section: "Pharmacy",
    qty,
    rate: 40,
    amount: qty * 40,
    ...more,
  });
  const bad = (name: string, qty: number) =>
    row(name, qty, { tesseract: { amount: 9999 } });
  const records: PageRecord[] = [
    photoRecord({ rows: [row("Syringe", 3), row("Gauze", 2)] }, 1),
    {
      ...photoRecord(
        {
          rows: [bad("Bandage", 7), bad("Cotton", 5), bad("Gloves", 4)],
          totals: [{ name: "gross", value: 5000 }],
        },
        2,
      ),
      added: true,
    },
  ];
  const bill = newBill("test");
  const passes = Array.from({ length: 4 }, () => {
    const judged = judge(bill, asDoubted(records), items)!;
    records.forEach((page, i) => {
      records[i] = { ...page, doubts: judged.evidence.pages.get(i + 1) };
    });
    return [statusOf(bill, records[1]!, 2), JSON.stringify(records[1]!.doubts)];
  });
  expect(passes).toEqual(Array(4).fill(passes[0]));
});
