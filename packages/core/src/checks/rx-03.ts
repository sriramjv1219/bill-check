import { rupees } from "../show";
import { nameOf, nothing, placeOf, returnedNames } from "./shared";
import type { Check, CheckLine, Reason } from "./types";
import { unchecked } from "./stay";

/**
 * RX-03: the same medicine at different rates. Only rows with the same printed name are compared: two brands of one
 * medicine can cost different amounts.
 */
export const rx03: Check = (bill, { allowancePercent }) => {
  const result = nothing();
  const returned = returnedNames(bill.lines);
  // Only a row that names a medicine: "Pharmacy Charges" on two days is two different things.
  const medicines = bill.lines.filter(
    (line) =>
      line.category === "medicines" &&
      line.drug !== null &&
      line.amountPaise !== 0,
  );
  const left: [Reason, CheckLine][] = [];
  for (const name of new Set(medicines.map(nameOf))) {
    const lines = medicines.filter((line) => nameOf(line) === name);
    if (lines.length < 2 || returned.has(name)) continue;
    for (const line of lines)
      if (line.ratePaise === null) left.push(["not_printed", line]);
    const rated = lines.filter((line) => (line.ratePaise ?? 0) > 0);
    if (!rated.length) continue;
    const low = rated.reduce((a, b) => (b.ratePaise! < a.ratePaise! ? b : a));
    const above = (one: number, other: number) =>
      one * 100 > other * (100 + allowancePercent);
    // What one unit came to, after any discount on the row.
    const paid = ({ amountPaise, qtyMilli, ratePaise }: CheckLine) =>
      amountPaise !== null && qtyMilli
        ? (amountPaise * 1000) / qtyMilli
        : ratePaise!;
    const higher = rated.filter(
      (line) =>
        above(line.ratePaise!, low.ratePaise!) &&
        above(paid(line), paid(low)) &&
        // Three times the rate is another pack. Another MRP is another batch or pack.
        line.ratePaise! < low.ratePaise! * 3 &&
        (line.mrpPaise === null ||
          low.mrpPaise === null ||
          line.mrpPaise === low.mrpPaise),
    );
    for (const line of higher) {
      const stake = Math.round(
        ((line.qtyMilli ?? 1000) * (line.ratePaise! - low.ratePaise!)) / 1000,
      );
      result.found.push({
        group: name,
        lineIds: [low.id, line.id],
        perLine: { [line.id]: stake },
        atStakePaise: stake,
        template: "medicineRates",
        values: {
          place: placeOf(line),
          item: line.text,
          high: rupees(line.ratePaise!),
          low: rupees(low.ratePaise!),
          other: placeOf(low),
        },
      });
    }
  }
  result.notRun.push(...unchecked(left));
  return result;
};
