import { describe, expect, test } from "vitest";
import { papers } from "../wording/points";
import { rulesFile } from "./rules";
import { amountInQuestion, runChecks } from "./run";
import { emptyBill, line } from "./test-bill";
import { checkIds, type CheckBill, type CheckId } from "./types";

const run = (changes: Partial<CheckBill>) =>
  runChecks(emptyBill(changes), rulesFile);
const of = (changes: Partial<CheckBill>, id: CheckId) =>
  run(changes).findings.filter(({ checkId }) => checkId === id);

const test_ = (at: number, changes = {}) =>
  line({
    at,
    section: "Investigations",
    category: "laboratory",
    text: "Serum Creatinine",
    qtyMilli: 1000,
    ratePaise: 28_000,
    amountPaise: 28_000,
    ...changes,
  });
const medicine = (at: number, ratePaise: number, changes = {}) =>
  line({
    at,
    itemId: "paracetamol-650",
    drug: "paracetamol|650mg|tablet",
    from: `2026-03-0${at}`,
    qtyMilli: 2000,
    ratePaise,
    amountPaise: ratePaise * 2,
    ...changes,
  });

describe("DUP-01", () => {
  test("S40.1 the same item, date, quantity and rate on two rows is worth asking", () => {
    const [point] = of({ lines: [test_(1), test_(2)] }, "DUP-01");
    expect(point).toMatchObject({
      class: "worth_asking",
      atStakePaise: 28_000,
      lineIds: ["1.1", "1.2"],
    });
  });

  test("S40.2 another day, another name, no date or a return give nothing", () => {
    for (const other of [
      test_(2, { from: "2026-03-03" }),
      test_(2, { text: "Serum Urea" }),
      test_(2, { from: null }),
    ])
      expect(of({ lines: [test_(1), other] }, "DUP-01")).toEqual([]);
    const back = test_(3, { qtyMilli: -1000, amountPaise: -28_000 });
    expect(of({ lines: [test_(1), test_(2), back] }, "DUP-01")).toEqual([]);
  });

  test("S41.3 three of the same are one point", () => {
    const points = of({ lines: [test_(1), test_(2), test_(3)] }, "DUP-01");
    expect(points).toHaveLength(1);
    expect(points[0]).toMatchObject({ atStakePaise: 56_000 });
    expect(points[0]!.cases).toHaveLength(2);
  });
});

describe("RX-03", () => {
  test("S40.1 a higher rate for the same medicine is worth asking", () => {
    const [point] = of(
      { lines: [medicine(1, 1000), medicine(2, 1200)] },
      "RX-03",
    );
    expect(point).toMatchObject({ class: "worth_asking", atStakePaise: 400 });
  });

  test("S40.2 a rate within 1%, another MRP or another pack give nothing", () => {
    for (const lines of [
      [medicine(1, 1000), medicine(2, 1010)],
      [
        medicine(1, 1000, { mrpPaise: 1100 }),
        medicine(2, 1200, { mrpPaise: 1300 }),
      ],
      [medicine(1, 1000), medicine(2, 5000)],
      [medicine(1, 1000), medicine(2, 1200, { text: "Calpol 650mg Tab" })],
    ])
      expect(of({ lines }, "RX-03")).toEqual([]);
  });
});

describe("UNEXPLAINED", () => {
  test("S40.1 a charge whose whole name says nothing is worth asking", () => {
    const lines = [
      test_(1, { text: "Misc. Charges", category: "admin_other" }),
    ];
    expect(of({ lines }, "UNEXPLAINED")[0]).toMatchObject({
      class: "worth_asking",
      atStakePaise: 28_000,
    });
  });

  test("S40.1 Q8 a vague word anywhere in a name is worth asking", () => {
    for (const text of [
      "Miscellaneous - Oxygen mask",
      "Ward sundries",
      "MISC.",
    ])
      expect(of({ lines: [test_(1, { text })] }, "UNEXPLAINED")).toHaveLength(
        1,
      );
  });

  test("S40.2 a name that says more, or nothing charged, gives nothing", () => {
    for (const line of [
      test_(1, { text: "Nursing Service Charge" }),
      test_(1, { text: "Sundries", amountPaise: 0 }),
    ])
      expect(of({ lines: [line] }, "UNEXPLAINED")).toEqual([]);
  });
});

describe("one clear list", () => {
  // A row that is wrong, above the MRP and charged twice.
  const twice = (at: number) =>
    line({
      at,
      category: "medicines",
      ratePaise: 6000,
      mrpPaise: 5000,
      amountPaise: 15_000,
    });
  const lines = [
    twice(1),
    twice(2),
    test_(3, {
      category: "blood",
      text: "Misc",
      amountPaise: 90_000,
      ratePaise: 90_000,
    }),
  ];

  test("S41.1 every finding has its page, row, amount, class, paper and rules version", () => {
    for (const point of run({ lines }).findings) {
      expect(point.places[0]).toMatchObject({ page: 1 });
      expect(point.atStakePaise).toBeGreaterThan(0);
      expect(["likely_error", "worth_asking"]).toContain(point.class);
      expect(point.rulesVersion).toBe(rulesFile.version);
      expect(papers[point.checkId]).toBeTruthy();
    }
    expect(Object.keys(papers).sort()).toEqual([...checkIds].sort());
  });

  test("S41.2 no rupee is counted twice, and totals are not added", () => {
    const { findings } = run({ lines, totals: { gross: 500_000 } });
    expect(findings.map(({ checkId }) => checkId)).toContain("CAL-03");
    // Each medicine row counts once, at its largest point and no more than its amount.
    expect(amountInQuestion(findings, lines)).toBeLessThanOrEqual(120_000);
  });

  test("S41.4 a point on a blood line says Complex", () => {
    const points = of({ lines }, "UNEXPLAINED");
    expect(points[0]!.complex).toBe(true);
    expect(of({ lines }, "RX-01")[0]!.complex).toBe(false);
  });

  test("S41.5 likely errors come first, then the larger amount", () => {
    const { findings } = run({ lines });
    const rank = findings.map(
      (point) =>
        Number(point.class !== "likely_error") * 1e9 - point.atStakePaise,
    );
    expect(rank).toEqual([...rank].sort((a, b) => a - b));
  });

  test("S41.6 every check that did not run is listed with its reason", () => {
    const { notRun } = run({ lines, admitted: null });
    expect(notRun).toContainEqual(
      expect.objectContaining({ checkId: "LOS-03", reason: "dates_unknown" }),
    );
    expect(notRun.every(({ reason }) => reason)).toBe(true);
  });

  test("S41.7 the same bill and rules give the same findings", () => {
    expect(run({ lines })).toEqual(run({ lines }));
  });
});

describe("found by review", () => {
  test("S41.2 a room day that is also a repeated row is counted once", () => {
    const day = (at: number, from: number) =>
      line({
        at,
        section: "Room charges",
        category: "room",
        itemId: "general-ward-bed",
        perDay: true,
        text: "General Ward Bed Charges",
        from: `2026-03-0${from}`,
        to: `2026-03-0${from}`,
        qtyMilli: 1000,
        ratePaise: 300_000,
        amountPaise: 300_000,
      });
    const lines = [1, 2, 3, 3, 4, 5].map((from, i) => day(i + 1, from));
    const { findings } = run({
      lines,
      admitted: "2026-03-01",
      discharged: "2026-03-05",
    });
    expect(findings.map(({ checkId }) => checkId).sort()).toEqual([
      "DUP-01",
      "LOS-01",
    ]);
    expect(amountInQuestion(findings, lines)).toBe(300_000);
  });

  test("S40.2 rows that are no named medicine are not compared", () => {
    const summary = (at: number, rate: number) =>
      medicine(at, rate, {
        drug: null,
        itemId: null,
        text: "Pharmacy Charges",
      });
    expect(
      of({ lines: [summary(1, 80_000), summary(2, 110_000)] }, "RX-03"),
    ).toEqual([]);
  });

  test("S40.2 a discount that brings two rows to the same price gives nothing", () => {
    const lines = [
      medicine(1, 5000),
      medicine(2, 6000, { discount: { paise: 2000 }, amountPaise: 10_000 }),
    ];
    expect(of({ lines }, "RX-03")).toEqual([]);
  });

  test("S41.3 each higher rate has its own sentence in one point", () => {
    const lines = [medicine(1, 800), medicine(2, 900), medicine(3, 1200)];
    const [point] = of({ lines }, "RX-03");
    expect(point!.cases.map(({ values }) => values.high)).toEqual([
      "₹9.00",
      "₹12.00",
    ]);
  });

  test("S40.2 the same visit under two doctors, or a return named as one, gives nothing", () => {
    const visit = (at: number, section: string) => test_(at, { section });
    expect(
      of({ lines: [visit(1, "Dr. Rao"), visit(2, "Dr. Iyer")] }, "DUP-01"),
    ).toEqual([]);
    const back = test_(3, {
      text: "Serum Creatinine (Return)",
      amountPaise: -28_000,
    });
    expect(of({ lines: [test_(1), test_(2), back] }, "DUP-01")).toEqual([]);
  });

  test("S41.1 two rows with one row number are named apart", () => {
    const lines = [test_(1), test_(2, { serial: 1 })];
    expect(of({ lines }, "DUP-01")[0]!.cases[0]!.template).toBe("repeatApart");
  });

  test("S41.6 rows that look repeated and have no date are listed", () => {
    const lines = [test_(1, { from: null }), test_(2, { from: null })];
    expect(run({ lines }).notRun).toContainEqual(
      expect.objectContaining({ checkId: "DUP-01", reason: "dates_unknown" }),
    );
  });
});

describe("found by the second review", () => {
  test("S40.2 a return is known by any way of naming it", () => {
    const back = (text: string) => test_(3, { text, amountPaise: -28_000 });
    for (const text of [
      "Serum Creatinine (Sales Return)",
      "Serum Creatinine - RTN",
      "Serum Creatinine Refund",
      "Serum. Creatinine Return.",
    ])
      expect(
        of({ lines: [test_(1), test_(2), back(text)] }, "DUP-01"),
        text,
      ).toEqual([]);
  });

  test("S40.1 a brand name with a form or a strength is compared", () => {
    const brand = (at: number, rate: number) =>
      medicine(at, rate, { drug: null, itemId: null, text: "Inj Monocef 1g" });
    expect(
      of({ lines: [brand(1, 6000), brand(2, 9000)] }, "RX-03"),
    ).toHaveLength(1);
  });

  test("S37.6 no more is at stake than was paid more", () => {
    const lines = [
      medicine(1, 1000, { qtyMilli: 10_000, amountPaise: 10_000 }),
      medicine(2, 1200, {
        qtyMilli: 10_000,
        amountPaise: 10_800,
        discount: { basisPoints: 1000 },
      }),
    ];
    expect(of({ lines }, "RX-03")[0]!.atStakePaise).toBe(800);
  });

  test("S40.1 rows are compared with the cheapest of the same MRP", () => {
    const lines = [
      medicine(1, 800, { mrpPaise: 1000 }),
      medicine(2, 1000, { mrpPaise: 1500 }),
      medicine(3, 1400, { mrpPaise: 1500 }),
    ];
    expect(of({ lines }, "RX-03")[0]!.atStakePaise).toBe(800);
  });

  test("S41.1 two rows with the same row number are told apart by their line", () => {
    const lines = [test_(1), test_(2, { serial: 1 })];
    const { place, other } = of({ lines }, "DUP-01")[0]!.cases[0]!.values;
    expect(place).not.toBe(other);
  });

  test("S41.2 money of two different kinds is added", () => {
    const lines = [test_(1, { amountPaise: 600_000 }), test_(2)];
    const point = (checkId: CheckId, id: string, paise: number) => ({
      ...run({ lines: [test_(1), test_(2)] }).findings[0]!,
      checkId,
      lineIds: ["1.1"],
      perLine: { [id]: paise },
      atStakePaise: paise,
    });
    expect(
      amountInQuestion(
        [point("RM-02", "1.1", 300_000), point("LOS-01", "1.1", 200_000)],
        lines,
      ),
    ).toBe(500_000);
  });

  test("S41.6 a rate that could not be read is said so", () => {
    const lines = [
      medicine(1, 1000),
      medicine(2, 1000, { ratePaise: null, unreadFigures: ["rate"] }),
    ];
    expect(run({ lines }).notRun).toContainEqual(
      expect.objectContaining({ checkId: "RX-03", reason: "figure_not_read" }),
    );
  });
});

describe("found by the third review", () => {
  test("S41.2 a day that is also dated after discharge is counted once", () => {
    const lines = [1, 2, 3, 4, 5, 6].map((from) =>
      line({
        at: from,
        section: "Room charges",
        category: "room",
        itemId: "general-ward-bed",
        perDay: true,
        text: "General Ward Bed Charges",
        from: `2026-03-0${from}`,
        to: `2026-03-0${from}`,
        qtyMilli: 1000,
        ratePaise: 300_000,
        amountPaise: 300_000,
      }),
    );
    const { findings } = run({
      lines,
      admitted: "2026-03-01",
      discharged: "2026-03-05",
    });
    expect(findings.map(({ checkId }) => checkId).sort()).toEqual([
      "LOS-01",
      "LOS-03",
    ]);
    expect(amountInQuestion(findings, lines)).toBe(300_000);
  });

  test("S41.6 S41.10 repeated rows with no quantity or rate are listed", () => {
    const bare = (at: number) => test_(at, { qtyMilli: null, ratePaise: null });
    const { findings, notRun } = run({ lines: [bare(1), bare(2)] });
    expect(findings).toEqual([]);
    expect(notRun).toContainEqual(
      expect.objectContaining({ checkId: "DUP-01", reason: "not_printed" }),
    );
  });

  test("S40.2 the same item of two batches is no repeat", () => {
    const lines = [test_(1, { mrpPaise: 1000 }), test_(2, { mrpPaise: 1100 })];
    expect(of({ lines }, "DUP-01")).toEqual([]);
  });
});
