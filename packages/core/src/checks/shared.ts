import { place } from "../wording/points";
import type { CheckBill, CheckLine, Less, Result } from "./types";

// What more than one check needs.

export const placeOf = ({ page, serial, at }: CheckLine) =>
  place(page, serial, at);

export const sum = (amounts: number[]) => amounts.reduce((a, b) => a + b, 0);

export const amountsOf = (lines: CheckLine[]) =>
  sum(lines.map(({ amountPaise }) => amountPaise ?? 0));

export const nothing = (): Result => ({ found: [], notRun: [] });

export const cannot = (
  reason: Result["notRun"][number]["reason"],
  more: Partial<Result["notRun"][number]> = {},
): Result => ({
  found: [],
  notRun: [{ reason, pages: [], lineIds: [], ...more }],
});

/** A discount or tax in paise, of an amount. Null if it could not be read. */
export function lessPaise(less: Less | null, of: number): number | null {
  if (less === null) return 0;
  if (less === "unread") return null;
  return "paise" in less
    ? less.paise
    : Math.round((of * less.basisPoints) / 10_000);
}

/** Whether the lines of a section stand together. Lines of another one in between mean that it is not one list. */
export function isOneBlock(bill: CheckBill, section: string) {
  const at = bill.lines.flatMap((line, i) =>
    line.section === section ? [i] : [],
  );
  return at.length > 0 && at.at(-1)! - at[0]! === at.length - 1;
}

/** Exactly one subtotal belongs to one unbroken block of lines. */
export const hasOwnSubtotal = (bill: CheckBill, section: string | null) =>
  section !== null &&
  bill.subtotals.filter((one) => one.section === section).length === 1 &&
  isOneBlock(bill, section);
