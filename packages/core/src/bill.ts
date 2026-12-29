import { categoryOfSection, type Category } from "./categories";
import { alike } from "./device-reading/columns";
import { isForeign, shown, shownName } from "./device-reading/compare";
import { toDate, toMoney, toQuantity } from "./device-reading/figures";
import { saysHospital } from "./device-reading/header";
import {
  partsOf,
  settle,
  type Found,
  type Totals,
} from "./device-reading/settle";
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
import type { IsoDate, ReadRow, TotalName, VotedRow } from "./schema";

// Joins the pages into one bill, as the family sees it. Nothing here chooses a figure to make a sum fit.

/** A value, and whether the two readers of a photo saw the same. */
export type Shown<T> = { value: T; clear: boolean };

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
  /** The two readers of a photo differ on these. */
  notClear: LineFigure[];
  /** What else is printed on the row, for the checks. Not kept for a photo, which is not checked. */
  printed?: Pick<ReadRow, "from" | "to" | "mrp" | "discount" | "tax">;
  /** Its place on the page, from 1. */
  place: number;
  /** Only for a line that the family set right: what had been read. */
  corrected?: Pick<Line, "text" | "qtyMilli" | "ratePaise" | "amountPaise">;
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

/** Letters that are not Latin, and no word that is. The readers know only English. */
const isRegional = (text: string) =>
  /(?:(?=\p{L})\P{Script=Latin}.*){2}/u.test(text) &&
  !/\p{Script=Latin}{3}/u.test(text);

const plain = (value: string) =>
  value.toLowerCase().replace(/[^\p{L}\p{N}]/gu, "");

type Rows = {
  lines: Omit<Line, "page" | "place">[];
  unread: Unread[];
  /** The section that goes on after the page. */
  section: string | null;
};

const orNull = (value: number | string | null) =>
  typeof value === "number" ? value : null;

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

function fromVotes(row: VotedRow, items: Items) {
  const { numbers, clear } = row;
  const names = row.text.flatMap(({ value }) => value ?? []);
  const item = itemOf(names, row.section, items);
  // The readers can differ in a space or a letter. The one that is written as in our list has it right.
  // One that has less on it than the other is cut short.
  const name = shownName(row);
  const spelled = names.find(
    (one) =>
      item.itemId &&
      items.isSpelled(one) &&
      alike(plain(one), plain(name)) >= 0.8,
  );
  return {
    serial: row.serial,
    ...item,
    section: row.section,
    text: spelled ?? name,
    qtyMilli: orNull(shown(numbers.qty)),
    unit: row.unit,
    ratePaise: orNull(shown(numbers.rate)),
    amountPaise: orNull(shown(numbers.amount)),
    notClear: lineFigures.filter(
      (name) => numbers[name] && !clear.includes(name),
    ),
  };
}

/** The item that the readers' names stand for. If they name two items, nobody knows which one it is. */
function itemOf(names: string[], section: string | null, items: Items) {
  const found = new Set(names.flatMap((name) => items.find(name) ?? []));
  const [item] = found;
  const groups = new Set([...found].map(({ category }) => category));
  return {
    itemId: item && found.size === 1 ? item.id : null,
    // Without a heading above it, a charge such as "Pharmacy" says itself where it belongs.
    category:
      item && groups.size === 1
        ? item.category
        : categoryOfSection(section ?? names[0] ?? null),
  };
}

/** A name in our list is English, also if one reader missed it. */
const isRegionalRow = (row: VotedRow, items: Items) =>
  isForeign(row) && !row.text.some(({ value }) => value && items.find(value));

const isRegionalPlace = ({ reason }: Unread) => reason === "language";

/**
 * The regional lines that the phone saw on a photo, for when AI read the page and said nothing of them. A line is never
 * hidden. One whose amount AI did read is left out.
 */
function regionalOfPhone(
  page: PageRecord,
  lines: Rows["lines"],
  items: Items,
): Unread[] {
  const rows = page.photo?.rows ?? [];
  const amountOf = (row: VotedRow) => orNull(shown(row.numbers.amount));
  const count = <T>(all: T[], is: (one: T) => boolean) => all.filter(is).length;
  const places: Unread[] = [];
  let after = 0;
  for (const row of rows) {
    const amount = amountOf(row);
    if (!isRegionalRow(row, items)) {
      const found = lines.findIndex(
        (line, i) => i >= after && line.amountPaise === amount,
      );
      if (found >= 0) after = found + 1;
    } else if (
      count(lines, (line) => line.amountPaise === amount) <=
      count(
        rows,
        (one) => !isRegionalRow(one, items) && amountOf(one) === amount,
      )
    )
      places.push({ after, reason: "language" });
  }
  return places;
}

/**
 * The lines of one page, and the places where something could not be read. A section goes on over the end of a page, so
 * it can have begun before.
 */
export function linesOf(
  page: PageRecord,
  items: Items,
  before: string | null = null,
): Rows {
  const read = pageOf(page);
  let section = before;
  const lines: Rows["lines"] = [];
  const unread: Unread[] = [];
  const add = (reason: Unread["reason"]) =>
    unread.push({ after: lines.length, reason });
  if (read) {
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
      section = row.section ?? section;
      if (isRegional(row.text)) add("language");
      else lines.push(fromRow(row, section, items));
      gaps(i + 1);
    }
    if (read.isBill && page.results.O3?.ok && !unread.some(isRegionalPlace))
      unread.push(...regionalOfPhone(page, lines, items));
    return { lines, unread, section };
  }
  const { rows = [], gaps = [] } = photoOf(page) ?? {};
  for (const [i, row] of rows.entries()) {
    if (gaps.includes(i)) add("other");
    if (isRegionalRow(row, items)) add("language");
    else lines.push(fromVotes(row, items));
  }
  if (rows.length && (page.cutOff || gaps.includes(rows.length))) add("other");
  return { lines, unread, section: rows.at(-1)?.section ?? before };
}

const totalNames: readonly string[] = [
  "gross",
  "discount",
  "tax",
  "roundOff",
  "net",
  "credited",
  "balance",
] satisfies TotalName[];

type PageTotals = {
  totals: Totals<Shown<number>>;
  /** What some of them were made of. */
  parts: Found<Shown<number>>[];
};

function totalsOnPage(page: PageRecord): PageTotals {
  const read = pageOf(page);
  if (!read) return phoneTotals(photoOf(page));
  const found: Totals<Shown<number>> = Object.fromEntries(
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
  // AI can leave out a total that both readers of the phone saw alike. Only for a page on which AI found totals.
  if (!read.isBill || !page.results.O3?.ok || !Object.keys(found).length)
    return { totals: found, parts };
  const phone = phoneTotals(page.photo);
  const sure = Object.entries(phone.totals).filter(([, total]) => total.clear);
  return {
    totals: { ...Object.fromEntries(sure), ...found },
    parts: phone.parts.filter(
      ({ name }) => phone.totals[name]?.clear && !found[name],
    ),
  };
}

const sums = {
  add: (a: Shown<number>, b: Shown<number>): Shown<number> => ({
    value: a.value + b.value,
    clear: a.clear && b.clear,
  }),
  paiseOf: ({ value }: Shown<number>) => value,
};

function phoneTotals(photo: PageRecord["photo"]): PageTotals {
  const found = (photo?.totals ?? []).flatMap(
    ({ name, votes, clear, part }): Found<Shown<number>>[] => {
      const value = shown(votes);
      return totalNames.includes(name) && value !== null
        ? [
            {
              name: name as TotalName,
              value: { value, clear },
              ...(part && { part }),
            },
          ]
        : [];
    },
  );
  return { totals: settle(found, sums), parts: partsOf(found) };
}

/**
 * The totals of the bill stand after its last row, sometimes over two pages. If there are none, such as on a bill with
 * lists added behind it, they are those of the last page that has a total.
 */
function totalsOfBill(
  pages: ({ lines: unknown[] } & PageTotals)[],
): Totals<Shown<number>> {
  const from = Math.max(
    0,
    pages.findLastIndex(({ lines }) => lines.length > 0),
  );
  const last = pages.slice(from);
  const found = settle(
    last.flatMap(({ totals, parts }, i) => [
      ...Object.entries(totals).flatMap(([name, value]) =>
        parts.some((part) => part.name === name)
          ? []
          : [{ name: name as TotalName, value }],
      ),
      // The next page can print a discount again.
      ...parts.filter(
        ({ part, value }) =>
          !last
            .slice(0, i)
            .some((page) =>
              page.parts.some(
                (one) => one.part === part && one.value.value === value.value,
              ),
            ),
      ),
    ]),
    sums,
  );
  if (found.gross) return found;
  const earlier = pages.findLast(({ totals }) => totals.gross)?.totals;
  return { ...earlier, ...found };
}

/** A total of nothing, such as on a receipt behind the bill, must not stand in the way of the real one. */
const withoutZero = <T extends { totals: Totals<Shown<number>> }>(
  page: T,
): T => {
  if (page.totals.gross?.value !== 0) return page;
  const totals = { ...page.totals };
  delete totals.gross;
  return { ...page, totals };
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

/** One field of the page tops: what is sure on any page, otherwise what was seen first. */
function fromHeaders(
  pages: PageRecord[],
  field: "hospital" | "admitted" | "discharged",
): Shown<string> | null {
  const seen = pages.flatMap((page): Shown<string>[] => {
    const read = pageOf(page);
    if (read) {
      const value = read.header?.[field];
      return value ? [{ value, clear: true }] : [];
    }
    const [first, second] = (["paddle", "tesseract"] as const).map(
      (reader) =>
        photoOf(page)?.headers.find((one) => one.reader === reader)?.page
          .header?.[field] ?? null,
    );
    if (!first && !second) return [];
    const same = !!first && !!second && plain(first) === plain(second);
    // One reader alone can take any large text for the hospital.
    if (field === "hospital" && !same) {
      const named = [first, second].find((name) => name && saysHospital(name));
      return named ? [{ value: named, clear: false }] : [];
    }
    // The second reader separates words better.
    return [{ value: (same ? second : (first ?? second))!, clear: same }];
  });
  return seen.find(({ clear }) => clear) ?? seen[0] ?? null;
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
): Bill {
  let section: string | null = null;
  const pages = records.map((page, i) => {
    const { lines, unread, ...after } = linesOf(page, items, section);
    ({ section } = after);
    return {
      number: i + 1,
      status: statusOf(record, page, i + 1),
      lines: lines.map((line, at) =>
        edited(
          { ...line, page: i + 1, place: at + 1 },
          page,
          record.edits ?? [],
          items,
        ),
      ),
      unread,
      ...totalsOnPage(page),
    };
  });
  const numbered = numberRows(pages.flatMap(({ lines }) => lines));
  const { corrected } = record;
  const stay = (field: keyof Stay): Shown<string> | null => {
    const value = corrected?.[field];
    if (value === undefined) return fromHeaders(records, field);
    return value ? { value, clear: true } : null;
  };
  const [admitted, discharged] = [stay("admitted"), stay("discharged")];
  // A bill that charges something cannot come to nothing. What has to be paid still can.
  const isCharged = numbered.some(({ amountPaise }) => amountPaise);
  const totals = totalsOfBill(isCharged ? pages.map(withoutZero) : pages);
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
    pages: pages.map(({ totals, number, status, unread }) => ({
      number,
      status,
      unread,
      lines: numbered.filter((line) => line.page === number),
      hasTotals: Object.keys(totals).length > 0,
    })),
    total: isCharged && total?.value === 0 ? null : total,
    totals,
  };
}
