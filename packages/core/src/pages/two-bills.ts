import { isSamePage } from "./same-page";
import {
  finalTotals,
  isSame,
  type OneBill,
  type PageRule,
  type PageView,
} from "./types";

/** F4 Q2: assumed. Numbers that differ by one character, changed, added or lost, are one number that was misread. */
export function areTwoNumbers(a: string, b: string): boolean {
  if (a === b) return false;
  const [short, long] = a.length <= b.length ? [a, b] : [b, a];
  if (long.length - short.length > 1) return true;
  let at = 0;
  while (at < short.length && short[at] === long[at]) at++;
  const skip = long.length === short.length ? 1 : 0;
  return short.slice(at + skip) !== long.slice(at + 1);
}

/** The pages of each bill number. F4 Q13: assumed. A page without one goes with the page before it. */
function byNumber(pages: PageView[]): PageView[][] {
  const numbers: string[] = [];
  const of = pages.map(({ billNumber }) => {
    if (!billNumber) return null;
    const known = numbers.findIndex((one) => !areTwoNumbers(one, billNumber));
    return known >= 0 ? known : numbers.push(billNumber) - 1;
  });
  if (numbers.length < 2) return [];
  let last = of.find((one) => one !== null)!;
  const groups: PageView[][] = numbers.map(() => []);
  for (const [i, page] of pages.entries()) {
    last = of[i] ?? last;
    groups[last]!.push(page);
  }
  return groups;
}

/**
 * F4 Q3: assumed. The part that begins again at page 1 is another bill only if it has a total of its own that can be
 * compared and is no figure of the part before: an annexure restarts too, and repeats figures of the bill.
 */
function hasOwnTotal(before: PageView[], after: PageView[]): boolean {
  const figures = new Set(
    before.flatMap((page) => [
      ...finalTotals(page).map(({ paise }) => paise),
      ...page.subtotals.map(({ paise }) => paise),
      ...page.lines.map(({ amountPaise }) => amountPaise),
    ]),
  );
  const earlier = before.flatMap(finalTotals);
  const own = after.flatMap(finalTotals);
  return (
    own.some(({ name }) => earlier.some((one) => one.name === name)) &&
    own.every(({ paise }) => !figures.has(paise))
  );
}

/** The parts of an upload whose page numbers start again at 1 after a total. */
function byRestart(pages: PageView[]): PageView[][] {
  const parts: PageView[][] = [];
  let from = 0;
  for (let i = 1; i < pages.length; i++) {
    const page = pages[i]!;
    if (page.printed?.page !== 1) continue;
    const before = pages.slice(from, i);
    let end = i + 1;
    while (end < pages.length && pages[end]!.printed?.page !== 1) end++;
    const after = pages.slice(i, end);
    const numbers = [...before, ...after].flatMap(
      ({ billNumber }) => billNumber ?? [],
    );
    const oneNumber =
      before.some(({ billNumber }) => billNumber) &&
      after.some(({ billNumber }) => billNumber) &&
      numbers.every((one) => !areTwoNumbers(one, numbers[0]!));
    if (
      !before.some((one) => finalTotals(one).length) ||
      oneNumber ||
      before.some((one) => isSamePage(one, page)) ||
      !hasOwnTotal(before, after)
    )
      continue;
    parts.push(before);
    from = i;
  }
  return parts.length ? [...parts, pages.slice(from)] : [];
}

function describe(pages: PageView[]): OneBill {
  const first = <T>(of: (page: PageView) => T | null) =>
    pages.map(of).find((value) => value !== null) ?? null;
  return {
    pages: pages.map(({ file, at }) => ({ file, at })),
    numbers: pages.map(({ number }) => number),
    hospital: first(({ header }) => header.hospital),
    date: first(({ header }) => header.admitted ?? header.billDate),
    totalPaise:
      pages.map(({ totals }) => totals.gross).findLast((one) => one) ??
      pages.map(({ totals }) => totals.net).findLast((one) => one) ??
      null,
  };
}

/** F4 S56: two bills or more in one upload. */
export const twoBills: PageRule = (all, answers) => {
  // A page that charges nothing and has no number says nothing about which bill it is of.
  const numbered = byNumber(all);
  const groups = numbered.length ? numbered : byRestart(all);
  // S55.5: a bill of which no page was read is not asked about.
  if (groups.length < 2 || groups.some((pages) => !pages.some((p) => p.read)))
    return null;
  const isOne = answers.some(
    (answer) =>
      answer.ask === "two_bills" &&
      answer.answer === "one_bill" &&
      all.every((page) => answer.pages.some((one) => isSame(one, page))),
  );
  return isOne ? null : { ask: "two_bills", bills: groups.map(describe) };
};
