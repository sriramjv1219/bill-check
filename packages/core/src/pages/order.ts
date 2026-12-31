import { isBillPage, type PageRule, type PageView, type Place } from "./types";

/** Whether the pages can be sorted by their printed numbers: each has a sure one of its own. */
function byPageNumber(pages: PageView[]): PageView[] | null {
  const numbers = new Set(pages.map(({ printed }) => printed?.page));
  return numbers.size === pages.length && !numbers.has(undefined)
    ? pages.toSorted((a, b) => a.printed!.page - b.printed!.page)
    : null;
}

/** By the row numbers, if each page has its own stretch of them. Numbers that start again in sections give no order. */
function byRowNumber(pages: PageView[]): PageView[] | null {
  if (pages.some(({ sawNumber }) => sawNumber)) return null;
  if (!pages.every((page) => page.serialsGoUp && page.firstSerial !== null))
    return null;
  if (pages.filter(({ firstSerial }) => firstSerial === 1).length > 1)
    return null;
  const sorted = pages.toSorted((a, b) => a.firstSerial! - b.firstSerial!);
  return sorted.every(
    (page, i) => i === 0 || page.firstSerial! > sorted[i - 1]!.lastSerial!,
  )
    ? sorted
    : null;
}

/**
 * F4 S59.1 and S59.2: the pages in their order, without a question. A kept page stays at the end. Null if nothing
 * shows the order, or a page is not read.
 */
export function sortedPages(all: PageView[]): PageView[] | null {
  if (all.some(({ read }) => !read)) return null;
  const pages = all.filter(isBillPage);
  const sorted = byPageNumber(pages) ?? byRowNumber(pages);
  return sorted && [...sorted, ...all.filter((page) => !isBillPage(page))];
}

/**
 * F4 Q7: assumed. Asked only if the order is off for certain: a page with rows and the total, and without the stay
 * dates, stands before every page that has them, and no section goes on from one page to another.
 */
export const pageOrder: PageRule = (all, answers) => {
  if (answers.some(({ ask }) => ask === "order")) return null;
  if (all.some(({ read }) => !read)) return null;
  const pages = all.filter(isBillPage);
  if (pages.some((page) => page.sawNumber || page.lines.some(hasSerial)))
    return null;
  // A section can go on only where the bill has sections.
  if (
    pages.some(({ lines }) => lines.some(({ section }) => section)) &&
    pages.slice(1).some(({ carriesOn }) => carriesOn)
  )
    return null;
  const total = pages.find(({ totals }) => totals.gross !== undefined);
  const dated = pages.findIndex(({ hasStayDates }) => hasStayDates);
  if (!total || total.hasStayDates || !total.lines.length || dated < 0)
    return null;
  if (pages.indexOf(total) > dated) return null;
  const place = ({ file, at }: PageView): Place => ({ file, at });
  return {
    ask: "order",
    pages: [place(total), place(pages[dated]!)],
    numbers: [total.number, pages[dated]!.number],
  };
};

const hasSerial = ({ serial }: { serial: number | null }) => serial !== null;
