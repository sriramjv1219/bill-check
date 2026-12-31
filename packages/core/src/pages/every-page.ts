import type { Items } from "../items";
import { nextStep, looksToCome } from "../next-step";
import { billStateOf } from "../photo/after-looks";
import { stay } from "../photo/evidence";
import { judge } from "../photo/judge";
import type { BillRecord, PageRecord } from "../reading";
import { summaryBill } from "./summary";
import type { PageView } from "./types";

// "Is every page of the bill here?" (F4 S63). It is asked only if the answer can change something: a total is higher
// than its rows, and nothing proves that every page is here.

const totalChecks = ["CAL-02", "CAL-03"];

/**
 * F4 Q12: assumed. What a missing page could explain, or null if the question is not to be asked. Every condition has
 * to hold.
 */
function gapOf(
  bill: BillRecord,
  records: PageRecord[],
  items: Items,
  views: PageView[],
  judged: NonNullable<ReturnType<typeof judge>>,
) {
  const { checkBill, evidence } = judged;
  if (
    checkBill.pagesProven ||
    checkBill.gapPages.length ||
    checkBill.unreadRows.length ||
    records.some(({ leftOut }) => leftOut) ||
    views.some(({ read }) => !read) ||
    bill.answers?.some(({ ask }) => ask === "missing") ||
    summaryBill(views, [], []) ||
    // A total or a row is not sure yet.
    [...evidence.unsettled].some((id) => id !== stay)
  )
    return null;
  // What "Yes" would show, judged exactly as it would be then. A point is shown only on figures that are sure, so a
  // total that the readers disagree on asks nothing.
  const asIf = judge(
    {
      ...bill,
      answers: [...(bill.answers ?? []), { ask: "every_page", answer: "yes" }],
    },
    records,
    items,
  );
  const found = asIf?.findings.find(({ checkId }) =>
    totalChecks.includes(checkId),
  );
  return found
    ? {
        section: found.checkId === "CAL-02" ? found.key.slice(7) : null,
        gapPaise: found.atStakePaise,
      }
    : null;
}

/** Whether nextStep asks now. It alone decides that, at most once for a bill. */
export function asksEveryPage(
  bill: BillRecord,
  records: PageRecord[],
  items: Items,
  views: PageView[],
): boolean {
  if (bill.answers?.some(({ ask }) => ask === "every_page")) return false;
  const judged = judge(bill, records, items);
  if (!judged) return false;
  const state = billStateOf(bill, records, judged);
  // F4 S63.6, Q18: assumed. While a look is still to come, a figure is not settled.
  if (looksToCome(state).length) return false;
  return (
    nextStep({
      ...state,
      pageGap: gapOf(bill, records, items, views, judged),
    }).do === "ask_pages"
  );
}
