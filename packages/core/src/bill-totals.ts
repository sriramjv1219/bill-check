import {
  settle,
  type Found,
  type Sums,
  type Totals,
} from "./device-reading/settle";
import type { TotalName } from "./schema";

// Finds the totals of the whole bill among those that its pages print.

export type TotalsOnPage<T> = {
  totals: Totals<T>;
  /** What some of them were made of. */
  parts: Found<T>[];
};

/**
 * The totals of the bill stand after its last row, sometimes over two pages. If there are none, such as on a bill with
 * lists added behind it, they are those of the last page that has a total.
 */
export function totalsOfBill<T extends { value: number }>(
  pages: ({ lines: unknown[] } & TotalsOnPage<T>)[],
  sums: Sums<T>,
): Totals<T> {
  const from = Math.max(
    0,
    pages.findLastIndex(({ lines }) => lines.length > 0),
  );
  const last = pages.slice(from);
  const found = settle(
    last.flatMap(({ totals, parts }, i) => [
      ...(Object.entries(totals) as [TotalName, T][]).flatMap(
        ([name, value]) =>
          parts.some((part) => part.name === name) ? [] : [{ name, value }],
      ),
      // The next page can print a discount again.
      ...parts.filter(
        ({ part, value }) =>
          !last
            .slice(0, i)
            .some((page) =>
              page.parts.some(
                (one) => one.part === part && one.value.value === value.value,
              ),
            ),
      ),
    ]),
    sums,
  );
  if (found.gross) return found;
  const earlier = pages.findLast(({ totals }) => totals.gross)?.totals;
  return { ...earlier, ...found };
}

/** A total of nothing, such as on a receipt behind the bill, must not stand in the way of the real one. */
export const withoutZero = <T extends { totals: Totals<{ value: number }> }>(
  page: T,
): T => {
  if (page.totals.gross?.value !== 0) return page;
  const totals = { ...page.totals };
  delete totals.gross;
  return { ...page, totals };
};
