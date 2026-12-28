import { alike } from "./device-reading/columns";
import { toPaise } from "./device-reading/figures";
import { simple } from "./device-reading/labels";
import type { ReadPage, ReadRow } from "./schema";

// A long page is read by AI in two halves that share some rows. Each of those rows is kept once.

const isSame = (a: ReadRow, b: ReadRow) =>
  toPaise(a.amount) === toPaise(b.amount) &&
  (a.serial === null || b.serial === null || a.serial === b.serial) &&
  alike(simple(a.text), simple(b.text)) >= 0.8;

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
  const receipts = new Map<string, ReadPage["receipts"][number]>();
  for (const one of [...upper.receipts, ...lower.receipts]) {
    // A receipt can be printed without a number. Then its date and amount name it.
    const name =
      simple(one.ref) ||
      JSON.stringify([one.date, toPaise(one.amount) ?? one.amount]);
    const known = receipts.get(name);
    if (!known || (!known.date && one.date)) receipts.set(name, one);
  }
  const subtotals = new Map(
    [...upper.subtotals, ...lower.subtotals].map((one) => [
      simple(one.section),
      one,
    ]),
  );
  return {
    ...lower,
    isBill: upper.isBill || lower.isBill,
    header: upper.header ?? lower.header,
    billNumber: upper.billNumber ?? lower.billNumber,
    printedPage: upper.printedPage ?? lower.printedPage,
    printedPages: upper.printedPages ?? lower.printedPages,
    // A section that begins in the upper half goes on in the lower one, where its heading cannot be seen.
    rows: [
      ...upper.rows,
      ...lower.rows.slice(shared).map((row) => ({
        ...row,
        section: row.section ?? upper.rows.at(-1)!.section,
      })),
    ],
    subtotals: [...subtotals.values()],
    discountPercent: upper.discountPercent ?? lower.discountPercent,
    totals: { ...upper.totals, ...lower.totals },
    receipts: [...receipts.values()],
    unread: [
      ...upper.unread,
      ...lower.unread.map((one) => ({
        ...one,
        afterRow: one.afterRow + before,
      })),
    ],
  };
}
