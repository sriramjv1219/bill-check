import type { Header, ReadPage } from "../schema";
import { hasPaise, toDate } from "./figures";
import { median, type Line, type Piece } from "./lines";
import type { Layout } from "./rows";

// Reads the stay dates, the bill's number and type, the page number and the hospital. Nothing here knows a field for
// a patient's name, number, phone or address, so they are never kept.

type Field = "admitted" | "discharged" | "billDate" | "billType" | "billNumber";

const labels: [Field, RegExp][] = [
  [
    "admitted",
    /^(?:date of admission|admission date|admitted(?: on)?|admission|d\.?o\.?a\.?)\b[\s.:-]*/i,
  ],
  [
    "discharged",
    /^(?:date of discharge|discharge date|discharged(?: on)?|discharge|d\.?o\.?d\.?)\b[\s.:-]*/i,
  ],
  ["billDate", /^(?:bill date|invoice date|date of bill)\b[\s.:-]*/i],
  ["billType", /^(?:bill type|type of bill)\b[\s.:-]*/i],
  // A photo reader can join the two words: "BillNo".
  [
    "billNumber",
    /^(?:(?:interim|final) )?(?:bill|invoice) ?(?:no|number|#)(?![a-z])[\s.:-]*/i,
  ],
];

const dateFields: Field[] = ["admitted", "discharged", "billDate"];

/** The value to the right of a label, otherwise directly below it. */
function valueOf(rest: string, line: Line, at: number, below?: Line) {
  if (rest) return rest;
  const right = line.pieces[at + 1];
  if (right && !labels.some(([, label]) => label.test(right.text)))
    return right.text.replace(/^[\s:.-]+/, "");
  const piece = line.pieces[at]!;
  return (
    below?.pieces.find(
      ({ left, right }) => left < piece.right && right > piece.left,
    )?.text ?? ""
  );
}

/**
 * A title that says by itself what the bill is. A label such as "Interim Bill:", or a cell beside another, is no title.
 */
const titleOf = (kind: "interim" | "final") =>
  new RegExp(
    `^\\s*(?:(?:in-?patient|ip)\\s+)?${kind}\\s+(?:bill|invoice)(?:\\s+of\\s+supply)?\\s*$`,
    "i",
  );

/** Whether such a title stands alone on a line above the table. */
function isTitled({ lines, tables }: Layout, kind: "interim" | "final") {
  const table = tables.find(({ from }) => from > 0);
  const end = table ? table.from - table.heading : lines.length;
  const title = titleOf(kind);
  return lines
    .slice(0, Math.min(end, 8))
    .some(
      ({ pieces, top }) =>
        top < 25 && pieces.length === 1 && title.test(pieces[0]!.text),
    );
}

/** Where the time begins behind a date: "02-10-2026 (10:30 AM)", "- 10:30", "at 10.30". A second date is no time. */
const timeBehind =
  /\s*[,(]|\s+(?:(?:[-–—|@]|at)\s*)?(?=\d{1,2}(?::\d{2}|\.\d{2}(?!\.|\d))).*/i;

const justDate = (text: string) =>
  toDate(text) ?? toDate(text.split(timeBehind)[0]!);

/** What a hospital calls itself. */
const isHospital =
  /\b(?:hospitals?|clinic|nursing home|medical (?:centre|center|college|institute)|health ?care|medicity)\b/i;
/** Texts with these words are about a bill, also if they are printed large. */
const isAboutBill =
  /\b(?:bill|invoice|receipt|estimate|statement|summary|charges?|no|number|copy)\b|^(?:patient|name)\b/i;
/** How the name of a person begins. A hospital can be named after one: "Dr. Mehta Hospital". */
const isPerson = /^(?:mr|mrs|ms|miss|master|baby|smt|shri|dr)\b/i;

const tall = ({ top, bottom }: Piece) => bottom - top;

const isOther = (text: string) => /[\d:]/.test(text) || isAboutBill.test(text);

/** Large letters have wide spaces, so the words of a name can still be apart. The title of the bill is no part of it. */
function joinWords(pieces: Piece[]): Piece[] {
  const joined: Piece[] = [];
  for (const piece of pieces) {
    const last = joined.at(-1);
    if (
      last &&
      piece.left - last.right < 1.2 * tall(last) &&
      !isOther(last.text) &&
      !isOther(piece.text)
    )
      joined[joined.length - 1] = {
        ...last,
        text: `${last.text} ${piece.text}`,
        right: piece.right,
      };
    else joined.push(piece);
  }
  return joined;
}

/**
 * The name of the hospital: the first text above the table that says it is one. Otherwise the largest text there. The
 * height of a text on a photo is not exact, so there this second way is only trusted if both readers find the same.
 */
export function hospitalOf({ lines, tables }: Layout): string | null {
  const table = tables.find(({ from }) => from > 0);
  const end = table ? table.from - table.heading : lines.length;
  const top = lines
    .slice(0, Math.min(end, 8))
    .flatMap(({ pieces }) => joinWords(pieces))
    .filter(
      ({ top, text }) =>
        top < 25 &&
        /^[^\d:]*[a-z]{3}[^\d:]*$/i.test(text) &&
        !isAboutBill.test(text),
    );
  const named = top.find(({ text }) => isHospital.test(text));
  if (named) return named.text;
  let best: Piece | undefined;
  for (const piece of top.filter(({ text }) => !isPerson.test(text)))
    if (tall(piece) > 1.15 * (best ? tall(best) : 0)) best = piece;
  const usual = median(lines.flatMap(({ pieces }) => pieces.map(tall)));
  return best && tall(best) > 1.2 * usual ? best.text : null;
}

/** Whether a name says by itself that it is a hospital. */
export const saysHospital = (name: string) => isHospital.test(name);

/** "Page 2 of 6", "Page 2" or "2/6", at the top or bottom edge. */
function pageNumber(lines: Line[]) {
  for (const { pieces, top, bottom } of lines) {
    if (top > 12 && bottom < 88) continue;
    for (const { text } of pieces) {
      const found =
        /^page\s*(?:no\.?)?\s*:?\s*(\d{1,3})(?:\s*(?:of|0f|\/)\s*(\d{1,3}))?$/i.exec(
          text,
        ) ?? /^(\d{1,3})\s*(?:of|\/)\s*(\d{1,3})$/i.exec(text);
      if (found)
        return {
          printedPage: Number(found[1]),
          printedPages: found[2] ? Number(found[2]) : null,
        };
    }
  }
  return { printedPage: null, printedPages: null };
}

/** "Admission" alone can begin a number, a time or a summary. It is a date if that is said, or if nothing else is. */
const isBare = /^(?:admission|admitted|discharged?)[\s.:-]*$/i;
const saysDate =
  /\b(?:date|dt|on\b|jan|feb|mar|apr|may|june?|july?|aug|sept?|oct|nov|dec)/i;
const isOtherField = (start: string, rest: string) =>
  isBare.test(start) &&
  // "07-Oet-2026" is a date with a wrong letter.
  !/^\W*\d/.test(rest) &&
  !saysDate.test(rest) &&
  /#|[a-z]{2}/i.test(rest);

/** Where the first table of items begins, with its column headings. */
const firstTable = ({ lines, tables }: Layout) =>
  Math.min(...tables.map(({ from, heading }) => from - heading), lines.length);

/**
 * The lines above the items: all before the column headings or the first amount of money. A table that goes on with
 * the columns of the page before begins at the first line, so it says nothing about where the head of the page ends.
 */
function headOf({ lines, tables }: Layout) {
  const headed = tables.flatMap(({ from, heading }) =>
    heading > 0 ? [from - heading] : [],
  );
  const money = lines.findIndex(({ pieces }) =>
    pieces.some(({ text }) => hasPaise(text)),
  );
  return Math.min(...headed, money < 0 ? lines.length : money);
}

/** The lines with the dates of the stay and of the bill, each with the line below it if the date stands there. */
export function stayLines(layout: Layout) {
  const { lines } = layout;
  const table = firstTable(layout);
  return lines.flatMap((line, i) =>
    line.pieces.flatMap(({ text }, at) =>
      labels.flatMap(([field, label]): { field: Field; lines: Line[] }[] => {
        const start = dateFields.includes(field) && label.exec(text)?.[0];
        if (!start) return [];
        const rest = text.slice(start.length).trim();
        if (justDate(valueOf(rest, line, at)) !== null)
          return [{ field, lines: [line] }];
        // "Admission charges" in the table is something that was charged, and "Admission No" is no date.
        if (i >= table || isOtherField(start, rest)) return [];
        // A date that nobody could read is still beside its label or below it.
        const below = lines[i + 1];
        return [{ field, lines: below ? [line, below] : [line] }];
      }),
    ),
  );
}

/**
 * The number at the start of what stands beside "Bill No". It has a digit, and what follows it, such as a date and its
 * label, is no part of it. A label or a date alone is no number.
 */
function billNumberIn(value: string): string | null {
  const found =
    /^(?:[a-z]{1,6}\.?[\s/:-]{0,2})?[a-z0-9/.-]*\d[a-z0-9/.-]*/i.exec(
      value,
    )?.[0];
  return found &&
    found.length >= 3 &&
    !/^(?:date|dt|dated)\b/i.test(found) &&
    !/^\d{1,2}[-/.]\d{1,2}[-/.]\d{2,4}$/.test(found)
    ? found
    : null;
}

export function readHeader(
  layout: Layout,
): Pick<ReadPage, "header" | "billNumber" | "printedPage" | "printedPages"> {
  const { lines } = layout;
  const found: Partial<Record<Field, string>> = {};
  /** Every bill number on the page. */
  const numbers = new Set<string>();
  for (const [i, line] of lines.entries())
    for (const [at, { text }] of line.pieces.entries())
      for (const [field, label] of labels) {
        const start = label.exec(text)?.[0];
        if (start === undefined || (found[field] && field !== "billNumber"))
          continue;
        const rest = text.slice(start.length).trim();
        const value = valueOf(rest, line, at, lines[i + 1]);
        // "Admission No" begins like the date of admission. The date itself can come later.
        const fits = !dateFields.includes(field) || justDate(value) !== null;
        if (field === "billNumber") {
          // F4 S56.4: inside the table it can be the number of a pharmacy slip.
          if (i >= headOf(layout)) break;
          const number = value && billNumberIn(value);
          if (number) {
            numbers.add(number.toUpperCase().replace(/\s/g, ""));
            found[field] ??= number;
          }
        } else if (value && fits) found[field] = value;
        break;
      }
  const said = found.billType?.toLowerCase() ?? "";
  // "Final" wins: a bill read as interim by mistake would end its stay too early.
  const billType =
    said.includes("final") || isTitled(layout, "final")
      ? "final"
      : said.includes("interim") || isTitled(layout, "interim")
        ? "interim"
        : null;
  const header: Header = {
    hospital: hospitalOf(layout),
    city: null,
    admitted: found.admitted ? justDate(found.admitted) : null,
    discharged: found.discharged ? justDate(found.discharged) : null,
    billDate: found.billDate ? justDate(found.billDate) : null,
    billType,
  };
  const known = Object.values(header).some(Boolean);
  return {
    header: known ? header : null,
    // F4 S56.4: a page with an interim and a final number says neither.
    billNumber: numbers.size === 1 ? found.billNumber! : null,
    ...pageNumber(lines),
  };
}
