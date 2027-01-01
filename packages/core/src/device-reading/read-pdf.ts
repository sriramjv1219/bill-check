import type { PageText, ReadPage } from "../schema";
import { rowsOf, whyIncomplete } from "./complete";
import { hasPaise, toMoney } from "./figures";
import { isSection, simple } from "./labels";
import {
  layOut,
  readEntries,
  sumWith,
  toPage,
  type Carry,
  type Entry,
  type Layout,
} from "./rows";

export type PdfReading = {
  /** Null when the page is complete. */
  why: "no_columns" | "incomplete_text" | null;
  page: ReadPage;
  /** The page has text, but no amount at all. */
  noMoney: boolean;
  /** What the next page has to know. */
  carry: Carry;
};

/** P1: reads a page of a PDF from its own text. The figures are copied, never changed. */
export function readPdfPage(text: PageText, carry: Carry): PdfReading {
  const layout = layOut(text, carry);
  const { entries, lastHeading, ...after } = readEntries(layout, carry);
  const reading = finishPdfPage(layout, entries, { ...carry, ...after });
  if (lastHeading) reading.page.lastHeading = lastHeading;
  return reading;
}

/** What stands above the first row, so that the next pages know it when it is printed again. */
function aboveRows({ lines }: Layout, entries: Entry[]): string[] | null {
  const first = rowsOf(entries)[0];
  if (!first) return null;
  return lines
    .slice(0, lines.indexOf(first.line))
    .map(({ pieces }) => pieces.map(({ text }) => text).join(" "))
    .filter((text) => simple(text) && !isSection(text, [], false))
    .map(simple);
}

/** Checks a reading of PDF text, whoever made it, and gives it its final form. */
export function finishPdfPage(
  layout: Layout,
  entries: Entry[],
  carry: Carry,
): PdfReading {
  const why = whyIncomplete(layout, entries, carry);
  const page = toPage(layout, entries, { pdfCheck: why ? "failed" : "passed" });
  const last = layout.tables.at(-1);
  return {
    why,
    page,
    noMoney: !layout.lines.some(({ pieces }) =>
      pieces.some((piece) => hasPaise(piece.text)),
    ),
    carry: {
      ...carry,
      above: carry.above ?? aboveRows(layout, entries),
      columns: last
        ? {
            columns: last.columns,
            by: layout.by ?? "words",
            ...(layout.unsure && { unsure: layout.unsure }),
          }
        : carry.columns,
      after: 0,
      linesPaise: sumWith(
        carry,
        rowsOf(entries).map(({ figures }) =>
          toMoney(figures.amount?.text ?? null),
        ),
      ),
      serial:
        rowsOf(entries).findLast(({ serial }) => serial !== null)?.serial ??
        carry.serial,
    },
  };
}
