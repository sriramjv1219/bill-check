import { cannot, nothing, placeOf, sum } from "./shared";
import {
  byTheDay,
  daysOf,
  hasBaby,
  isCharged,
  isReturn,
  isRoom,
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
  // The rows of a mother and her baby cannot be told apart, and would be added up.
  if (hasBaby(bill.lines.filter((line) => isRoom(line) && isCharged(line))))
    return cannot("totals_unclear");
  const left: [Reason, CheckLine][] = [];
  for (const item of new Set(daily.map(({ itemId }) => itemId!))) {
    const lines = daily.filter(({ itemId }) => itemId === item);
    // A charge under a second name can be a fee, and no day of the daily charge.
    const names = new Set(lines.map(({ text }) => text.toLowerCase()));
    if (
      lines.some(isReturn) ||
      names.size > 1 ||
      // The mother's room is not always known as one. With a newborn, two rows of a charge can be of two patients.
      (lines.length > 1 && speaksOfNewborn(bill))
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
