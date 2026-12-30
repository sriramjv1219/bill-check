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

/** What a discount or tax can be in paise, of an amount. Null if it could not be read. */
export function lessOptions(less: Less | null, of: number): number[] | null {
  if (less === null) return [0];
  if (less === "unread") return null;
  return [
    ...(less.paise === undefined ? [] : [less.paise]),
    ...(less.basisPoints === undefined
      ? []
      : [Math.round((of * less.basisPoints) / 10_000)]),
  ];
}

/**
 * The most that a line can come to in a total: a total can be of the amounts before the discount of each line, or have
 * its tax in it. Null if a discount or tax could not be read.
 */
export function fullOf(line: CheckLine) {
  const { amountPaise, discount, tax, qtyMilli, ratePaise } = line;
  const amount = amountPaise ?? 0;
  // Money given back is taken as it is printed.
  if (amount < 0) return amount;
  const off = lessOptions(discount, amount);
  const taxed = lessOptions(tax, amount);
  if (off === null || taxed === null) return null;
  let before = amount;
  if (discount && discount !== "unread") {
    // Quantity x rate is the figure before the discount. Without them it is worked out from the discount.
    if (qtyMilli !== null && ratePaise !== null)
      before = Math.round((qtyMilli * ratePaise) / 1000);
    else {
      const left = 10_000 - (discount.basisPoints ?? 0);
      before = Math.max(
        amount + Math.max(...off),
        Math.round((amount * 10_000) / Math.max(left, 1)),
      );
    }
  }
  return Math.max(amount, before) + Math.max(...taxed);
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

/** A printed name as two rows are compared: without capitals, spaces or signs. */
export const nameOf = ({ text }: Pick<CheckLine, "text">) =>
  text.toLowerCase().replace(/[^a-z0-9.%]+/g, "");

// What names a row as money given back, rather than the thing itself.
const givenBack =
  /\b(sales?|returns?|returned|rtn|ret|refund\w*|reversal|cancel\w*|credit)\b/gi;
const letters = (text: string) => text.toLowerCase().replace(/[^a-z0-9]+/g, "");

/**
 * Whether something of this name was given back. What was given back is taken off elsewhere, so nothing is asked about
 * it. A return is named in many ways, so a name that holds the other counts.
 */
export function returnedOn(lines: CheckLine[]) {
  const returns = lines
    .filter(
      ({ amountPaise, qtyMilli }) =>
        (amountPaise ?? 0) < 0 || (qtyMilli ?? 0) < 0,
    )
    .map(({ text }) => letters(text.replace(givenBack, "")))
    .filter(Boolean);
  return ({ text }: CheckLine) => {
    const name = letters(text);
    return returns.some((one) => one.includes(name) || name.includes(one));
  };
}
