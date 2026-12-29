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

  test("S40.2 a name that says more, or nothing charged, gives nothing", () => {
    for (const line of [
      test_(1, { text: "Miscellaneous - Oxygen mask" }),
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
