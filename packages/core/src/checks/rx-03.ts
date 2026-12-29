import { rupees } from "../show";
import { nameOf, nothing, placeOf, returnedNames, sum } from "./shared";
import type { Check, CheckLine, Reason } from "./types";
import { unchecked } from "./stay";

/**
 * RX-03: the same medicine at different rates. Only rows with the same printed name are compared: two brands of one
 * medicine can cost different amounts.
 */
export const rx03: Check = (bill, { allowancePercent }) => {
  const result = nothing();
  const returned = returnedNames(bill.lines);
  const medicines = bill.lines.filter((line) => line.category === "medicines");
  const left: [Reason, CheckLine][] = [];
  for (const name of new Set(medicines.map(nameOf))) {
    const lines = medicines.filter((line) => nameOf(line) === name);
    if (lines.length < 2 || returned.has(name)) continue;
    for (const line of lines)
      if (line.ratePaise === null) left.push(["not_printed", line]);
    const rated = lines.filter((line) => (line.ratePaise ?? 0) > 0);
    if (!rated.length) continue;
    const low = rated.reduce((a, b) => (b.ratePaise! < a.ratePaise! ? b : a));
    const higher = rated.filter(
      (line) =>
        line.ratePaise! * 100 > low.ratePaise! * (100 + allowancePercent) &&
        // Three times the rate is another pack. Another MRP is another batch or pack.
        line.ratePaise! < low.ratePaise! * 3 &&
        (line.mrpPaise === null ||
          low.mrpPaise === null ||
          line.mrpPaise === low.mrpPaise),
    );
    if (!higher.length) continue;
    const stake = (line: CheckLine) =>
      Math.round(
        ((line.qtyMilli ?? 1000) * (line.ratePaise! - low.ratePaise!)) / 1000,
      );
    result.found.push({
      group: name,
      lineIds: [low.id, ...higher.map(({ id }) => id)],
      perLine: Object.fromEntries(higher.map((line) => [line.id, stake(line)])),
      atStakePaise: sum(higher.map(stake)),
      template: "medicineRates",
      values: {
        place: placeOf(higher[0]!),
        item: higher[0]!.text,
        high: rupees(higher[0]!.ratePaise!),
        low: rupees(low.ratePaise!),
        other: placeOf(low),
      },
    });
  }
  result.notRun.push(...unchecked(left));
  return result;
};
