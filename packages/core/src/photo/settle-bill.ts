import { groupsOf, withOneNameEach } from "./groups";
import { followMoney } from "./money";
import { byPrintedTotal, byProduct, byTotal, withRows } from "./trust";
import type { Money, SeenPage, SeenRow } from "./types";

/** The rows that the family set right, by their id. */
export type Fixed = Map<string, NonNullable<SeenRow["fixed"]>>;

/** What the family set right is theirs. No reading and no rule changes it. */
function withFixed(row: SeenRow, fixed: Fixed): SeenRow {
  const own = fixed.get(row.id);
  if (!own) return row;
  const figures = { ...row.figures };
  const values = {
    qty: own.qtyMilli,
    rate: own.ratePaise,
    amount: own.amountPaise,
  };
  const was = {
    qty: own.was.qtyMilli,
    rate: own.was.ratePaise,
    amount: own.was.amountPaise,
  };
  for (const name of ["qty", "rate", "amount"] as const) {
    // A figure that they did not change is as doubtful as it was.
    if (values[name] === was[name]) continue;
    const figure: Money = {
      value: values[name],
      trust: "corrected",
      votes: (figures[name]?.votes ?? []) as Money["votes"],
    };
    figures[name] = figure;
  }
  return { ...row, figures, fixed: own };
}

/**
 * Decides for the whole bill what can be trusted, in the order of the design, after every reading: what one reading
 * proves by itself, what the printed total supports, total proof, the money rules, then total proof of what they left.
 * F5 Q4: assumed. The money rules come before AI is asked to confirm an amount.
 */
export function settleBill(
  pages: SeenPage[],
  fixed: Fixed = new Map(),
): SeenPage[] {
  const read = withOneNameEach(
    pages.map((page) => ({
      ...page,
      rows: page.rows.map((row) => byProduct(withFixed(row, fixed))),
    })),
  );
  const supported = withRows(
    read,
    groupsOf(read).flatMap((group) => byPrintedTotal(group) ?? []),
  );
  // Total proof changes no value. Where one reader has every amount right, there is nothing to follow.
  const proven = withRows(supported, groupsOf(supported).flatMap(byTotal));
  const followed = followMoney(proven);
  return withRows(followed, groupsOf(followed).flatMap(byTotal));
}
