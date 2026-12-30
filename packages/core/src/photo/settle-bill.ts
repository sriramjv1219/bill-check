import { groupsOf, withOneNameEach } from "./groups";
import { followMoney } from "./money";
import { byPrintedTotal, byProduct, byTotal, withRows } from "./trust";
import type { Money, SeenPage, SeenRow } from "./types";

/** The figures of a row as the family set them right, by the id of the row. */
export type Fixed = Map<
  string,
  { qty: number | null; rate: number | null; amount: number | null }
>;

/** What the family set right is theirs. No reading and no rule changes it. */
function withFixed(row: SeenRow, fixed: Fixed): SeenRow {
  const own = fixed.get(row.id);
  if (!own) return row;
  const figures = { ...row.figures };
  for (const name of ["qty", "rate", "amount"] as const) {
    const figure: Money = {
      value: own[name],
      trust: "corrected",
      votes: (figures[name]?.votes ?? []) as Money["votes"],
    };
    figures[name] = figure;
  }
  return { ...row, figures };
}

/**
 * Decides for the whole bill what can be trusted, in the order of the design, after every reading: what one reading
 * proves by itself, what the printed total supports, the money rules, then total proof.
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
  const followed = followMoney(supported);
  return withRows(followed, groupsOf(followed).flatMap(byTotal));
}
