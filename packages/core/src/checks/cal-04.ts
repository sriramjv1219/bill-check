import { rupees } from "../show";
import { amountsOf, cannot, nothing } from "./shared";
import type { Check } from "./types";

/** CAL-04: the stated percentage of the gross against the discount given. Only a shortfall is a point. */
export const cal04: Check = (bill, { allowancePaise }) => {
  const { discountBasisPoints, totals } = bill;
  if (
    bill.partDiscount ||
    (discountBasisPoints !== null && bill.discountInLines)
  )
    return cannot("part_discount");
  const { gross, discount } = totals;
  if (
    discountBasisPoints === null ||
    gross === undefined ||
    discount === undefined
  )
    return cannot("not_printed");
  // A "grand total" can have the discount taken off and the tax added already. The lines do not.
  const of = bill.lines.length ? Math.min(gross, amountsOf(bill.lines)) : gross;
  const due = Math.round((of * discountBasisPoints) / 10_000);
  const short = due - Math.abs(discount);
  if (short <= allowancePaise) return nothing();
  return {
    notRun: [],
    found: [
      {
        group: "Discount",
        lineIds: [],
        perLine: {},
        atStakePaise: short,
        template: "discount",
        values: {
          percent: `${discountBasisPoints / 100}%`,
          due: rupees(due),
          given: rupees(Math.abs(discount)),
        },
      },
    ],
  };
};
