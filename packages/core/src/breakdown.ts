import type { Bill, Shown } from "./bill";
import { categories, type Category } from "./categories";
import type { TotalName } from "./schema";

/** Where the money went, in whole paise. */
export type Breakdown = {
  /** From the largest to the smallest. */
  groups: {
    category: Category;
    paise: number;
    /** Of the whole bill, from 0 to 100. Only for the length of a bar. */
    percent: number;
  }[];
  linesPaise: number;
  /** Null if the bill's own total was not read. Then nothing below is known either. */
  total: Shown<number> | null;
  /** The total without the lines. Below zero if the lines come to more. */
  gapPaise: number | null;
  /** The lines are printed without the discount, so it is not in "after". */
  discountInLines: boolean;
  /** What is printed below the total. Without a total, only if the bill was read completely and prints what is to be paid. */
  after: Partial<Record<Exclude<TotalName, "gross">, Shown<number>>>;
};

export function toBreakdown({ pages, total, totals }: Bill): Breakdown {
  const sums = new Map<Category, number>();
  for (const { category, amountPaise } of pages.flatMap(({ lines }) => lines))
    if (amountPaise !== null)
      sums.set(category, (sums.get(category) ?? 0) + amountPaise);
  const linesPaise = [...sums.values()].reduce((a, b) => a + b, 0);
  const whole = total?.value || linesPaise;
  const allRead = pages.every(({ status }) => status === "read");
  const after = { ...totals };
  delete after.gross;
  // Then the lines are printed without the discount. Below them, it would look as if it is taken off twice.
  const isKnown = !!total || (allRead && !!after.net);
  let discountInLines = false;
  const { net, discount, tax, roundOff } = after;
  if (isKnown && !total && net && discount) {
    // A tax can be in the lines already. What is rounded off is printed with or without its sign.
    const taxes = [0, Math.abs(tax?.value ?? 0)];
    const rounded = Math.abs(roundOff?.value ?? 0);
    const awayFrom = (sum: number) =>
      Math.min(
        ...taxes.flatMap((tax) =>
          [0, rounded, -rounded].map((round) =>
            Math.abs(net.value - (sum + tax + round)),
          ),
        ),
      );
    const away = awayFrom(linesPaise);
    discountInLines =
      away <= 100 && away < awayFrom(linesPaise - Math.abs(discount.value));
    if (discountInLines) delete after.discount;
  }
  return {
    groups: categories
      .flatMap((category) => {
        const paise = sums.get(category);
        if (paise === undefined) return [];
        const percent = whole > 0 ? Math.round((100 * paise) / whole) : 0;
        return [
          { category, paise, percent: Math.min(100, Math.max(0, percent)) },
        ];
      })
      .sort((a, b) => b.paise - a.paise),
    linesPaise,
    total,
    gapPaise: total && total.value - linesPaise,
    discountInLines,
    after: isKnown ? after : {},
  };
}
