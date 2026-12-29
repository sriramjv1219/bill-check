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
