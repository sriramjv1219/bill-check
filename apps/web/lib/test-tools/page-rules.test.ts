import {
  newBill,
  newPage,
  runChecks,
  toBill,
  toCheckBill,
  type PageQuestion,
  type PageRecord,
} from "@bill-check/core";
import { pageQuestion, pageViews, sortedPages } from "@bill-check/core/pages";
import { items } from "@bill-check/core/items";
import { describe, expect, test } from "vitest";
import { answer, answers, type Answers } from "./bills";
import { pagesOfPdf } from "./check-bills";
import { photosOf } from "./photo-bills";

/** The pages of a bill in the order of the upload, as the phone keeps them after it read them. */
async function uploaded(
  key: Answers,
  set: "60" | "more" | "photos" | "pages",
): Promise<PageRecord[]> {
  if (key.kind !== "pdf")
    return photosOf(key, set).map(({ reading }, i) => ({
      ...newPage(i + 1, 1, "photo"),
      photo: reading,
      results: {
        O1: { ok: !reading.missingRows && !reading.why, why: reading.why },
      },
    }));
  const files = await Promise.all(key.files.map((file) => pagesOfPdf(file)));
  return files.flatMap((pages, file) =>
    pages.map((page) => ({ ...page, file: file + 1 })),
  );
}

/** What the app does with the pages before the first look: it sorts them, and then asks its first question. */
async function arrange(records: PageRecord[]) {
  const bill = newBill("test");
  const views = pageViews(bill, records, items);
  const sorted = sortedPages(views) ?? views;
  const order = sorted.map(({ number }) => number);
  const inOrder = order.map((number) => records[number - 1]!);
  return {
    order,
    question: pageQuestion(pageViews(bill, inOrder, items)),
  };
}

/** A question as the answer keys write it. */
function asKey(question: PageQuestion | null) {
  if (!question) return [];
  if (question.ask === "two_bills")
    return [{ ask: question.ask, pages: question.bills.map((b) => b.numbers) }];
  if (question.ask === "same_page" || question.ask === "order")
    return [{ ask: question.ask, pages: question.numbers }];
  if (question.ask === "not_bill")
    return [{ ask: question.ask, pages: [question.number] }];
  if (question.ask === "missing")
    return [
      question.printedPages.length
        ? { ask: "missing", printedPage: question.printedPages[0], pages: [] }
        : { ask: "missing", afterPage: question.before!.number, pages: [] },
    ];
  return [{ ask: question.ask, pages: [] }];
}

describe("S55 to S61 the page rules on the made-up bills", () => {
  const names = answers("pages").map(({ bill }) => bill);

  test.each(names)(
    "%s is asked and sorted as its key says",
    async (name) => {
      const key = answer(name) as Answers & {
        ask: { ask: string }[];
        order?: number[];
      };
      const found = await arrange(await uploaded(key, "pages"));
      expect(asKey(found.question)).toEqual(
        // "Is every page here?" is not a matter of these rules: nextStep asks it.
        key.ask.filter(({ ask }) => ask !== "every_page"),
      );
      expect(found.order).toEqual(
        key.order ?? found.order.toSorted((a, b) => a - b),
      );
    },
    60_000,
  );
});

describe("S55.1 every complete single bill brings no question", () => {
  for (const set of ["60", "more", "photos"] as const)
    test.each(answers(set).map(({ bill }) => bill))(
      `${set}: %s`,
      async (name) => {
        const key = answers(set).find(({ bill }) => bill === name)!;
        const found = await arrange(await uploaded(key, set));
        // This made-up page is a summary bill: totals for each section and no items. It is the one that is asked.
        expect(found.question).toEqual(
          name.startsWith("summary-page") ? { ask: "summary_bill" } : null,
        );
        expect(found.order).toEqual(found.order.toSorted((a, b) => a - b));
      },
      60_000,
    );
});

describe("S59.4 S65.4 a sorted bill", () => {
  test.each(
    ["order-numbered", "order-rows"].flatMap((name) => [
      `${name}-pdf`,
      `${name}-photo`,
    ]),
  )(
    "%s has the sections and points of the bill in order",
    async (name) => {
      const key = answer(name);
      const records = await uploaded(key, "pages");
      const { order } = await arrange(records);
      const inOrder = order.map((number) => records[number - 1]!);
      const bill = newBill("test");
      expect(
        toBill(bill, inOrder, items).pages.flatMap(({ lines }) =>
          lines.map(({ section }) => section?.toLowerCase()),
        ),
      ).toEqual(key.lines.map(({ section }) => section?.toLowerCase()));
      expect(runChecks(toCheckBill(bill, inOrder, items)!).findings).toEqual(
        [],
      );
    },
    60_000,
  );
});
