import type { Items } from "../items";
import type { BillRecord, Mark, PageRecord } from "../reading";
import { asksEveryPage } from "./every-page";
import { pageQuestion, sortedPages } from "./index";
import {
  isSame,
  type PageAnswer,
  type PageQuestion,
  type Place,
  type Removed,
} from "./types";
import { pageViews } from "./views";

// What the answers do to the pages of a bill. The app keeps the answers, and these say what follows from them.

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

const placeOf = ({ file, at }: Place): Place => ({ file, at });

/** The order that the pages show by themselves, or null if they stand in it or show none. */
export function orderFound(
  bill: BillRecord,
  records: PageRecord[],
  items: Items,
): Place[] | null {
  // F4 S59.3: an order that the family chose stays.
  if (bill.answers?.some(({ ask }) => ask === "order")) return null;
  const views = pageViews(bill, records, items);
  const sorted = sortedPages(views);
  return sorted?.some((page, i) => page !== views[i])
    ? sorted.map(placeOf)
    : null;
}

/** The question that is open, or null. The pages have to be in their order. */
export function openQuestion(
  bill: BillRecord,
  records: PageRecord[],
  items: Items,
): PageQuestion | null {
  const views = pageViews(bill, records, items);
  // F4 S61.2, Q16: a page that was removed as a copy or as no bill still has its number. Another bill's has none.
  const aside = (bill.removed ?? []).flatMap(({ why, printedPage }) =>
    why !== "other_bill" && printedPage ? [printedPage] : [],
  );
  return (
    pageQuestion(views, bill.answers, aside) ??
    // F4 S55.2: last, and nextStep decides it.
    (asksEveryPage(bill, records, items, views) ? { ask: "every_page" } : null)
  );
}

export type Reply =
  /** The number of the bill to check, from 0, or all of them as one. */
  | { ask: "two_bills"; choose: number | "one" }
  /** Which of the two to keep, or both. */
  | { ask: "same_page"; keep: 0 | 1 | "both" }
  | { ask: "missing" }
  | { ask: "order"; first: 0 | 1 }
  | { ask: "summary_bill" }
  | { ask: "not_bill"; remove: boolean }
  | { ask: "every_page"; answer: "yes" | "not_sure" };

export type Answered = {
  bill: Pick<BillRecord, "answers" | "removed" | "order">;
  /** A page that the family keeps although it charges nothing. */
  keep: Place | null;
};

/** What follows from one answer to the open question. */
export function replyTo(
  bill: BillRecord,
  records: PageRecord[],
  items: Items,
  question: PageQuestion,
  reply: Reply,
): Answered {
  const views = pageViews(bill, records, items);
  const view = (place: Place) => views.find((one) => isSame(one, place))!;
  const answers = [...(bill.answers ?? [])];
  const removed = [...(bill.removed ?? [])];
  const out: Answered = {
    bill: { answers, removed, order: bill.order },
    keep: null,
  };
  const remove = (place: Place, why: Removed["why"]) =>
    removed.push({
      ...placeOf(place),
      why,
      printedPage: view(place).printed?.page ?? null,
    });
  const say = (answer: PageAnswer) => answers.push(answer);

  if (question.ask === "two_bills" && reply.ask === "two_bills") {
    const chosen =
      reply.choose === "one" ? views : question.bills[reply.choose]!.pages;
    say({
      ask: "two_bills",
      answer: reply.choose === "one" ? "one_bill" : "chosen",
      pages: chosen.map(placeOf),
    });
    if (reply.choose !== "one")
      for (const [i, other] of question.bills.entries())
        if (i !== reply.choose)
          for (const page of other.pages) remove(page, "other_bill");
  } else if (question.ask === "same_page" && reply.ask === "same_page") {
    say({
      ask: "same_page",
      answer: reply.keep === "both" ? "different" : "kept_one",
      pages: question.pages,
    });
    if (reply.keep !== "both")
      remove(question.pages[reply.keep === 0 ? 1 : 0], "copy");
  } else if (question.ask === "missing" && reply.ask === "missing") {
    const afterPage = question.before?.place ?? null;
    for (const printedPage of question.printedPages.length
      ? question.printedPages
      : [null])
      say({ ask: "missing", printedPage, afterPage, answer: "do_not_have" });
  } else if (question.ask === "order" && reply.ask === "order") {
    const first = question.pages[reply.first];
    out.bill.order = [first, ...views.filter((one) => !isSame(one, first))].map(
      placeOf,
    );
    say({ ask: "order", pages: out.bill.order });
  } else if (question.ask === "summary_bill" && reply.ask === "summary_bill")
    say({ ask: "summary_bill", answer: "seen" });
  else if (question.ask === "every_page" && reply.ask === "every_page")
    say({ ask: "every_page", answer: reply.answer });
  else if (question.ask === "not_bill" && reply.ask === "not_bill") {
    if (reply.remove) remove(question.page, "not_bill");
    else out.keep = question.page;
  }
  return out;
}

/** The marks, with each row under the number that its page has now. One of a page that is gone goes with it. */
export function marksFor(
  marks: Record<string, Mark>,
  before: Place[],
  after: Place[],
): Record<string, Mark> {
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
