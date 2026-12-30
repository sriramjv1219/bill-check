import type { Category } from "../categories";
import { rupees } from "../show";
import { nothing, placeOf, returnedOn } from "./shared";
import type { Check, CheckLine, Reason } from "./types";

/** RX-01 and CON-04: a rate above the MRP printed beside it. */
export const overMrp =
  (category: Category): Check =>
  (bill, { allowancePaise }) => {
    const result = nothing();
    const lines = bill.lines.filter((line) => line.category === category);
    if (!lines.length) return result;
    // A bill with no MRP at all says so once.
    if (
      !bill.lines.some(
        (line) => line.mrpPaise !== null || line.unreadFigures.includes("mrp"),
      )
    )
      return {
        found: [],
        notRun: [{ reason: "not_printed", pages: [], lineIds: [] }],
      };
    const unchecked = new Map<Reason, CheckLine[]>();
    const skip = (reason: Reason, line: CheckLine) =>
      unchecked.set(reason, [...(unchecked.get(reason) ?? []), line]);
    // What was given back is taken off elsewhere, so nothing is claimed for a medicine or item with a return.
    // A return can stand under a heading of its own, such as "Sales Return".
    const named = returnedOn(bill.lines);
    const returnedIds = new Set(
      lines
        .filter(({ amountPaise }) => (amountPaise ?? 0) < 0)
        .flatMap(({ itemId }) => itemId ?? []),
    );
    for (const line of lines) {
      if (named(line) || returnedIds.has(line.itemId ?? "")) {
        skip("totals_unclear", line);
        continue;
      }
      const { mrpPaise: mrp, ratePaise: rate, qtyMilli, amountPaise } = line;
      if (mrp === null || rate === null || mrp <= 0) {
        const unread = line.unreadFigures.some(
          (name) => name === "mrp" || name === "rate",
        );
        skip(unread ? "figure_not_read" : "not_printed", line);
        continue;
      }
      if (rate - mrp <= allowancePaise) continue;
      const times = (paise: number) =>
        Math.round(((qtyMilli ?? 1000) * paise) / 1000);
      // A discount on the line can bring what is charged back to the MRP.
      if (
        amountPaise !== null &&
        qtyMilli !== null &&
        amountPaise <= times(mrp)
      )
        continue;
      const pack = rate >= 3 * mrp;
      // No more is at stake than what is charged above the MRP, after a discount on the line.
      const over = Math.min(
        times(rate - mrp),
        amountPaise !== null && qtyMilli !== null
          ? amountPaise - times(mrp)
          : Infinity,
      );
      result.found.push({
        group: line.itemId ?? line.text,
        lineIds: [line.id],
        perLine: { [line.id]: over },
        atStakePaise: over,
        template: pack ? "overMrpPack" : "overMrp",
        values: { place: placeOf(line), rate: rupees(rate), mrp: rupees(mrp) },
        soft: pack,
      });
    }
    for (const [reason, rows] of unchecked)
      result.notRun.push({
        reason,
        pages: [...new Set(rows.map(({ page }) => page))],
        lineIds: rows.map(({ id }) => id),
      });
    return result;
  };
