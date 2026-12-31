import headings from "../data/headings.json" with { type: "json" };
import reading from "../data/reading.json" with { type: "json" };
import { hasPaise, toDates, toPaise, toQuantity } from "./figures";
import { taxColumnOf, type TaxColumn } from "./tax";
import { isNumber, median, type Line, type Piece } from "./lines";

// Finds the columns of a table: by their headings, otherwise by quantity x rate = amount, otherwise by the total.

export type ColumnName = keyof typeof headings;

export type Column = {
  /** "unknown" has a heading that we do not know. A money figure under it belongs nowhere. */
  name: ColumnName | "unknown";
  left: number;
  right: number;
  /** An unknown heading that names a tax: what stands under it is not kept. */
  tax?: true;
  /** What a column of the tax holds. */
  taxColumn?: TaxColumn;
  /** The column of the last days, beside one of the first days. */
  ends?: true;
};

export type Columns = {
  columns: Column[];
  by: "words" | "sums" | "total" | "other_reader";
  /** Nothing says which column is the quantity and which the rate. Then neither has a name. */
  unsure?: true;
};

/** Lower case, and without spaces, punctuation or a currency: "Amount (Rs.)" becomes "amount". */
const tidy = (text: string) =>
  text
    .toLowerCase()
    .replace(/[^a-z0-9#]+/g, " ")
    .replace(/\b(rs|inr)\b/g, "")
    .replaceAll(" ", "");

const known = new Map<string, ColumnName>();
for (const [name, texts] of Object.entries(headings))
  for (const text of texts) known.set(tidy(text), name as ColumnName);

/** How alike two texts are, from 0 to 1: the share of letters that need no change. */
export function alike(a: string, b: string): number {
  if (a === b) return 1;
  const longest = Math.max(a.length, b.length);
  if (!longest) return 1;
  let before = Array.from({ length: b.length + 1 }, (_, i) => i);
  for (let i = 1; i <= a.length; i++) {
    const row = [i];
    for (let j = 1; j <= b.length; j++)
      row[j] = Math.min(
        before[j]! + 1,
        row[j - 1]! + 1,
        before[j - 1]! + (a[i - 1] === b[j - 1] ? 0 : 1),
      );
    before = row;
  }
  return 1 - before[b.length]! / longest;
}

/** The column that a heading names. On a photo, most of its letters are enough. */
export function headingOf(text: string, loose: boolean): ColumnName | null {
  const found = tidy(text);
  // "Exp Date" is when a medicine expires, and no date of a charge.
  if (/^exp(iry)?(date|dt)$/.test(found)) return "expiry";
  const exact = known.get(found);
  if (exact || !loose || found.length < 3) return exact ?? null;
  let best: ColumnName | null = null;
  let most: number = reading.headingAlike;
  for (const [heading, name] of known) {
    const share = heading.length < 3 ? 0 : alike(found, heading);
    if (share >= most) [best, most] = [name, share];
  }
  return best;
}

/** Dots are left out, for "C.G.S.T". */
const namesTax = (text: string) =>
  /(gst|tax|cess|vat)(?![a-z])|(gst|tax|cess|vat)(amt|amount|rate)/i.test(
    text.replaceAll(".", ""),
  );

/** "GST Rate" is one heading of a tax, and not "GST" beside "Rate". */
const isTaxRate = (text: string) =>
  /^\W*((central|state|service)\W*)?(((c|s|i|ut)?gst|tax|cess|vat)\W*)+rate\W*$/i.test(
    text.replaceAll(".", ""),
  );

/** The texts of two or more headings that came as one, or null. "Service CodeServices" is without a space between them. */
function headingsIn(text: string, loose: boolean): string[] | null {
  const isOne = (one: string) => !!headingOf(one, loose) || !!taxColumnOf(one);
  const cuts = [...text.matchAll(/\s+|(?<=[a-z])(?=[A-Z])/g)].map(
    ({ index }) => index,
  );
  // The longest first heading counts: "Service Code" and not "Service".
  for (const cut of cuts.toReversed()) {
    const first = text.slice(0, cut);
    if (!isOne(first)) continue;
    const rest = text.slice(cut).trim();
    const others = isOne(rest) ? [rest] : headingsIn(rest, loose);
    if (others) return [first, ...others];
  }
  return null;
}

/** Headings that stand so close that they came as one text, such as "Sl No Date". */
function apart(piece: Piece, loose: boolean): Piece[] {
  if (
    headingOf(piece.text, false) ||
    isTaxRate(piece.text) ||
    taxColumnOf(piece.text)
  )
    return [piece];
  // Headings that are right to the letter count before those that are only much alike.
  const found =
    headingsIn(piece.text, false) ??
    (loose && !headingOf(piece.text, true)
      ? headingsIn(piece.text, true)
      : null);
  if (!found) return [piece];
  const letter = (piece.right - piece.left) / piece.text.length;
  let from = 0;
  return found.map((text) => {
    const at = piece.text.indexOf(text, from);
    from = at + text.length;
    return {
      ...piece,
      text,
      left: piece.left + at * letter,
      right: piece.left + from * letter,
    };
  });
}

/** Neighbouring pieces that make one heading, such as "Description", "of" and "Service". */
function readHeadings(line: Piece[], height: number, loose: boolean) {
  const pieces = line.flatMap((piece) => apart(piece, loose));
  const found: Column[] = [];
  for (let at = 0; at < pieces.length;) {
    const isTo = tidy(pieces[at]!.text) === "to";
    let taken = 1;
    let name = headingOf(pieces[at]!.text, loose);
    for (let end = at + 1; end < Math.min(pieces.length, at + 4); end++) {
      if (pieces[end]!.left - pieces[end - 1]!.right > 1.2 * height) break;
      const text = pieces
        .slice(at, end + 1)
        .map((piece) => piece.text)
        .join(" ");
      // "#" and "Date" are two headings, although "# Date" is much like "Date".
      const isOwn = name && headingOf(pieces[end]!.text, false);
      const longer = headingOf(text, loose && !isOwn);
      if (longer) [name, taken] = [longer, end - at + 1];
      // Then the "Rate" is that of the tax, and no column of its own.
      // "IGST" close to "Amount" is two headings. "CGST Amt" is one, if the amount of the row stands further right.
      else if (
        isTaxRate(text) ||
        (taxColumnOf(text) &&
          (!headingOf(pieces[end]!.text, false) ||
            pieces
              .slice(end + 1)
              .some((piece) => headingOf(piece.text, false) === "amount")))
      )
        [name, taken] = [null, end - at + 1];
    }
    const { left } = pieces[at]!;
    const { right } = pieces[at + taken - 1]!;
    const text = pieces
      .slice(at, at + taken)
      .map((piece) => piece.text)
      .join(" ");
    // Q21: decided by the founder. A column of the tax is read.
    const taxColumn = !name || name === "tax" ? taxColumnOf(text) : null;
    if (taxColumn) name = "tax";
    const isTax = !name && namesTax(text);
    at += taken;
    const last = found.at(-1);
    // "Service Description" is one heading, although each of its words is one too.
    const isNear = last && left - last.right <= 1.2 * height;
    if (isNear && name === "text" && last.name === name) {
      last.right = right;
      continue;
    }
    found.push({
      name: name ?? "unknown",
      left,
      right,
      ...(name === "date" && isTo && { ends: true }),
      ...(isTax && { tax: true }),
      ...(taxColumn && { taxColumn }),
    });
  }
  return found;
}

/** A heading line needs an amount and at least one more, with the amount to the right of the rate. */
function asTable(found: Column[]): Column[] | null {
  const amounts = found.filter(({ name }) => name === "amount");
  const amount = amounts.at(-1);
  if (!amount) return null;
  const names = found.filter(({ name }) => name !== "unknown");
  if (names.length < 2) return null;
  // Of two that could be the amount, the one furthest right is.
  const columns = found.map((column) =>
    column.name === "amount" && column !== amount
      ? { ...column, name: "unknown" as const }
      : column,
  );
  const twice = (["qty", "rate", "mrp", "text"] as const).some(
    (name) => columns.filter((column) => column.name === name).length > 1,
  );
  const rate = columns.find(({ name }) => name === "rate");
  return twice || (rate && rate.left > amount.left) ? null : columns;
}

/** Reads a line as the heading of a table, or returns null. A heading may go on in the line below. */
export function headingLine(
  line: Line,
  below: Line | undefined,
  height: number,
  loose: boolean,
): { columns: Column[]; lines: 1 | 2 } | null {
  if (line.pieces.some(({ text }) => hasPaise(text))) return null;
  const single = asTable(readHeadings(line.pieces, height, loose));
  const near =
    below &&
    below.top - line.bottom < 1.2 * height &&
    !below.pieces.some(({ text }) => isNumber(text));
  if (near) {
    const rest = [...below.pieces];
    const both = line.pieces.map((piece) => {
      const at = rest.findIndex(
        (other) => other.left < piece.right && other.right > piece.left,
      );
      const [under] = at < 0 ? [] : rest.splice(at, 1);
      return under
        ? {
            ...piece,
            text: `${piece.text} ${under.text}`,
            left: Math.min(piece.left, under.left),
            right: Math.max(piece.right, under.right),
          }
        : piece;
    });
    const all = [...both, ...rest].sort((a, b) => a.left - b.left);
    const table = asTable(readHeadings(all, height, loose));
    const count = (columns: Column[] | null) =>
      columns?.filter(({ name }) => name !== "unknown").length ?? 0;
    // The line above the heading can be close to it, without being a part of it.
    const alone = asTable(readHeadings(below.pieces, height, loose));
    if (table && count(table) > Math.max(count(single), count(alone)))
      return { columns: table, lines: 2 };
  }
  return single && { columns: single, lines: 1 };
}

type Group = { right: number; left: number; cells: Map<Line, Piece> };

/** Numbers of different lines whose right edges line up. */
function groupsOf(lines: Line[], height: number): Group[] {
  const groups: Group[] = [];
  const numbers = lines
    .flatMap((line) => line.pieces.map((piece) => ({ line, piece })))
    .filter(({ piece }) => isNumber(piece.text) || toQuantity(piece.text))
    .sort((a, b) => a.piece.right - b.piece.right);
  for (const { line, piece } of numbers) {
    const last = groups.at(-1);
    if (last && piece.right - last.right <= 0.6 * height) {
      last.cells.set(line, piece);
      last.left = Math.min(last.left, piece.left);
      last.right = piece.right;
    } else
      groups.push({
        right: piece.right,
        left: piece.left,
        cells: new Map([[line, piece]]),
      });
  }
  // Serial numbers can line up at their left instead, so that 9 and 10 fell into two groups.
  const merged: Group[] = [];
  for (const group of groups) {
    const last = merged.at(-1);
    if (
      last &&
      Math.abs(group.left - last.left) <= 0.3 * height &&
      ![...group.cells.keys()].some((line) => last.cells.has(line))
    ) {
      for (const [line, piece] of group.cells) last.cells.set(line, piece);
      last.right = group.right;
    } else merged.push(group);
  }
  return merged.filter(({ cells }) => cells.size >= 2);
}

/** In thousandths: "2 days", "1.5" and also "1,200.00". */
const milliOf = (text: string | undefined) => {
  const quantity = toQuantity(text ?? null)?.milli;
  const paise = quantity === undefined ? toPaise(text ?? null) : null;
  return quantity ?? (paise === null ? null : paise * 10);
};

/** The quantity or rate that a heading above a group of numbers names. The nearest heading counts. */
function namedAbove(
  { left, right, cells }: Group,
  lines: Line[],
  loose: boolean,
): "qty" | "rate" | null {
  const top = Math.min(...[...cells.keys()].map((line) => line.top));
  for (const line of lines.toReversed()) {
    if (line.top >= top) continue;
    for (const piece of line.pieces) {
      if (piece.left >= right || piece.right <= left) continue;
      const name = headingOf(piece.text, loose);
      if (name === "qty" || name === "rate") return name;
    }
  }
  return null;
}

/**
 * Quantity x rate is the same either way round, so the sums alone do not say which of the two is which. A heading does,
 * or paise, which only a rate has. Otherwise the quantity is the first and the smaller one. If it is only one of these,
 * nobody knows: a family must not read 34 x 5.00 where the bill says 5 x 34.00.
 */
function isRateFirst(
  first: Group,
  second: Group,
  rows: Line[],
  lines: Line[],
  loose: boolean,
): boolean | null {
  const names = [first, second].map((group) => namedAbove(group, lines, loose));
  const says = [names[0] === "rate", names[1] === "qty"].some(Boolean);
  const denies = [names[0] === "qty", names[1] === "rate"].some(Boolean);
  if (says !== denies) return says;
  const [a, b] = [first, second].map(({ cells }) =>
    rows.map((line) => cells.get(line)!.text),
  ) as [string[], string[]];
  const broken = (texts: string[]) =>
    texts.some((text) => hasPaise(text) && toPaise(text)! % 100 !== 0);
  if (broken(a) !== broken(b)) return broken(a);
  const usual = (texts: string[]) =>
    median(texts.map((text) => milliOf(text) ?? 0));
  return usual(a) <= usual(b) ? false : null;
}

/**
 * Without headings, three groups of numbers are quantity, rate and amount if they multiply on most rows. If two
 * choices are equally good, nothing is chosen.
 */
export function columnsBySums(
  lines: Line[],
  height: number,
  loose = false,
): Columns | null {
  const groups = groupsOf(lines, height);
  let best: { trio: [Group, Group, Group]; hits: number } | null = null;
  let tie = false;
  for (const [i, one] of groups.entries())
    for (const [j, other] of groups.slice(i + 1).entries())
      for (const amount of groups.slice(i + j + 2)) {
        let rows = 0;
        let hits = 0;
        for (const line of one.cells.keys()) {
          const a = milliOf(one.cells.get(line)?.text);
          const b = milliOf(other.cells.get(line)?.text);
          const all = toPaise(amount.cells.get(line)?.text ?? null);
          // Zero times anything is no proof. A column of discounts can be full of zeros.
          if (!a || !b || !all) continue;
          rows++;
          if (Math.abs((a * b) / 10_000 - all) <= 100) hits++;
        }
        if (hits < 3 || hits < reading.bySums * rows) continue;
        if (best && best.hits === hits) tie = true;
        if (!best || best.hits < hits) {
          best = { trio: [one, other, amount], hits };
          tie = false;
        }
      }
  if (!best || tie) return null;
  const [first, second, amount] = best.trio;
  const proofs = [...amount.cells.keys()].filter(
    (line) => first.cells.has(line) && second.cells.has(line),
  );
  const turned = isRateFirst(first, second, proofs, lines, loose);
  const [qty, rate] = turned ? [second, first] : [first, second];
  const rows = [...amount.cells.keys()].filter((line) => rate.cells.has(line));
  const unsure = turned === null;
  const columns: Column[] = [
    { name: unsure ? "unknown" : "qty", left: qty.left, right: qty.right },
    { name: unsure ? "unknown" : "rate", left: rate.left, right: rate.right },
    { name: "amount", left: amount.left, right: amount.right },
  ];
  for (const group of groups) {
    if (best.trio.includes(group)) continue;
    const place = { left: group.left, right: group.right };
    const onRows = rows.filter((line) => group.cells.has(line));
    if (!onRows.length) continue;
    const money = onRows.filter((line) =>
      hasPaise(group.cells.get(line)!.text),
    );
    const above = money.filter(
      (line) =>
        toPaise(group.cells.get(line)!.text)! >=
        toPaise(rate.cells.get(line)!.text)!,
    );
    if (
      !unsure &&
      money.length &&
      group.right > rate.right &&
      group.right < amount.right &&
      above.length * 2 > money.length
    )
      columns.push({ name: "mrp", ...place });
    else if (
      !money.length &&
      group.right < first.left &&
      isSerial(group, onRows)
    )
      columns.push({ name: "serial", ...place });
    // A discount of 0 on every row has no paise. Without a column of its own, it would be taken for the quantity.
    else if (
      money.length ||
      (group.left > first.right && group.right < amount.right)
    )
      columns.push({ name: "unknown", ...place });
  }
  return {
    columns: withText(columns, rows, first.left),
    by: "sums",
    ...(unsure && { unsure }),
  };
}

/** Numbers that go up by one from row to row. */
function isSerial({ cells }: Pick<Group, "cells">, rows: Line[]) {
  const numbers = rows
    .toSorted((a, b) => a.top - b.top)
    .map((line) => Number(cells.get(line)!.text));
  const steps = numbers.slice(1).filter((n, i) => n === numbers[i]! + 1);
  return steps.length >= (numbers.length - 1) * 0.6;
}

/**
 * A photo reader often misses the short heading of the row numbers. They are known by going up by one, at the left of
 * most rows. Without them, nobody would notice a row that is missing.
 */
export function withSerials(columns: Column[], lines: Line[]): Column[] {
  if (columns.some(({ name }) => name === "serial")) return columns;
  // A total has only one number.
  const rows = lines.filter(
    ({ pieces }) => pieces.filter(({ text }) => isNumber(text)).length > 1,
  );
  const cells = new Map(
    rows.flatMap((line) => {
      const first = line.pieces[0]!;
      return /^\d{1,3}$/.test(first.text) ? [[line, first] as const] : [];
    }),
  );
  if (cells.size < 4 || cells.size * 2 < rows.length) return columns;
  if (!isSerial({ cells }, [...cells.keys()])) return columns;
  const pieces = [...cells.values()];
  const serial: Column = {
    name: "serial",
    left: Math.min(...pieces.map(({ left }) => left)),
    right: Math.max(...pieces.map(({ right }) => right)),
  };
  // What was read there instead of the heading has no meaning.
  const others = columns.filter(
    ({ name, left, right }) =>
      name !== "unknown" || left > serial.right || right < serial.left,
  );
  return [serial, ...others];
}

/** The dates and the item names of rows without headings. */
function withText(
  columns: Column[],
  rows: Line[],
  first = Math.min(
    ...columns
      .filter(({ name }) => name !== "serial" && name !== "unknown")
      .map(({ left }) => left),
  ),
) {
  const add = (name: ColumnName, pieces: Piece[]) => {
    if (pieces.length)
      columns.push({
        name,
        left: Math.min(...pieces.map(({ left }) => left)),
        right: Math.max(...pieces.map(({ right }) => right)),
      });
  };
  const before = rows.flatMap((line) =>
    line.pieces.filter(({ left }) => left < first),
  );
  add(
    "date",
    before.filter(({ text }) => toDates(text)),
  );
  add(
    "text",
    before.filter(({ text }) => /[a-z]{2}/i.test(text) && !toDates(text)),
  );
  return columns.sort((a, b) => a.left - b.left);
}

/** Without a rate and without headings, the last money column is the amount if it adds up to a printed total. */
export function columnsByTotal(
  lines: Line[],
  height: number,
  totals: number[],
): Columns | null {
  const amount = groupsOf(lines, height)
    .filter(({ cells }) => [...cells.values()].some((p) => hasPaise(p.text)))
    .at(-1);
  if (!amount) return null;
  const rows = [...amount.cells.keys()];
  const sum = rows.reduce(
    (all, line) => all + (toPaise(amount.cells.get(line)!.text) ?? NaN),
    0,
  );
  // Zeros add up to a total of zero in any column.
  if (rows.length < 2 || !sum || !totals.includes(sum)) return null;
  const columns: Column[] = [
    { name: "amount", left: amount.left, right: amount.right },
  ];
  const others = groupsOf(rows, height).filter(
    ({ right }) => right < amount.left,
  );
  for (const group of others) {
    const place = { left: group.left, right: group.right };
    const texts = [...group.cells.values()].map(({ text }) => text);
    if (texts.some(hasPaise)) columns.push({ name: "unknown", ...place });
    else if (isSerial(group, [...group.cells.keys()]))
      columns.push({ name: "serial", ...place });
    // The last whole numbers before the amount are the quantity.
    else if (group === others.at(-1)) columns.push({ name: "qty", ...place });
  }
  return { columns: withText(columns, rows), by: "total" };
}
