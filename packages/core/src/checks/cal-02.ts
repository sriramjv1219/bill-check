import { rupees } from "../show";
import { amountsOf, hasOwnSubtotal, nothing, sum } from "./shared";
import {
  againstFamily,
  type Check,
  type CheckBill,
  type Reason,
} from "./types";

/** The sections under one total for several of them. Their subtotals are nested. */
function inGroupTotal({ lines, subtotals }: CheckBill) {
  const sections = [...new Set(lines.flatMap(({ section }) => section ?? []))];
  const own = new Map(
    subtotals.flatMap(({ section, paise }) =>
      section && sections.includes(section) ? [[section, paise]] : [],
    ),
  );
  const rows = sections.map((name) =>
    amountsOf(lines.filter((line) => line.section === name)),
  );
  const nested = new Set<string>();
  for (const { section, paise } of subtotals) {
    if (section && sections.includes(section)) continue;
    for (let from = 0; from < sections.length; from++)
      for (let to = from + 2; to <= sections.length; to++) {
        const run = sections.slice(from, to);
        const added = sum(rows.slice(from, to));
        const printed = sum(run.map((name) => own.get(name) ?? NaN));
        if (paise === added || paise === printed)
          for (const name of run) nested.add(name);
      }
  }
  return nested;
}

/** Why the rows of a section cannot be added up, or null. */
function blocked(
  bill: CheckBill,
  section: string,
  nested: Set<string>,
): Reason | null {
  if (nested.has(section) || !hasOwnSubtotal(bill, section))
    return "nested_subtotals";
  const lines = bill.lines.filter((line) => line.section === section);
  // A page beside the section can hold a part of it.
  if (
    lines.some(({ page }) =>
      bill.gapPages.some((gap) => Math.abs(gap - page) <= 1),
    )
  )
    return "missing_page";
  if (bill.unreadRows.some((row) => row.section === section))
    return "unread_row";
  if (lines.some(({ amountPaise }) => amountPaise === null))
    return "figure_not_read";
  return null;
}

/** CAL-02: the rows of a printed section against its subtotal. */
export const cal02: Check = (bill, { allowancePaise }) => {
  const result = nothing();
  if (!bill.subtotals.length) return result;
  const sections = new Set(
    bill.subtotals.flatMap(({ section }) => section ?? []),
  );
  const nested = inGroupTotal(bill);
  for (const section of sections) {
    // A total for several sections is not a section of its own.
    if (!bill.lines.some((line) => line.section === section)) continue;
    const lines = bill.lines.filter((line) => line.section === section);
    const subtotal = bill.subtotals.find((one) => one.section === section)!;
    const reason = blocked(bill, section, nested);
    const rows = amountsOf(lines);
    const higher = againstFamily(subtotal.paise, rows, allowancePaise);
    const why =
      reason ?? (higher && !bill.pagesProven ? "pages_unproven" : null);
    if (why)
      result.notRun.push({
        reason: why,
        pages: [subtotal.page],
        lineIds: [],
        section,
      });
    else if (higher)
      result.found.push({
        group: section,
        lineIds: [],
        perLine: {},
        atStakePaise: subtotal.paise - rows,
        template: "subtotal",
        values: {
          page: String(subtotal.page),
          section,
          sum: rupees(rows),
          printed: rupees(subtotal.paise),
        },
        soft: lines.some(({ corrected }) => corrected),
      });
  }
  return result;
};
