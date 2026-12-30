import { cannot, nothing, placeOf, sum } from "./shared";
import {
  byTheDay,
  daysOf,
  isCharged,
  isOnlyBaby,
  isReturn,
  isRoom,
  overLines,
  speaksOfNewborn,
  stayOf,
  unchecked,
} from "./stay";
import type { Check, CheckLine, Reason } from "./types";

/** How often a value is not that of the one before it. */
const changesIn = (values: unknown[]) =>
  values.filter((value, i) => i > 0 && value !== values[i - 1]).length;

/**
 * DAILY-EXCESS: a charge for each day, on more days than the nights of the stay and one. The day of a move can be
 * charged in both rooms, so each move allows one day more.
 */
export const dailyExcess: Check = (bill, { categories = [] }) => {
  const result = nothing();
  const daily = bill.lines.filter(
    (line) =>
      line.perDay &&
      line.itemId !== null &&
      categories.includes(line.category) &&
      byTheDay(line) &&
      isCharged(line),
  );
  if (!daily.length) return result;
  const stay = stayOf(bill);
  if (!stay) return cannot("dates_unknown");
  // The days of a mother and her baby can stand on one row or on several, and cannot be told apart.
  const newborn = speaksOfNewborn(bill);
  const onlyBaby = isOnlyBaby(bill);
  const roomMoves = changesIn(
    bill.lines
      .filter((line) => isRoom(line) && isCharged(line))
      // "Room Rent" at another rate is another room.
      .map(({ itemId, ratePaise }) => `${itemId} ${ratePaise}`),
  );
  const left: [Reason, CheckLine][] = [];
  for (const item of new Set(daily.map(({ itemId }) => itemId!))) {
    const lines = daily.filter(({ itemId }) => itemId === item);
    // A charge under a second name can be a fee, and no day of the daily charge.
    const names = new Set(lines.map(({ text }) => text.toLowerCase()));
    if (
      lines.some(isReturn) ||
      names.size > 1 ||
      (newborn && (lines.length > 1 || !onlyBaby))
    ) {
      left.push(
        ...lines.map((line): [Reason, CheckLine] => ["totals_unclear", line]),
      );
      continue;
    }
    const counted: { line: CheckLine; days: number }[] = [];
    for (const line of lines) {
      const days = daysOf(line, stay.nights);
      if (typeof days === "number") counted.push({ line, days });
      else left.push([days, line]);
    }
    const days = sum(counted.map((one) => one.days));
    // A move shows in the rate, or in the rooms where the charge stands on several rows. One row at one rate shows no
    // day that was charged twice.
    const moves = Math.max(
      counted.length > 1 ? roomMoves : 0,
      changesIn(counted.map(({ line }) => line.ratePaise)),
    );
    const extra = days - (stay.nights + 1 + moves);
    const rates = counted.flatMap(({ line }) => line.ratePaise ?? []);
    if (extra <= 0) continue;
    if (!rates.length) {
      left.push(
        ...counted.map(({ line }): [Reason, CheckLine] => [
          "not_printed",
          line,
        ]),
      );
      continue;
    }
    const of = counted.map(({ line }) => line);
    const atStakePaise = extra * Math.min(...rates);
    result.found.push({
      group: item,
      lineIds: of.map(({ id }) => id),
      perLine: overLines(of, atStakePaise),
      atStakePaise,
      template: "dailyExcess",
      values: {
        place: placeOf(of[0]!),
        item: of[0]!.text,
        days: String(days),
        nights: String(stay.nights),
      },
      soft: bill.datesCorrected,
    });
  }
  result.notRun.push(...unchecked(left));
  return result;
};
