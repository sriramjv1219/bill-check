import type { TotalName } from "../schema";

export type Totals<T> = Partial<Record<TotalName, T>>;

/**
 * Gives each printed total its meaning, from the order they are printed in. Several discounts are added up, unless the
 * bill prints one for all.
 */
export function settle<T>(
  found: { name: TotalName; value: T; part?: true }[],
  add: (a: T, b: T) => T,
): Totals<T> {
  const totals: Totals<T> = {};
  let second: T | undefined;
  let afterCredit: T | undefined;
  let parts: T | undefined;
  for (const { name, value, part } of found)
    if (part) parts = parts === undefined ? value : add(parts, value);
    else if (name === "gross" && totals.gross !== undefined) second ??= value;
    else if (name === "net" && totals.credited !== undefined)
      afterCredit ??= value;
    else totals[name] ??= value;
  if (parts !== undefined) totals.discount ??= parts;
  // "Gross" and "Grand total" on one bill are two totals. The second is what has to be paid, if nothing else says it.
  // A "Net payable" below the advance is then what is left of it.
  if (second !== undefined && totals.net === undefined) {
    totals.net = second;
    if (afterCredit !== undefined) totals.balance ??= afterCredit;
  } else if (afterCredit !== undefined) totals.net ??= afterCredit;
  return totals;
}
