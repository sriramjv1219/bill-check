import type { Reader } from "../schema";
import { nameOf } from "../checks/shared";
import { nightsBetween } from "../bill";
import { isLacking } from "./groups";
import { stayFields, type StayField } from "./stay";
import type { Figure, SeenPage, SeenRow, SeenTotal } from "./types";
import { isSeenTwice, isTrusted, readBy } from "./votes";

// The bill as one reader has it, wherever the figures are not trusted.
// F5 Q5: answered by the founder on 30 December 2026. A point has to hold in every version, so that a misread row cannot make or hide one.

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

/** What each figure is in a version. "open" ones can be anything, because the right figure can be the one nobody read. */
type Way = { low?: string[]; high?: string[]; open?: string[] };
const choose =
  ({ low = [], high = [], open = [] }: Way, names: Pick): Pick =>
  <T>(figure: Figure<T>, name: string) => {
    if (open.includes(name)) return null;
    const values = numbersOf(figure);
    if (!values.length) return names(figure, name);
    if (low.includes(name)) return Math.min(...values) as T;
    return high.includes(name) ? (Math.max(...values) as T) : figure.value;
  };

/** The names as they are shown, and as each reader has them that saw another one. */
function namings(pages: SeenPage[]): Pick[] {
  const others = new Set(
    pages.flatMap(({ photo, rows }) =>
      photo
        ? rows.flatMap(({ text }) =>
            isTrusted(text)
              ? []
              : text.votes.flatMap(({ reader, value }) =>
                  value !== null && value !== text.value ? [reader] : [],
                ),
          )
        : [],
    ),
  );
  return [
    ({ value }) => value,
    ...[...others].map(
      (reader): Pick =>
        (figure, name) =>
          name === "text" ? byReader(reader)(figure, name) : figure.value,
    ),
  ];
}

/** The shortest stay that the readings allow, with the admission of one and the discharge of another. */
function withShortestStay(pages: SeenPage[]): SeenPage[] {
  const [first, last] = stayFields(pages);
  const datesOf = (name: StayField) => {
    const figures = pages.map((page) => page[name]);
    const sure = figures.filter((one) => one.value !== null && isTrusted(one));
    return [...new Set((sure.length ? sure : figures).flatMap(canBe))];
  };
  const [found] = datesOf(first)
    .flatMap((from) => datesOf(last).map((to) => ({ from, to })))
    .flatMap(({ from, to }) => {
      const nights = nightsBetween(from, to);
      return nights === null ? [] : [{ from, to, nights }];
    })
    .sort((a, b) => a.nights - b.nights);
  if (!found) return pages;
  const one = (figure: Figure<string>, value: string) =>
    figure.value === null ? figure : as(figure, value);
  return pages.map((page) => ({
    ...page,
    [first]: one(page[first], found.from),
    [last]: one(page[last], found.to),
  }));
}

/**
 * F5 Q7: answered by the founder on 30 December 2026. The mixes of all readings that are most likely to make a point about one row: too much for quantity x
 * rate, a rate too high for the MRP, and too many days for the stay. If these make none, no mix does. They only tell what
 * is possible.
 * F5 Q6: answered by the founder on 30 December 2026. So a row with an MRP that one reader found is named only if that MRP is below the rate.
 */
export function worstOf(pages: SeenPage[]) {
  const names = namings(pages);
  const by = (way: Way, of = pages) =>
    names.map((naming) =>
      of.map((page) =>
        page.photo
          ? {
              ...page,
              rows: page.rows.map((row) => rowWith(row, choose(way, naming))),
            }
          : page,
      ),
    );
  return {
    dearer: by({ low: ["qty", "rate"], high: ["amount"] }),
    // A quantity or amount that is misread can hide it, also if the right one was not read at all.
    aboveMrp: by({ low: ["mrp"], high: ["rate"], open: ["qty", "amount"] }),
    longest: by({ high: ["qty"] }, withShortestStay(pages)),
  };
}

const together = ["qty", "rate", "amount", "mrp"] as const;
type Shared = Partial<Record<string, unknown>>;

/** What a figure can be: only its value if that is trusted, otherwise all that was read. */
const canBe = <T>(figure: Figure<T> | undefined): T[] => {
  if (!figure || figure.value === null) return [];
  if (isTrusted(figure)) return [figure.value];
  return [figure.value, ...figure.votes.flatMap(({ value }) => value ?? [])];
};

/** A value that both rows can have. Undefined: none. Null: nobody read it on either. What was not read can be any. */
function common<T>(
  a: Figure<T> | undefined,
  b: Figure<T> | undefined,
  keyOf: (value: T) => string = String,
): T | null | undefined {
  const [one, other] = [canBe(a), canBe(b)];
  if (!one.length && !other.length) return null;
  if (!one.length) return a && a.votes.length ? other[0] : undefined;
  if (!other.length) return b && b.votes.length ? one[0] : undefined;
  const keys = new Set(other.map(keyOf));
  return one.find((value) => keys.has(keyOf(value)));
}

const sameName = (text: string) => nameOf({ text });

/** What two rows would both say if they were one charge, printed twice. Null if they cannot be. */
function sharedOf(a: SeenRow, b: SeenRow, names: readonly string[]) {
  const shared: Shared = { text: common(a.text, b.text, sameName) };
  if (typeof shared.text !== "string") return null;
  // Under another heading it can be another doctor or place.
  shared.section = common(a.section, b.section, sameName);
  for (const name of names)
    shared[name] =
      name === "from" || name === "to"
        ? // A row without a date is no repeat of one that has it.
          canBe(a[name]).length === 0 && canBe(b[name]).length > 0
          ? undefined
          : canBe(b[name]).length === 0 && canBe(a[name]).length > 0
            ? undefined
            : common(a[name], b[name])
        : common(
            a.figures[name as (typeof together)[number]],
            b.figures[name as (typeof together)[number]],
          );
  return Object.values(shared).includes(undefined) ? null : shared;
}

/** Three times the rate is another pack, so RX-03 does not compare the two. */
const anotherPack = 3;

/** The two rates that are furthest apart, one of each row, as far as they can be compared. */
function twoRates(a: SeenRow, b: SeenRow) {
  const of = ({ figures: { rate } }: SeenRow) => canBe(rate) as number[];
  const ways = of(a).flatMap((one) =>
    of(b).map((other) =>
      one < other
        ? { low: a, high: b, rates: [one, other] as const }
        : { low: b, high: a, rates: [other, one] as const },
    ),
  );
  return ways
    .filter(
      ({ rates: [least, most] }) =>
        least > 0 && most > least && most < anotherPack * least,
    )
    .sort((x, y) => y.rates[1] / y.rates[0] - x.rates[1] / x.rates[0])[0];
}

const withShared = (row: SeenRow, shared: Shared) =>
  rowWith(row, <T>(figure: Figure<T>, name: string) =>
    name in shared ? (shared[name] as T | null) : figure.value,
  );

const withChanged = (pages: SeenPage[], changed: Map<string, SeenRow>) =>
  pages.map((page) => ({
    ...page,
    rows: page.rows.map((row) => changed.get(row.id) ?? row),
  }));

/**
 * F5 Q7: answered by the founder on 30 December 2026. The mixes that make a point about two rows: one in which rows that can be the same say the same, and
 * one in which a medicine has its lowest rate on one row and its highest on the others. They only tell what is possible.
 */
export function pairsOf(pages: SeenPage[]): SeenPage[][] {
  const rows = pages.flatMap(({ rows }) => rows);
  const isOpen = (row: SeenRow) =>
    !row.exact &&
    [
      row.text,
      row.from,
      row.to,
      ...together.flatMap((name) => row.figures[name] ?? []),
    ].some((figure) => figure.votes.length > 0 && !isTrusted(figure));
  const twice = new Map<string, SeenRow>();
  const rates = new Map<string, SeenRow>();
  /** The rows by each name that they can have. Only those that share one are compared. */
  const byName = new Map<string, number[]>();
  for (const [i, row] of rows.entries())
    for (const name of new Set(canBe(row.text).map(sameName)))
      byName.set(name, [...(byName.get(name) ?? []), i]);
  const open = rows.map(isOpen);
  for (const [i, a] of rows.entries()) {
    const others = new Set(
      canBe(a.text).flatMap((name) => byName.get(sameName(name)) ?? []),
    );
    for (const at of [...others].sort((one, other) => one - other)) {
      if (at <= i || (!open[i] && !open[at])) continue;
      const b = rows[at]!;
      if (!twice.has(a.id) && !twice.has(b.id)) {
        const shared = sharedOf(a, b, ["from", "to", ...together]);
        if (shared?.from) {
          twice.set(a.id, withShared(a, shared));
          twice.set(b.id, withShared(b, shared));
        }
      }
      if (rates.has(a.id) || rates.has(b.id)) continue;
      const shared = sharedOf(a, b, ["mrp"]);
      if (!shared) continue;
      const found = twoRates(a, b) ?? null;
      if (!found) continue;
      const {
        low,
        high,
        rates: [least, most],
      } = found;
      const amounts = (row: SeenRow) => canBe(row.figures.amount) as number[];
      rates.set(
        low.id,
        withShared(low, {
          ...shared,
          rate: least,
          amount: amounts(low).length ? Math.min(...amounts(low)) : null,
        }),
      );
      rates.set(
        high.id,
        withShared(high, {
          ...shared,
          rate: most,
          amount: amounts(high).length ? Math.max(...amounts(high)) : null,
        }),
      );
    }
  }
  return [withChanged(pages, twice), withChanged(pages, rates)];
}
