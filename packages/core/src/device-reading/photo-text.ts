import type { PageText, Word } from "../schema";
import {
  withSerials,
  type Column,
  type ColumnName,
  type Columns,
} from "./columns";
import { hasPaise, toDates, toMoney, toPaise, toQuantity } from "./figures";
import { receiptOf, subtotalOf, totalOf } from "./labels";
import type { Line, Piece } from "./lines";
import {
  columnOf,
  columnsAt,
  isAside,
  layOut,
  readEntries,
  withNames,
  type Carry,
  type Entry,
  type Layout,
} from "./rows";

// The rules for the words that a photo reader found. They are those for a PDF, with more room for how a reader spells.
// Spelling is not repair: nothing here looks at a sum.

const money = ["rate", "mrp", "discount", "tax", "amount"];
const isMoney = (name: string) => money.includes(name);

/** Letters that a reader takes for digits. Only used where nothing but a number can stand. */
const asDigits = (text: string) =>
  text
    .replace(/[OoQ]/g, "0")
    .replace(/[lI|]/g, "1")
    .replace(/S/g, "5")
    .replace(/B/g, "8");

/** A number as it was meant: marks at its ends are dropped, and the mark before the last two digits is a point. */
export function spell(text: string): string {
  const minus = /^\W*-\s*\d/.test(text) || /\d-$/.test(text.trim());
  const brackets = /^\W*\(\S*\d\)?\W*$/.test(text) && text.includes(")");
  // At the end of a number, "|" is the line of a table and not a 1.
  const inside = text.trim().replace(/(?<=\d)\W*\|+$|^\|+\W*(?=\d)/g, "");
  const core = asDigits(inside.replace(/^(rs\.?|₹)\s*/i, ""))
    .replace(/^\D+/, "")
    .replace(/\D+$/, "");
  if (!/^\d[\d.,:;'~\s-]*$/.test(core)) return text;
  const point = /^(.*\d)[.,:;'~\s-]+(\d{2})$/.exec(core);
  const digits = (part: string) => part.replace(/\D/g, "");
  const number = point
    ? `${digits(point[1]!)}.${point[2]}`
    : /^\d{1,3}([.,]\d{2,3})+$/.test(core) || /^\d+$/.test(core)
      ? digits(core)
      : null;
  // "-12.5" stays as it is, with its one minus.
  if (number === null) return text;
  return brackets ? `(${number})` : minus ? `-${number}` : number;
}

/** Mostly digits, so that a letter in it is a slip of the reader. */
function isLikeNumber(text: string) {
  if (text.includes("%")) return false;
  const letters = text.replace(/[^a-z0-9|]/gi, "");
  const digits = letters.replace(/\D/g, "").length;
  return (
    letters.length > 0 &&
    /^[^a-z0-9]*(rs\.?\s*)?[\dOoQlI|SB.,:;'~\s()₹-]+[^a-z0-9]*$/i.test(text) &&
    (digits * 2 >= letters.length || letters.length === 1)
  );
}

/** Ends like money, wherever it stands: "36,000,00" or "1.200 00". */
const looksLikeMoney = (text: string) =>
  isLikeNumber(text) && /\d\s*[.,:;'~\s]\s*[\dOoQlIS]{2}\W*$/.test(text);

/** In a date, a reader may see another mark between the digits. */
const asDate = (text: string) =>
  /\d[.~_:]\s?\d/.test(text)
    ? text.replace(/(?<=\d)\s?[.~_:]\s?(?=\d)/g, "-")
    : text;

function tidyWord(word: Word): Word[] {
  const text = word.text.trim();
  if (!/[a-z0-9#]/i.test(text)) return []; // noise, or the edge of a table
  const parts = text.split(/\s+/);
  // Digits only, with spaces: these are two values, such as a quantity and a rate.
  if (parts.length > 1 && parts.every((part) => /^[\d.,]+$/.test(part))) {
    const last = parts.at(-1)!;
    const oneNumber =
      parts.length === 2 &&
      /^\d{2}$/.test(last) &&
      !hasPaise(parts[0]!) &&
      parts[0]!.length > 1;
    if (!oneNumber) {
      const letter = (word.right - word.left) / text.length;
      let from = 0;
      return parts.map((part) => {
        const at = text.indexOf(part, from);
        from = at + part.length;
        return {
          ...word,
          text: part,
          left: word.left + at * letter,
          right: word.left + from * letter,
        };
      });
    }
  }
  // "12-07-26T021-07-26" is a stretch of days: the "to" was read as T0.
  const date = asDate(text).replace(
    /(\d{2}-\d{2}-(?:\d{4}|\d{2}))\s*t\s*[o0cq]\s*(?=\d{2}-\d{2}-\d{2})/i,
    "$1 to ",
  );
  if (toDates(date)) return [{ ...word, text: date }];
  if (looksLikeMoney(text)) return [{ ...word, text: spell(text) }];
  return [{ ...word, text }];
}

/** A reader can see the paise as a word of their own: "600" and "00" close together are 600.00. */
function joinPaise(words: Word[], shape: number): Word[] {
  const joined: Word[] = [];
  for (const word of words) {
    const last = joined.at(-1);
    const height = Math.min(
      word.bottom - word.top,
      last ? last.bottom - last.top : 0,
    );
    if (
      last &&
      /^\d{2}$/.test(word.text) &&
      /^\W*\d[\d,.]*$/.test(last.text) &&
      // A discount of 0 beside a quantity of 12 is not 0.12.
      (last.text !== "0" || word.text === "00") &&
      !hasPaise(last.text) &&
      Math.abs(word.top + word.bottom - last.top - last.bottom) < height &&
      word.left > last.left &&
      (word.left - last.right) * shape < 0.7 * height
    )
      joined[joined.length - 1] = {
        ...last,
        text: `${last.text.replace(/[.,]$/, "")}.${word.text}`,
        right: word.right,
      };
    else joined.push(word);
  }
  return joined;
}

export type PhotoText = {
  layout: Layout;
  entries: Entry[];
  section: string | null;
  lastHeading: string | null;
  sections: string[];
  group: Carry["group"];
  dropsZeros: ColumnName[];
  /** Characters read in all. */
  letters: number;
  shape: number;
  columns: Columns | null;
};

/** The lines and columns of what one reader saw. */
export function layOutPhoto(text: PageText, carry: Carry, same: number) {
  const words = joinPaise(text.words, text.shape).flatMap(tidyWord);
  return layOut({ ...text, words }, carry, { loose: true, same, gap: 0.8 });
}

/** If a reader finds no columns, or cannot read one of the headings, it takes them from the other reader. */
export function withColumnsOf(layout: Layout, other: Layout): Layout {
  if (!other.tables.length) return layout;
  if (!layout.tables.length) {
    const tables = other.tables.map((table) => {
      const top = other.lines[table.from]?.top ?? 0;
      const from = layout.lines.findIndex((line) => line.bottom > top);
      return {
        from: from < 0 ? 0 : from,
        heading: table.heading,
        columns: table.columns,
      };
    });
    return { ...layout, tables, by: "other_reader" };
  }
  const height = (one: Layout, from: number) =>
    one.lines[Math.max(0, from - 1)]?.top ?? 0;
  return {
    ...layout,
    tables: layout.tables.map((table) => {
      const near = other.tables.toSorted(
        (a, b) =>
          Math.abs(height(other, a.from) - height(layout, table.from)) -
          Math.abs(height(other, b.from) - height(layout, table.from)),
      )[0]!;
      return { ...table, columns: fill(table.columns, near.columns) };
    }),
  };
}

/** Names the headings that one reader could not read, and adds those that it did not see. */
function fill(own: Column[], other: Column[]): Column[] {
  const covers = (a: Column, b: Column) => a.left < b.right && a.right > b.left;
  const known = own.filter(({ name }) => name !== "unknown");
  const added = other.filter(
    (column) =>
      column.name !== "unknown" &&
      !known.some((one) => one.name === column.name || covers(one, column)),
  );
  // What this reader could not read there was that heading.
  const strange = own.filter(
    (column) =>
      column.name === "unknown" && !added.some((one) => covers(one, column)),
  );
  return [...known, ...added, ...strange].sort((a, b) => a.left - b.left);
}

export function readPhotoText(
  text: PageText,
  found: Layout,
  carry: Carry,
): PhotoText {
  const { dropsZeros, ...layout } = respell(
    {
      ...found,
      tables: found.tables.map((table, i) => {
        const end = found.tables[i + 1];
        const lines = found.lines.slice(
          table.from,
          end && end.from - end.heading,
        );
        const columns = withSerials(table.columns, lines);
        return { ...table, columns: withNames(columns, lines, found.height) };
      }),
    },
    carry.dropsZeros,
    carry.sections,
  );
  const last = layout.tables.at(-1);
  return {
    layout,
    dropsZeros,
    ...readEntries(layout, carry, { loose: true }),
    letters: text.words.reduce((sum, word) => sum + word.text.length, 0),
    shape: text.shape,
    columns: last ? { columns: last.columns, by: layout.by ?? "words" } : null,
  };
}

/** In the column of the dates, "1407-26" has lost a mark: the digits of a date still say all of it. */
function withMarks(text: string) {
  const found = /^\W*(\d{2})\W?(\d{2})\W?(\d{4}|\d{2})\W*$/.exec(text);
  return found ? `${found[1]}-${found[2]}-${found[3]}` : text;
}

/** Money with only one decimal, such as 12.5 or -12.5. */
const isShort = (text: string) =>
  toPaise(text) === null && toMoney(text) !== null;

/**
 * The columns for money in which the bill drops zeros at the end of a number. It prints 500, 12.5 and 12.55, and never
 * 12.50. A bill that prints 500.00 has many numbers that end in zero, and a reader seldom loses the last digit of one.
 */
function droppingZeros(
  figures: { text: string; name: ColumnName }[],
  before: ColumnName[],
): ColumnName[] {
  return (["rate", "mrp", "discount", "tax", "amount"] as const).filter(
    (name) => {
      const texts = figures.flatMap((one) =>
        one.name === name ? [one.text] : [],
      );
      const two = texts.filter(hasPaise);
      const ending = two.filter((text) => /0\D*$/.test(text)).length;
      if (ending * 20 > two.length) return false;
      const short = texts.filter(isShort).length;
      return before.includes(name) || (short >= 2 && texts.length >= 5);
    },
  );
}

/** Reads the pieces that stand in a column for numbers as numbers. */
function respell(
  layout: Layout,
  before: ColumnName[] = [],
  sections: string[] = [],
): Layout & { dropsZeros: ColumnName[] } {
  const { lines, height } = layout;
  const place = (piece: Piece, columns: Column[]) => {
    const column = columnOf(piece, columns, height);
    return column && column !== "two" ? column : null;
  };
  const read = lines.map((line, at): Line => {
    if (isAside(layout, at)) return line;
    const columns = columnsAt(layout, at);
    const pieces = line.pieces.map((piece) => {
      const { text } = piece;
      if (place(piece, columns)?.name === "date") {
        const date = withMarks(text);
        return toDates(date) ? { ...piece, text: date } : piece;
      }
      if (toPaise(text) !== null || toDates(text) || !isLikeNumber(text))
        return piece;
      const name = place(piece, columns)?.name;
      if (name === "serial") return { ...piece, text: asDigits(text) };
      if (!name || (!isMoney(name) && name !== "qty")) return piece;
      // "2 days" is a quantity as it is.
      if (name === "qty" && toQuantity(text)) return piece;
      return { ...piece, text: spell(text) };
    });
    return { ...line, pieces };
  });

  const isMeant = ({ text }: Piece) => toPaise(text) !== null || isShort(text);
  const moneyOn = (line: Line, at: number) =>
    isAside(layout, at)
      ? []
      : line.pieces.flatMap((piece) => {
          const name = place(piece, columnsAt(layout, at))?.name;
          return name && isMoney(name) && isMeant(piece)
            ? [{ piece, text: piece.text, name: name as ColumnName }]
            : [];
        });
  // A total has one number. It can be printed with its zeros, also where the rows are not. On a bill that prints only
  // the amount of each line, the rows have one number too.
  const figuresOf = ({ pieces }: Line) => pieces.filter(isMeant);
  const isNamedTotal = (line: Line) => {
    const label = line.pieces
      .filter((piece) => !isMeant(piece))
      .map(({ text }) => text)
      .join(" ");
    return (
      totalOf(label, true) !== null ||
      subtotalOf(label, sections, true) !== null ||
      receiptOf(label, true) !== null
    );
  };
  const inTable = read.filter((line, at) => moneyOn(line, at).length > 0);
  const single = inTable.filter(
    (line) => figuresOf(line).length < 2 && !isNamedTotal(line),
  );
  const onlyAmounts =
    single.length > inTable.filter((line) => figuresOf(line).length > 1).length;
  const isTotal = (line: Line) =>
    figuresOf(line).length < 2 && !(onlyAmounts && !isNamedTotal(line));
  const [ofTotals, ofRows] = [true, false].map((total) =>
    read.flatMap((line, at) =>
      isTotal(line) === total ? moneyOn(line, at) : [],
    ),
  );
  const dropsZeros = droppingZeros(ofRows!, before);
  const totalsToo = !ofTotals!.some(({ text }) => /\.\d0$/.test(text));
  /** Figures that are whole although they have no paise, or only one digit of them. */
  const whole = new Set<Piece>();
  const spelled = read.map((line, at) => {
    const meant = new Set(
      (isTotal(line) && !totalsToo ? [] : moneyOn(line, at)).flatMap(
        ({ piece, name }) => (dropsZeros.includes(name) ? [piece] : []),
      ),
    );
    if (!meant.size) return line;
    const pieces = line.pieces.map((piece) => {
      if (!meant.has(piece)) return piece;
      const text = isShort(piece.text)
        ? piece.text.replace(/\.\d/, "$&0")
        : piece.text;
      const right = { ...piece, text };
      whole.add(right);
      return right;
    });
    return { ...line, pieces };
  });

  // Where the other figures of a column have paise, one without them has lost its point.
  const count = new Map<Column, { all: number; paise: number }>();
  const figures = spelled.flatMap((line, at) =>
    isAside(layout, at)
      ? []
      : line.pieces.flatMap((piece) => {
          const column = place(piece, columnsAt(layout, at));
          return column && isMoney(column.name) && toPaise(piece.text) !== null
            ? [{ piece, column }]
            : [];
        }),
  );
  for (const { piece, column } of figures) {
    const now = count.get(column) ?? { all: 0, paise: 0 };
    now.all++;
    if (hasPaise(piece.text)) now.paise++;
    count.set(column, now);
  }
  const lost = new Set(
    figures
      .filter(({ piece, column }) => {
        const { all, paise } = count.get(column)!;
        return !whole.has(piece) && !hasPaise(piece.text) && paise * 2 >= all;
      })
      .map(({ piece }) => piece),
  );
  // An amount such as 12.5 on a bill that prints 12.50 has lost its last digit.
  const cut = spelled.flatMap((line, at) =>
    isAside(layout, at)
      ? []
      : line.pieces.filter(
          (piece) =>
            isShort(piece.text) &&
            place(piece, columnsAt(layout, at))?.name === "amount",
        ),
  );
  for (const piece of cut) lost.add(piece);
  const kept = spelled.map((line) => ({
    ...line,
    pieces: line.pieces.filter((piece) => !lost.has(piece)),
  }));
  const moved = new Map(lines.map((line, i) => [line, kept[i]!]));
  // Money that lost its point still has its two digits of paise. A shorter number, such as of a page, is no amount.
  const amounts = new Set<Piece>([
    ...cut,
    ...figures.flatMap(({ piece, column }) =>
      column.name === "amount" &&
      lost.has(piece) &&
      piece.text.replace(/\D/g, "").length >= 3
        ? [piece]
        : [],
    ),
  ]);
  return {
    ...layout,
    dropsZeros,
    lines: kept,
    lost: new Set(
      kept.filter((_, i) =>
        spelled[i]!.pieces.some((piece) => amounts.has(piece)),
      ),
    ),
    aside: new Set([...layout.aside].map((line) => moved.get(line)!)),
  };
}
