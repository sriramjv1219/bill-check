import { cannot, nothing, placeOf, sum } from "./shared";
import {
  byTheDay,
  daysOf,
  isCharged,
  isOnlyBaby,
  isReturn,
  overLines,
  speaksOfNewborn,
  stayOf,
  unchecked,
} from "./stay";
import type { Check, CheckLine, Reason } from "./types";

/** DAILY-EXCESS: a charge for each day, on more days than the nights of the stay and one. */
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
    const extra = days - (stay.nights + 1);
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
