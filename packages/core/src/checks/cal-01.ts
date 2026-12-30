import { quantity, rupees } from "../show";
import { lessOptions, nothing, placeOf } from "./shared";
import type { Check, CheckBill, CheckLine, Reason } from "./types";

/** Q21: decided by the founder. No tax on a bill is above this share, so more than it cannot be tax. */
const mostTax = 28;

/** Every way in which a row with a quantity and rate can add up. "unread": it has a discount or tax that is no figure. */
export function waysOf(line: CheckLine, { totals }: CheckBill) {
  const due = Math.round((line.qtyMilli! * line.ratePaise!) / 1000);
  const offs = lessOptions(line.discount, due);
  // With a discount on the total, a line discount may not be taken off yet.
  const befores = (offs ?? [0]).map((off) => due - off);
  if (line.discount && totals.discount !== undefined) befores.push(due);
  const ways = befores.flatMap((base) => [
    base,
    ...(lessOptions(line.tax, base) ?? []).map((tax) => base + tax),
  ]);
  const unread = offs === null || lessOptions(line.tax, due) === null;
  return { due, ways, unread };
}

/** CAL-01: quantity x rate, less the discount of the line, plus its tax, against the amount. */
export const cal01: Check = (bill, { allowancePaise }) => {
  const result = nothing();
  const unchecked = new Map<Reason, CheckLine[]>();
  const skip = (reason: Reason, line: CheckLine) =>
    unchecked.set(reason, [...(unchecked.get(reason) ?? []), line]);
  for (const line of bill.lines) {
    const { qtyMilli, ratePaise, amountPaise } = line;
    if (qtyMilli === null || ratePaise === null || amountPaise === null) {
      const printed =
        amountPaise === null ||
        line.unreadFigures.some((name) => name !== "mrp");
      skip(printed ? "figure_not_read" : "not_printed", line);
      continue;
    }
    // It may be a discount or a tax.
    if (line.unplaced) {
      skip("unplaced_figure", line);
      continue;
    }
    const { due, ways, unread } = waysOf(line, bill);
    // Q10: decided by the founder. Nothing is asked about a return. It is money given back, and the sentence speaks of a charge.
    if (amountPaise < 0 || due < 0) continue;
    if (ways.some((way) => Math.abs(amountPaise - way) <= allowancePaise))
      continue;
    if (unread) {
      skip("figure_not_read", line);
      continue;
    }
    const most = Math.max(...ways);
    if (amountPaise - most <= allowancePaise) continue;
    // Q21: decided by the founder. Where the bill has tax that is not read, what stands above the sum can be tax.
    if (
      bill.taxUnclear &&
      amountPaise - most <= (most * mostTax) / 100 + allowancePaise
    ) {
      skip("totals_unclear", line);
      continue;
    }
    result.found.push({
      group: line.itemId ?? line.text,
      lineIds: [line.id],
      perLine: { [line.id]: amountPaise - most },
      atStakePaise: amountPaise - most,
      template: most === due ? "quantityRate" : "quantityRateLess",
      values: {
        place: placeOf(line),
        qty: quantity(qtyMilli),
        rate: rupees(ratePaise),
        due: rupees(most),
        amount: rupees(amountPaise),
      },
    });
  }
  for (const [reason, lines] of unchecked)
    result.notRun.push({
      reason,
      pages: [...new Set(lines.map(({ page }) => page))],
      lineIds: lines.map(({ id }) => id),
    });
  return result;
};
