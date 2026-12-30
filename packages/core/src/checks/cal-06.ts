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
  // Q4: decided by the founder. More credit than receipts is asked about too. It is no loss to the family, so
  // nothing is at stake, and the list of receipts may not be complete.
  const more = missing < 0;
  // A page of receipts that is not here would look the same.
  if (more && !bill.pagesProven) return cannot("pages_unproven");
  return {
    notRun: [],
    found: [
      {
        group: "Advance credited",
        lineIds: [],
        perLine: {},
        atStakePaise: more ? 0 : missing,
        ...(more && { soft: true }),
        template: more ? "advanceMore" : "advance",
        values: {
          sum: rupees(paid),
          credited: rupees(Math.abs(credited)),
          ...pageOfTotal(bill, "credited"),
        },
      },
    ],
  };
};
