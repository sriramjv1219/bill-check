import { rupees } from "../show";
import { cannot, nothing, sum } from "./shared";
import { pageOfTotal, type Check } from "./types";

/** CAL-06: the advance receipts printed on the bill against the advance credited. */
export const cal06: Check = (bill, { allowancePaise }) => {
  const { receipts, totals } = bill;
  if (bill.gapPages.length || bill.pageNumbersSkip)
    return cannot("missing_page", { pages: bill.gapPages });
  // A refund stands as a balance below zero.
  if (bill.otherPayments || bill.advanceUnclear || (totals.balance ?? 0) < 0)
    return cannot("payments_unclear");
  const { credited } = totals;
  if (!receipts.length || credited === undefined) return cannot("not_printed");
  // With no number, the date and the amount say which receipt it is.
  const refs = receipts.map(
    ({ ref, date, paise }) => ref || `${date} ${paise}`,
  );
  // A refund, or one receipt printed twice, would make the sum too high.
  if (
    receipts.some(({ paise }) => paise < 0) ||
    new Set(refs).size !== refs.length
  )
    return cannot("payments_unclear");
  const paid = sum(receipts.map(({ paise }) => paise));
  const missing = paid - Math.abs(credited);
  if (Math.abs(missing) <= allowancePaise) return nothing();
  // Q4: decided by the founder. More credit than receipts is no point. It is no loss to the family, and money of an
  // insurer or a scheme can be in the credit, under any name.
  if (missing < 0) return cannot("payments_unclear");
  return {
    notRun: [],
    found: [
      {
        group: "Advance credited",
        lineIds: [],
        perLine: {},
        atStakePaise: missing,
        template: "advance",
        values: {
          sum: rupees(paid),
          credited: rupees(Math.abs(credited)),
          ...pageOfTotal(bill, "credited"),
        },
      },
    ],
  };
};
