import type { Category } from "./categories";
import { itemOf } from "./item-of";
import { toDate, toMoney, toQuantity } from "./device-reading/figures";
import { saysHospital } from "./device-reading/header";
import {
  partsOf,
  settle,
  type Found,
  type Totals,
} from "./device-reading/settle";
import { totalsOfBill, withoutZero, type TotalsOnPage } from "./bill-totals";
import type { Items } from "./items";
import {
  pageOf,
  photoOf,
  sourceOf,
  statusOf,
  type BillRecord,
  type LineEdit,
  type PageRecord,
  type PageStatus,
  type Stay,
} from "./reading";
import { readRowOf } from "./photo/as-read";
import { isRegional } from "./photo/drafts";
import { pageFor } from "./photo/stay";
import type { Figure, SeenPage } from "./photo/types";
import { isTrusted } from "./photo/votes";
import { seeBill } from "./photo/whole-bill";
import type { IsoDate, ReadPage, ReadRow } from "./schema";

// Joins the pages into one bill, as the family sees it. Nothing here chooses a figure to make a sum fit.

/** A value, and whether it is clear. "readAs" is what was read, if the value was worked out. */
export type Shown<T> = { value: T; clear: boolean; readAs?: T | null };

/** The figures of a line that a family sees. */
export type LineFigure = "qty" | "rate" | "amount";

export type Line = {
  page: number;
  /** The printed number of the row. */
  serial: number | null;
  /** The printed heading it stands under. */
  section: string | null;
  category: Category;
  /** The number of the item in our list, or null if it is not in it. */
  itemId: string | null;
  /** As it is printed. */
  text: string;
  qtyMilli: number | null;
  unit: string | null;
  ratePaise: number | null;
  /** Null: the row was seen, but not its amount. */
  amountPaise: number | null;
  /** The readings of a photo differ on these, or only one reader of the phone has them. */
  notClear: LineFigure[];
  /** Figures that were worked out from the total, with what was read. */
  readAs?: Partial<Record<LineFigure, number | null>>;
  /** What else is printed on the row, for the checks. */
  printed?: Pick<ReadRow, "from" | "to" | "mrp" | "discount" | "tax">;
  /** Its place on the page, from 1. */
  place: number;
  /** On a photo: which row it is, and its figures as they were read, before any sum changed them. */
  row?: LineEdit["row"];
  /** Only for a line that the family set right: what had been read. */
  corrected?: Pick<Line, "text" | "qtyMilli" | "ratePaise" | "amountPaise">;
  /** On such a line of a photo: the figures that the family typed. The others can still be worked out anew. */
  typed?: LineFigure[];
};

/** Something on a page that nobody could read. It is in no sum. */
export type Unread = {
  /** How many lines of the page stand above it. */
  after: number;
  reason: "language" | "other";
};

export type BillPage = {
  number: number;
  status: PageStatus | null;
  lines: Line[];
  unread: Unread[];
  hasTotals: boolean;
  /** Rows of a photo that were read twice and are counted once: how many lines stand above each. */
  readTwice?: number[];
};

export type Bill = {
  hospital: Shown<string> | null;
  admitted: Shown<IsoDate> | null;
  discharged: Shown<IsoDate> | null;
  /** The dates that the family took out. They were not "not read". */
  emptied: ("admitted" | "discharged")[];
  /** Null if a date is missing, or if the dates cannot be right. */
  nights: number | null;
  pages: BillPage[];
  /** The full amount, before any discount or advance. Null if it was not read. */
  total: Shown<number> | null;
  totals: Totals<Shown<number>>;
};

const plain = (value: string) =>
  value.toLowerCase().replace(/[^\p{L}\p{N}]/gu, "");

type Rows = {
  lines: Omit<Line, "page" | "place">[];
  unread: Unread[];
  /** The section that goes on after the page. */
  section: string | null;
};

function printedOf({ from, to, mrp, discount, tax }: ReadRow) {
  const printed = { from, to, mrp, discount, tax };
  return Object.values(printed).some(Boolean) ? { printed } : {};
}

const fromRow = (row: ReadRow, section: string | null, items: Items) => ({
  serial: row.serial,
  ...itemOf([row.text], section, items),
  section,
  text: row.text,
  qtyMilli: toQuantity(row.qty)?.milli ?? null,
  unit: row.unit,
  ratePaise: toMoney(row.rate),
  amountPaise: toMoney(row.amount),
  notClear: [],
  ...printedOf(row),
});

const lineFigures = ["qty", "rate", "amount"] as const;

/** Shown as it is. What AI alone read has nothing to be compared with, and is not marked. */
function isClear(figure: Figure<unknown>): boolean {
  if (isTrusted(figure)) return true;
  return (
    figure.trust !== "disputed" &&
    // Worked out, and by nobody read.
    figure.readAs === undefined &&
    // What the phone did not see says nothing against it. If nobody could read it, the phone could not either.
    figure.votes.every(
      ({ reader, value }) =>
        reader.startsWith("ai") || (value === null && figure.value !== null),
    )
  );
}

const readAsOf = <T>({ readAs }: Figure<T>) =>
  readAs === undefined ? {} : { readAs };

/** The lines of a photo page, after all its readings were compared. */
function fromPhoto(page: SeenPage, items: Items): Rows {
  const placeOf = (id: string | null) =>
    page.rows.findIndex((row) => row.id === id) + 1;
  return {
    lines: page.rows.map((row) => {
      const { figures, fixed } = row;
      const read = readRowOf(row, items);
      const names =
        fixed && fixed.text !== fixed.was.text
          ? [fixed.text]
          : row.text.votes.flatMap(({ value }) => value ?? []);
      const readAs = Object.fromEntries(
        lineFigures.flatMap((name) =>
          figures[name]?.readAs === undefined
            ? []
            : [[name, figures[name].readAs]],
        ),
      );
      return {
        ...fromRow(read, row.section.value, items),
        ...itemOf(names, row.section.value, items),
        ...(fixed && {
          text: fixed.text,
          corrected: fixed.was,
          typed: lineFigures.filter(
            (name) => figures[name]?.trust === "corrected",
          ),
        }),
        notClear: lineFigures.filter(
          (name) => figures[name] && !isClear(figures[name]),
        ),
        ...(Object.keys(readAs).length && { readAs }),
        ...(row.read && { row: { id: row.id, ...row.read } }),
      };
    }),
    unread: page.gaps
      .map(({ after, reason }) => ({ after: placeOf(after), reason }))
      .sort((a, b) => a.after - b.after),
    section: page.section,
  };
}

function photoTotals({ totals }: SeenPage, byAi: boolean): PageTotals {
  /** AI read the whole page without it, and only one reader of the phone has it. */
  const isAlone = ({ votes }: Figure<number>) =>
    byAi && votes.filter(({ value }) => value !== null).length < 2;
  const found = totals.flatMap(
    ({ name, part, figure }): Found<Shown<number>>[] =>
      name === "subtotal" ||
      name === "receipt" ||
      figure.value === null ||
      (isAlone(figure) &&
        !isTrusted(figure) &&
        !figure.votes.some(({ reader }) => reader.startsWith("ai")))
        ? []
        : [
            {
              name,
              value: {
                value: figure.value,
                clear: isClear(figure),
                ...readAsOf(figure),
              },
              ...(part && { part }),
            },
          ],
  );
  return { totals: settle(found, sums), parts: partsOf(found) };
}

/**
 * The lines of a page that was copied from PDF text, and the places where something could not be read. A section goes
 * on over the end of a page, so it can have begun before.
 */
function linesOf(read: ReadPage, items: Items, before: string | null): Rows {
  let section = before;
  const lines: Rows["lines"] = [];
  const unread: Unread[] = [];
  const add = (reason: Unread["reason"]) =>
    unread.push({ after: lines.length, reason });
  // AI gives the place. One that cannot be right is moved to the nearest end, because a missing row is never hidden.
  const placeOf = (afterRow: number) =>
    Math.min(Math.max(Math.floor(afterRow), 0), read.rows.length);
  const gaps = (row: number) => {
    for (const { afterRow, reason } of read.unread)
      if (placeOf(afterRow) === row)
        add(reason === "language" ? "language" : "other");
  };
  gaps(0);
  for (const [i, row] of read.rows.entries()) {
    // F4 S59.4: a row under no heading of its own page goes on from the page that now stands before it.
    section = row.carried ? before : (row.section ?? section);
    if (isRegional(row.text)) add("language");
    else lines.push(fromRow(row, section, items));
    gaps(i + 1);
  }
  // F4 S59.4: a heading at the foot of the page heads the rows of the next one.
  return { lines, unread, section: read.lastHeading ?? section };
}

type PageTotals = TotalsOnPage<Shown<number>>;

function totalsOnPage(read: ReadPage): PageTotals {
  const totals: Totals<Shown<number>> = Object.fromEntries(
    Object.entries(read.totals).flatMap(([name, text]) => {
      const value = toMoney(text);
      return value === null ? [] : [[name, { value, clear: true }]];
    }),
  );
  const parts = (read.parts ?? []).flatMap(({ name, label, amount }) => {
    const value = toMoney(amount);
    return value === null
      ? []
      : [{ name, part: label, value: { value, clear: true } }];
  });
  return { totals, parts };
}

const sums = {
  add: (a: Shown<number>, b: Shown<number>): Shown<number> => ({
    value: a.value + b.value,
    clear: a.clear && b.clear,
    // A part that was worked out makes the sum a worked-out one, so the change is never lost.
    ...((a.readAs !== undefined || b.readAs !== undefined) && {
      readAs:
        a.readAs === null || b.readAs === null
          ? null
          : (a.readAs ?? a.value) + (b.readAs ?? b.value),
    }),
  }),
  paiseOf: ({ value }: Shown<number>) => value,
};

/**
 * The full amount of the bill. A bill can print only what has to be paid. That is the full amount if it says nothing of
 * a discount or tax, and if it is not what is left after an advance.
 */
function fullAmount(totals: Totals<Shown<number>>): Shown<number> | null {
  const { gross, discount, tax, roundOff, net, credited, balance } = totals;
  if (gross) return gross;
  if (!net || discount || tax || roundOff) return null;
  const isBeforeAdvance =
    !credited || net.value - Math.abs(credited.value) === balance?.value;
  return isBeforeAdvance ? net : null;
}

const sureFirst = (seen: Shown<string>[]) =>
  seen.find(({ clear }) => clear) ?? seen[0] ?? null;

/** The hospital: what is sure on any page, otherwise what was seen first. */
function hospitalOf(pages: PageRecord[]): Shown<string> | null {
  return sureFirst(
    pages.flatMap((page): Shown<string>[] => {
      const read = pageOf(page);
      if (read) {
        const value = read.header?.hospital;
        return value ? [{ value, clear: true }] : [];
      }
      const [first, second] = (["paddle", "tesseract"] as const).map(
        (reader) =>
          photoOf(page)?.headers.find((one) => one.reader === reader)?.page
            .header?.hospital ?? null,
      );
      // The second reader separates words better.
      if (first && second && plain(first) === plain(second))
        return [{ value: second, clear: true }];
      // One reader alone can take any large text for the hospital.
      const named = [first, second].find((name) => name && saysHospital(name));
      return named ? [{ value: named, clear: false }] : [];
    }),
  );
}

function dateOf(
  pages: PageRecord[],
  seen: SeenPage[] | null,
  field: "admitted" | "discharged",
): Shown<string> | null {
  if (seen) {
    // The page that the trust in the date is decided on. One reading alone never comes before two that agree.
    const figure = pageFor(seen, (page) => page[field])?.[field];
    return figure?.value
      ? { value: figure.value, clear: isClear(figure) }
      : null;
  }
  return sureFirst(
    pages.flatMap((page) => {
      const value = pageOf(page)?.header?.[field];
      return value ? [{ value, clear: true }] : [];
    }),
  );
}

/** The nights between two days, or null if the second is before the first. */
export function nightsBetween(admitted: IsoDate, discharged: IsoDate) {
  const nights = (Date.parse(discharged) - Date.parse(admitted)) / 86_400_000;
  return nights >= 0 ? nights : null;
}

export type StayProblem = {
  field: keyof Stay;
  is: "hospital" | "date" | "future" | "order";
};

/**
 * What has to be changed before a correction can be kept, or null. A date can be left empty. The screen says which day
 * it is, because nothing here reads a clock. Without a day,
 * no date counts as still to come.
 */
export function stayProblem(
  { hospital, admitted, discharged }: Stay,
  today?: IsoDate,
): StayProblem | null {
  if (!hospital?.trim()) return { field: "hospital", is: "hospital" };
  for (const [field, date] of [
    ["admitted", admitted],
    ["discharged", discharged],
  ] as const) {
    // A year such as 2999 is also no date on a bill. What is wrong with it is that it has not come yet.
    if (date && today && date > today) return { field, is: "future" };
    if (date && toDate(date) !== date) return { field, is: "date" };
  }
  return admitted && discharged && nightsBetween(admitted, discharged) === null
    ? { field: "discharged", is: "order" }
    : null;
}

/** What the family changed, compared with what they were shown. The rest can still be filled by a page that is read later. */
export function changedIn(bill: Bill, typed: Stay): Partial<Stay> {
  const changed: Partial<Stay> = {};
  for (const field of ["hospital", "admitted", "discharged"] as const)
    if (typed[field] !== (bill[field]?.value.trim() ?? null))
      changed[field] = typed[field];
  return changed;
}

/**
 * A row number that nobody could read is known all the same if the numbers around it go on exactly. It only says where
 * the row is, also over the end of a page.
 */
function numberRows(lines: Line[]): Line[] {
  const numbered = [...lines];
  let before = -1;
  for (const [i, { serial }] of lines.entries()) {
    if (serial === null) continue;
    const last = before < 0 ? 0 : lines[before]!.serial!;
    if (serial - last === i - before)
      for (let at = before + 1; at < i; at++)
        numbered[at] = { ...lines[at]!, serial: serial - (i - at) };
    before = i;
  }
  return numbered;
}

/** Everything that is known of the bill. What the family corrected counts before what was read. */
const figureKeys = {
  qty: "qtyMilli",
  rate: "ratePaise",
  amount: "amountPaise",
} as const;

/** The line with what the family typed, if they set this one right and it is still read as it was then. */
function edited(
  line: Line,
  page: PageRecord,
  edits: LineEdit[],
  items: Items,
): Line {
  const edit = edits.find(
    (one) =>
      one.file === page.file &&
      one.at === page.at &&
      one.line === line.place &&
      one.was.source === sourceOf(page) &&
      one.was.text === line.text &&
      one.was.qtyMilli === line.qtyMilli &&
      one.was.ratePaise === line.ratePaise &&
      one.was.amountPaise === line.amountPaise,
  );
  if (!edit) return line;
  const { text, qtyMilli, ratePaise, amountPaise } = edit;
  return {
    ...line,
    ...(text === line.text ? {} : itemOf([text], line.section, items)),
    text,
    qtyMilli,
    ratePaise,
    amountPaise,
    // A figure that the family did not change is as doubtful as it was.
    notClear: line.notClear.filter((figure) => {
      const key = figureKeys[figure];
      return edit[key] === line[key];
    }),
    corrected: {
      text: line.text,
      qtyMilli: line.qtyMilli,
      ratePaise: line.ratePaise,
      amountPaise: line.amountPaise,
    },
  };
}

export function toBill(
  record: BillRecord,
  records: PageRecord[],
  items: Items,
  /** The pages after all decisions, if the bill has photos. */
  seen: SeenPage[] | null = seeBill(record, records, items),
): Bill {
  let section: string | null = null;
  const pages = records.map((page, i) => {
    const photo = seen?.[i]?.photo ? seen[i] : null;
    const read = photo ? null : pageOf(page);
    const { lines, unread, ...after } = photo
      ? fromPhoto(photo, items)
      : read
        ? linesOf(read, items, section)
        : { lines: [], unread: [], section };
    section = after.section ?? section;
    const placed = lines.map((line, at) => ({
      ...line,
      page: i + 1,
      place: at + 1,
    }));
    return {
      number: i + 1,
      status: statusOf(record, page, i + 1),
      lines: photo
        ? placed
        : placed.map((line) => edited(line, page, record.edits ?? [], items)),
      unread,
      ...(photo?.removed.length && {
        readTwice: photo.removed.map(
          (id) => photo.rows.findIndex((row) => row.id === id) + 1,
        ),
      }),
      ...(photo
        ? photoTotals(photo, !!page.results.O3?.ok)
        : read
          ? totalsOnPage(read)
          : { totals: {}, parts: [] }),
    };
  });
  const numbered = numberRows(pages.flatMap(({ lines }) => lines));
  const { corrected } = record;
  const stay = (field: keyof Stay): Shown<string> | null => {
    const value = corrected?.[field];
    if (value === undefined)
      return field === "hospital"
        ? hospitalOf(records)
        : dateOf(records, seen, field);
    return value ? { value, clear: true } : null;
  };
  const [admitted, discharged] = [stay("admitted"), stay("discharged")];
  // A bill that charges something cannot come to nothing. What has to be paid still can.
  const isCharged = numbered.some(({ amountPaise }) => amountPaise);
  const totals = totalsOfBill(isCharged ? pages.map(withoutZero) : pages, sums);
  const total = fullAmount(totals);
  return {
    hospital: stay("hospital"),
    admitted,
    discharged,
    emptied: (["admitted", "discharged"] as const).filter(
      (field) => corrected?.[field] === null,
    ),
    nights:
      admitted && discharged
        ? nightsBetween(admitted.value, discharged.value)
        : null,
    pages: pages.map(({ totals, number, status, unread, readTwice }) => ({
      number,
      status,
      unread,
      ...(readTwice && { readTwice }),
      lines: numbered.filter((line) => line.page === number),
      hasTotals: Object.keys(totals).length > 0,
    })),
    total: isCharged && total?.value === 0 ? null : total,
    totals,
  };
}
