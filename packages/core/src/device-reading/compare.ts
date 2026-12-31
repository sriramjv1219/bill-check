import type {
  FigureField,
  LineField,
  Vote,
  VotedRow,
  VotedTotal,
} from "../schema";
import { alike } from "./columns";
import {
  isNothing,
  hasPaise,
  nameAndDates,
  toDates,
  toPaise,
  timeUnitOf,
  toQuantity,
} from "./figures";
import { simple } from "./labels";
import { median, type Line, type Piece } from "./lines";
import type { PhotoText } from "./photo-text";
import {
  columnOf,
  columnsAt,
  figureNames,
  isAside,
  piecesOf,
  type Entry,
  type Row,
} from "./rows";

// Puts the readings of the two photo readers side by side. Rows are matched by where they are, never by their number
// or value. Each figure keeps what each reader saw.

export type PhotoReader = "paddle" | "tesseract";
export type Readings = Record<PhotoReader, PhotoText>;
const readers = ["paddle", "tesseract"] as const;

const middle = ({ line: { top, bottom } }: Entry) => (top + bottom) / 2;

/** The usual distance between two rows, in % of the page. */
export function spacingOf(rows: Row[]): number {
  const gaps = rows.slice(1).map((row, i) => middle(row) - middle(rows[i]!));
  return median(gaps) || 2;
}

const rowsOf = ({ entries }: PhotoText) =>
  entries.filter((entry): entry is Row => entry.is === "row");

/**
 * Pairs of entries that stand at the same height, in order. One without a partner is alone. When two choices cross,
 * the nearer one wins, because each entry takes the nearest that is still free below the last pair.
 */
export function pair<T extends Entry>(
  first: T[],
  second: T[],
  most: number,
): [T | null, T | null][] {
  const partner = new Map<T, T>();
  let from = 0;
  for (const b of second) {
    let best = -1;
    let least = most;
    for (let i = from; i < first.length; i++) {
      const away = Math.abs(middle(first[i]!) - middle(b));
      if (away <= least) [best, least] = [i, away];
    }
    if (best < 0) continue;
    partner.set(b, first[best]!);
    from = best + 1;
  }
  const paired = new Set(partner.values());
  const pairs: [T | null, T | null][] = [
    ...second.map((b): [T | null, T | null] => [partner.get(b) ?? null, b]),
    ...first
      .filter((a) => !paired.has(a))
      .map((a): [T | null, T | null] => [a, null]),
  ];
  const at = ([a, b]: [T | null, T | null]) => middle((a ?? b)!);
  return pairs.sort((x, y) => at(x) - at(y));
}

/**
 * On a page that slopes, the two readers can put one row at heights that are too far apart to be a pair. Two rows next
 * to each other that only one reader saw each, and that are closer than rows are on paper, are that one row. Otherwise
 * its amount would count twice.
 */
function joinNeighbours(pairs: [Row | null, Row | null][], most: number) {
  const joined: [Row | null, Row | null][] = [];
  for (const [a, b] of pairs) {
    const [above, below] = joined.at(-1) ?? [null, null];
    const other = a ? below : above;
    const alone = (a ?? b)!;
    if (
      !(a && b) &&
      !(above && below) &&
      other &&
      Math.abs(middle(other) - middle(alone)) < most
    )
      joined[joined.length - 1] = a ? [a, other] : [other, b];
    else joined.push([a, b]);
  }
  return joined;
}

const letters = (text: string) => simple(text).replaceAll(" ", "");

/** What a printed figure says: paise, thousandths or a percentage. */
function valueOf(name: FigureField, text: string): number | string | null {
  if (/%$/.test(text)) {
    // "0%" says the same as "0.00": there is none.
    const isNone = (name === "discount" || name === "tax") && isNothing(text);
    return isNone ? 0 : text.replace(/\s/g, "");
  }
  return name === "qty" ? (toQuantity(text)?.milli ?? null) : toPaise(text);
}

function read(row: Row) {
  const words = row.text.map(({ text }) => text).join(" ");
  return nameAndDates(words, row.dates?.text ?? null);
}

/** A figure with paise on the line of a row that belongs to no column. */
function hasLeftOver({ layout }: PhotoText, row: Row) {
  const used = new Set(piecesOf(row));
  const at = layout.lines.indexOf(row.line);
  return row.line.pieces.some((piece) => {
    if (used.has(piece) || !hasPaise(piece.text)) return false;
    const column = columnOf(piece, columnsAt(layout, at), layout.height);
    return !(column && column !== "two" && column.name === "expiry");
  });
}

/** The figures that a page has: a heading for them, or a value in a row, in either reader. */
function printed(readings: Readings): Set<FigureField> {
  const found = new Set<FigureField>();
  for (const reader of readers) {
    for (const { columns } of readings[reader].layout.tables)
      for (const { name } of columns)
        if ((figureNames as readonly string[]).includes(name))
          found.add(name as FigureField);
    for (const { figures } of rowsOf(readings[reader]))
      for (const name of Object.keys(figures)) found.add(name as FigureField);
  }
  return found;
}

/** What a quantity is counted in. Hours count whoever saw them, so that they are never taken for days. */
function unitIn(texts: string[]) {
  const units = texts.flatMap(
    (text) => toQuantity(text)?.unit ?? timeUnitOf(text) ?? [],
  );
  return units.find(timeUnitOf) ?? units[0] ?? null;
}

/** All rows that either reader saw, with a vote of each. */
export function compareRows(readings: Readings): VotedRow[] {
  // With a stamp over its label, a receipt can look like a row that has only an amount. The other reader knows better.
  const [paddle, tesseract] = readers.map((name) =>
    rowsOf(readings[name]).filter(
      (row) =>
        Object.keys(row.figures).length > 1 ||
        !readings[otherOf(name)].entries.some(
          (entry) => entry.is !== "row" && isAtHeight(entry, row.line),
        ),
    ),
  );
  const more = paddle!.length >= tesseract!.length ? paddle! : tesseract!;
  const onPage = printed(readings);
  const spacing = spacingOf(more);
  const pairs = joinNeighbours(
    pair(paddle!, tesseract!, spacing / 3),
    0.6 * spacing,
  );
  const whole = pairs.filter(([a, b]) => a && b);
  // A reader can return one printed line twice. Rows are never this close together on paper.
  const isAgain = (row: Row | null) =>
    !!row &&
    whole.some((both) =>
      both.some((one) => Math.abs(middle(one!) - middle(row)) < 0.6 * spacing),
    );
  const rows = pairs.filter(([a, b]) => (a && b) || !isAgain(a ?? b));
  return rows.map((both) => {
    const saw = readers.flatMap((reader, i) =>
      both[i] ? [{ reader, row: both[i], ...read(both[i]) }] : [],
    );
    const numbers: VotedRow["numbers"] = {};
    for (const name of figureNames)
      if (onPage.has(name))
        numbers[name] = saw.map(({ reader, row }) => ({
          reader,
          value: row.figures[name]
            ? valueOf(name, row.figures[name].text)
            : null,
        }));
    const vote = <T>(of: (one: (typeof saw)[number]) => T | null): Vote<T>[] =>
      saw.map((one) => ({ reader: one.reader, value: of(one) }));
    const row: Omit<VotedRow, "clear"> = {
      ...(saw.every(({ row }) => row.carried) && { carried: true as const }),
      section: saw.find(({ row }) => row.section)?.row.section ?? null,
      sections: vote(({ row }) => row.section),
      serial: saw.find(({ row }) => row.serial !== null)?.row.serial ?? null,
      serials: saw.flatMap(({ row }) => row.serial ?? []),
      top: Math.min(...saw.map(({ row }) => row.line.top)),
      bottom: Math.max(
        ...saw.map(({ row }) => (row.more.at(-1) ?? row.line).bottom),
      ),
      numbers,
      unit: unitIn(
        saw.flatMap(({ row }) =>
          row.figures.qty ? [row.figures.qty.text] : [],
        ),
      ),
      dates: {
        from: vote(({ from }) => from),
        to: vote(({ to }) => to),
      },
      text: vote(({ name }) => name || null),
      leftOver: saw.some(({ reader, row }) =>
        hasLeftOver(readings[reader], row),
      ),
    };
    return { ...row, clear: clearIn(row) };
  });
}

/** Two votes with the same value. */
export const same = <T>(votes: Vote<T>[] | undefined): boolean =>
  votes?.length === 2 &&
  votes[0]!.value !== null &&
  votes[0]!.value === votes[1]!.value;

function clearIn(row: Omit<VotedRow, "clear">): LineField[] {
  const { numbers, dates, text } = row;
  const clear: LineField[] = figureNames.filter((name) => same(numbers[name]));
  if (!clear.includes("qty") && oneQuantityFits(row)) clear.push("qty");
  if (same(dates.from)) clear.push("from");
  if (same(dates.to)) clear.push("to");
  const [a, b] = text.map(({ value }) => (value ? letters(value) : null));
  if (a && a === b) clear.push("text");
  return clear;
}

/** One reader has the quantity, the other missed it, and it fits the rate and amount that both saw. */
function oneQuantityFits({ numbers }: Omit<VotedRow, "clear">) {
  const seen = numbers.qty?.flatMap(({ value }) => value ?? []) ?? [];
  if (numbers.qty?.length !== 2 || seen.length !== 1) return false;
  if (!same(numbers.rate) || !same(numbers.amount)) return false;
  const [qty, rate, amount] = [
    seen[0],
    numbers.rate![0]!.value,
    numbers.amount![0]!.value,
  ];
  return (
    typeof qty === "number" &&
    typeof rate === "number" &&
    qty * rate === Number(amount) * 1000
  );
}

/**
 * A row that has figures, but no name that the first reader could make letters of. It is printed in another language,
 * because both readers know only English letters.
 */
export const isForeign = ({ text, numbers }: VotedRow) =>
  text.some(({ reader, value }) => reader === "paddle" && !value) &&
  !!shown(numbers.amount);

/** The one value to show for a figure: the newest of AI, otherwise the first reader's, otherwise the second's. */
export function shown<T>(votes: Vote<T>[] = []): T | null {
  const seen = votes.filter(({ value }) => value !== null);
  const ai = seen.findLast(({ reader }) => reader.startsWith("ai"));
  return (ai ?? seen[0])?.value ?? null;
}

/** The name to show. If only the spaces differ, the second reader's, which separates words better. */
export function shownName({ text, clear }: VotedRow): string {
  const second = text.find(({ reader }) => reader === "tesseract")?.value;
  return (clear.includes("text") ? second : null) ?? shown(text) ?? "";
}

type Labelled = Exclude<Entry, Row>;

const isAlike = (a: Labelled, b: Labelled) => {
  if (a.is !== b.is) return false;
  if (a.is === "total") return b.is === "total" && a.name === b.name;
  if (a.is === "subtotal")
    return (
      b.is === "subtotal" &&
      alike(letters(a.section), letters(b.section)) >= 0.8
    );
  return b.is === "receipt" && letters(a.ref) === letters(b.ref);
};

const labelOf = (
  entry: Labelled,
): Pick<VotedTotal, "name" | "part" | "of" | "date" | "carried"> => ({
  ...(entry.is === "subtotal" && entry.carried && { carried: true as const }),
  name: entry.is === "total" ? entry.name : entry.is,
  ...(entry.is === "total" && entry.part && { part: entry.part }),
  of:
    entry.is === "subtotal"
      ? entry.section
      : entry.is === "receipt"
        ? entry.ref
        : null,
  date: entry.is === "receipt" ? entry.date : null,
});

/** Subtotals, totals and receipts. They are clear if both readers saw the same label and the same paise. */
export function compareTotals(readings: Readings): VotedTotal[] {
  const [paddle, tesseract] = readers.map((name) =>
    readings[name].entries.filter(
      (entry): entry is Labelled => entry.is !== "row",
    ),
  );
  const pairs = pair(paddle!, tesseract!, 0.8);
  return pairs.map(([a, b]) => {
    const entry = (a ?? b)!;
    const value = (one: Labelled) => {
      const paise = toPaise(one.amount.text);
      return one.is === "total" && one.refund && paise !== null
        ? -Math.abs(paise)
        : paise;
    };
    const votes: Vote<number>[] = [
      ...(a ? [{ reader: "paddle" as const, value: value(a) }] : []),
      ...(b ? [{ reader: "tesseract" as const, value: value(b) }] : []),
    ];
    const isSameDay =
      a?.is === "receipt" &&
      b?.is === "receipt" &&
      !!a.date &&
      a.date === b.date;
    return {
      ...labelOf(entry),
      ...(isSameDay && { dateTwice: true as const }),
      top: entry.line.top,
      bottom: entry.line.bottom,
      votes,
      clear: !!a && !!b && isAlike(a, b) && same(votes),
      ...(a && b && !isAlike(a, b) && { other: labelOf(b) }),
    };
  });
}

/** "07-10-2026 10:55" can be read as 10.55. Close behind a day, that is a time. */
const isTime = ({ pieces }: Line, piece: Piece, height: number) => {
  const before = pieces[pieces.indexOf(piece) - 1];
  return (
    !!before &&
    toDates(before.text) !== null &&
    piece.left - before.right < 1.2 * height &&
    /^([01]?\d|2[0-3])\.[0-5]\d$/.test(piece.text)
  );
};

/** Money that a reader saw, on a line that neither reader could name. */
export function unexplained(readings: Readings): Piece[] {
  return readers.flatMap((reader) => {
    const { layout, entries } = readings[reader];
    const other = readings[otherOf(reader)].entries;
    const named = new Set(entries.map(({ line }) => line));
    return layout.lines.flatMap((line, at) =>
      isAside(layout, at) ||
      named.has(line) ||
      other.some((entry) => isAtHeight(entry, line))
        ? []
        : line.pieces.filter(
            (piece) =>
              hasPaise(piece.text) && !isTime(line, piece, layout.height),
          ),
    );
  });
}

const otherOf = (reader: PhotoReader) =>
  reader === "paddle" ? "tesseract" : "paddle";

export const isAtHeight = (entry: Entry, { top, bottom }: Line) =>
  Math.abs(middle(entry) - (top + bottom) / 2) < 0.8;
