import { rupees } from "../show";
import { amountsOf, lessOptions, nothing, sum } from "./shared";
import {
  againstFamily,
  type Check,
  type CheckBill,
  type Raw,
  type Reason,
  pageOfTotal,
} from "./types";

/** "Amount to pay" and "Balance" are the two parts. Each is named where it could not run. */
type Part = Raw | Reason | null;

const point = (
  bill: CheckBill,
  total: "net" | "balance",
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
  values: {
    due: rupees(due),
    printed: rupees(printed),
    ...pageOfTotal(bill, total),
  },
});

/** Gross - discount + tax + round-off against the amount to pay. */
function amountToPay(bill: CheckBill, allowance: number): Part {
  const { totals, discountInLines, partDiscount, taxUnclear, lines } = bill;
  const { gross, discount, tax = 0, roundOff = 0, net } = totals;
  if (gross === undefined || net === undefined) return "not_printed";
  if (discount === undefined && partDiscount) return "part_discount";
  const after = gross - Math.abs(discount ?? 0);
  const taxOfLines = sum(
    lines.map((line) =>
      Math.max(...(lessOptions(line.tax, line.amountPaise ?? 0) ?? [0])),
    ),
  );
  // Every way in which it can come out. A discount that is in the lines already is not taken off again.
  const ways = (discountInLines ? [after, gross] : [after]).flatMap((base) =>
    [0, Math.abs(tax), taxOfLines].flatMap((taxed) => [
      base + taxed + Math.abs(roundOff),
      base + taxed - Math.abs(roundOff),
    ]),
  );
  const most = Math.max(...ways);
  if (!againstFamily(net, most, allowance)) return null;
  if (taxUnclear) return "totals_unclear";
  // "Grand Total" is read as the total before discount. Below the lines, or with nothing taken off and not the sum of
  // the lines, it may be the figure after the discount.
  const rows = amountsOf(lines);
  if (
    lines.length &&
    (gross < rows - allowance ||
      (discount && net >= gross - allowance && gross - rows > allowance))
  )
    return "totals_unclear";
  return point(bill, "net", "Amount to pay", "net", most, net);
}

/**
 * Whether the amount to pay is the whole amount. "Net Payable" can also be printed after the advance, and then the
 * advance is off it already.
 */
function isWhole({ totals, lines }: CheckBill, allowance: number) {
  const { gross, discount = 0, tax = 0, roundOff = 0, net = 0 } = totals;
  const after = gross === undefined ? null : gross - Math.abs(discount);
  return [
    ...(after === null
      ? []
      : [after, after + Math.abs(tax) + roundOff, gross!]),
    ...(lines.length ? [amountsOf(lines)] : []),
  ].some((whole) => Math.abs(whole - net) <= allowance);
}

/**
 * Whether one payment can stand on the bill twice. A payment can be the advance or a receipt again, and a balance that
 * holds with only some of the payments, or with none, has the others in the advance or nowhere. They cannot be told
 * apart, so then nothing is said.
 */
function mayCountTwice(
  { totals, receipts, paymentsPaise }: CheckBill,
  balance: number,
  credited: number,
  allowance: number,
) {
  // More payments than this are not tried one by one.
  if (paymentsPaise.length > 8) return true;
  const payments = paymentsPaise.filter((one) => one !== 0);
  // Every choice of the payments, from none of them to all of them.
  const choices = payments.reduce<number[][]>(
    (all, one) => [...all, ...all.map((set) => [...set, one])],
    [[]],
  );
  const paid = [Math.abs(credited), ...receipts.map(({ paise }) => paise)];
  const holds = (due: number) => Math.abs(due - balance) <= allowance;
  return choices.some((set) => {
    if (!set.length) return holds(totals.net! - Math.abs(credited));
    const all = sum(set);
    return (
      paid.includes(all) ||
      // A payment that has the advance in it.
      holds(totals.net! - all) ||
      (set.length < payments.length &&
        holds(totals.net! - Math.abs(credited) - all))
    );
  });
}

/** The amount to pay less the advance and the other payments against the balance. */
function balanceDue(bill: CheckBill, allowance: number): Part {
  const { totals, receipts, otherPayments, advanceUnclear } = bill;
  const { net, balance } = totals;
  // Q11: decided by the founder. What others paid is taken off too. A marked bill with no sum is not checked.
  const others = sum(bill.paymentsPaise ?? []);
  const paidByOthers = otherPayments && others > 0;
  const credited =
    totals.credited ?? (paidByOthers && !receipts.length ? 0 : undefined);
  if (net === undefined || credited === undefined || balance === undefined)
    return "not_printed";
  if (advanceUnclear || (otherPayments && !paidByOthers))
    return "payments_unclear";
  if (paidByOthers) {
    // "Net Payable" can be printed after a payment, which is then off it already.
    if (!isWhole(bill, allowance)) return "totals_unclear";
    if (mayCountTwice(bill, balance, credited, allowance))
      return "payments_unclear";
  }
  const due = net - Math.abs(credited) - (paidByOthers ? others : 0);
  // More was paid than the bill comes to. A balance can then be what is to be given back.
  if (due < 0) return "payments_unclear";
  if (Math.abs(balance - net) <= allowance && !isWhole(bill, allowance))
    return "totals_unclear";
  if (!againstFamily(balance, due, allowance)) return null;
  if (!paidByOthers)
    return point(bill, "balance", "Balance", "balance", due, balance);
  // A payment can still change when the insurer settles.
  const paid = point(bill, "balance", "Balance", "balancePaid", due, balance);
  return { ...paid, soft: true };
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
