import { alike } from "../device-reading/columns";
import { isNothing, toMoney, toQuantity } from "../device-reading/figures";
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
  if ((name === "discount" || name === "tax") && isNothing(text)) return 0;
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
  /** No reader of the phone could make a name of it, so only its figures and place can speak for it. */
  isNameless: boolean;
};

const knownOf = (
  { text, figures, from }: SeenRow,
  isNameless: boolean,
): Known => {
  const all = (name: FigureField) =>
    (figures[name]?.votes ?? []).flatMap(({ value }) => value ?? []);
  return {
    names: text.votes.flatMap(({ value }) => (value ? letters(value) : [])),
    amount: all("amount"),
    rate: all("rate"),
    qty: all("qty"),
    from: from.votes.flatMap(({ value }) => value ?? []),
    isNameless: isNameless || !text.votes.some(({ value }) => value),
  };
};

/** This much of a name is alike when one reader has it badly wrong. Two names of different things have less. */
const someName = 0.35;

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
  // The phone can have only the first line of a long name.
  const isPart = row.names.some(
    (one) =>
      Math.min(one.length, name.length) >= 4 &&
      (one.includes(name) || name.includes(one)),
  );
  const isSame =
    text >= 0.8 ||
    (isPart && amount && rate && qty) ||
    (text >= 0.5 && (amount || rate)) ||
    // Many things cost the same. Two names that are both clear and differ are two rows.
    ((text >= someName || row.isNameless) && amount && rate);
  if (!isSame) return 0;
  return (
    8 * text +
    (amount ? 2 : 0) +
    (rate ? 1 : 0) +
    (qty ? 0.5 : 0) +
    (day ? 0.5 : 0)
  );
}

/** Whether the row of AI is this one, by what it says itself. */
export const isSameRow = (row: SeenRow, read: ReadRow) =>
  likeness(knownOf(row, false), read) > 0;

/**
 * For each row of AI, the place of the same row in the list, or null. The order is kept: the pairs are those that
 * together have the most in common.
 */
export function matchRows(
  rows: SeenRow[],
  read: ReadRow[],
  isNameless: (row: SeenRow) => boolean = () => false,
): (number | null)[] {
  const known = rows.map((row) => knownOf(row, isNameless(row)));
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
  return fillBetween(found, known, read);
}

/** Part of the name is the same, or the phone has no name. Otherwise it can be a row that only one of them saw. */
const canBe = (row: Known, { text }: ReadRow) =>
  row.isNameless ||
  !text ||
  row.names.some((name) => alike(name, letters(text)) >= someName);

/**
 * As many rows are left on both sides between two pairs, and nothing speaks against it: they are the same rows, and each
 * was read differently.
 */
function fillBetween(
  found: (number | null)[],
  known: Known[],
  read: ReadRow[],
): (number | null)[] {
  const count = known.length;
  const filled = [...found];
  let above = -1;
  let from = 0;
  for (let j = 0; j <= found.length; j++) {
    const here = j === found.length ? count : found[j];
    if (here === null || here === undefined) continue;
    const free = here - above - 1;
    if (free > 0 && free === j - from)
      for (let k = 0; k < free; k++)
        if (canBe(known[above + 1 + k]!, read[from + k]!))
          filled[from + k] = above + 1 + k;
    above = here;
    from = j + 1;
  }
  return filled;
}
