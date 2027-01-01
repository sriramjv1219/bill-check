import { rupees } from "../show";
import {
  amountsOf,
  cannot,
  fullOf,
  hasOwnSubtotal,
  nothing,
  sum,
} from "./shared";
import { againstFamily, pageOfTotal, type Check } from "./types";

/** CAL-03: the subtotals against the gross total. Without subtotals, all rows against it. */
export const cal03: Check = (bill, { allowancePaise }) => {
  const { lines, subtotals, totals } = bill;
  const { gross, tax = 0, roundOff = 0 } = totals;
  if (gross === undefined) return cannot("not_printed");
  // F4 S63.3: numbers out of step only mean that the pages are not proven, and the family has said that they are here.
  if (bill.gapPages.length || (bill.pageNumbersSkip && !bill.pagesByWord))
    return cannot("missing_page", { pages: bill.gapPages });
  if (lines.some(({ amountPaise }) => amountPaise === null))
    return cannot("figure_not_read");
  const rows = amountsOf(lines);
  // A total can have the tax in it, and what is rounded off.
  const fulls = lines.map(fullOf);
  const extra = sum(fulls.map((one) => one ?? 0)) - rows;
  const most = (of: number) =>
    of + Math.max(Math.abs(tax), extra) + Math.abs(roundOff);
  if (!againstFamily(gross, rows, allowancePaise)) return nothing();
  if (fulls.includes(null)) return cannot("figure_not_read");
  if (!bill.pagesProven && !bill.pagesByWord) return cannot("pages_unproven");
  // A tax of which only a part was read can be in the total.
  if (bill.taxUnclear) return cannot("totals_unclear");

  const covered =
    subtotals.length > 0 &&
    lines.every(({ section }) => hasOwnSubtotal(bill, section)) &&
    subtotals.every(({ section }) => hasOwnSubtotal(bill, section));
  const listed = sum(subtotals.map(({ paise }) => paise));
  if (!covered) {
    if (bill.unreadRows.length) return cannot("unread_row");
    // Some rows are under no subtotal, or subtotals stand inside others: only when both say the same.
    if (subtotals.length && Math.abs(listed - rows) > allowancePaise)
      return cannot("nested_subtotals");
  }
  const added = covered ? listed : rows;
  if (!againstFamily(gross, most(added), allowancePaise)) return nothing();
  return {
    notRun: [],
    found: [
      {
        group: "Gross total",
        lineIds: [],
        perLine: {},
        atStakePaise: gross - Math.max(added, rows + extra),
        template: covered ? "totalOfSubtotals" : "totalOfRows",
        values: {
          sum: rupees(added),
          printed: rupees(gross),
          ...pageOfTotal(bill, "gross"),
        },
        soft: lines.some(({ corrected }) => corrected),
      },
    ],
  };
};
