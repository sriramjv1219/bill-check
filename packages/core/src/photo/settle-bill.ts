import { dueOf, groupsOf, sumOf, withOneNameEach } from "./groups";
import { followMoney } from "./money";
import { byPrintedTotal, byProduct, byTotal, withRows } from "./trust";
import type { Money, SeenPage, SeenRow } from "./types";
import { isTrusted } from "./votes";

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
  return {
    ...row,
    figures,
    ...(own.text !== own.was.text && {
      text: { ...row.text, value: own.text, trust: "corrected" as const },
    }),
    fixed: own,
  };
}

/**
 * An amount that a sum had worked out, on a line that the family saved with it. If the sum is gone since, such as after
 * they set another figure right, the line still says what they saved. Nothing proves it any more.
 */
function withSaved(row: SeenRow, fits: boolean): SeenRow {
  const { fixed, read, figures } = row;
  const amount = figures.amount as Money | undefined;
  if (
    !fixed ||
    !amount ||
    fixed.amountPaise !== fixed.was.amountPaise ||
    // It is sure now, and its group adds up with it. So no sum is missing.
    (isTrusted(amount) && fits) ||
    fixed.amountPaise === read?.amountPaise ||
    fixed.amountPaise === amount.value
  )
    return row;
  return {
    ...row,
    figures: {
      ...figures,
      amount: {
        ...amount,
        value: fixed.amountPaise,
        trust: amount.trust === "disputed" ? "disputed" : "read_once",
        proof: "money",
        readAs: amount.value,
      },
    },
  };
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
  const settled = withRows(followed, groupsOf(followed).flatMap(byTotal));
  if (!fixed.size) return settled;
  const fits = new Set(
    groupsOf(settled)
      .filter((group) => !group.blocked && sumOf(group.rows) === dueOf(group))
      .flatMap(({ rows }) => rows.map(({ id }) => id)),
  );
  return settled.map((page) => ({
    ...page,
    rows: page.rows.map((row) => withSaved(row, fits.has(row.id))),
  }));
}
