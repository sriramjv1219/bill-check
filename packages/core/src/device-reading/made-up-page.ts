import type { PageText, Word } from "../schema";

// Makes the text of a page for tests.

/** The places of the columns: what is left of the name stands at its left edge, and figures end at their right edge. */
const places: Record<string, number> = {
  no: 5,
  date: 10,
  name: 25,
  qty: 60,
  rate: 72,
  mrp: 82,
  extra: 87,
  amount: 94,
};

export type Cells = Partial<Record<keyof typeof places, string>>;

/** A page as pdf.js gives it. Each line is its cells, or one bold text. */
export function pageOf(lines: (Cells | string)[], first = 10): PageText {
  const words: Word[] = [];
  const put = (text: string, at: number, row: number, bold: boolean) => {
    const wide = text.length * 0.9;
    const toRight = at >= 60;
    const top = first + row * 2;
    words.push({
      text,
      left: toRight ? at - wide : at,
      right: toRight ? at : at + wide,
      top,
      bottom: top + 1,
      score: null,
      bold,
    });
  };
  lines.forEach((line, row) => {
    if (typeof line === "string") put(line, places.no!, row, true);
    else
      for (const [name, text] of Object.entries(line))
        put(text!, places[name]!, row, false);
  });
  return { words, shape: 0.7 };
}
