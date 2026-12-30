import type { Reader } from "../schema";
import { isLacking } from "./groups";
import type { Figure, SeenPage, SeenRow, SeenTotal } from "./types";
import { isSeenTwice, isTrusted, readBy } from "./votes";

// The bill as one reader has it, wherever the figures are not trusted.
// F5 Q5: assumed. A point has to hold in every version, so that a misread row cannot make or hide one.

const phone: readonly Reader[] = ["paddle", "tesseract"];

type Pick = <T>(figure: Figure<T>, name: string) => T | null;

/** The figure with another value. Its votes go with it, so that a name stands for what this version calls it. */
function as<T>(figure: Figure<T>, value: T | null): Figure<T> {
  if (isTrusted(figure)) return figure;
  // Whether AI has a figure matters where it read the whole page.
  const reader =
    figure.votes.find((vote) => vote.reader.startsWith("ai"))?.reader ??
    "paddle";
  return { ...figure, value, votes: [{ reader, value }] };
}

function rowWith(row: SeenRow, pick: Pick): SeenRow {
  const one = <T>(figure: Figure<T>, name: string) =>
    as(figure, pick(figure, name));
  return {
    ...row,
    section: one(row.section, "section"),
    text: one(row.text, "text"),
    from: one(row.from, "from"),
    to: one(row.to, "to"),
    figures: Object.fromEntries(
      Object.entries(row.figures).map(([name, figure]) => [
        name,
        one(figure, name),
      ]),
    ),
  };
}

/** What this reader sees. What it did not see at all is taken from the others: a gap is no other version. */
const byReader =
  (reader: Reader): Pick =>
  (figure) =>
    readBy(figure, reader) ?? figure.value;

/** Whether this reader looked at the whole page. A cut-out says nothing about what is not in it. */
const readAll = ({ rows, totals }: SeenPage, reader: Reader) =>
  (phone.includes(reader) || reader === "ai_1") &&
  (rows.some(
    ({ readers, lackedBy }) =>
      readers.includes(reader) || lackedBy.includes(reader),
  ) ||
    totals.some(({ figure }) =>
      figure.votes.some((vote) => vote.reader === reader),
    ));

/** Nobody has to doubt that it is a row, although one reader missed it. */
const isSure = (row: SeenRow) =>
  !!row.fixed || (isSeenTwice(row) && !isLacking(row));

function pageOf(page: SeenPage, reader: Reader): SeenPage {
  if (!page.photo) return page;
  const pick = byReader(reader);
  const has = ({ figure }: SeenTotal) =>
    isTrusted(figure) || !readAll(page, reader)
      ? true
      : figure.votes.some(
          (vote) => vote.reader === reader && vote.value !== null,
        );
  const one = <T>(figure: Figure<T>) => as(figure, pick(figure, ""));
  const isHere = (row: SeenRow) =>
    isSure(row) || !row.lackedBy.includes(reader);
  /** The row above a gap can be gone. Then the gap goes to one of the same section, above it or else below. */
  const nearest = (id: string | null) => {
    const at = page.rows.findIndex((row) => row.id === id);
    if (at < 0 || isHere(page.rows[at]!)) return id;
    const above = page.rows.slice(0, at).filter(isHere);
    const below = page.rows.slice(at).filter(isHere);
    const isSame = ({ section }: SeenRow) =>
      section.value === page.rows[at]!.section.value;
    return (
      (above.findLast(isSame) ?? below.find(isSame) ?? above.at(-1))?.id ?? null
    );
  };
  return {
    ...page,
    rows: page.rows.filter(isHere).map((row) => rowWith(row, pick)),
    gaps: page.gaps.map((gap) => ({ ...gap, after: nearest(gap.after) })),
    totals: page.totals
      .filter(has)
      .map((total) => ({ ...total, figure: one(total.figure) })),
    percent: one(page.percent),
    admitted: one(page.admitted),
    discharged: one(page.discharged),
    billDate: one(page.billDate),
    billType: one(page.billType),
  };
}

const readersOf = (pages: SeenPage[]) =>
  new Set(
    pages.flatMap(({ photo, rows, totals }) =>
      photo
        ? [
            ...rows.flatMap(({ readers }) => readers),
            ...totals.flatMap(({ figure }) =>
              figure.votes.map(({ reader }) => reader),
            ),
          ]
        : [],
    ),
  );

/** The bill as each of its readers has it. */
export const versionsOf = (pages: SeenPage[]): SeenPage[][] =>
  [...readersOf(pages)].map((reader) =>
    pages.map((page) => pageOf(page, reader)),
  );

const numbersOf = (figure: Figure<unknown>) =>
  figure.votes.flatMap(({ value }) =>
    typeof value === "number" ? [value] : [],
  );

const choose =
  (low: readonly string[], high: readonly string[]): Pick =>
  <T>(figure: Figure<T>, name: string) => {
    const values = numbersOf(figure);
    if (!values.length) return figure.value;
    if (low.includes(name)) return Math.min(...values) as T;
    return high.includes(name) ? (Math.max(...values) as T) : figure.value;
  };

/**
 * F5 Q7: assumed. The mixes of all readings that are most likely to make a point about one row: too much for quantity x
 * rate, and a rate too high for the MRP. If these make none, no mix does. They only tell what is possible.
 * F5 Q6: assumed. So a row with an MRP that one reader found is named only if that MRP is below the rate.
 */
export const worstOf = (pages: SeenPage[]): SeenPage[][] =>
  [
    choose(["qty", "rate"], ["amount"]),
    choose(["qty", "mrp"], ["rate", "amount"]),
  ].map((pick) =>
    pages.map((page) =>
      page.photo
        ? { ...page, rows: page.rows.map((row) => rowWith(row, pick)) }
        : page,
    ),
  );
