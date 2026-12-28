import type { PageText } from "../schema";
import { hasPaise, leadingDates, toDates, toPaise } from "./figures";

// Puts the pieces of text of a page back into the lines they were printed on.

/**
 * A piece of text. Its places are in % of the page's height, also from left to right, so a distance is the same in
 * both directions.
 */
export type Piece = {
  text: string;
  left: number;
  right: number;
  top: number;
  bottom: number;
  bold: boolean;
};

export type Line = {
  pieces: Piece[];
  top: number;
  bottom: number;
};

export type Lines = {
  lines: Line[];
  /** The usual height of the text. Distances are measured in it. */
  height: number;
};

export const median = (numbers: number[]) =>
  numbers.toSorted((a, b) => a - b)[Math.floor(numbers.length / 2)] ?? 0;

const middle = ({ top, bottom }: Piece) => (top + bottom) / 2;

export const isNumber = (text: string) => toPaise(text) !== null;

/** A number, money or a date is complete. It is never joined to what stands beside it. */
const isComplete = (text: string) => isNumber(text) || toDates(text) !== null;

/**
 * Pieces are on one line if their middles are close. "Same" is how close, in text heights. A line of a photo can still
 * slope a little, so each piece is compared with the one to its left. "Gap" is how far apart the words of one text are.
 */
export function toLines(
  { words, shape }: PageText,
  same: number,
  gap = 1 / 3,
): Lines {
  const pieces = words
    .filter(({ text }) => text.trim())
    .map(({ text, left, right, top, bottom, bold = false }): Piece => ({
      text: text.trim(),
      left: left * shape,
      right: right * shape,
      top,
      bottom,
      bold,
    }))
    .flatMap(splitDates)
    .sort((a, b) => a.left - b.left);
  const height = median(pieces.map(({ top, bottom }) => bottom - top));

  const rows: Piece[][] = [];
  for (const piece of pieces) {
    let best: Piece[] | undefined;
    let least = same * height;
    for (const row of rows) {
      const away = Math.abs(middle(row.at(-1)!) - middle(piece));
      if (away <= least) [best, least] = [row, away];
    }
    if (best) best.push(piece);
    else rows.push([piece]);
  }
  const lines = rows
    .map((row): Line => {
      const joined = joinRanges(join(row, height, gap * height), height);
      return {
        pieces: joined,
        top: Math.min(...joined.map(({ top }) => top)),
        bottom: Math.max(...joined.map(({ bottom }) => bottom)),
      };
    })
    .sort((a, b) => a.top + a.bottom - b.top - b.bottom);
  return { lines, height };
}

/** A wide date can touch the name in the next column: "20-09-26Private Ward" is two values. */
function splitDates(piece: Piece): Piece[] {
  const dates = leadingDates(piece.text);
  const rest = piece.text.slice(dates.length);
  if (!dates || !/^\s*[a-z]/i.test(rest)) return [piece];
  const cut =
    piece.left +
    ((piece.right - piece.left) * dates.length) / piece.text.length;
  return [
    { ...piece, text: dates.trim(), right: cut },
    { ...piece, text: rest.trim(), left: cut },
  ];
}

/** A stretch of dates, such as "14-09-26", "to" and "20-09-26", is one value. */
function joinRanges(row: Piece[], height: number): Piece[] {
  const joined: Piece[] = [];
  for (const piece of row) {
    const [from, to] = joined.slice(-2);
    if (
      from &&
      to &&
      /^(t[o0cq]|[-–—])$/i.test(to.text) &&
      toDates(from.text) &&
      toDates(piece.text) &&
      to.left - from.right < 1.5 * height &&
      piece.left - to.right < 1.5 * height
    )
      joined.splice(-2, 2, {
        ...from,
        text: `${from.text} ${to.text} ${piece.text}`,
        right: piece.right,
        top: Math.min(from.top, piece.top),
        bottom: Math.max(from.bottom, piece.bottom),
      });
    else joined.push(piece);
  }
  return joined;
}

/** Whether two neighbours are parts of one text or one number, and not two values that stand close together. */
function belong(a: Piece, b: Piece, height: number, most: number) {
  const gap = b.left - a.right;
  if (gap >= most) return false;
  // One number that was printed in two parts, such as "1," and "250.00".
  if (/[\d][.,]$/.test(a.text) || /^[.,]\d/.test(b.text))
    return Math.abs(gap) < height / 3 && toPaise(a.text + b.text) !== null;
  return !isComplete(a.text) && !hasPaise(b.text) && toDates(b.text) === null;
}

/** Joins pieces that are closer than this, unless one of them is complete by itself. */
function join(row: Piece[], height: number, most: number): Piece[] {
  const joined: Piece[] = [];
  for (const piece of row) {
    const last = joined.at(-1);
    if (last && belong(last, piece, height, most)) {
      const gap = piece.left - last.right > height / 12 ? " " : "";
      joined[joined.length - 1] = {
        text: last.text + gap + piece.text,
        left: last.left,
        right: Math.max(last.right, piece.right),
        top: Math.min(last.top, piece.top),
        bottom: Math.max(last.bottom, piece.bottom),
        bold: last.bold && piece.bold,
      };
    } else joined.push(piece);
  }
  return joined;
}
