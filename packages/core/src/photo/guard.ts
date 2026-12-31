import { waysOf } from "../checks/cal-01";
import type { CheckBill, CheckLine } from "../checks/types";
import { dueOf, groupsOf, sumOf } from "./groups";
import type { SeenPage, SeenRow } from "./types";
import { isReadTwice, isTrusted } from "./votes";

// Both readers of the phone look at one photo, so one smudge can mislead both. If one small misread would explain why a
// row does not add up, the row is no point yet.

/** What one slip can make of a figure as it is printed: a digit wrong, lost or added, or a point in another place. */
export function slipsOf(value: number, decimals: 2 | 3): number[] {
  const scale = 10 ** decimals;
  // Money has its two decimals on paper, and a quantity only those that it needs.
  const text =
    decimals === 2 ? (value / scale).toFixed(2) : String(value / scale);
  const digits = "0123456789";
  const texts = [...text].flatMap((sign, i) => {
    const [before, after] = [text.slice(0, i), text.slice(i + 1)];
    const added = [...digits].map((digit) => before + digit + sign + after);
    return sign === "."
      ? added
      : [
          ...added,
          before + after,
          ...[...digits].map((digit) => before + digit + after),
        ];
  });
  for (const digit of digits) texts.push(text + digit);
  const read = texts.flatMap((one) =>
    /^\d+(\.\d*)?$|^\.\d+$/.test(one) ? [Math.round(Number(one) * scale)] : [],
  );
  const shifted = [10, 100, 1000].flatMap((by) => [value * by, value / by]);
  return [...new Set([...read, ...shifted])].filter(
    (one) => Number.isInteger(one) && one > 0 && one !== value,
  );
}

/** The rows of its group come to a printed total that two readings agree on, with this amount as it is printed. */
export function isInTotal(pages: SeenPage[], row: SeenRow): boolean {
  const group = groupsOf(pages).find(({ rows }) => rows.includes(row));
  const [total] = group?.totals ?? [];
  return (
    !!group &&
    !!total &&
    !group.blocked &&
    isReadTwice(total.figure) &&
    total.figure.readAs === undefined &&
    group.between.every(({ figure }) => isReadTwice(figure)) &&
    group.rows.every(({ figures }) => isTrusted(figures.amount)) &&
    dueOf(group) === sumOf(group.rows)
  );
}

/**
 * What a point of CAL-01 on a photo still needs. "drop": a slip of the quantity or rate explains it, and the same slip
 * can be in both readings. "confirm": a slip of the amount does, and no total speaks for the amount.
 * F5 Q9: answered by the founder on 30 December 2026. Then AI has to read the same amount once more before anything is shown.
 */
export function guard(
  bill: CheckBill,
  line: CheckLine,
  row: SeenRow,
  pages: SeenPage[],
  allowance: number,
): "show" | "drop" | "confirm" {
  const { qtyMilli, ratePaise, amountPaise } = line;
  const works = (changes: Partial<CheckLine>) => {
    const changed = { ...line, ...changes };
    return waysOf(changed, bill).ways.some(
      (way) => Math.abs(changed.amountPaise! - way) <= allowance,
    );
  };
  const isRead = (name: "qty" | "rate" | "amount") =>
    row.figures[name]?.trust !== "corrected";
  if (
    (isRead("qty") &&
      slipsOf(qtyMilli!, 3).some((qtyMilli) => works({ qtyMilli }))) ||
    (isRead("rate") &&
      slipsOf(ratePaise!, 2).some((ratePaise) => works({ ratePaise })))
  )
    return "drop";
  const bySlip =
    isRead("amount") &&
    slipsOf(amountPaise!, 2).some((amountPaise) => works({ amountPaise }));
  return bySlip && !isInTotal(pages, row) ? "confirm" : "show";
}
