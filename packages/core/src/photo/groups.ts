import { simple } from "../device-reading/labels";
import { isSameHeading } from "./drafts";
import type { SeenPage, SeenRow, SeenTotal } from "./types";
import { isTrusted } from "./votes";

// The groups of a bill: the rows of one printed section with its subtotal, or the whole bill if it prints none.

export type Group = {
  /** Null: the whole bill. */
  section: string | null;
  rows: SeenRow[];
  /** Every place that prints the total. Empty if it is not printed, or if two places print two totals. */
  totals: SeenTotal[];
  /** A discount or tax that is printed between the last row and the total. */
  between: SeenTotal[];
  /** A discount or tax can be between them, and nobody knows where it is printed. Then nothing can be added up. */
  isUnplaced: boolean;
  /** A row of it is missing, so nothing can be added up. */
  blocked: boolean;
};

const rowsOf = (pages: SeenPage[]) => pages.flatMap(({ rows }) => rows);
const totalsOf = (pages: SeenPage[]) => pages.flatMap(({ totals }) => totals);

export const paiseOf = ({ figures }: SeenRow) =>
  typeof figures.amount?.value === "number" ? figures.amount.value : null;

/**
 * Gives a heading the same name everywhere. A heading that the readings do not agree on takes the name of one that is
 * sure, if they are alike.
 */
export function withOneNameEach(pages: SeenPage[]): SeenPage[] {
  const all = rowsOf(pages).flatMap(({ section }) =>
    section.value ? [{ name: section.value, sure: isTrusted(section) }] : [],
  );
  const names: string[] = [];
  for (const { name } of all.toSorted(
    (a, b) => Number(b.sure) - Number(a.sure),
  ))
    if (!names.some((one) => simple(one) === simple(name))) names.push(name);
  const sure = new Set(
    all.flatMap(({ name, sure }) => (sure ? simple(name) : [])),
  );
  const nameOf = (name: string) => {
    const same = names.find((one) => simple(one) === simple(name));
    if (same && sure.has(simple(same))) return same;
    return names.find((one) => isSameHeading(one, name)) ?? name;
  };
  return pages.map((page) => ({
    ...page,
    rows: page.rows.map((row) =>
      row.section.value === null
        ? row
        : {
            ...row,
            section: { ...row.section, value: nameOf(row.section.value) },
          },
    ),
    totals: page.totals.map((total) =>
      total.name === "subtotal" && total.of
        ? { ...total, of: nameOf(total.of) }
        : total,
    ),
  }));
}

/** Both readers of the phone saw it, AI read the page without it, and no second look has found it. */
export const isLacking = ({ readers, lackedBy }: SeenRow) =>
  lackedBy.includes("ai_1") &&
  readers.includes("paddle") &&
  readers.includes("tesseract") &&
  !readers.some((reader) => reader.startsWith("ai"));

/** The sections in which a row is missing. It can belong to the row above the gap, or to the one below. */
function sectionsWithGaps(pages: SeenPage[]): Set<string | null> {
  const rows = rowsOf(pages);
  const found = new Set<string | null>();
  let before = 0;
  for (const page of pages) {
    const ends = [null, page.rows.at(-1)?.id ?? null];
    for (const after of [
      ...page.gaps.map(({ after }) => after),
      ...(page.isUnfinished ? ends : []),
    ]) {
      const at =
        after === null ? before : rows.findIndex((row) => row.id === after) + 1;
      for (const row of [rows[at - 1], rows[at]])
        if (row) found.add(row.section.value);
    }
    before += page.rows.length;
  }
  for (const row of rows)
    if (paiseOf(row) === null || isLacking(row)) found.add(row.section.value);
  return found;
}

/** All places that print one total, or none if two of them differ. A misread copy does not count beside a sure one. */
function onePrint(totals: SeenTotal[]): SeenTotal[] {
  const sure = totals.filter(({ figure }) => isTrusted(figure));
  const of = sure.length ? sure : totals.filter(({ figure }) => figure.value);
  return new Set(of.map(({ figure }) => figure.value)).size === 1 ? of : [];
}

const isAfter = (a: SeenTotal, b: { page: number; bottom: number | null }) =>
  a.page > b.page ||
  (a.page === b.page && a.top !== null && a.top >= (b.bottom ?? 0) - 0.5);

function linesBetween(all: SeenTotal[], rows: SeenRow[], total: SeenTotal) {
  const last = rows.at(-1);
  const near = all.filter(
    ({ name, figure, page }) =>
      (name === "discount" || name === "tax") &&
      figure.value !== 0 &&
      !!last &&
      page >= last.page &&
      page <= total.page,
  );
  const isUnplaced = near.some(
    (one) =>
      one.top === null ||
      (one.page === total.page && total.top === null) ||
      (one.page === last!.page && last!.bottom === null),
  );
  const between = near.filter(
    (one) => isAfter(one, last!) && isAfter(total, one),
  );
  return { isUnplaced, between: isUnplaced ? [] : withoutSum(between) };
}

/** Each discount and then what they come to: the last one is no discount of its own. As settle() has it for the bill. */
function withoutSum(between: SeenTotal[]): SeenTotal[] {
  const discounts = between.filter(({ name }) => name === "discount");
  const paise = discounts.map(({ figure }) => Math.abs(figure.value ?? NaN));
  const last = paise.at(-1);
  const rest = paise.slice(0, -1).reduce((sum, one) => sum + one, 0);
  return paise.length > 2 && rest === last
    ? between.filter((one) => one !== discounts.at(-1))
    : between;
}

const isOneBlock = (all: SeenRow[], section: string) => {
  const at = all.flatMap((row, i) =>
    row.section.value === section ? [i] : [],
  );
  return at.at(-1)! - at[0]! === at.length - 1;
};

/** The full amount as it is printed: the first "gross" from the last page with rows on. */
function grossOf(pages: SeenPage[]): SeenTotal[] {
  const from = Math.max(
    0,
    pages.findLastIndex(({ rows }) => rows.length > 0),
  );
  const all = (of: SeenPage[]) =>
    totalsOf(of).filter(
      ({ name, part, figure }) => name === "gross" && !part && figure.value,
    );
  // The first on its page. A "Grand total" below it is what has to be paid.
  const page = pages.findLast((page) => all([page]).length > 0);
  const last = all(pages.slice(from))[0] ?? (page && all([page])[0]);
  return last ? [last] : [];
}

export function groupsOf(pages: SeenPage[]): Group[] {
  const rows = rowsOf(pages);
  const totals = totalsOf(pages);
  const gaps = sectionsWithGaps(pages);
  const sections = [
    ...new Set(rows.flatMap(({ section }) => section.value ?? [])),
  ];
  const make = (
    section: string | null,
    own: SeenRow[],
    prints: SeenTotal[],
    blocked: boolean,
  ): Group => {
    const [first] = prints;
    return {
      section,
      rows: own,
      totals: prints,
      ...(first
        ? linesBetween(totals, own, first)
        : { between: [], isUnplaced: false }),
      blocked,
    };
  };
  const printed = (section: string) =>
    totals.filter(({ name, of }) => name === "subtotal" && of === section);
  const withTotal = sections.filter((section) => printed(section).length);
  // A plain "Sub Total" on a bill without headings is of the whole bill.
  if (!withTotal.length)
    return [
      make(
        null,
        rows,
        grossOf(pages),
        gaps.size > 0 ||
          pages.some((page) => page.gaps.length > 0 || page.isUnfinished),
      ),
    ];
  return withTotal.map((section) =>
    make(
      section,
      rows.filter((row) => row.section.value === section),
      onePrint(printed(section)),
      gaps.has(section) || !isOneBlock(rows, section),
    ),
  );
}

/** What the rows of a group come to. Only for a group with no missing amount. */
export const sumOf = (rows: SeenRow[]) =>
  rows.reduce((sum, row) => sum + (paiseOf(row) ?? NaN), 0);

/** The total that the rows have to come to, with what stands between them. Null if it is not known. */
export function dueOf({ totals, between, isUnplaced }: Group): number | null {
  const total = totals[0]?.figure.value ?? null;
  if (total === null || isUnplaced) return null;
  // Going up from the total: a discount was taken off the rows, and a tax was added.
  return between.reduce(
    (due, { name, figure }) =>
      name === "discount"
        ? due + Math.abs(figure.value ?? NaN)
        : due - Math.abs(figure.value ?? NaN),
    total,
  );
}
