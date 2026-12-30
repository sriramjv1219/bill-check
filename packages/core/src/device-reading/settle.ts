import type { TotalName } from "../schema";

export type Totals<T> = Partial<Record<TotalName, T>>;

/** A printed total. "part" is the label of one discount of several, or of an amount before or after a discount. */
export type Found<T> = { name: TotalName; value: T; part?: string };

/** What has to be known of a value: how to add two of them, and what one comes to. */
export type Sums<T> = { add: (a: T, b: T) => T; paiseOf: (value: T) => number };

/** Several discounts are added up. The last of three or more can be what the others come to. */
function sumOf<T>(parts: T[], { add, paiseOf }: Sums<T>): T | undefined {
  const last = parts.at(-1);
  const others = parts.slice(0, -1);
  const sum = others.reduce((all, one) => all + paiseOf(one), 0);
  return last !== undefined && others.length > 1 && sum === paiseOf(last)
    ? last
    : others.length
      ? parts.reduce(add)
      : last;
}

/**
 * Gives each printed total its meaning, from the order they are printed in. Several discounts are added up, unless the
 * bill prints one for all. An amount before or after a discount counts if the bill does not print that total itself.
 */
export function settle<T>(found: Found<T>[], sums: Sums<T>): Totals<T> {
  const totals: Totals<T> = {};
  let second: T | undefined;
  let afterCredit: T | undefined;
  for (const { name, value, part } of found)
    if (part) continue;
    else if (name === "gross" && totals.gross !== undefined) second ??= value;
    else if (name === "net" && totals.credited !== undefined)
      afterCredit ??= value;
    else totals[name] ??= value;
  // "Gross" and "Grand total" on one bill are two totals. The second is what has to be paid, if nothing else says it.
  // A "Net payable" below the advance is then what is left of it.
  if (second !== undefined && totals.net === undefined) {
    totals.net = second;
    if (afterCredit !== undefined) totals.balance ??= afterCredit;
  } else if (afterCredit !== undefined) totals.net ??= afterCredit;

  const parts = found.filter(({ part }) => part);
  const valuesOf = (of: TotalName) =>
    parts.flatMap(({ name, value }) => (name === of ? [value] : []));
  const discount = sumOf(valuesOf("discount"), sums);
  if (discount !== undefined) totals.discount ??= discount;
  for (const name of ["gross", "net"] as const) {
    const [value] = valuesOf(name);
    if (value !== undefined) totals[name] ??= value;
  }
  return totals;
}

/** The parts that a page knows a total from. The next page can print another one, or the whole. */
export const partsOf = <T>(found: Found<T>[]) =>
  found.filter(
    ({ name, part }) =>
      part && !found.some((other) => other.name === name && !other.part),
  );
