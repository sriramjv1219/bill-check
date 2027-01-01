import reading from "../data/reading.json" with { type: "json" };
import { hasPaise, toMoney, toQuantity } from "./figures";
import { isNumber } from "./lines";
import {
  columnOf,
  columnsAt,
  figureNames,
  isAside,
  piecesOf,
  type Carry,
  type Entry,
  type Layout,
  type Row,
} from "./rows";

// Is anything on the page lost, moved or used twice? It does not ask who read the page: our own rules, or AI that
// pointed at the pieces. A sum that is wrong is normally not a mistake of the reading. The family may be here for it.

const ignored = ["serial", "date", "batch", "expiry", "taxCode"];

export const rowsOf = (entries: Entry[]) =>
  entries.filter((entry): entry is Row => entry.is === "row");

/**
 * F4 Q6: assumed. Whether the numbers from one page to the next show a matter of pages, not a lost row: they go back,
 * or many are skipped. Such a page is read in full, and F4 asks about the pages.
 */
export const isOtherPage = (before: number, first: number) =>
  first <= before || first - before - 1 >= reading.rowsForAPage;

/** Why a reading of a page cannot be used, or null if it is complete. */
export function whyIncomplete(
  layout: Layout,
  entries: Entry[],
  carry: Carry,
): "no_columns" | "incomplete_text" | null {
  if (layout.unsure) return "incomplete_text";
  const used = new Map<unknown, number>();
  for (const entry of entries)
    for (const piece of piecesOf(entry)) {
      used.set(piece, (used.get(piece) ?? 0) + 1);
      // The figures of a row stand on its own line.
      if (!entry.line.pieces.includes(piece)) return "incomplete_text";
    }
  if ([...used.values()].some((times) => times > 1)) return "incomplete_text";

  const rows = rowsOf(entries);
  // Then the names stand where we did not look.
  if (rows.length && rows.every(({ text }) => !text.length))
    return "incomplete_text";
  const names = new Map(rows.map(({ line, text }) => [line, text]));
  for (const [at, line] of layout.lines.entries()) {
    if (isAside(layout, at)) continue;
    const columns = columnsAt(layout, at);
    const inName = names.get(line);
    for (const piece of line.pieces) {
      if (inName?.includes(piece) && !hasPaise(piece.text)) continue;
      if (used.has(piece) || !isNumber(piece.text)) continue;
      const column = columnOf(piece, columns, layout.height);
      const money = hasPaise(piece.text);
      const name = column === "two" || !column ? null : column.name;
      if (name && ignored.includes(name)) continue;
      if (name === "text" && !money) continue;
      const figure = (figureNames as readonly (string | null)[]).includes(name);
      if (money || figure || column === "two")
        return rows.length ? "incomplete_text" : "no_columns";
    }
  }
  let before = carry.serial;
  let first = true;
  /** Rows at the top of the page that have no number that can be read. */
  let unnumbered = 0;
  for (const { serial } of rows) {
    if (serial === null) {
      if (first) unnumbered++;
      continue;
    }
    // A new section may count from 1 again.
    if (
      before !== null &&
      serial !== before + 1 &&
      serial !== 1 &&
      !(first && isOtherPage(before + unnumbered, serial))
    )
      return "incomplete_text";
    first = false;
    before = serial;
  }
  return isMisColumned(entries) ? "incomplete_text" : null;
}

/** Quantity x rate, without the discount of the row, against its amount. Null if one of them is not printed. */
export function rowSum({ figures }: Row) {
  const milli = toQuantity(figures.qty?.text ?? null)?.milli;
  const rate = toMoney(figures.rate?.text ?? null);
  const amount = toMoney(figures.amount?.text ?? null);
  if (milli === undefined || rate === null || amount === null) return null;
  const due = Math.round((milli * rate) / 1000);
  // Some bills print a discount for each row that is not taken off yet.
  const less = figures.discount?.text ?? "";
  const share = /^(\d{1,2}(?:\.\d{1,2})?)\s*%$/.exec(less)?.[1];
  const off = share ? Math.round((due * Number(share)) / 100) : toMoney(less);
  const after = due - (off ?? 0);
  const away = (sum: number) => Math.abs(Math.abs(sum) - Math.abs(amount));
  return { due: away(after) < away(due) ? after : due, amount };
}

/**
 * Figures that stand under the wrong heading give wrong sums on many rows, in a section that does not add up either. A
 * few wrong rows, or wrong rows in a section that adds up, are what the hospital printed.
 */
function isMisColumned(entries: Entry[]): boolean {
  const rows = rowsOf(entries);
  const sums = rows.map((row) => ({ row, sum: rowSum(row) }));
  const wrong = sums.filter(
    ({ sum }) =>
      // A return can be printed as 2 x 62.00 = -124.00.
      sum && Math.abs(Math.abs(sum.due) - Math.abs(sum.amount)) > 100,
  );
  if (wrong.length <= reading.misColumned * rows.length) return false;
  const proved = new Set(
    entries.flatMap((entry) =>
      entry.is === "subtotal" ? (entry.above ?? []) : [],
    ),
  );
  let total = 0;
  let broken = false;
  let whole = false;
  let badRows = 0;
  for (const entry of entries)
    if (entry.is === "row") {
      total += toMoney(entry.figures.amount!.text)!;
      if (!proved.has(entry.line) && wrong.some(({ row }) => row === entry))
        badRows++;
      whole = true;
    } else if (entry.is === "subtotal" && !entry.above && whole) {
      if (badRows && Math.abs(total - toMoney(entry.amount.text)!) > 100)
        broken = true;
      total = 0;
      badRows = 0;
      whole = false;
    }
  // Rows that no subtotal on this page proves are as doubtful as rows that do not add up to theirs.
  return broken || badRows > 0;
}
