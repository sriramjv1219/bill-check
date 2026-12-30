import { describe, expect, test } from "vitest";
import { rulesFile } from "./rules";
import { runChecks } from "./run";
import { emptyBill, line } from "./test-bill";
import type { CheckBill, CheckId, CheckLine } from "./types";

// The stay is 1 to 6 March 2026: five nights.

function run(id: CheckId, changes: Partial<CheckBill>) {
  const { findings, notRun } = runChecks(emptyBill(changes), rulesFile);
  return {
    found: findings.filter(({ checkId }) => checkId === id),
    reasons: notRun
      .filter(({ checkId }) => checkId === id)
      .map(({ reason }) => reason),
  };
}

const date = (day: number) => `2026-03-0${day}`;
function room(
  at: number,
  itemId: string,
  days: number,
  from: number,
  to: number,
  ratePaise = 500_000,
): CheckLine {
  return line({
    at,
    section: "Room charges",
    category: itemId === "icu-bed" ? "icu" : "room",
    itemId,
    perDay: true,
    text: itemId,
    from: date(from),
    to: date(to),
    qtyMilli: days * 1000,
    ratePaise,
    amountPaise: days * ratePaise,
  });
}
const nursing = (days: number, changes: Partial<CheckLine> = {}) =>
  line({
    at: 9,
    category: "nursing",
    itemId: "nursing-charge-per-day",
    perDay: true,
    text: "Nursing Charge per day",
    qtyMilli: days * 1000,
    ratePaise: 80_000,
    amountPaise: days * 80_000,
    ...changes,
  });
const ward = "private-ward-bed";

describe("LOS-01", () => {
  test("S39.1 S39.2 more room days than nights and one is worth asking", () => {
    const [point] = run("LOS-01", { lines: [room(1, ward, 7, 1, 6)] }).found;
    expect(point).toMatchObject({
      class: "worth_asking",
      atStakePaise: 500_000,
    });
    expect(run("LOS-01", { lines: [room(1, ward, 6, 1, 6)] }).found).toEqual(
      [],
    );
  });

  test("S39.3 both rooms on the day of a move give nothing", () => {
    const lines = [room(1, "icu-bed", 2, 1, 3), room(2, ward, 4, 3, 6)];
    expect(run("LOS-01", { lines }).found).toEqual([]);
    expect(run("ROOM-OVERLAP", { lines }).found).toEqual([]);
  });

  test("S39.4 no discharge date, or hours, give could not check", () => {
    const lines = [room(1, ward, 7, 1, 6)];
    expect(run("LOS-01", { lines, discharged: null })).toEqual({
      found: [],
      reasons: ["dates_unknown"],
    });
    expect(run("LOS-01", { lines: [{ ...lines[0]!, unit: "hrs" }] })).toEqual({
      found: [],
      reasons: ["hours"],
    });
    // A figure far above the stay can be hours, with no unit printed.
    expect(run("LOS-01", { lines: [room(1, "icu-bed", 48, 1, 3)] })).toEqual({
      found: [],
      reasons: ["hours"],
    });
  });

  test("S39.5 an interim bill runs to the bill date", () => {
    const lines = [room(1, ward, 5, 1, 5)];
    const interim = { billType: "interim", discharged: null } as const;
    expect(
      run("LOS-01", { lines, ...interim, billDate: date(3) }).found,
    ).toHaveLength(1);
    expect(run("LOS-01", { lines, ...interim }).reasons).toEqual([
      "dates_unknown",
    ]);
  });
});

describe("LOS-03", () => {
  const dated = (at: number, day: number) =>
    line({ at, from: date(day), to: null, amountPaise: 10_000 });

  test("S39.1 a charge dated after discharge is worth asking", () => {
    const lines = [dated(1, 2), dated(2, 3), dated(3, 8)];
    const { found } = run("LOS-03", { lines });
    expect(found).toHaveLength(1);
    expect(found[0]).toMatchObject({
      class: "worth_asking",
      atStakePaise: 10_000,
    });
  });

  test("S39.4 where most charges stand outside, the dates of the stay are doubted", () => {
    const lines = [dated(1, 7), dated(2, 8), dated(3, 2)];
    expect(run("LOS-03", { lines })).toEqual({
      found: [],
      reasons: ["dates_unknown"],
    });
  });
});

describe("RM-02", () => {
  test("S39.1 the same room at two rates is worth asking", () => {
    const lines = [room(1, ward, 2, 1, 2), room(2, ward, 3, 3, 5, 600_000)];
    expect(run("RM-02", { lines }).found[0]).toMatchObject({
      class: "worth_asking",
      atStakePaise: 300_000,
    });
  });

  test("S39.1 two kinds of room, or names that say no kind, give nothing", () => {
    for (const lines of [
      [room(1, ward, 2, 1, 2), room(2, "icu-bed", 3, 3, 5, 900_000)],
      [room(1, "room-rent", 4, 1, 4), room(2, "room-rent", 4, 1, 4, 100_000)],
    ])
      expect(run("RM-02", { lines }).found).toEqual([]);
  });
});

describe("ROOM-OVERLAP", () => {
  test("S39.1 two rooms on one night, above the nights, is worth asking", () => {
    const lines = [room(1, "icu-bed", 2, 1, 2), room(2, ward, 5, 2, 6)];
    expect(run("ROOM-OVERLAP", { lines }).found[0]).toMatchObject({
      class: "worth_asking",
      atStakePaise: 500_000,
      lineIds: ["1.1", "1.2"],
    });
  });

  test("S39.4 a quantity that fits neither reading of the dates is not checked", () => {
    const lines = [room(1, "icu-bed", 2, 1, 2), room(2, ward, 4, 2, 3)];
    expect(run("ROOM-OVERLAP", { lines })).toEqual({
      found: [],
      reasons: ["dates_unknown"],
    });
  });
});

describe("DAILY-EXCESS", () => {
  test("S39.1 nursing on two days more than the nights is worth asking", () => {
    expect(run("DAILY-EXCESS", { lines: [nursing(8)] }).found[0]).toMatchObject(
      { class: "worth_asking", atStakePaise: 160_000 },
    );
    expect(run("DAILY-EXCESS", { lines: [nursing(6)] }).found).toEqual([]);
  });

  test("S39.4 half days are not counted, and meals are not days", () => {
    expect(
      run("DAILY-EXCESS", { lines: [nursing(12, { unit: "half days" })] }),
    ).toEqual({ found: [], reasons: ["hours"] });
    const meals = nursing(9, {
      category: "diet",
      itemId: "diet-charge-per-day",
      text: "Meals",
    });
    expect(run("DAILY-EXCESS", { lines: [meals] }).found).toEqual([]);
  });

  test("Q12 a diet charge can count meals, so it is not checked", () => {
    const diet = nursing(10, {
      category: "diet",
      itemId: "diet-charge-per-day",
      text: "Diet Charges",
    });
    expect(run("DAILY-EXCESS", { lines: [diet] })).toEqual({
      found: [],
      reasons: [],
    });
  });

  test("Q12 the day of a move can be charged in both rooms", () => {
    const icu = (days: number, ratePaise = 150_000) =>
      nursing(days, { at: 3, ratePaise });
    const onWard = (days: number) => nursing(days, { at: 4 });
    const rooms = [room(1, "icu-bed", 2, 1, 3), room(2, ward, 3, 3, 6)];
    // Seven days in five nights: the rates say that there was a move, or the rooms do.
    for (const lines of [
      [icu(3), onWard(4)],
      [...rooms, icu(3, 80_000), onWard(4)],
    ])
      expect(run("DAILY-EXCESS", { lines }).found).toEqual([]);
    // One day more than the move explains. Without a move, or on one row, the seventh day is asked about.
    for (const lines of [
      [icu(3), onWard(5)],
      [...rooms, nursing(7)],
      [icu(3, 80_000), onWard(4)],
    ])
      expect(run("DAILY-EXCESS", { lines }).found[0]).toMatchObject({
        atStakePaise: 80_000,
      });
  });

  test("Q12 a move back, and one room name at two rates, are moves too", () => {
    const back = [
      room(1, "icu-bed", 2, 1, 3),
      room(2, ward, 1, 3, 4),
      room(3, "icu-bed", 2, 4, 6),
    ];
    const perRate = (days: number) => [
      nursing(days, { at: 4, ratePaise: 150_000 }),
      nursing(3, { at: 5 }),
    ];
    const rent = [
      room(1, "room-rent", 2, 1, 3, 1_200_000),
      room(2, "room-rent", 3, 3, 6),
    ];
    const perRoom = (days: number) => [
      nursing(3, { at: 4 }),
      nursing(days, { at: 5 }),
    ];
    for (const lines of [
      [...back, ...perRate(5)],
      [...rent, ...perRoom(4)],
    ])
      expect(run("DAILY-EXCESS", { lines }).found).toEqual([]);
    for (const lines of [
      [...back, ...perRate(6)],
      [...rent, ...perRoom(5)],
    ])
      expect(run("DAILY-EXCESS", { lines }).found).toHaveLength(1);
  });
});

describe("DAILY-EXCESS with a newborn", () => {
  const baby = room(2, "nicu-bed", 5, 1, 6);
  const rows = [nursing(5, { at: 3 }), nursing(5, { at: 4, section: "NICU" })];

  test("does not add the mother's and the baby's days together", () => {
    const lines = [room(1, ward, 5, 1, 6), baby, ...rows];
    expect(run("DAILY-EXCESS", { lines })).toEqual({
      found: [],
      reasons: ["totals_unclear"],
    });
  });

  test("still runs for a baby who is the only patient", () => {
    const one = nursing(10, { at: 3, section: "NICU" });
    expect(run("DAILY-EXCESS", { lines: [baby, one] }).found).toHaveLength(1);
  });

  test("does not add them where the mother's room is not known as one", () => {
    for (const other of [
      line({ at: 1, text: "Maternity Suite", category: "admin_other" }),
      line({ at: 1, text: "Baby Cot", category: "admin_other" }),
    ])
      expect(run("DAILY-EXCESS", { lines: [other, baby, ...rows] })).toEqual({
        found: [],
        reasons: ["totals_unclear"],
      });
    const cot = line({ at: 1, text: "Baby Cot", category: "admin_other" });
    expect(run("DAILY-EXCESS", { lines: [cot, ...rows] }).found).toEqual([]);
  });
});

describe("found by review", () => {
  test("S39.1 a date far from the stay, such as an expiry date, is no charge date", () => {
    const lines = [
      line({ from: date(2), to: null }),
      line({ at: 2, from: date(3), to: null }),
      line({ at: 3, from: "2027-08-31", to: null }),
    ];
    expect(run("LOS-03", { lines })).toEqual({
      found: [],
      reasons: ["dates_unknown"],
    });
  });

  test("S39.1 a free day, a part day at half rate or an hourly row is no second rate", () => {
    const full = room(1, ward, 4, 1, 4);
    for (const other of [
      room(2, ward, 1, 5, 5, 0),
      room(2, ward, 1, 5, 5, 250_000),
      { ...room(2, ward, 6, 5, 5, 20_000), unit: "hrs" },
    ]) {
      const lines = [full, other];
      expect(run("RM-02", { lines }).found).toEqual([]);
    }
    const free = [room(1, ward, 6, 1, 6), room(2, ward, 1, 6, 6, 0)];
    expect(run("LOS-01", { lines: free }).found).toEqual([]);
  });

  test("S39.1 a second name of a room, on the same days, is not compared", () => {
    const lines = [
      { ...room(1, "icu-bed", 3, 1, 3, 800_000), text: "ICU Bed Charges" },
      { ...room(2, "icu-bed", 3, 1, 3, 150_000), text: "ICU Charges" },
      room(3, ward, 3, 4, 6, 200_000),
    ];
    expect(run("RM-02", { lines }).found).toEqual([]);
    expect(run("LOS-01", { lines })).toEqual({
      found: [],
      reasons: ["totals_unclear"],
    });
  });

  test("S39.4 shifts and visits are not days", () => {
    for (const unit of ["shifts", "visits"])
      expect(run("DAILY-EXCESS", { lines: [nursing(12, { unit })] })).toEqual({
        found: [],
        reasons: ["hours"],
      });
  });

  test("S39.1 the two rows that are named are of two rooms", () => {
    const lines = [
      room(1, ward, 1, 1, 1, 200_000),
      room(2, ward, 1, 2, 2, 200_000),
      room(3, ward, 1, 5, 5, 200_000),
      room(4, ward, 1, 6, 6, 200_000),
      room(5, "icu-bed", 1, 2, 2),
      room(6, "icu-bed", 1, 3, 3),
      room(7, "icu-bed", 1, 4, 4),
      room(8, "icu-bed", 1, 5, 5),
    ];
    const [point] = run("ROOM-OVERLAP", { lines }).found;
    expect(point!.cases[0]!.values).toMatchObject({
      place: "Page 1, row 2",
      other: "Page 1, row 5",
    });
  });

  test("S41.6 room days with no rate are listed, not dropped", () => {
    const lines = [{ ...room(1, ward, 9, 1, 6), ratePaise: null }];
    expect(run("LOS-01", { lines }).reasons).toEqual(["not_printed"]);
    expect(
      run("DAILY-EXCESS", { lines: [nursing(9, { ratePaise: null })] }).reasons,
    ).toEqual(["not_printed"]);
  });

  test("S41.6 the same page twice stops every check", () => {
    const changes = { repeatedPages: true, lines: [room(1, ward, 9, 1, 6)] };
    expect(run("LOS-01", changes)).toEqual({
      found: [],
      reasons: ["repeated_page"],
    });
  });
});

describe("found by the second review", () => {
  const named = (line: CheckLine, text: string) => ({ ...line, text });
  const fee = [
    named(room(1, "icu-bed", 3, 1, 3, 800_000), "ICU Bed Charges"),
    named(room(2, "icu-bed", 2, 2, 3, 150_000), "ICU Charges"),
    room(3, ward, 3, 3, 5, 200_000),
  ];

  test("S39.1 a room under two names is compared by none of the room checks", () => {
    for (const lines of [fee, fee.map((one) => ({ ...one, from: null }))])
      for (const id of ["LOS-01", "RM-02", "ROOM-OVERLAP"] as const)
        expect(run(id, { lines }).found, id).toEqual([]);
  });

  test("S39.4 an hourly row with no unit is no day rate", () => {
    const lines = [
      room(1, "icu-bed", 3, 1, 3, 800_000),
      room(2, "icu-bed", 48, 4, 5, 40_000),
    ];
    expect(run("RM-02", { lines }).found).toEqual([]);
  });

  test("S39.1 a free row is no day that is charged", () => {
    for (const free of [{ amountPaise: 0 }, { amountPaise: 0, ratePaise: 0 }])
      expect(
        run("DAILY-EXCESS", {
          lines: [nursing(6), nursing(1, { at: 10, ...free })],
        }).found,
      ).toEqual([]);
    const lines = [
      room(1, "icu-bed", 3, 1, 3),
      room(2, ward, 3, 4, 6),
      { ...room(3, ward, 1, 2, 2), amountPaise: 0 },
    ];
    expect(run("ROOM-OVERLAP", { lines }).found).toEqual([]);
  });

  test("S39.1 one dear day among usual days is still a change of rate", () => {
    const lines = [1, 2, 3, 4, 5].map((at) =>
      room(at, ward, 1, at, at, at === 4 ? 400_000 : 200_000),
    );
    expect(run("RM-02", { lines }).found).toHaveLength(1);
  });

  test("S39.4 a unit of days with a full stop is days", () => {
    const lines = [{ ...room(1, ward, 9, 1, 6), unit: "Days." }];
    expect(run("LOS-01", { lines }).found).toHaveLength(1);
  });
});

describe("found by the third review", () => {
  test("S39.1 half days at either end of a stay are no change of rate", () => {
    for (const rates of [
      [500_000, 250_000],
      [250_000, 500_000, 250_000],
    ]) {
      const lines = rates.map((rate, i) =>
        room(i + 1, ward, 1, i + 1, i + 1, rate),
      );
      expect(run("RM-02", { lines }).found).toEqual([]);
    }
  });

  test("S39.1 a baby's intensive care beside the mother's room is not added to it", () => {
    const lines = [room(1, ward, 6, 1, 6), room(2, "nicu-bed", 3, 1, 3)];
    for (const id of ["LOS-01", "ROOM-OVERLAP"] as const)
      expect(run(id, { lines })).toEqual({
        found: [],
        reasons: ["totals_unclear"],
      });
  });

  test("S39.1 a fee under another name of a daily charge is not added to it", () => {
    const lines = [nursing(6), nursing(1, { at: 10, text: "Nursing Fee" })];
    expect(run("DAILY-EXCESS", { lines })).toEqual({
      found: [],
      reasons: ["totals_unclear"],
    });
  });

  test("S41.6 rooms with no rate on the shared night are listed", () => {
    const lines = [
      room(1, "icu-bed", 2, 1, 2),
      { ...room(2, ward, 5, 2, 6), ratePaise: null },
    ];
    expect(run("ROOM-OVERLAP", { lines }).reasons).toEqual(["not_printed"]);
  });
});
