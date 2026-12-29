import { rupees } from "../show";
import { nothing } from "./shared";
import {
  againstFamily,
  type Check,
  type CheckBill,
  type Raw,
  type Reason,
} from "./types";

/** "Amount to pay" and "Balance" are the two parts. Each is named where it could not run. */
type Part = Raw | Reason | null;

const point = (
  group: string,
  template: string,
  due: number,
  printed: number,
): Raw => ({
  group,
  lineIds: [],
  perLine: {},
  atStakePaise: printed - due,
  template,
  values: { due: rupees(due), printed: rupees(printed) },
});

/** Gross - discount + tax + round-off against the amount to pay. */
function amountToPay(
  { totals, discountInLines, partDiscount }: CheckBill,
  allowance: number,
): Part {
  const { gross, discount, tax = 0, roundOff = 0, net } = totals;
  if (gross === undefined || net === undefined) return "not_printed";
  if (discount === undefined && partDiscount) return "part_discount";
  const after = gross - Math.abs(discount ?? 0);
  // Every way in which it can come out. A discount that is in the lines already is not taken off again.
  const ways = (discountInLines ? [after, gross] : [after]).flatMap((base) =>
    [0, Math.abs(tax)].flatMap((taxed) => [
      base + taxed + Math.abs(roundOff),
      base + taxed - Math.abs(roundOff),
    ]),
  );
  const most = Math.max(...ways);
  return againstFamily(net, most, allowance)
    ? point("Amount to pay", "net", most, net)
    : null;
}

/** The amount to pay less the advance against the balance. */
function balanceDue(
  { totals, otherPayments }: CheckBill,
  allowance: number,
): Part {
  const { net, credited, balance } = totals;
  if (net === undefined || credited === undefined || balance === undefined)
    return "not_printed";
  // Q11: assumed. Somebody else pays a part, and that amount is not read.
  if (otherPayments) return "payments_unclear";
  const due = net - Math.abs(credited);
  return againstFamily(balance, due, allowance)
    ? point("Balance", "balance", due, balance)
    : null;
}

/** CAL-07: the final figures of the bill. */
export const cal07: Check = (bill, { allowancePaise }) => {
  const result = nothing();
  const parts = [
    ["Amount to pay", amountToPay(bill, allowancePaise)],
    ["Balance", balanceDue(bill, allowancePaise)],
  ] as const;
  for (const [section, part] of parts)
    if (typeof part === "string")
      result.notRun.push({ reason: part, pages: [], lineIds: [], section });
    else if (part) result.found.push(part);
  return result;
};
