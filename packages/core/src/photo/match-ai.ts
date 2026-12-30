import { alike } from "../device-reading/columns";
import { toMoney, toQuantity } from "../device-reading/figures";
import { simple } from "../device-reading/labels";
import type { FigureField, IsoDate, ReadRow } from "../schema";
import type { SeenRow } from "./types";

// Finds the row that each row of AI is. By the text of the item and the order, then by amount, rate, quantity and
// date. Never by the printed row number: that is the figure two rows most easily swap.

export const letters = (text: string) => simple(text).replaceAll(" ", "");

/** What a figure of AI says: paise, thousandths or a percentage. Null: nothing, or no figure we know. */
export function figureOf(
  name: FigureField,
  text: string | null,
): number | string | null {
  if (!text) return null;
  if (/%$/.test(text.trim())) return text.replace(/\s/g, "");
  return name === "qty" ? (toQuantity(text)?.milli ?? null) : toMoney(text);
}

/** The names, figures and days of a row, as any reading has them. */
type Known = {
  names: string[];
  amount: unknown[];
  rate: unknown[];
  qty: unknown[];
  from: IsoDate[];
};

const knownOf = ({ text, figures, from }: SeenRow): Known => {
  const all = (name: FigureField) =>
    (figures[name]?.votes ?? []).flatMap(({ value }) => value ?? []);
  return {
    names: text.votes.flatMap(({ value }) => (value ? letters(value) : [])),
    amount: all("amount"),
    rate: all("rate"),
    qty: all("qty"),
    from: from.votes.flatMap(({ value }) => value ?? []),
  };
};

/** How much speaks for two rows being the same one. 0: they are not. */
function likeness(row: Known, ai: ReadRow): number {
  const name = letters(ai.text);
  const text = Math.max(0, ...row.names.map((one) => alike(one, name)));
  const has = (all: unknown[], value: unknown) =>
    value !== null && all.includes(value);
  const amount = has(row.amount, figureOf("amount", ai.amount));
  const rate = has(row.rate, figureOf("rate", ai.rate));
  const qty = has(row.qty, figureOf("qty", ai.qty));
  const day = has(row.from, ai.from);
  const isSame =
    text >= 0.8 || (text >= 0.5 && (amount || rate)) || (amount && rate);
  if (!isSame) return 0;
  return (
    8 * text +
    (amount ? 2 : 0) +
    (rate ? 1 : 0) +
    (qty ? 0.5 : 0) +
    (day ? 0.5 : 0)
  );
}

/**
 * For each row of AI, the place of the same row in the list, or null. The order is kept: the pairs are those that
 * together have the most in common.
 */
export function matchRows(rows: SeenRow[], read: ReadRow[]): (number | null)[] {
  const known = rows.map(knownOf);
  const like = known.map((row) => read.map((one) => likeness(row, one)));
  // best[i][j]: the most that the rows from i and those of AI from j on have in common.
  const best = Array.from({ length: rows.length + 1 }, () =>
    new Array<number>(read.length + 1).fill(0),
  );
  for (let i = rows.length - 1; i >= 0; i--)
    for (let j = read.length - 1; j >= 0; j--)
      best[i]![j] = Math.max(
        best[i + 1]![j]!,
        best[i]![j + 1]!,
        like[i]![j]! > 0 ? like[i]![j]! + best[i + 1]![j + 1]! : 0,
      );
  const found = new Array<number | null>(read.length).fill(null);
  for (let i = 0, j = 0; i < rows.length && j < read.length;) {
    const both = like[i]![j]!;
    if (both > 0 && best[i]![j] === both + best[i + 1]![j + 1]!)
      found[j++] = i++;
    else if (best[i]![j] === best[i + 1]![j]) i++;
    else j++;
  }
  return fillBetween(found, rows.length);
}

/** As many rows are left on both sides between two pairs: they are the same rows, and each was read differently. */
function fillBetween(
  found: (number | null)[],
  count: number,
): (number | null)[] {
  const filled = [...found];
  let above = -1;
  let from = 0;
  for (let j = 0; j <= found.length; j++) {
    const here = j === found.length ? count : found[j];
    if (here === null || here === undefined) continue;
    const free = here - above - 1;
    if (free > 0 && free === j - from)
      for (let k = 0; k < free; k++) filled[from + k] = above + 1 + k;
    above = here;
    from = j + 1;
  }
  return filled;
}
