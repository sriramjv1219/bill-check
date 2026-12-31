import { alike } from "./device-reading/columns";
import { toMoney } from "./device-reading/figures";
import { simple } from "./device-reading/labels";
import type { ReadPage, ReadRow } from "./schema";

// A long page is read by AI in two halves that share some rows. Each of those rows is kept once.

const isSame = (a: ReadRow, b: ReadRow) =>
  toMoney(a.amount) === toMoney(b.amount) &&
  (a.serial === null || b.serial === null || a.serial === b.serial) &&
  alike(simple(a.text), simple(b.text)) >= 0.8;

type Receipt = ReadPage["receipts"][number];

/** A receipt can be printed without a number. Then its amount names it, and its date if both halves show one. */
function isSameReceipt(a: Receipt, b: Receipt) {
  const [x, y] = [simple(a.ref), simple(b.ref)];
  if (x || y) return x === y;
  const amount = ({ amount }: Receipt) => toMoney(amount) ?? amount;
  return amount(a) === amount(b) && (!a.date || !b.date || a.date === b.date);
}

/** Every receipt once. Two equal ones in one half are two payments, unless they have the same number. */
function joinReceipts(upper: Receipt[], lower: Receipt[]): Receipt[] {
  const joined: { one: Receipt; free: boolean }[] = [];
  for (const [half, receipts] of [upper, lower].entries())
    for (const one of receipts) {
      const known = joined.find(
        (other) =>
          isSameReceipt(other.one, one) &&
          (simple(one.ref) || (half === 1 && other.free)),
      );
      if (!known) joined.push({ one, free: half === 0 });
      else {
        known.free = false;
        if (!known.one.date) known.one = one;
      }
    }
  return joined.map(({ one }) => one);
}

/** Joins two halves, or returns null if it is not sure that they share a row. Then nobody can tell whether one is missing. */
export function joinHalves(upper: ReadPage, lower: ReadPage): ReadPage | null {
  if (!upper.rows.length || !lower.rows.length) return null;
  let shared = 0;
  const most = Math.min(upper.rows.length, lower.rows.length);
  for (let count = 1; count <= most; count++)
    if (upper.rows.slice(-count).every((row, i) => isSame(row, lower.rows[i]!)))
      shared = count;
  if (!shared) return null;
  // The same item can be on a page twice. So one row is proof only if its printed number is the same.
  const [last, first] = [upper.rows.at(-1)!, lower.rows[0]!];
  if (shared === 1 && (last.serial === null || first.serial === null))
    return null;
  const before = upper.rows.length - shared;
  const subtotals = new Map(
    [...upper.subtotals, ...lower.subtotals].map((one) => [
      simple(one.section),
      one,
    ]),
  );
  // A line in the shared rows that nobody could read is named by both halves.
  const named = [...upper.unread];
  const lowerUnread = lower.unread.flatMap((one) => {
    const moved = { ...one, afterRow: one.afterRow + before };
    const same = named.findIndex(
      ({ afterRow, reason }) =>
        afterRow === moved.afterRow && reason === moved.reason,
    );
    if (same < 0) return [moved];
    named.splice(same, 1);
    return [];
  });
  return {
    ...lower,
    isBill: upper.isBill || lower.isBill,
    header: upper.header ?? lower.header,
    billNumber: upper.billNumber ?? lower.billNumber,
    printedPage: upper.printedPage ?? lower.printedPage,
    printedPages: upper.printedPages ?? lower.printedPages,
    // A section that begins in the upper half goes on in the lower one, where its heading cannot be seen.
    // A place is in % of its half, so it says nothing about the page.
    rows: [
      ...upper.rows,
      ...lower.rows.slice(shared).map((row) => ({
        ...row,
        section: row.section ?? upper.rows.at(-1)!.section,
      })),
    ].map((row) => ({ ...row, top: null, bottom: null })),
    subtotals: [...subtotals.values()],
    discountPercent: upper.discountPercent ?? lower.discountPercent,
    totals: { ...upper.totals, ...lower.totals },
    receipts: joinReceipts(upper.receipts, lower.receipts),
    unread: [...upper.unread, ...lowerUnread],
  };
}
