import { missingPage } from "./missing-page";
import { notBill } from "./not-bill";
import { pageOrder } from "./order";
import { samePage } from "./same-page";
import { summaryBill } from "./summary";
import { twoBills } from "./two-bills";
import type { PageAnswer, PageQuestion, PageRule, PageView } from "./types";

/** F4 S55.2: in the order of the design. */
export const pageRules: PageRule[] = [
  twoBills,
  samePage,
  missingPage,
  pageOrder,
  summaryBill,
  notBill,
];

/** The first question about the pages that is not answered yet, or null. */
export function pageQuestion(
  pages: PageView[],
  answers: PageAnswer[] = [],
  aside: number[] = [],
): PageQuestion | null {
  for (const rule of pageRules) {
    const question = rule(pages, answers, aside);
    if (question) return question;
  }
  return null;
}

export { pageViews } from "./views";
export { sortedPages } from "./order";
export * from "./types";
export { pageProblems, sayPages } from "../wording/pages";
export * from "./apply";
export * from "./flow";
