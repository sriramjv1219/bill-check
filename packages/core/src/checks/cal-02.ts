import { rupees } from "../show";
import {
  amountsOf,
  cannot,
  fullOf,
  hasOwnSubtotal,
  nothing,
  sum,
} from "./shared";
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

/**
 * Whether a subtotal can be of more than its own section: of it and those before it that have none, or a run of
 * sections that ends here, or the whole bill. A line that only says "Sub Total" is filed under the last heading. Rows
 * above the first heading count too.
 */
function coversMore(
  { lines, subtotals }: CheckBill,
  section: string,
  paise: number,
  allowance: number,
) {
  const sections = [...new Set(lines.map((line) => line.section))];
  const at = sections.indexOf(section);
  const rowsFrom = (from: number) =>
    lines.filter((line) => sections.slice(from, at + 1).includes(line.section));
  let bare = at;
  while (
    bare > 0 &&
    !subtotals.some((one) => one.section === sections[bare - 1])
  )
    bare--;
  if (bare < at && paise >= amountsOf(rowsFrom(bare)) - allowance) return true;
  // The whole can be of the amounts, or of what they come to before the discounts of the lines.
  return sections.slice(0, at).some((_, from) => {
    const rows = rowsFrom(from);
    const full = sum(rows.map((line) => fullOf(line) ?? 0));
    return paise >= amountsOf(rows) - allowance && paise <= full + allowance;
  });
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
  // A total for several sections is not a section of its own.
  const sections = new Set(
    bill.subtotals
      .flatMap(({ section }) => section ?? [])
      .filter((section) => bill.lines.some((line) => line.section === section)),
  );
  // With no subtotal that belongs to rows, nothing is compared.
  if (!sections.size) return cannot("not_printed");
  const nested = inGroupTotal(bill);
  for (const section of sections) {
    const lines = bill.lines.filter((line) => line.section === section);
    const subtotal = bill.subtotals.find((one) => one.section === section)!;
    const reason = blocked(bill, section, nested);
    const rows = amountsOf(lines);
    const fulls = lines.map(fullOf);
    const full = sum(fulls.map((one) => one ?? 0));
    const differs = againstFamily(subtotal.paise, rows, allowancePaise);
    const higher = againstFamily(subtotal.paise, full, allowancePaise);
    const why =
      reason ??
      ((differs || higher) && fulls.includes(null)
        ? "figure_not_read"
        : null) ??
      (higher && coversMore(bill, section, subtotal.paise, allowancePaise)
        ? "nested_subtotals"
        : null) ??
      // The tax of the bill can be what stands above the rows.
      (higher &&
      (bill.taxUnclear ||
        subtotal.paise - full <=
          Math.abs(bill.totals.tax ?? 0) + allowancePaise)
        ? "totals_unclear"
        : null) ??
      (higher && !bill.pagesProven && !bill.pagesByWord
        ? "pages_unproven"
        : null);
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
        atStakePaise: subtotal.paise - full,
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
