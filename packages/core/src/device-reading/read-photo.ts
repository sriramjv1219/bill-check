import { isOtherPage } from "./complete";
import type { PageText, ReadPage, VotedRow, VotedTotal } from "../schema";
import {
  compareRows,
  compareTotals,
  isAtHeight,
  isForeign,
  spacingOf,
  unexplained,
  type PhotoReader,
  type Readings,
  shown,
} from "./compare";
import { hasPaise } from "./figures";
import { readHeader, stayLines } from "./header";
import {
  isNoCharge,
  isNamed,
  isSection,
  receiptOf,
  subtotalOf,
  totalOf,
} from "./labels";
import { isNumber, median, type Line } from "./lines";
import {
  layOutPhoto,
  readPhotoText,
  withColumnsOf,
  type PhotoText,
} from "./photo-text";
import { sumWith, toPage, type Carry, type Row } from "./rows";

export type PhotoReading = {
  /** Why the page cannot be used at all, or null. */
  why: "no_columns" | "reader_failed" | null;
  /** Something on the page is a row, and nobody read it. */
  missingRows: boolean;
  /** Where: the number of rows that stand above it. A row in another language is not here, because it was seen. */
  gaps: number[];
  noMoney: boolean;
  /** F4 S59.4: the heading at the foot of the page, if it has no rows under it. */
  lastHeading?: string;
  rows: VotedRow[];
  totals: VotedTotal[];
  /** The top of the page, as each reader saw it. */
  headers: { reader: PhotoReader; page: ReturnType<typeof readHeader> }[];
  discountPercent: ReadPage["discountPercent"];
  /** What each reader noted that no figure tells, for the checks. Not in a page saved before F5. */
  notes?: ({ reader: PhotoReader } & Notes)[];
  /** Where the heading lines of the tables and the lines with the stay dates are, for a cut-out of the page. */
  places?: { headings: Place[]; stay: (Place & { field: string })[] };
  carry: Carry;
};
type Place = { top: number; bottom: number };

/** What a page says about payments, tax and discounts beside its totals. */
export type Notes = Pick<
  ReadPage,
  | "discountPercent"
  | "otherPayments"
  | "payments"
  | "advanceUnclear"
  | "taxUnclear"
  | "partDiscount"
>;

/**
 * What a reader noted. A receipt stands in the list of advances if either reader found the heading of that list above
 * it: the other one only missed the heading.
 */
function notesOf({ layout, entries }: PhotoText, other: PhotoText): Notes {
  const isListed = ({ line }: { line: { top: number; bottom: number } }) =>
    other.entries.some(
      (one) =>
        one.is === "receipt" &&
        one.listed &&
        one.line.top < line.bottom &&
        one.line.bottom > line.top,
    );
  const known = entries.map((entry) =>
    entry.is === "receipt" && isListed(entry)
      ? { ...entry, listed: true }
      : entry,
  );
  const page = toPage(layout, known, { pdfCheck: null });
  const { otherPayments, payments, advanceUnclear, taxUnclear } = page;
  return {
    discountPercent: page.discountPercent,
    ...(otherPayments && { otherPayments }),
    ...(payments && { payments }),
    ...(advanceUnclear && { advanceUnclear }),
    ...(taxUnclear && { taxUnclear }),
    ...(page.partDiscount && { partDiscount: true }),
  };
}

/** Where there is ink on the tidied page: a character for each of 400 heights and 100 places, "1" for ink. */
export type Ink = { across: number; down: number; bits: string };

type Text = PageText | null;

/** Compares what the two readers saw on one photo. One reader alone proves nothing. */
export function readPhotoPage(
  seen: { paddle: Text; tesseract: Text },
  ink: Ink | null,
  carry: Carry,
): PhotoReading {
  const alone = !seen.paddle || !seen.tesseract;
  const nothing: PageText = { words: [], shape: 1 };
  const first = seen.paddle ?? nothing;
  const second = seen.tesseract ?? nothing;
  const a = layOutPhoto(first, carry, 0.6);
  // The second reader draws its boxes tightly around the letters, so its text seems less tall.
  const b = layOutPhoto(second, carry, 0.8);
  const paddle = readPhotoText(first, withColumnsOf(a, b), carry);
  const tesseract = readPhotoText(second, withColumnsOf(b, a), carry);
  const readings: Readings = { paddle, tesseract };

  const compared = compareRows(readings);
  const serials = serialCheck(compared, carry);
  const rows = compared.map((row, i) => ({ ...row, serial: serials.sure[i]! }));
  const totals = compareTotals(readings);
  const texts = [paddle, tesseract];
  const money = texts.some(({ layout }) =>
    layout.lines.some(({ pieces }) =>
      pieces.some(({ text }) => hasPaise(text)),
    ),
  );
  const letters = Math.max(...texts.map((text) => text.letters));
  const noMoney = !money && letters >= 50;
  // A summary page has no rows. It is read if every amount on it has a label.
  const lost =
    rows.length === 0 &&
    !noMoney &&
    (letters < 50 || unexplained(readings).length > 0);
  const best = paddle.columns ? paddle : tesseract;
  const gaps = rows.length
    ? [
        ...serials.jumps,
        ...blankGaps(rows, readings),
        ...lostAmounts(rows, readings, carry.sections),
        ...(ink ? unreadInk(rows, readings, ink) : []),
      ]
    : [];
  const section = sectionAtEnd(
    tesseract.section,
    paddle.section,
    carry.section,
  );
  // F4 S59.4: a heading at the foot of the page, with no rows under it, goes on to the next.
  const atFoot =
    !!(tesseract.lastHeading || paddle.lastHeading) &&
    section !== (rows.at(-1)?.section ?? null);
  return {
    ...(atFoot && section && { lastHeading: section }),
    why: alone ? "reader_failed" : lost ? "no_columns" : null,
    missingRows: gaps.length > 0 || rows.some(isForeign),
    gaps: [...new Set(gaps)].sort((a, b) => a - b),
    noMoney,
    rows,
    totals,
    headers: (["paddle", "tesseract"] as const)
      .filter((reader) => seen[reader])
      .map((reader) => ({
        reader,
        page: readHeader(readings[reader].layout),
      })),
    discountPercent:
      texts
        .flatMap(({ entries }) => entries)
        .flatMap((entry) =>
          entry.is === "total" && entry.name === "discount" && entry.percent
            ? [entry.percent]
            : [],
        )[0] ?? null,
    notes: (["paddle", "tesseract"] as const)
      .filter((reader) => seen[reader])
      .map((reader) => ({
        reader,
        ...notesOf(
          readings[reader],
          readings[reader === "paddle" ? "tesseract" : "paddle"],
        ),
      })),
    places: placesOf(best, texts),
    carry: {
      ...carry,
      // The headings of the page before go on only if this page has none.
      columns: best.columns ?? carry.columns,
      section,
      sections: [
        ...new Set([
          ...tesseract.sections.filter(
            (name) =>
              isSection(name, carry.sections, true) ||
              isNamed(name, paddle.sections, true),
          ),
          ...paddle.sections,
        ]),
      ],
      group: paddle.group ?? tesseract.group,
      dropsZeros: paddle.dropsZeros.filter((name) =>
        tesseract.dropsZeros.includes(name),
      ),
      serial: serials.last,
      after: serials.after,
      linesPaise: sumWith(
        carry,
        gaps.length
          ? [null]
          : rows.map(({ numbers }) => {
              const paise = shown(numbers.amount);
              return typeof paise === "number" ? paise : null;
            }),
      ),
    },
  };
}

const placeOf = (lines: Line[]): Place => ({
  top: Math.min(...lines.map(({ top }) => top)),
  bottom: Math.max(...lines.map(({ bottom }) => bottom)),
});

function placesOf(best: PhotoText, all: PhotoText[]) {
  const { lines, tables } = best.layout;
  return {
    // Columns that go on from the page before have no heading on this one.
    headings: tables.flatMap(({ from, heading }) =>
      heading > 0 ? [placeOf(lines.slice(from - heading, from))] : [],
    ),
    // Both readers can miss one of the two dates.
    stay: all.flatMap(({ layout }) =>
      stayLines(layout).map(({ field, lines }) => ({
        ...placeOf(lines),
        field,
      })),
    ),
  };
}

/**
 * The section that goes on over the end of the page. If the readers differ, one of them missed a heading, or took dirt
 * on the paper for one. A new heading counts if we know it, or if the first reader saw it.
 */
function sectionAtEnd(
  tesseract: string | null,
  paddle: string | null,
  before: string | null,
): string | null {
  if (tesseract && paddle && isNamed(tesseract, [paddle], true))
    return tesseract;
  const known = [tesseract, paddle].find(
    (name) => name && name !== before && isSection(name, [], true),
  );
  return known ?? paddle;
}

/**
 * Printed row numbers go up by one. A number that is misread does not count: the rows around it show that. A jump, or a
 * new start at 1, is real only if both readers saw it or the next number goes on from it.
 */
function serialCheck(
  rows: VotedRow[],
  before: Carry,
): {
  jumps: number[];
  last: number | null;
  after: number;
  /** The number of each row, or null if nobody can be sure of it. */
  sure: (number | null)[];
} {
  let last = before.serial;
  // On the first page, the numbers begin at 1. If the first one is higher, a page can be missing instead.
  const jumps =
    last === null &&
    rows[0]?.serials.every((n) => n === 2) === true &&
    rows[0].serials.length > 0
      ? [0]
      : [];
  const sure: (number | null)[] = [];
  /** Rows since the last number that is sure. They can have a number that nobody could read, or none at all. */
  let between = before.after;
  for (const [i, { serials }] of rows.entries()) {
    const isReal = (serial: number) => {
      if (serials.length === 2 && serials[0] === serials[1]) return true;
      const after = rows.slice(i + 1).findIndex((row) => row.serials.length);
      const goesOn = after >= 0 ? rows[i + 1 + after]!.serials : [];
      return goesOn.some((n) => n > serial && n <= serial + after + 1);
    };
    const from = last;
    // F4: a number that goes back or far ahead at the top of a page is a matter of pages, not of a lost row.
    const isFirst = sure.every((n) => n === null);
    const near = serials.find(
      (serial) =>
        from !== null && serial > from && serial <= from + 1 + between,
    );
    const other = serials.find(
      (serial) =>
        (from === null ||
          serial === 1 ||
          serial > from ||
          (isFirst && serials.length === 2 && serials[0] === serials[1])) &&
        isReal(serial),
    );
    if (near !== undefined) last = near;
    else if (other !== undefined) {
      if (
        from !== null &&
        other !== 1 &&
        !(isFirst && isOtherPage(from + between, other))
      )
        jumps.push(i);
      last = other;
    } else {
      between++;
      sure.push(null);
      continue;
    }
    sure.push(last);
    between = 0;
  }
  return { jumps, last, after: between, sure };
}

/**
 * A line whose amount lost its point in both readers is no row for either of them. Its name is there all the same, so it
 * is a row that nobody read. A total is not one, and neither is anything below the total of the bill.
 */
function lostAmounts(
  rows: VotedRow[],
  { paddle, tesseract }: Readings,
  sections: string[],
): number[] {
  const texts = [paddle, tesseract];
  const entries = texts.flatMap((text) => text.entries);
  const lastRow = Math.max(...rows.map(({ bottom }) => bottom));
  const end = Math.min(
    ...entries.flatMap(({ is, line }) =>
      is === "total" && line.top >= lastRow ? [line.top] : [],
    ),
  );
  return texts.flatMap(({ layout }) =>
    [...(layout.lost ?? [])].flatMap((line) => {
      const label = line.pieces
        .filter(({ text }) => !isNumber(text))
        .map(({ text }) => text)
        .join(" ");
      const isCharge =
        /[a-z]{2}/i.test(label) &&
        line.top < end &&
        !entries.some((entry) => isAtHeight(entry, line)) &&
        !totalOf(label, true) &&
        subtotalOf(label, sections, true) === null &&
        receiptOf(label, true) === null &&
        !isNoCharge(label, true);
      const middle = line.top + line.bottom;
      return isCharge
        ? [rows.filter(({ top, bottom }) => top + bottom < middle).length]
        : [];
    }),
  );
}

/** Two rows of one section stand twice as far apart as usual, with nothing between them, and no numbers that go on. */
function blankGaps(rows: VotedRow[], { paddle, tesseract }: Readings) {
  const middle = ({ top, bottom }: { top: number; bottom: number }) =>
    (top + bottom) / 2;
  const lines = [paddle, tesseract].flatMap(({ layout }) => layout.lines);
  const gaps = rows.slice(1).map((row, i) => middle(row) - middle(rows[i]!));
  const usual = median(gaps);
  const isBlank = (gap: number, i: number) => {
    const [above, below] = [rows[i]!, rows[i + 1]!];
    const goesOn = below.serials.some((n) => above.serials.includes(n - 1));
    if (gap < 1.8 * usual || goesOn || above.section !== below.section)
      return false;
    return !lines.some((line) => {
      const at = middle(line);
      return (
        at > middle(above) + 0.4 * usual && at < middle(below) - 0.4 * usual
      );
    });
  };
  return gaps.flatMap((gap, i) => (isBlank(gap, i) ? [i + 1] : []));
}

/** A wide gap between two rows of one section, with ink under the amounts that neither reader returned. */
function unreadInk(all: VotedRow[], readings: Readings, ink: Ink): number[] {
  const { paddle, tesseract } = readings;
  const lines = [paddle, tesseract].flatMap(({ layout }) => layout.lines);
  const entries = [...paddle.entries, ...tesseract.entries].sort(
    (a, b) => a.line.top - b.line.top,
  );
  const rows = entries.filter((entry): entry is Row => entry.is === "row");
  const amounts = rows.flatMap(({ figures }) => figures.amount ?? []);
  if (!amounts.length) return [];
  const reader = paddle.columns ? paddle : tesseract;
  const usual = spacingOf(
    reader.entries.filter((entry): entry is Row => entry.is === "row"),
  );
  // Places are in % of the height in both directions, see lines.ts.
  const wide = 100 * Math.max(0.1, shapeOf(readings));
  const from = Math.min(...amounts.map(({ left }) => left)) / wide;
  const to = Math.max(...amounts.map(({ right }) => right)) / wide;
  const found: number[] = [];
  for (const [i, entry] of entries.slice(1).entries()) {
    const above = entries[i]!;
    if (above.is !== "row" || entry.line.top - above.line.bottom <= 0) continue;
    const gap =
      (entry.line.top +
        entry.line.bottom -
        above.line.top -
        above.line.bottom) /
      2;
    if (gap <= 1.8 * usual) continue;
    const start = above.line.bottom + 0.2 * usual;
    const end = entry.line.top - 0.2 * usual;
    const at = bands(ink, from, to, start, end, usual).find(
      (at) => !isRead(lines, at),
    );
    if (at !== undefined)
      found.push(
        all.filter(({ top, bottom }) => (top + bottom) / 2 < at).length,
      );
  }
  return found;
}

const shapeOf = ({ paddle, tesseract }: Readings) =>
  paddle.shape || tesseract.shape;

const isRead = (lines: { top: number; bottom: number }[], at: number) =>
  lines.some(({ top, bottom }) => at >= top - 0.4 && at <= bottom + 0.4);

/** The middles of the bands of ink between two heights, each about as tall as a line of text. */
function bands(
  { across, down, bits }: Ink,
  from: number,
  to: number,
  start: number,
  end: number,
  usual: number,
): number[] {
  const found: number[] = [];
  let since: number | null = null;
  let ink = 0;
  const first = Math.max(0, Math.floor((start / 100) * down));
  const last = Math.min(down, Math.ceil((end / 100) * down));
  for (let y = first; y <= last; y++) {
    const row = bits.slice(
      y * across + Math.floor(from * across),
      y * across + Math.ceil(to * across),
    );
    const dark = y < last ? row.split("1").length - 1 : 0;
    if (dark) {
      since ??= y;
      ink += dark;
    } else if (since !== null) {
      const height = ((y - since) / down) * 100;
      if (ink >= 3 && height < usual)
        found.push((((since + y) / 2) * 100) / down);
      since = null;
      ink = 0;
    }
  }
  return found;
}
