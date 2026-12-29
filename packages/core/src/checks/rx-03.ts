import { rupees } from "../show";
import { nameOf, nothing, placeOf, returnedOn } from "./shared";
import type { Check, CheckLine, Reason } from "./types";
import { unchecked } from "./stay";

/** A form before the name, or a strength in it, such as "Inj Monocef 1g". */
const namesMedicine =
  /^\W*(inj|tab|cap|syp|syrup|oint|iv|drops?|neb)\b|\d\s*(mg|mcg|ml|gm|g|iu)\b/i;

/**
 * RX-03: the same medicine at different rates. Only rows with the same printed name are compared: two brands of one
 * medicine can cost different amounts.
 */
export const rx03: Check = (bill, { allowancePercent }) => {
  const result = nothing();
  const returned = returnedOn(bill.lines);
  // Only a row that names a medicine: "Pharmacy Charges" on two days is two different things.
  const medicines = bill.lines.filter(
    (line) =>
      line.category === "medicines" &&
      (line.drug !== null || namesMedicine.test(line.text)) &&
      line.amountPaise !== 0,
  );
  const left: [Reason, CheckLine][] = [];
  for (const name of new Set(medicines.map(nameOf))) {
    const lines = medicines.filter((line) => nameOf(line) === name);
    if (lines.length < 2 || lines.some(returned)) continue;
    for (const line of lines)
      if (line.ratePaise === null)
        left.push([
          line.unreadFigures.includes("rate")
            ? "figure_not_read"
            : "not_printed",
          line,
        ]);
    const rated = lines.filter((line) => (line.ratePaise ?? 0) > 0);
    const above = (one: number, other: number) =>
      one * 100 > other * (100 + allowancePercent);
    // What one unit came to, after any discount on the row.
    const paid = ({ amountPaise, qtyMilli, ratePaise }: CheckLine) =>
      amountPaise !== null && qtyMilli
        ? Math.round((amountPaise * 1000) / qtyMilli)
        : ratePaise!;
    // Another MRP is another batch or pack, so each is compared with the cheapest of its own.
    for (const mrp of new Set(rated.map(({ mrpPaise }) => mrpPaise))) {
      const batch = rated.filter(({ mrpPaise }) => mrpPaise === mrp);
      const low = batch.reduce((a, b) => (b.ratePaise! < a.ratePaise! ? b : a));
      const higher = batch.filter(
        (line) =>
          above(line.ratePaise!, low.ratePaise!) &&
          above(paid(line), paid(low)) &&
          // Three times the rate is another pack.
          line.ratePaise! < low.ratePaise! * 3,
      );
      for (const line of higher) {
        const dearer = Math.min(
          line.ratePaise! - low.ratePaise!,
          paid(line) - paid(low),
        );
        const stake = Math.round(((line.qtyMilli ?? 1000) * dearer) / 1000);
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
  }
  result.notRun.push(...unchecked(left));
  return result;
};
