import { describe, expect, test } from "vitest";
import { runChecks } from "./run";
import { rulesFile } from "./rules";
import { emptyBill, line } from "./test-bill";
import type { CheckBill, CheckId, RulesFile } from "./types";

const ids: CheckId[] = [
  "CAL-01",
  "CAL-02",
  "CAL-03",
  "CAL-04",
  "CAL-06",
  "CAL-07",
  "RX-01",
  "CON-04",
];

const only: RulesFile = {
  ...rulesFile,
  rules: rulesFile.rules
    .filter(({ checkId }) => ids.includes(checkId))
    .map((rule) => ({ ...rule, setting: "live" })),
};

/** What one check says about a bill. */
function run(id: CheckId, changes: Partial<CheckBill>) {
  const { findings, notRun } = runChecks(emptyBill(changes), only);
  return {
    found: findings.filter(({ checkId }) => checkId === id),
    reasons: notRun
      .filter(({ checkId }) => checkId === id)
      .map(({ reason }) => reason),
  };
}

const row = line();
const section = "Pharmacy";
const subtotal = (paise: number) => ({ section, paise, page: 1 });

describe("CAL-01", () => {
  test("S37.1 S37.6 a row that does not multiply out is a likely error for the difference", () => {
    const [point] = run("CAL-01", {
      lines: [line({ amountPaise: 1500 })],
    }).found;
    expect(point).toMatchObject({ class: "likely_error", atStakePaise: 500 });
  });

  test("S37.5 Q10 a right row, a row charged less and a return give nothing", () => {
    for (const changes of [
      {},
      { amountPaise: 800 },
      { amountPaise: -1000 },
      { qtyMilli: -2000, amountPaise: -1000 },
    ])
      expect(run("CAL-01", { lines: [line(changes)] }).found).toEqual([]);
  });

  test("S37.5 the discount and tax of a line, in rupees or per cent, are allowed for", () => {
    for (const changes of [
      { discount: { paise: 100 }, amountPaise: 900 },
      { discount: { basisPoints: 1000 }, amountPaise: 900 },
      { tax: { paise: 50 }, amountPaise: 1050 },
      { tax: { basisPoints: 500 }, amountPaise: 1050 },
      {
        discount: { paise: 100 },
        tax: { basisPoints: 1000 },
        amountPaise: 990,
      },
    ])
      expect(run("CAL-01", { lines: [line(changes)] }).found).toEqual([]);
  });

  test("S37.4 S41.10 no rate, no quantity, or an unread discount or tax gives could not check", () => {
    expect(run("CAL-01", { lines: [line({ ratePaise: null })] })).toEqual({
      found: [],
      reasons: ["not_printed"],
    });
    expect(
      run("CAL-01", { lines: [line({ qtyMilli: null })] }).reasons,
    ).toEqual(["not_printed"]);
    for (const changes of [{ discount: "unread" }, { tax: "unread" }] as const)
      expect(
        run("CAL-01", { lines: [line({ ...changes, amountPaise: 1500 })] }),
      ).toEqual({ found: [], reasons: ["figure_not_read"] });
  });

  test("S37.6 a point on a corrected row is only worth asking", () => {
    const lines = [line({ amountPaise: 1500, corrected: true })];
    expect(run("CAL-01", { lines }).found[0]!.class).toBe("worth_asking");
  });
});

describe("CAL-02", () => {
  const bill = { lines: [row], subtotals: [subtotal(1500)] };

  test("S37.1 S37.6 a subtotal above its rows is a likely error", () => {
    expect(run("CAL-02", bill).found[0]).toMatchObject({
      class: "likely_error",
      atStakePaise: 500,
    });
    expect(
      run("CAL-02", { lines: [row], subtotals: [subtotal(1000)] }).found,
    ).toEqual([]);
  });

  test("S37.4 a missing page, an unread row or unproven pages give could not check", () => {
    for (const [changes, reason] of [
      [{ gapPages: [2] }, "missing_page"],
      [{ unreadRows: [{ page: 1, section }] }, "unread_row"],
      [{ pagesProven: false }, "pages_unproven"],
      [{ lines: [line({ amountPaise: null })] }, "figure_not_read"],
    ] as const)
      expect(run("CAL-02", { ...bill, ...(changes as object) })).toEqual({
        found: [],
        reasons: [reason],
      });
  });

  test("S37.4 one total for two sections makes their subtotals nested", () => {
    const lines = [row, line({ at: 2, section: "Consumables" })];
    const subtotals = [
      subtotal(1500),
      { section: "Consumables", paise: 1000, page: 1 },
      { section: "Medicines and Consumables", paise: 2000, page: 1 },
    ];
    expect(run("CAL-02", { lines, subtotals })).toEqual({
      found: [],
      reasons: ["nested_subtotals", "nested_subtotals"],
    });
  });
});

describe("CAL-03", () => {
  test("S37.1 a total above the subtotals, or above the rows, is a likely error", () => {
    for (const subtotals of [[], [subtotal(1000)]])
      expect(
        run("CAL-03", { lines: [row], subtotals, totals: { gross: 1500 } })
          .found[0],
      ).toMatchObject({ class: "likely_error", atStakePaise: 500 });
  });

  test("S37.5 tax and round-off in the total give nothing", () => {
    const totals = { gross: 1090, tax: 50, roundOff: 40 };
    expect(run("CAL-03", { lines: [row], totals }).found).toEqual([]);
  });

  test("S37.4 a skipped page number, unproven pages or an unread row give could not check", () => {
    const bill = { lines: [row], totals: { gross: 1500 } };
    for (const [changes, reason] of [
      [{ pageNumbersSkip: true }, "missing_page"],
      [{ gapPages: [2] }, "missing_page"],
      [{ pagesProven: false }, "pages_unproven"],
      [{ unreadRows: [{ page: 1, section }] }, "unread_row"],
    ] as const)
      expect(run("CAL-03", { ...bill, ...(changes as object) })).toEqual({
        found: [],
        reasons: [reason],
      });
  });
});

describe("CAL-04", () => {
  const totals = { gross: 100_000, discount: 5000 };

  test("S37.1 S37.6 less discount than the percentage says is a likely error", () => {
    expect(
      run("CAL-04", { totals, discountBasisPoints: 1000 }).found[0],
    ).toMatchObject({ class: "likely_error", atStakePaise: 5000 });
    expect(run("CAL-04", { totals, discountBasisPoints: 500 }).found).toEqual(
      [],
    );
  });

  test("S37.4 a discount on a part, or two percentages, give could not check", () => {
    for (const changes of [
      { partDiscount: true },
      { discountBasisPoints: 1000, discountInLines: true },
    ])
      expect(run("CAL-04", { totals, ...changes })).toEqual({
        found: [],
        reasons: ["part_discount"],
      });
  });
});

describe("CAL-06", () => {
  const receipts = [
    { ref: "R1", paise: 1000 },
    { ref: "R2", paise: 500 },
  ];
  const bill = { receipts, totals: { credited: 1000 } };

  test("S37.1 S37.6 a receipt that is not credited is a likely error", () => {
    expect(run("CAL-06", bill).found[0]).toMatchObject({
      class: "likely_error",
      atStakePaise: 500,
    });
  });

  test("Q4 more credit than receipts is worth asking, with nothing at stake", () => {
    expect(
      run("CAL-06", { receipts, totals: { credited: 2000 } }).found[0],
    ).toMatchObject({ class: "worth_asking", atStakePaise: 0 });
  });

  test("S37.4 a refund, a repeated receipt, another payer or a missing page give could not check", () => {
    for (const [changes, reason] of [
      [
        { receipts: [...receipts, { ref: "R3", paise: -100 }] },
        "payments_unclear",
      ],
      [{ receipts: [...receipts, receipts[0]!] }, "payments_unclear"],
      [{ otherPayments: true }, "payments_unclear"],
      [{ pageNumbersSkip: true }, "missing_page"],
    ] as const)
      expect(run("CAL-06", { ...bill, ...(changes as object) })).toEqual({
        found: [],
        reasons: [reason],
      });
  });
});

describe("CAL-07", () => {
  const paid = {
    totals: { gross: 100_000, net: 100_000, credited: 10_000, balance: 20_000 },
    otherPayments: true,
    paymentsPaise: [50_000, 20_000],
  };
  const with_ = (totals: object, changes: object = {}) =>
    run("CAL-07", {
      ...paid,
      ...changes,
      totals: { ...paid.totals, ...totals },
    });

  test("S37.5 Q11 a balance that takes off what others paid gives nothing", () => {
    expect(with_({})).toEqual({ found: [], reasons: [] });
  });

  test("S37.1 Q11 a balance above what the payments leave is worth asking", () => {
    expect(with_({ balance: 25_000 }).found[0]).toMatchObject({
      class: "worth_asking",
      atStakePaise: 5000,
    });
  });

  test("S37.4 Q11 a payment that can stand twice on the bill is not checked", () => {
    // The balance leaves out all payments, or one of them, or the advance holds one already.
    for (const balance of [90_000, 40_000, 70_000])
      expect(with_({ balance })).toEqual({
        found: [],
        reasons: ["payments_unclear"],
      });
    for (const changes of [
      { paymentsPaise: [10_000, 60_000] },
      { paymentsPaise: [] },
      { receipts: [{ ref: "R1", date: null, paise: 50_000 }] },
    ])
      expect(with_({ balance: 50_000 }, changes).reasons).toContain(
        "payments_unclear",
      );
    // "Paid by Patient" with the advance in it, and two payments that are the advance.
    expect(
      with_({ balance: 30_000 }, { paymentsPaise: [70_000] }).reasons,
    ).toContain("payments_unclear");
    expect(
      with_(
        { credited: 30_000, balance: 70_100 },
        { paymentsPaise: [10_000, 20_000] },
      ).reasons,
    ).toContain("payments_unclear");
    // A payment of nothing changes nothing.
    expect(
      with_({ balance: 20_000 }, { paymentsPaise: [50_000, 20_000, 0] }),
    ).toEqual({ found: [], reasons: [] });
    // The amount to pay is after a payment already.
    expect(with_({ net: 50_000, balance: 30_000 }).reasons).toContain(
      "totals_unclear",
    );
  });

  test("S37.1 S37.6 an amount to pay or a balance that is too high is a likely error", () => {
    expect(
      run("CAL-07", { totals: { gross: 1000, net: 1500 } }).found[0],
    ).toMatchObject({ class: "likely_error", atStakePaise: 500 });
    expect(
      run("CAL-07", {
        totals: { net: 100_000, credited: 40_000, balance: 90_000 },
      }).found[0],
    ).toMatchObject({ atStakePaise: 30_000 });
  });

  test("S37.5 discount, tax and round-off on a correct bill give nothing", () => {
    const totals = {
      gross: 1000,
      discount: 100,
      tax: 50,
      roundOff: 50,
      net: 1000,
      credited: 400,
      balance: 600,
    };
    expect(run("CAL-07", { totals }).found).toEqual([]);
  });

  test("Q11 with another payer the balance is not checked", () => {
    const totals = { net: 1000, credited: 400, balance: 900 };
    const { found, reasons } = run("CAL-07", { totals, otherPayments: true });
    expect(found).toEqual([]);
    expect(reasons).toContain("payments_unclear");
  });
});

describe.each(["RX-01", "CON-04"] as const)("%s", (id) => {
  const category = id === "RX-01" ? "medicines" : "consumables";
  const of = (changes: Parameters<typeof line>[0]) =>
    run(id, { lines: [line({ category, mrpPaise: 500, ...changes })] });

  test("S38.1 a rate above the MRP is a likely error for the difference", () => {
    expect(of({ ratePaise: 600, amountPaise: 1200 }).found[0]).toMatchObject({
      class: "likely_error",
      atStakePaise: 200,
    });
    expect(of({}).found).toEqual([]);
    expect(of({ ratePaise: 600, amountPaise: 1000 }).found).toEqual([]);
  });

  test("S38.2 three times the MRP or more is only worth asking", () => {
    expect(of({ ratePaise: 1500, amountPaise: 3000 }).found[0]!.class).toBe(
      "worth_asking",
    );
  });

  test("S38.3 a row with no MRP is listed, and a bill with none says so once", () => {
    const lines = [
      line({ category, mrpPaise: 500 }),
      line({ category, at: 2 }),
    ];
    expect(run(id, { lines }).reasons).toEqual(["not_printed"]);
    expect(
      run(id, { lines: [line({ category }), line({ category, at: 2 })] })
        .reasons,
    ).toEqual(["not_printed"]);
  });
});

describe("S42.3 each point about a total takes the page of its own total", () => {
  const totalPages = {
    gross: 1,
    discount: 2,
    credited: 3,
    net: 4,
    balance: 5,
  };
  const pageSaid = (id: CheckId, changes: Partial<CheckBill>) =>
    run(id, { totalPages, ...changes }).found.flatMap(({ cases }) =>
      cases.map(({ values }) => values.page),
    );

  test("discount", () => {
    const totals = { gross: 100_000, discount: 5_000 };
    expect(pageSaid("CAL-04", { totals, discountBasisPoints: 1000 })).toEqual([
      "2",
    ]);
  });

  test("advance", () => {
    const receipts = [
      { ref: "A1", date: null, paise: 1_000, page: 1 },
      { ref: "A2", date: null, paise: 2_000, page: 1 },
    ];
    expect(
      pageSaid("CAL-06", { receipts, totals: { credited: 1_000 } }),
    ).toEqual(["3"]);
  });

  test("amount to pay and balance", () => {
    const totals = { gross: 100_000, net: 120_000 };
    expect(pageSaid("CAL-07", { totals })).toEqual(["4"]);
    expect(
      pageSaid("CAL-07", {
        totals: {
          gross: 100_000,
          net: 100_000,
          credited: 10_000,
          balance: 95_000,
        },
      }),
    ).toEqual(["5"]);
  });
});
