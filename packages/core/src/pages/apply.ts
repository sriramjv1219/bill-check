import type { BillRecord, Mark } from "../reading";
import { isSame, type Place } from "./types";

// What an answer leaves of the bill. Apart from the rules, so that a page of the app that only keeps the bill does
// not have to load them.

/** The pages that are part of the bill, in its order. What the order does not name comes after, as it was added. */
export function inBill<T extends Place>(
  pages: T[],
  { removed = [], order = [] }: Pick<BillRecord, "removed" | "order">,
): T[] {
  const rank = (page: Place) => {
    const at = order.findIndex((one) => isSame(one, page));
    return at < 0 ? order.length : at;
  };
  return pages
    .filter((page) => !removed.some((one) => isSame(one, page)))
    .toSorted((a, b) => rank(a) - rank(b));
}

/** F4 S64.5: what was answered about a page that is missing, or about the order, may no longer be true. */
export const afterAdding = ({ answers }: BillRecord) =>
  answers?.filter(({ ask }) => ask !== "missing" && ask !== "order");

/** The marks, with each row under the number that its page has now. One of a page that is gone goes with it. */
export function marksFor<T = Mark>(
  marks: Record<string, T>,
  before: Place[],
  after: Place[],
): Record<string, T> {
  const numberNow = (number: number) => {
    const page = before[number - 1];
    return page ? after.findIndex((one) => isSame(one, page)) + 1 : 0;
  };
  return Object.fromEntries(
    Object.entries(marks).flatMap(([key, mark]) => {
      const [check, ids] = key.split("@");
      if (ids === undefined) return [[key, mark]];
      const own = ids.split(",").map((id) => {
        const [page, ...rest] = id.split(".");
        const now = numberNow(Number(page));
        return now ? [now, ...rest].join(".") : null;
      });
      return own.includes(null) ? [] : [[`${check}@${own.join(",")}`, mark]];
    }),
  );
}

/** F4 S64.6: a clearer photo took the place of a page. What names that page names the new one. */
export function withPlace(
  { order, answers }: Pick<BillRecord, "order" | "answers">,
  from: Place,
  to: Place,
): Pick<BillRecord, "order" | "answers"> {
  const now = (place: Place) => (isSame(place, from) ? to : place);
  return {
    ...(order && { order: order.map(now) }),
    ...(answers && {
      answers: answers.map((one) => ({
        ...one,
        ...("pages" in one && { pages: one.pages.map(now) }),
        ...("afterPage" in one &&
          one.afterPage && { afterPage: now(one.afterPage) }),
      })),
    }),
  };
}

/**
 * F4 S56.3, S57.2: files were deleted. Where the kept copy, or the whole of the chosen bill, is gone, the pages that
 * it took out are part of the bill again, and asked about again. Every other answer stays.
 */
export function afterRemoving(
  { removed = [], answers = [] }: Pick<BillRecord, "removed" | "answers">,
  files: number[],
  /** Whether a page of the bill, of another file, is still there. A page that was only kept is not one. */
  pagesLeft: boolean,
): Pick<BillRecord, "removed" | "answers"> {
  const isGone = (place: Place) => files.includes(place.file);
  const isUndone = (one: (typeof answers)[number]) =>
    (one.ask === "same_page" && one.pages.some(isGone)) ||
    (one.ask === "two_bills" && one.pages.every(isGone));
  const undone = answers.filter(isUndone);
  const otherBills = undone.some(({ ask }) => ask === "two_bills");
  const copies = undone.flatMap((one) =>
    one.ask === "same_page" ? one.pages : [],
  );
  // An order and a summary bill are about pages that are gone, not about the ones added in their place.
  const isStale = (one: (typeof answers)[number]) =>
    (one.ask === "order" && one.pages.some(isGone)) ||
    (one.ask === "summary_bill" && !pagesLeft);
  return {
    removed: removed.filter(
      (one) =>
        !isGone(one) &&
        !(otherBills && one.why === "other_bill") &&
        !(one.why === "copy" && copies.some((page) => isSame(page, one))),
    ),
    // What was said about every page being here, or about a missing one, may no longer be true.
    answers: answers.filter(
      (one) =>
        !isUndone(one) &&
        !isStale(one) &&
        one.ask !== "missing" &&
        one.ask !== "every_page",
    ),
  };
}
