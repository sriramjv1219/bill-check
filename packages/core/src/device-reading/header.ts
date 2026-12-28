import type { Header, ReadPage } from "../schema";
import { toDate } from "./figures";
import type { Line, Piece } from "./lines";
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
  ["billNumber", /^(?:bill|invoice) (?:no|number|#)\b[\s.:-]*/i],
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

const justDate = (text: string) =>
  toDate(text) ?? toDate(text.split(/\s+(?=\d{1,2}:)|,/)[0]!);

/** The largest text above the table, if it has no number and is no label. */
export function hospitalOf({ lines, tables }: Layout): string | null {
  const first = tables.find(({ from }) => from > 0)?.from ?? lines.length;
  let best: Piece | undefined;
  for (const { pieces } of lines.slice(0, Math.min(first, 8)))
    for (const piece of pieces)
      if (
        piece.top < 25 &&
        /^[^\d:]*[a-z]{3}[^\d:]*$/i.test(piece.text) &&
        piece.bottom - piece.top >
          1.15 * ((best && best.bottom - best.top) ?? 0)
      )
        best = piece;
  const tall = (piece: Piece) => piece.bottom - piece.top;
  const usual = lines.flatMap(({ pieces }) => pieces.map(tall));
  const middle = usual.sort((a, b) => a - b)[Math.floor(usual.length / 2)] ?? 0;
  return best && tall(best) > 1.2 * middle ? best.text : null;
}

/** "Page 2 of 6", "Page 2" or "2/6", at the top or bottom edge. */
function pageNumber(lines: Line[]) {
  for (const { pieces, top, bottom } of lines) {
    if (top > 12 && bottom < 88) continue;
    for (const { text } of pieces) {
      const found =
        /^page\s*(?:no\.?)?\s*:?\s*(\d{1,3})(?:\s*(?:of|\/)\s*(\d{1,3}))?$/i.exec(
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

export function readHeader(
  layout: Layout,
): Pick<ReadPage, "header" | "billNumber" | "printedPage" | "printedPages"> {
  const { lines } = layout;
  const found: Partial<Record<Field, string>> = {};
  for (const [i, line] of lines.entries())
    for (const [at, { text }] of line.pieces.entries())
      for (const [field, label] of labels) {
        const start = label.exec(text)?.[0];
        if (start === undefined || found[field]) continue;
        const rest = text.slice(start.length).trim();
        const value = valueOf(rest, line, at, lines[i + 1]);
        // "Admission No" begins like the date of admission. The date itself can come later.
        const fits = !dateFields.includes(field) || justDate(value) !== null;
        if (value && fits) found[field] = value;
        break;
      }
  const type = found.billType?.toLowerCase();
  const header: Header = {
    hospital: hospitalOf(layout),
    city: null,
    admitted: found.admitted ? justDate(found.admitted) : null,
    discharged: found.discharged ? justDate(found.discharged) : null,
    billDate: found.billDate ? justDate(found.billDate) : null,
    billType: type?.includes("interim")
      ? "interim"
      : type?.includes("final")
        ? "final"
        : null,
  };
  const known = Object.values(header).some(Boolean);
  return {
    header: known ? header : null,
    billNumber: found.billNumber ?? null,
    ...pageNumber(lines),
  };
}
