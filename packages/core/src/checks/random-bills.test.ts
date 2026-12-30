import { expect, test } from "vitest";
import { runChecks } from "./run";
import { rulesFile } from "./rules";
import { emptyBill, line } from "./test-bill";
import type { CheckBill, CheckLine, RulesFile } from "./types";

// Correct bills made by chance, from a fixed seed, so that a failure can be run again.

function chance(seed: number) {
  let state = seed;
  const next = () => {
    state = (Math.imul(state, 1_664_525) + 1_013_904_223) >>> 0;
    return state / 2 ** 32;
  };
  return {
    int: (from: number, to: number) =>
      from + Math.floor(next() * (to - from + 1)),
    yes: (share = 0.5) => next() < share,
  };
}

const sections = [
  ["Room charges", "room"],
  ["Nursing", "nursing"],
  ["Pharmacy", "medicines"],
  ["Consumables", "consumables"],
  ["Investigations", "laboratory"],
] as const;

const sum = (amounts: number[]) => amounts.reduce((a, b) => a + b, 0);
const share = (of: number, basisPoints: number) =>
  Math.round((of * basisPoints) / 10_000);

function correctBill(seed: number): CheckBill {
  const { int, yes } = chance(seed);
  const onLines = yes(0.3);
  const lines: CheckLine[] = [];
  const subtotals: CheckBill["subtotals"] = [];
  const withSubtotals = yes(0.7);
  for (const [section, category] of sections) {
    if (!yes(0.7) && !(section === "Pharmacy" && !lines.length)) continue;
    const rows: CheckLine[] = [];
    for (let i = int(1, 8); i > 0; i--) {
      const at = lines.length + rows.length + 1;
      const qtyMilli = yes(0.15) ? int(1, 40) * 500 : int(1, 12) * 1000;
      const ratePaise = int(1, 900_000);
      const due = Math.round((qtyMilli * ratePaise) / 1000);
      const percent = int(1, 20) * 100;
      const discount =
        onLines && yes()
          ? yes()
            ? { basisPoints: percent }
            : { paise: share(due, percent) }
          : null;
      const after = discount ? due - share(due, percent) : due;
      const tax = yes(0.2) ? { basisPoints: 500 } : null;
      // A return: money given back.
      const sign = yes(0.05) ? -1 : 1;
      rows.push(
        line({
          at,
          section,
          category,
          qtyMilli: sign * qtyMilli,
          ratePaise,
          mrpPaise: ratePaise + int(0, 5000),
          amountPaise: sign * (after + (tax ? share(after, 500) : 0)),
          discount,
          tax,
        }),
      );
    }
    lines.push(...rows);
    if (withSubtotals)
      subtotals.push({
        section,
        paise: sum(rows.map((row) => row.amountPaise!)),
        page: 1,
      });
  }
  const gross = sum(lines.map((row) => row.amountPaise!));
  const percent = !onLines && yes(0.4) ? int(1, 15) * 100 : null;
  const discount = percent ? share(gross, percent) : 0;
  const tax = yes(0.2) ? share(gross - discount, 500) : 0;
  const before = gross - discount + tax;
  const net = Math.round(before / 100) * 100;
  const receipts = Array.from({ length: int(0, 3) }, (_, i) => ({
    ref: `R${i + 1}`,
    paise: int(1, 50) * 10_000,
  }));
  const credited = sum(receipts.map(({ paise }) => paise));
  return emptyBill({
    lines,
    subtotals,
    totals: {
      gross,
      net,
      ...(percent ? { discount } : {}),
      ...(tax ? { tax } : {}),
      ...(net !== before ? { roundOff: net - before } : {}),
      ...(receipts.length ? { credited, balance: net - credited } : {}),
    },
    discountBasisPoints: percent,
    discountInLines: onLines,
    receipts,
  });
}

const all: RulesFile = {
  ...rulesFile,
  rules: rulesFile.rules.map((rule) => ({ ...rule, setting: "live" })),
};

test("S37.3 S37.5 1,000 random correct bills give no arithmetic finding", () => {
  const arithmetic = /^(CAL|RX-01|CON-04)/;
  const wrong = [];
  for (let seed = 1; seed <= 1000; seed++) {
    const { findings } = runChecks(correctBill(seed), all);
    for (const { checkId, cases } of findings)
      if (arithmetic.test(checkId)) wrong.push({ seed, checkId, cases });
  }
  expect(wrong).toEqual([]);
});

/** A stay with moves between rooms, charged as correct bills charge it. */
function correctStay(seed: number): CheckBill {
  const { int, yes } = chance(seed);
  const nights = int(1, 12);
  const day = (i: number) =>
    new Date(Date.UTC(2026, 2, 1 + i)).toISOString().slice(0, 10);
  const lines: CheckLine[] = [];
  const add = (changes: Partial<CheckLine>) =>
    lines.push(line({ at: lines.length + 1, perDay: true, ...changes }));
  const kinds = ["icu-bed", "private-ward-bed", "semi-private-room"];
  // Whether the last date of a room line is the day of leaving, or the last night.
  const toLeaving = yes();
  for (let from = 0, kind = 0; from < nights; kind++) {
    const count = kind === 2 ? nights - from : int(1, nights - from);
    add({
      section: "Room charges",
      category: kind === 0 ? "icu" : "room",
      itemId: kinds[kind]!,
      from: day(from),
      to: day(from + count - (toLeaving ? 0 : 1)),
      qtyMilli: count * 1000,
      ratePaise: 100_000 * (3 - kind),
      amountPaise: count * 100_000 * (3 - kind),
    });
    from += count;
  }
  // Nursing and diet can count the day of leaving.
  for (const [itemId, category] of [
    ["nursing-charge-per-day", "nursing"],
    ["diet-charge-per-day", "diet"],
  ] as const) {
    const days = nights + int(0, 1);
    add({
      category,
      itemId,
      text: category,
      from: day(0),
      to: day(days - 1),
      qtyMilli: days * 1000,
      ratePaise: 50_000,
      amountPaise: days * 50_000,
    });
  }
  return emptyBill({
    lines,
    admitted: day(0),
    discharged: day(nights),
  });
}

test("S39.3 1,000 random correct stays give no point about days or rooms", () => {
  const wrong = [];
  for (let seed = 1; seed <= 1000; seed++) {
    const { findings } = runChecks(correctStay(seed), all);
    for (const { checkId, cases } of findings)
      wrong.push({ seed, checkId, cases });
  }
  expect(wrong).toEqual([]);
});

/** A stay with moves, also back to a room. Nursing is charged in both rooms on the day of each, and on the last day. */
function stayWithMoves(seed: number): CheckBill {
  const { int, yes } = chance(seed);
  const lines: CheckLine[] = [];
  const add = (changes: Partial<CheckLine>) =>
    lines.push(line({ at: lines.length + 1, perDay: true, ...changes }));
  const kinds = [
    { itemId: "icu-bed", ratePaise: 1_200_000 },
    { itemId: "private-ward-bed", ratePaise: 500_000 },
    { itemId: "room-rent", ratePaise: 400_000 },
    { itemId: "room-rent", ratePaise: 300_000 },
  ];
  const ownRates = yes();
  const care: { days: number; ratePaise: number }[] = [];
  let nights = 0;
  const rooms = int(2, 5);
  for (let i = 0, kind = int(0, 3); i < rooms; i++) {
    const count = int(1, 4);
    const { itemId, ratePaise } = kinds[kind]!;
    add({
      category: kind === 0 ? "icu" : "room",
      itemId,
      text: itemId,
      qtyMilli: count * 1000,
      ratePaise,
      amountPaise: count * ratePaise,
    });
    care.push({
      days: count + 1,
      ratePaise: ownRates ? 150_000 - kind * 20_000 : 80_000,
    });
    nights += count;
    kind = (kind + int(1, 3)) % 4;
  }
  // Some bills add up the days of each rate.
  const perRate = [...new Set(care.map(({ ratePaise }) => ratePaise))].map(
    (ratePaise) => ({
      ratePaise,
      days: care
        .filter((one) => one.ratePaise === ratePaise)
        .reduce((sum, { days }) => sum + days, 0),
    }),
  );
  for (const { days, ratePaise } of perRate.length > 1 && yes()
    ? perRate
    : care)
    add({
      category: "nursing",
      itemId: "nursing-charge-per-day",
      text: "Nursing Charge per day",
      qtyMilli: days * 1000,
      ratePaise,
      amountPaise: days * ratePaise,
    });
  return emptyBill({
    lines,
    admitted: "2026-03-01",
    discharged: new Date(Date.UTC(2026, 2, 1 + nights))
      .toISOString()
      .slice(0, 10),
  });
}

test("Q12 1,000 random stays with moves give no point about nursing, and one day more does", () => {
  const nursing = (bill: CheckBill) =>
    runChecks(bill, all).findings.filter(
      ({ checkId }) => checkId === "DAILY-EXCESS",
    ).length;
  const wrong = [];
  const missed = [];
  for (let seed = 1; seed <= 1000; seed++) {
    const bill = stayWithMoves(seed);
    if (nursing(bill)) wrong.push(seed);
    const last = bill.lines.at(-1)!;
    const more = { ...last, qtyMilli: last.qtyMilli! + 1000 };
    if (!nursing({ ...bill, lines: [...bill.lines.slice(0, -1), more] }))
      missed.push(seed);
  }
  expect({ wrong, missed }).toEqual({ wrong: [], missed: [] });
});
