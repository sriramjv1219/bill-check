import settings from "../data/reading.json" with { type: "json" };
import {
  isBillPage,
  isSame,
  type PageQuestion,
  type PageRule,
  type PageView,
} from "./types";

type Missing = Extract<PageQuestion, { ask: "missing" }>;

const beside = (page: PageView | undefined) =>
  page
    ? {
        number: page.number,
        printed: page.printed?.page ?? null,
        place: { file: page.file, at: page.at },
      }
    : null;

/**
 * By the printed page numbers. Each page of the bill that was read has to have a sure one, and they have to agree.
 * F4 Q17: a page that was not read does not stop this, also if it has no number.
 */
function byPageNumber(all: PageView[], aside: number[]): Missing[] {
  if (all.some(({ read, printed }) => read && !printed)) return [];
  const pages = all.filter(({ printed }) => printed);
  const numbers = pages.flatMap(({ printed }) => printed?.page ?? []);
  const totals = new Set(pages.map(({ printed }) => printed?.of ?? null));
  const [of = null] = totals;
  if (totals.size > 1) return [];
  if (new Set(numbers).size < numbers.length) return [];
  const here = new Set([...numbers, ...aside]);
  // Without "of 6", nothing shows that there is a page after the highest one.
  const last = of ?? Math.max(...numbers);
  if (Math.max(...here) > last) return [];
  const gaps: number[][] = [];
  for (let n = 1; n <= last; n++) {
    if (here.has(n)) continue;
    if (gaps.at(-1)?.at(-1) === n - 1) gaps.at(-1)!.push(n);
    else gaps.push([n]);
  }
  return gaps.map((printedPages) => {
    const before = pages.findLast(
      ({ printed }) => printed!.page < printedPages[0]!,
    );
    const after = pages.find(
      ({ printed }) => printed!.page > printedPages.at(-1)!,
    );
    return {
      ask: "missing",
      printedPages,
      of,
      before: beside(before),
      after: beside(after),
      rows: null,
      unreadPages: all
        .filter(({ read, printed }) => !read && !printed)
        .map(({ file, at }) => ({ file, at })),
    };
  });
}

/** F4 Q6: assumed. By a jump in the row numbers, if no page shows a page number at all. */
function byRowNumber(pages: PageView[]): Missing[] {
  // The rows of a jump can be on a page that is not read.
  if (pages.some(({ sawNumber, read }) => sawNumber || !read)) return [];
  return pages.slice(1).flatMap((page, i): Missing[] => {
    const before = pages[i]!;
    const [last, next] = [before.lastSerial, page.firstSerial];
    // Rows that stand on another page are here, only out of order.
    const elsewhere = () =>
      pages.some(({ lines }) =>
        lines.some(
          ({ serial }) => serial !== null && serial > last! && serial < next!,
        ),
      );
    return last !== null &&
      next !== null &&
      next - last - 1 >= settings.rowsForAPage &&
      !elsewhere()
      ? [
          {
            ask: "missing",
            printedPages: [],
            of: null,
            before: beside(before),
            after: beside(page),
            rows: { last, next },
            unreadPages: [],
          },
        ]
      : [];
  });
}

/** F4 S58: a page that is not here. */
export const missingPage: PageRule = (all, answers, aside) => {
  const pages = all.filter(isBillPage);
  // F4 S61.2, Q16: the number of a page that was kept still counts as present.
  const kept = all.flatMap((page) =>
    isBillPage(page) ? [] : (page.printed?.page ?? []),
  );
  const found = pages.some(({ printed }) => printed)
    ? byPageNumber(pages, [...aside, ...kept])
    : byRowNumber(pages);
  const isAnswered = ({ printedPages, before }: Missing) =>
    answers.some(
      (answer) =>
        answer.ask === "missing" &&
        (printedPages.length
          ? printedPages.includes(answer.printedPage!)
          : !!answer.afterPage &&
            !!before &&
            isSame(answer.afterPage, before.place)),
    );
  return found.find((one) => !isAnswered(one)) ?? null;
};
