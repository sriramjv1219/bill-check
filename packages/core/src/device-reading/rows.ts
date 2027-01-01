import type { PageText, ReadPage, TotalName } from "../schema";
import {
  columnsBySums,
  columnsByTotal,
  headingLine,
  type Column,
  type Columns,
  type ColumnName,
} from "./columns";
import {
  hasPaise,
  nameAndDates,
  toDates,
  toMoney,
  toQuantity,
} from "./figures";
import { hospitalOf, readHeader } from "./header";
import { halvesMatch, taxOfRow, type TaxColumn } from "./tax";
import {
  isNoCharge,
  saysWasPaid,
  saysWhoPays,
  speaksOfInsurer,
  isNamed,
  namesPatientNumber,
  isSection,
  receiptOf,
  saysPaid,
  simple,
  subtotalOf,
  totalOf,
} from "./labels";
import { isNumber, toLines, type Line, type Piece } from "./lines";
import { partsOf, settle, type Found } from "./settle";

// Names each printed line of a page: a row, a subtotal, a total, a receipt, or something else.

/** The columns whose figures count. Every number in them has to be used. */
export const figureNames = [
  "qty",
  "rate",
  "mrp",
  "discount",
  "tax",
  "amount",
] as const;
export type FigureName = (typeof figureNames)[number];
const isFigure = (name: string): name is FigureName =>
  (figureNames as readonly string[]).includes(name);

/** What a line was read as. The pieces stay with it, so a test can see that no number was lost or moved. */
export type Entry = {
  line: Line;
  /** What a total prints beside its amount, such as the sum of the quantities. */
  beside?: Piece[];
} & (
  | {
      is: "row";
      section: string | null;
      serial: number | null;
      figures: Partial<Record<FigureName, Piece>>;
      /** Every figure that stands in a column of the tax, also the one in the figures. */
      taxes: { piece: Piece; column: TaxColumn }[];
      text: Piece[];
      dates: Piece | null;
      /** The lines that a long name goes on in. */
      more: Line[];
      /** No heading of this page stands above it: its section is the one of the page before. */
      carried?: boolean;
    }
  | {
      is: "subtotal";
      section: string;
      amount: Piece;
      /** It stands above its rows. These are the ones that add up to it, if any do. */
      above?: Line[];
      /** It names no section, and no heading of its page stands above it. */
      carried?: boolean;
    }
  | {
      is: "total";
      name: TotalName;
      amount: Piece;
      percent: string | null;
      refund: boolean;
      /** The label, if it is one discount of several or an amount before or after one. See settle.ts. */
      part?: string;
    }
  | {
      is: "receipt";
      ref: string;
      date: string | null;
      amount: Piece;
      /** It stands in a list of advances or deposits, or says itself that it is one. */
      listed: boolean;
    }
);

export type Row = Extract<Entry, { is: "row" }>;

/** What goes on from one page to the next. */
export type Carry = {
  columns: Columns | null;
  section: string | null;
  serial: number | null;
  /** Rows after that number whose own number nobody could read. */
  after: number;
  sections: string[];
  /** What the first page prints above its table. Later pages often print it again. */
  above: string[] | null;
  /** The columns for money in which this bill drops zeros at the end of a number: 500 and 12.5. */
  dropsZeros?: ColumnName[];
  /** On a bill that prints the total of a group above its rows: the group that goes on. */
  group?: Group | null;
  /** What all lines so far come to. Missing if one of them, or a page, could not be read. */
  linesPaise?: number;
};

/** A group of rows whose total stands above them, and what is left of it. */
type Group = {
  name: string;
  leftPaise: number;
  /** It has smaller groups in it. */
  nested: boolean;
};

export const firstPage: Carry = {
  columns: null,
  section: null,
  serial: null,
  after: 0,
  sections: [],
  above: null,
  linesPaise: 0,
};

/** What the lines come to with those of one more page. */
export const sumWith = (carry: Carry, amounts: (number | null)[]) =>
  amounts.reduce<number | undefined>(
    (sum, paise) =>
      sum === undefined || paise === null ? undefined : sum + paise,
    carry.linesPaise,
  );

export type Layout = {
  lines: Line[];
  height: number;
  /** The columns that are valid from this line on, by its number. The heading itself is one or two lines above it. */
  tables: { from: number; heading: number; columns: Column[] }[];
  by: Columns["by"] | null;
  unsure?: Columns["unsure"];
  /**
   * Lines that are no part of the bill's content: page numbers, the total of a page and what is carried to the next
   * one, and the top of the first page printed again.
   */
  aside: Set<Line>;
  /** Lines of a photo whose amount was left out, because it has lost its point. */
  lost?: Set<Line>;
};

const textOf = (pieces: Piece[]) => pieces.map(({ text }) => text).join(" ");

/** Everything on a line that is not a number. */
const labelOf = (line: Line, amount: Piece | null = null) =>
  textOf(
    line.pieces.filter((piece) => piece !== amount && !isNumber(piece.text)),
  );

/**
 * The only money figure of a line, if everything else on it is text. In a PDF, "542.5" at the end of a line is one too.
 * In a photo, it can have lost a digit.
 */
function onlyAmount(line: Line, loose: boolean): Piece | null {
  const last = line.pieces.at(-1);
  const others = line.pieces.slice(0, -1);
  return last &&
    (isNumber(last.text) || (!loose && toMoney(last.text) !== null)) &&
    !others.some(({ text }) => isNumber(text))
    ? last
    : null;
}

/**
 * A line in a list of advances: a day, amounts, and "Advance" behind them. The name of a charge stands before its
 * amounts. Which of the amounts was paid is not known, so none is told.
 */
function isPayment({ pieces }: Line, loose: boolean) {
  const last = pieces.at(-1);
  return (
    !!last &&
    saysPaid(last.text, loose) &&
    pieces.some(({ text }) => toDates(text)) &&
    pieces.some(({ text }) => isNumber(text))
  );
}

/** The total on a line. "Pharmacy Discount" below zero is a line that the hospital took off, and no total. */
function totalOn(label: string, amount: Piece, loose: boolean) {
  const total = totalOf(label, loose);
  return total?.part && toMoney(amount.text)! < 0 ? null : total;
}

/**
 * A line that was read as a row, but has the words of a total: "Total 4 7,000.00" adds up the quantities too. Only
 * without a day or a row number, which a charge can have. Null if it is a row.
 */
function sumLine(
  { line, figures, serial, dates, section }: Row,
  loose: boolean,
): Entry | null {
  const { amount } = figures;
  if (!amount || serial !== null || dates) return null;
  const beside = Object.values(figures).filter((piece) => piece !== amount);
  const label = labelOf(line);
  const named = subtotalOf(label, [], loose);
  if (named !== null)
    return {
      is: "subtotal",
      line,
      amount,
      beside,
      section: named || (section ?? ""),
    };
  const total = totalOf(label, loose);
  return total && !total.part && ["gross", "net"].includes(total.name)
    ? { is: "total", line, amount, beside, ...total }
    : null;
}

/** "Page 2 of 6" at the top or bottom of a page, also with a note beside it, or a small number alone at its edge. */
const isPageNumber = ({ pieces, top, bottom }: Line) =>
  ((top < 12 || bottom > 88) &&
    /\bpage\s*(no\.?)?\s*:?\s*\d{1,3}(\s*(of|\/)\s*\d{1,3})?$/i.test(
      textOf(pieces),
    )) ||
  ((top < 4 || bottom > 94) &&
    pieces.length === 1 &&
    /^\d{1,3}$/.test(pieces[0]!.text));

/** Finds the columns of a page. Null if there are none, by words, sums or total. */
export function layOut(
  text: PageText,
  carry: Carry,
  { loose = false, same = 0.5, gap = 1 / 3 } = {},
): Layout {
  const { lines, height } = toLines(text, same, gap);
  const above = new Set(carry.above);
  const aside = new Set(
    lines.filter(
      (line) =>
        isPageNumber(line) ||
        isPayment(line, loose) ||
        (line.pieces.some(({ text }) => toMoney(text) !== null) &&
          isNoCharge(labelOf(line, onlyAmount(line, false)), loose)) ||
        (above.has(simple(textOf(line.pieces))) &&
          !line.pieces.some(({ text }) => hasPaise(text))),
    ),
  );
  const tables: Layout["tables"] = [];
  for (let at = 0; at < lines.length; at++) {
    const found = headingLine(lines[at]!, lines[at + 1], height, loose);
    if (!found) continue;
    tables.push({
      from: at + found.lines,
      heading: found.lines,
      columns: found.columns,
    });
    at += found.lines - 1;
  }
  // In a photo, the headings of the other reader come first.
  if (!loose)
    for (const [i, table] of tables.entries()) {
      const end = tables[i + 1];
      const own = lines.slice(table.from, end && end.from - end.heading);
      table.columns = withNames(table.columns, own, height);
    }
  const setCountsAside = () => {
    const found = { lines, height, tables, aside } as Layout;
    for (const line of countsOf(found, carry, loose)) aside.add(line);
  };
  if (tables.length) {
    // Above the first heading, the table of the page before can still go on.
    if (carry.columns)
      tables.unshift({
        from: 0,
        heading: 0,
        columns: carry.columns.columns,
      });
    setCountsAside();
    return { lines, height, tables, by: "words", aside };
  }
  const table = lines.filter((line) => {
    if (aside.has(line)) return false;
    const amount = onlyAmount(line, loose);
    const label = labelOf(line, amount);
    return !(
      amount &&
      (totalOf(label, loose) ||
        subtotalOf(label, carry.sections, loose) !== null ||
        receiptOf(label, loose) !== null)
    );
  });
  const totals = lines.flatMap((line) => {
    const amount = onlyAmount(line, loose);
    return amount && totalOf(labelOf(line, amount), loose)
      ? toMoney(amount.text)!
      : [];
  });
  // Columns known by their headings go on. A guess is made again, because this page can have a column more.
  const found =
    (carry.columns?.by === "words" ? carry.columns : null) ??
    columnsBySums(table, height, loose) ??
    carry.columns ??
    columnsByTotal(table, height, totals);
  if (found) tables.push({ from: 0, heading: 0, columns: found.columns });
  setCountsAside();
  return {
    lines,
    height,
    tables,
    by: found?.by ?? null,
    ...(found?.unsure && { unsure: found.unsure }),
    aside,
  };
}

/**
 * The totals that add up only the quantities or the rates, such as "Total 4". They say nothing of the money. A bill can
 * also print the money of its totals there. It is money if it is what the rows come to, or if another amount that is no
 * sum, such as "Net payable", stands there too.
 */
function countsOf(layout: Layout, carry: Carry, loose: boolean): Line[] {
  const { lines, height } = layout;
  const under = lines.flatMap((line, at) => {
    const columns = columnsAt(layout, at);
    const last = onlyAmount(line, loose);
    // Without a column for the amounts, the figures under "Rate" can be the amounts.
    if (!last || !columns.some(({ name }) => name === "amount")) return [];
    const column = columnOf(last, columns, height);
    if (!column || column === "two" || !["qty", "rate"].includes(column.name))
      return [];
    const label = labelOf(line, last);
    const total = totalOf(label, loose);
    const isSum =
      subtotalOf(label, [], loose) !== null ||
      (total?.name === "gross" && !total.part);
    const isMoney = column.name === "rate" || hasPaise(last.text);
    return isSum || total ? [{ line, at, last, isSum, isMoney }] : [];
  });
  if (under.some(({ isSum, isMoney }) => !isSum && isMoney))
    return under.filter(({ isMoney }) => !isMoney).map(({ line }) => line);
  const rowsAbove = (end: number) =>
    lines.slice(0, end).flatMap((line, at) => {
      if (isAside(layout, at)) return [];
      const row = readRow(line, columnsAt(layout, at), height, null, loose);
      const { amount } = row?.figures ?? {};
      return row && amount && !sumLine(row, loose)
        ? [toMoney(amount.text)]
        : [];
    });
  return under
    .filter(
      ({ at, last, isMoney }) =>
        !isMoney || sumWith(carry, rowsAbove(at)) !== toMoney(last.text),
    )
    .map(({ line }) => line);
}

export const columnsAt = ({ tables }: Layout, line: number): Column[] =>
  tables.findLast(({ from }) => from <= line)?.columns ?? [];

/** Whether a line has nothing to read: a heading, a page number or a repeated page top. */
export const isAside = ({ tables, lines, aside }: Layout, line: number) =>
  aside.has(lines[line]!) ||
  tables.some(({ from, heading }) => line < from && line >= from - heading);

/**
 * The column of a number or a text: the one with the nearest right or left edge. "two" means that it could be in
 * either of two, and null that it is under none.
 */
export function columnOf(
  piece: Piece,
  columns: Column[],
  height: number,
): Column | "two" | null {
  const away = columns
    .map((column) => ({
      column,
      by: Math.min(
        Math.abs(column.right - piece.right),
        Math.abs(column.left - piece.left),
      ),
    }))
    .sort((a, b) => a.by - b.by);
  const [first, second] = away;
  if (!first) return null;
  const over =
    piece.left < first.column.right && piece.right > first.column.left;
  if (first.by > 3 * height && !over) return null;
  if (second && second.by - first.by < 0.05 * height) return "two";
  return first.column;
}

/** A name can stand under any heading that is not for numbers. */
const textColumns = ["text", "batch", "expiry", "taxCode", "unknown"];

/**
 * If no heading for the names is known, the heading with words under it is the one. Otherwise the family would see lines
 * without a name. A photo reader can see one heading as two, so its neighbours with words belong to it.
 */
export function withNames(
  columns: Column[],
  lines: Line[],
  height: number,
): Column[] {
  if (columns.some(({ name }) => name === "text")) return columns;
  const words = lines.flatMap(({ pieces }) =>
    pieces.length > 2
      ? pieces.filter(
          ({ text }) =>
            /[a-z]{2}/i.test(text) && !toDates(text) && !isNumber(text),
        )
      : [],
  );
  const runs: { columns: Column[]; letters: number }[] = [];
  let before: Column | undefined;
  for (const column of columns.toSorted((a, b) => a.left - b.left)) {
    const letters = words
      .filter(
        (piece) =>
          (piece.left < column.right && piece.right > column.left) ||
          columnOf(piece, columns, height) === column,
      )
      .reduce((sum, { text }) => sum + text.length, 0);
    const run = runs.at(-1);
    if (column.name === "unknown" && letters)
      if (run && before && run.columns.includes(before)) {
        run.columns.push(column);
        run.letters += letters;
      } else runs.push({ columns: [column], letters });
    before = column;
  }
  const [names] = runs.sort((a, b) => b.letters - a.letters);
  if (!names) return columns;
  return columns.flatMap((column): Column[] =>
    column === names.columns[0]
      ? [
          {
            name: "text",
            left: column.left,
            right: names.columns.at(-1)!.right,
          },
        ]
      : names.columns.includes(column)
        ? []
        : [column],
  );
}

function readRow(
  line: Line,
  columns: Column[],
  height: number,
  section: string | null,
  loose: boolean,
): Row | null {
  const row: Row = {
    is: "row",
    line,
    section,
    serial: null,
    figures: {},
    taxes: [],
    text: [],
    dates: null,
    more: [],
  };
  const forText = columns.filter(({ name }) => textColumns.includes(name));
  let name: Piece | null = null;
  for (const piece of line.pieces) {
    // A name goes on for as long as the gaps are those between words. "Syringe 5 ml" has a number in it.
    const goesOn = name && piece.left - name.right < 1.2 * height;
    if (goesOn && !toDates(piece.text) && !hasPaise(piece.text)) {
      const column = columnOf(piece, columns, height);
      const lands =
        column &&
        column !== "two" &&
        !textColumns.includes(column.name) &&
        Math.min(
          Math.abs(column.right - piece.right),
          Math.abs(column.left - piece.left),
        ) <
          height / 2;
      if (!lands) {
        row.text.push(piece);
        name = piece;
        continue;
      }
    }
    if (toDates(piece.text)) {
      const column = columnOf(piece, columns, height);
      if (
        row.dates &&
        toDates(row.dates.text)?.from &&
        column &&
        column !== "two" &&
        column.ends
      )
        // "From" and "To" are two columns of one stretch.
        row.dates = {
          ...row.dates,
          text: `${row.dates.text} to ${piece.text}`,
        };
      else if (row.dates)
        // A second day that was not joined to the first. The row did not end on its first day.
        row.dates = { ...row.dates, text: `${row.dates.text} to ?` };
      else if (columns.some(({ name }) => name === "date")) row.dates = piece;
      continue;
    }
    const percent = /^\d{1,2}(\.\d{1,2})?\s*%$/.test(piece.text);
    const amount = isNumber(piece.text);
    const counted = toQuantity(piece.text);
    if (amount || percent || counted) {
      const column = columnOf(piece, columns, height);
      if (column && column !== "two") {
        const { name } = column;
        if (
          name === "serial" &&
          row.serial === null &&
          /^\d+$/.test(piece.text)
        )
          row.serial = Number(piece.text);
        else if (name === "tax" && (amount || percent || counted)) {
          row.figures.tax ??= piece;
          const tax = column.taxColumn ?? {
            name: "tax",
            kind: null,
            half: null,
          };
          row.taxes.push({ piece, column: tax });
        } else if (
          isFigure(name) &&
          !row.figures[name] &&
          (amount || (name === "qty" ? counted : percent))
        )
          row.figures[name] = piece;
        // In a photo, the reader can have lost the last digit.
        else if (
          !loose &&
          isFigure(name) &&
          name !== "qty" &&
          !row.figures[name] &&
          toMoney(piece.text) !== null
        ) {
          row.figures[name] = piece;
          continue;
        } else if (name === "text") row.text.push(piece);
      }
      if (
        amount ||
        percent ||
        (column &&
          column !== "two" &&
          (column.name === "qty" || column.name === "tax"))
      )
        continue;
    }
    const column = columnOf(piece, forText, height);
    // A bill can have names without a heading above them.
    if (
      !forText.length ||
      (column && column !== "two" && column.name === "text")
    ) {
      row.text.push(piece);
      name = piece;
    }
  }
  const { figures } = row;
  // A short name can stand halfway between two headings. Only a line with a quantity is a row without it: a receipt must
  // not become a charge.
  if (!row.text.length && figures.qty) {
    const first = Math.min(...Object.values(figures).map(({ left }) => left));
    row.text = line.pieces.filter((piece) => {
      const column = columnOf(piece, columns, height);
      return (
        (!column || column === "two") &&
        piece.right < first &&
        /[a-z]{2}/i.test(piece.text) &&
        !toDates(piece.text)
      );
    });
  }
  const named = row.text.length > 0 || !!figures.qty;
  // A photo reader can miss the amount of a row, or anything else in it. The row is still there.
  const seen =
    !!figures.amount ||
    (loose &&
      row.text.length > 0 &&
      (!!figures.rate || (row.serial !== null && !!row.dates)));
  return seen && named ? row : null;
}

/** Whether a text stands where the names of the rows stand. */
const underNames = (line: Line, row: Row, h: number) =>
  row.text[0] !== undefined &&
  Math.abs(line.pieces[0]!.left - row.text[0].left) < h;

const isReceiptsHeading = (text: string) =>
  /^(?:advance |deposit |payment )?receipts?(?: details)?$/.test(simple(text));

/** A line printed across the page. On a photo, tesseract returns it as "EEEE==—=————". No heading has both signs. */
const isRuledLine = (text: string) =>
  text.includes("=") &&
  text.includes("—") &&
  (text.match(/[=—]/g) ?? []).length > 2;

type Head = { rows: Line[]; section: string };

/**
 * The totals that stand above their rows, by line, on one or two levels. Such a line has only a name and an amount, as
 * some charges have. So it has to be proved: the rows below it add up to it to the paisa, and they have a date or a
 * number, which it has not. No other row follows them, because then the sum is chance. Once a page has proved that it is
 * made this way, a bold line among rows that are not bold is one too, because the hospital can have printed a wrong sum,
 * or the group goes on on the next page. A line that the printed total of the bill needs is a charge and no total.
 */
function headsOf(
  layout: Layout,
  carry: Carry,
  loose: boolean,
): { heads: Map<Line, Head>; group: Group | null; charges: Set<Line> } {
  type Seen = {
    line: Line;
    paise: number;
    is: "row" | "maybe" | "end";
    /** What is printed on an "end". */
    total?: TotalName;
    marked: boolean;
    bold: boolean;
  };
  const seen = layout.lines.flatMap((line, at): Seen[] => {
    const columns = columnsAt(layout, at);
    if (isAside(layout, at) || !columns.length) return [];
    const bold = line.pieces.every((piece) => piece.bold);
    const amount = onlyAmount(line, loose);
    const label = labelOf(line, amount);
    const dated = line.pieces.some(({ text }) => toDates(text));
    if (amount && !dated && /[a-z]{2}/i.test(label)) {
      const paise = toMoney(amount.text)!;
      const one = { line, paise, marked: false, bold };
      const total = totalOn(label, amount, loose)?.name;
      if (total) return [{ ...one, is: "end", total }];
      if (
        subtotalOf(label, carry.sections, loose) !== null ||
        receiptOf(label, loose) !== null
      )
        return [];
      return [{ ...one, is: "maybe" }];
    }
    const row = readRow(line, columns, layout.height, null, loose);
    const paise = toMoney(row?.figures.amount?.text ?? null);
    if (!row || paise === null) return [];
    const sum = sumLine(row, loose);
    if (sum)
      return sum.is === "total"
        ? [{ line, paise, is: "end", total: sum.name, marked: false, bold }]
        : [];
    const marked = !!row.dates || row.serial !== null;
    return [{ line, paise, is: "row", marked, bold }];
  });

  const charges = neededByTotal(seen, carry.linesPaise);
  /**
   * Whether a group can end between these two rows. A photo can have lost the amount of the next total. Then a line
   * without a day stands there that lost its amount, or a name that does not stand where the names of the rows do.
   */
  const isEnd = (head: Line, row: Line, next: Seen | undefined) => {
    if (next?.is !== "row") return true;
    const isWord = ({ text }: Piece) =>
      /[a-z]{2}/i.test(text) && !toDates(text);
    const near = (a: Piece | undefined, b: Piece | undefined) =>
      !!a && !!b && Math.abs(a.left - b.left) < layout.height;
    const start = head.pieces[0];
    return layout.lines
      .slice(layout.lines.indexOf(row) + 1, layout.lines.indexOf(next.line))
      .some(
        (line) =>
          line.pieces.some(isWord) &&
          !line.pieces.some(({ text }) => toDates(text)) &&
          (layout.lost?.has(line) ||
            (near(line.pieces[0], start) &&
              !near(row.pieces.find(isWord), start))),
      );
  };
  const proofs = new Map<Line, Line[]>();
  for (const [i, { line, paise, is, bold }] of seen.entries()) {
    if (is !== "maybe" || paise <= 0 || charges.has(line)) continue;
    let sum = 0;
    const rows: Seen[] = [];
    // A row of zero changes no sum.
    const below = seen.slice(i + 1).filter(({ paise }) => paise);
    for (const [at, next] of below.entries()) {
      if (next.is === "end") break;
      if (next.is === "maybe") continue;
      sum += next.paise;
      rows.push(next);
      if (sum !== paise || !isEnd(line, next.line, below[at + 1])) continue;
      if (rows.every((row) => row.marked || (bold && !row.bold)))
        proofs.set(
          line,
          rows.map((row) => row.line),
        );
      break;
    }
  }
  // One row of the same amount below a charge is chance. Two that add up to it are not.
  const isMade =
    !!carry.group || [...proofs.values()].some((r) => r.length > 1);
  if (!isMade) return { heads: new Map(), group: null, charges };

  const heads = new Map<Line, Head>();
  let group = carry.group ?? null;
  let isNew = false;
  /** 2 if the name is in our list, and 1 if it is only much alike: "CARDIOLOGY" is not "RADIOLOGY". */
  const known = (name: string) =>
    isSection(name, [], false) ? 2 : loose && isSection(name, [], true) ? 1 : 0;
  const plainRows = seen.some(({ is, bold }) => is === "row" && !bold);
  for (const { line, paise, is, bold } of seen) {
    if (is === "end") group = null;
    if (is === "row") {
      if (group) group = { ...group, leftPaise: group.leftPaise - paise };
      isNew = false;
    }
    if (is !== "maybe" || charges.has(line)) continue;
    const rows = proofs.get(line);
    if (!rows && !(bold && plainRows)) continue;
    const name = labelOf(line, onlyAmount(line, loose));
    const inside: boolean =
      !!group &&
      paise > 0 &&
      paise <= group.leftPaise &&
      (group.nested || isNew);
    if (group && inside) group = { ...group, nested: true };
    else group = { name, leftPaise: paise, nested: false };
    isNew = !inside;
    // "CARDIOLOGY" inside "Consultation Charges": the name that we know says what was charged.
    const section: string =
      inside && known(group.name) > known(name) ? group.name : name;
    heads.set(line, { rows: rows ?? [], section });
  }
  return { heads, group, charges };
}

/**
 * The lines with only a name and an amount that are charges, because the total of the bill fits only with them: all of
 * them together, or one. The rows of this page and of those before are counted anyway. If there are none, or if some
 * were not read, nothing is known.
 */
function neededByTotal(
  seen: { line: Line; paise: number; is: string; total?: TotalName }[],
  before: number | undefined,
): Set<Line> {
  const sum = (all: { paise: number }[]) =>
    all.reduce((sum, { paise }) => sum + paise, 0);
  const maybe = seen.filter(({ is }) => is === "maybe");
  const rows = sum(seen.filter(({ is }) => is === "row"));
  if (!rows || before === undefined) return new Set();
  const fits = (paise: number) =>
    paise !== 0 &&
    seen.some(
      (one) =>
        (one.total === "gross" || one.total === "net") &&
        one.paise === before + rows + paise,
    );
  const needed = fits(sum(maybe))
    ? maybe
    : maybe.filter(({ paise }) => fits(paise));
  return new Set(needed.map(({ line }) => line));
}

/**
 * Whether a bill prints only names and amounts, so that a line such as "Nursing Charges" can be a charge. At least half
 * of these lines are no sections then. A summary lists the sections, or stands behind pages that print more.
 */
function printsOnlyAmounts(layout: Layout, carry: Carry, loose: boolean) {
  const isMore = ({ name }: Column) =>
    name === "date" || (isFigure(name) && name !== "amount");
  if (
    carry.columns?.columns.some(isMore) ||
    layout.tables.some(({ columns }) => columns.some(isMore)) ||
    layout.lines.some((line) => /\bsummary\b/i.test(labelOf(line)))
  )
    return false;
  const names = layout.lines.flatMap((line, at) => {
    const amount = onlyAmount(line, loose);
    const label = labelOf(line, amount);
    return !amount ||
      isAside(layout, at) ||
      !/[a-z]{2}/i.test(label) ||
      totalOf(label, loose) ||
      subtotalOf(label, carry.sections, loose) !== null ||
      receiptOf(label, loose) !== null
      ? []
      : [label];
  });
  const known = names.filter((name) => isSection(name, [], loose));
  return known.length * 2 <= names.length;
}

/** Names every line of a page. Lines that mean nothing to us are left out, but their numbers are counted later. */
export function readEntries(
  layout: Layout,
  carry: Carry,
  { loose = false } = {},
): {
  entries: Entry[];
  section: string | null;
  sections: string[];
  group: Group | null;
  lastHeading: string | null;
} {
  const { lines, height } = layout;
  const { heads, group, charges } = headsOf(layout, carry, loose);
  const onlyAmounts = printsOnlyAmounts(layout, carry, loose);
  const entries: Entry[] = [];
  const sections = [...carry.sections];
  let section = carry.section;
  // No heading of this page yet: the rows stand under one of the page before.
  let carried = true;
  let inReceipts = false;
  let inAdvances = false;
  const hospital = hospitalOf(layout);

  for (const [at, line] of lines.entries()) {
    if (isAside(layout, at) || !line.pieces.length) continue;
    const columns = columnsAt(layout, at);
    const amount = onlyAmount(line, loose);
    const label = labelOf(line, amount);
    const head = heads.get(line);
    if (amount && head) {
      const { rows } = head;
      entries.push({
        is: "subtotal",
        line,
        section: label,
        amount,
        above: rows,
      });
      ({ section } = head);
      carried = false;
      inReceipts = false;
      continue;
    }
    if (amount && label) {
      const named = subtotalOf(label, sections, loose);
      if (named !== null) {
        entries.push({
          is: "subtotal",
          line,
          section: named || (section ?? ""),
          amount,
          ...(!named && carried && { carried }),
        });
        continue;
      }
      const total = totalOn(label, amount, loose);
      if (total) {
        entries.push({ is: "total", line, amount, ...total });
        continue;
      }
      // A stamp can stand to the left of a list of receipts.
      const texts = line.pieces.slice(0, -1);
      const ref =
        receiptOf(label, loose) ??
        (inReceipts
          ? texts
              .map((_, i) => receiptOf(textOf(texts.slice(i)), loose))
              .find((found) => found !== null)
          : null) ??
        null;
      if (ref !== null) {
        const date = line.pieces
          .flatMap(({ text }) => text.split(/\s{1,}/))
          .map((word) => toDates(word)?.from)
          .find(Boolean);
        entries.push({
          is: "receipt",
          line,
          ref,
          date: date ?? null,
          amount,
          listed: (inReceipts && inAdvances) || /advance|deposit/i.test(label),
        });
        continue;
      }
      // The summary at the end of a bill names each section again. Without one, a charge can have the same name.
      const isCharge =
        charges.has(line) || (onlyAmounts && !isNamed(label, sections, loose));
      if (isSection(label, sections, loose)) {
        const row = isCharge && readRow(line, columns, height, section, loose);
        if (row && carried) row.carried = true;
        entries.push(row || { is: "subtotal", line, section: label, amount });
        continue;
      }
    }
    const receiptsHeading = line.pieces.find(({ text }) =>
      isReceiptsHeading(text),
    );
    if (receiptsHeading) {
      inReceipts = true;
      // A photo has "ADVANCE" and "RECEIPTS" as two pieces.
      inAdvances = /advance|deposit/i.test(
        loose ? textOf(line.pieces) : receiptsHeading.text,
      );
    }
    if (!columns.length) continue;
    const row = readRow(line, columns, height, section, loose);
    if (row && carried) row.carried = true;
    if (row) {
      const summed = sumLine(row, loose);
      if (summed?.is === "subtotal" && row.is === "row" && row.carried)
        summed.carried = !subtotalOf(labelOf(row.line), [], loose);
      entries.push(summed ?? row);
      continue;
    }
    // A line that lost its amount is no heading, and no more of the name above it.
    if (
      line.pieces.some(({ text }) => isNumber(text)) ||
      layout.lost?.has(line)
    )
      continue;
    const last = entries.at(-1);
    if (
      last?.is === "row" &&
      underNames(line, last, height) &&
      !isSection(label, sections, loose) &&
      line.top - (last.more.at(-1) ?? last.line).bottom < 1.5 * height &&
      (last.line.pieces[0]!.bold || !line.pieces.every(({ bold }) => bold))
    ) {
      last.more.push(line);
      last.text.push(...line.pieces);
      continue;
    }
    const all = line.pieces;
    if (label === hospital || (loose && isRuledLine(label))) continue;
    if (
      isSection(label, sections, loose) ||
      (all.every(({ bold }) => bold) && all.length === 1 && simple(label)) ||
      (label === label.toUpperCase() &&
        /[A-Z]{4}/.test(label) &&
        all.length === 1)
    ) {
      if (
        /^(page|bill summary|advance receipts?|receipts?|summary)\b/i.test(
          label,
        )
      )
        continue;
      section = label;
      carried = false;
      inReceipts = false;
      if (!sections.some((name) => simple(name) === simple(label)))
        sections.push(label);
    }
  }
  const lastHeading = carried ? null : section;
  return { entries, section, sections, group, lastHeading };
}

/** The numbers that a reading used, each one as often as it used it. */
export const piecesOf = (entry: Entry): Piece[] =>
  entry.is === "row"
    ? [
        ...Object.values(entry.figures),
        // The first figure of the tax is among the figures already.
        ...entry.taxes.slice(1).map(({ piece }) => piece),
      ]
    : [entry.amount, ...(entry.beside ?? [])];

/** Turns the lines of a page into the form that every reader gives. */
export function toPage(
  layout: Layout,
  entries: Entry[],
  { pdfCheck }: Pick<ReadPage, "pdfCheck">,
): ReadPage {
  const page: ReadPage = {
    ...readHeader(layout),
    isBill: layout.lines.some(({ pieces }) =>
      pieces.some(({ text }) => hasPaise(text)),
    ),
    pdfCheck,
    rows: [],
    subtotals: [],
    discountPercent: null,
    totals: {},
    receipts: [],
    unread: [],
  };
  const used = new Set(entries.map((entry) => entry.line));
  // "Insurance No 445566" is a number of the patient and no payment. Money with paise, or a line that says it was paid,
  // is never taken for one.
  const isAboutPatient = (line: Line) => {
    const label = labelOf(line, onlyAmount(line, false));
    return (
      namesPatientNumber(label) &&
      !saysWasPaid(label) &&
      !line.pieces.some(({ text }) => hasPaise(text))
    );
  };
  const hasMoney = (line: Line) =>
    line.pieces.some(({ text }) => toMoney(text) !== null);
  const isOfInsurer = (line: Line) =>
    hasMoney(line) && speaksOfInsurer(labelOf(line, onlyAmount(line, false)));
  // A charge, a total or a receipt is counted. Only a line that is none of them is left out.
  const paying = layout.lines.filter(
    (line) =>
      !used.has(line) &&
      !isAboutPatient(line) &&
      (isPayment(line, false) ||
        isOfInsurer(line) ||
        (hasMoney(line) &&
          saysWhoPays(labelOf(line, onlyAmount(line, false)), false))),
  );
  if (paying.length) {
    page.otherPayments = true;
    // Q11: decided by the founder. The amounts are kept only if each line has one amount and says that it was paid. The
    // same line twice can be one payment that is printed twice.
    const read = paying.map((line) => {
      const amount = onlyAmount(line, false);
      const label = labelOf(line, amount);
      return amount &&
        !isPayment(line, false) &&
        toMoney(amount.text) !== null &&
        saysWasPaid(label)
        ? { key: `${simple(label)} ${toMoney(amount.text)}`, text: amount.text }
        : null;
    });
    const found = read.flatMap((one) => one ?? []);
    if (new Set(found.map(({ key }) => key)).size === paying.length)
      page.payments = found.map(({ text }) => text);
  }
  // "TPA Settlement" in the column of the amounts is read as a charge, and can be a payment. Which of the two is not
  // known, so nothing is said about the payments.
  if ([...used].some((line) => isOfInsurer(line) && !isAboutPatient(line))) {
    page.otherPayments = true;
    delete page.payments;
  }
  if (
    layout.lines.some(
      (line) =>
        !used.has(line) &&
        // Money, with paise: "Tax Invoice No 4521" is no tax.
        line.pieces.some(({ text }) => hasPaise(text)) &&
        /\b([csiu]?gst|tax)\b/i.test(labelOf(line, onlyAmount(line, false))),
    )
  )
    page.taxUnclear = true;
  // Tax in a column of its own, such as "CGST %", is not read: then no row is known to be free of it.
  if (
    layout.tables.some(
      ({ columns }) =>
        columns.some(({ tax }) => tax) ||
        !halvesMatch(columns.flatMap(({ taxColumn }) => taxColumn ?? [])),
    )
  )
    page.taxUnclear = true;
  const totals: Found<string>[] = [];
  for (const entry of entries) {
    if (entry.is === "row") {
      const { figures, serial, section, line, more } = entry;
      const { name, from, to } = nameAndDates(
        textOf(entry.text),
        entry.dates?.text ?? null,
      );
      const qty = figures.qty && toQuantity(figures.qty.text);
      const figure = (name: FigureName) => figures[name]?.text ?? null;
      const tax = taxOfRow(
        entry.taxes.map(({ piece, column }) => ({ text: piece.text, column })),
      );
      if (
        entry.taxes.length &&
        (tax === null || !halvesMatch(entry.taxes.map(({ column }) => column)))
      )
        page.taxUnclear = true;
      page.rows.push({
        ...(entry.carried && { carried: true as const }),
        section,
        serial,
        text: name,
        from,
        to,
        qty: qty
          ? figures.qty!.text.replace(/\s*[a-z.]+$/i, "")
          : figure("qty"),
        unit: qty?.unit ?? null,
        rate: figure("rate"),
        mrp: figure("mrp"),
        amount: figure("amount"),
        discount: figure("discount"),
        tax: tax ?? figure("tax"),
        top: line.top,
        bottom: more.at(-1)?.bottom ?? line.bottom,
      });
    } else if (entry.is === "subtotal")
      page.subtotals.push({
        section: entry.section,
        ...(entry.carried && { carried: true as const }),
        amount: entry.amount.text,
      });
    else if (entry.is === "total") {
      const { name, percent, refund, amount, part } = entry;
      if (name === "discount" && percent) {
        if (page.discountPercent && page.discountPercent !== percent)
          page.partDiscount = true;
        page.discountPercent = percent;
      }
      if (name === "discount" && part) page.partDiscount = true;
      // Money back is below zero, however it is printed: "500.00", "(500.00)" or "500.00-".
      const text = refund
        ? `-${amount.text.replace(/\/-|[()−–—-]/g, "")}`
        : amount.text;
      if (refund && toMoney(amount.text)) page.advanceUnclear = true;
      if (totals.some((one) => one.name === name)) {
        if (name === "tax") page.taxUnclear = true;
        if (name === "credited") page.advanceUnclear = true;
      }
      totals.push({ name, value: text, ...(part && { part }) });
    } else {
      if (
        !entry.listed ||
        /refund|return|cancel/i.test(textOf(entry.line.pieces))
      )
        page.advanceUnclear = true;
      page.receipts.push({
        ref: entry.ref,
        date: entry.date,
        amount: entry.amount.text,
      });
    }
  }
  const paiseOf = (text: string) => toMoney(text)!;
  page.totals = settle(totals, {
    add: (a, b) => ((paiseOf(a) + paiseOf(b)) / 100).toFixed(2),
    paiseOf,
  });
  const parts = partsOf(totals);
  if (parts.length)
    page.parts = parts.map(({ name, value, part }) => ({
      name,
      label: part!,
      amount: value,
    }));
  return page;
}
