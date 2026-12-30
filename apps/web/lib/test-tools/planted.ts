import { readFileSync } from "node:fs";
import { join } from "node:path";
import type { PageText, Word } from "@bill-check/core";
import { answers, repository, type AnswerLine } from "./bills";
import { photoKeys } from "./photo-bills";
import { loadReadings, type SavedPage } from "./readings";

// Puts the misreads of test-bills/planted.json into copies of the saved readings. The saved ones stay as they are.

type Field = "qty" | "rate" | "amount" | "mrp";
/** Text: what the reader gives instead. Null: it misses the figure. Not named: it reads it right. */
type OnLine = {
  line: number;
  field: Field;
  paddle?: string | null;
  tesseract?: string | null;
};
/** One digit of a total is wrong, wherever the bill prints that total. */
type OnTotal = { total: string; digit: number; both: boolean };

export type Planted = {
  id: string;
  of: string;
  why: string;
  phone: (OnLine | OnTotal)[];
  ai: { line: number; field: Field; value: string | null; looks?: string[] }[];
  expect: {
    settled?: { line: number; field: Field; value: number }[];
    changed?: { line: number; field: Field; value: number; readAs: number }[];
    changedTotals?: string[];
    points?: { check: string; line: number }[];
    unconfirmed?: { check: string; line: number }[];
    /** The known risk that is left. It is counted, and nothing is expected of it. */
    risk?: boolean;
  };
};

export const planted = (
  JSON.parse(
    readFileSync(join(repository, "test-bills", "planted.json"), "utf8"),
  ) as { cases: Planted[] }
).cases;

const readers = ["paddle", "tesseract"] as const;
const plain = (text: string) => text.replace(/[^\d.]/g, "");
const printedAs = (line: AnswerLine, field: Field) =>
  field === "qty" ? String(line.qty) : ((line[field] ?? 0) / 100).toFixed(2);
const middle = ({ top, bottom }: { top: number; bottom: number }) =>
  (top + bottom) / 2;

/** The words of a page, with "change" done to those it is about. Fails if it is about none. */
function edit(
  text: PageText,
  isIt: (word: Word) => boolean,
  change: (word: Word) => string | null,
  what: string,
): PageText {
  let times = 0;
  const words = text.words.flatMap((word) => {
    if (!isIt(word)) return [word];
    times++;
    const now = change(word);
    return now === null ? [] : [{ ...word, text: now }];
  });
  if (!times) throw new Error(`Nothing to plant: ${what}`);
  return { ...text, words };
}

/** The saved readings of the bill of a case, page by page, with its misreads in them. */
export function pagesWith({ of, phone }: Pick<Planted, "of" | "phone">) {
  const key = photoKeys("60").find(({ bill }) => bill === of)!;
  const saved = loadReadings().pages;
  const pages: SavedPage[] = key.files.map((file) => saved.get(file)!);
  for (const one of phone)
    if ("line" in one) {
      const line = key.lines.find(({ no }) => no === one.line)!;
      const at = line.page - 1;
      for (const reader of readers) {
        const value = one[reader];
        if (value === undefined) continue;
        const page = pages[at]!;
        const wanted = printedAs(line, one.field);
        const near = page[reader].words.filter(
          (word) =>
            Math.abs(
              middle(word) - middle({ top: line.top!, bottom: line.bottom! }),
            ) < 1 && plain(word.text) === wanted,
        );
        // A quantity of 5 is also a row number elsewhere, so of several the one furthest right counts.
        const word = near.sort((a, b) => b.right - a.right)[0];
        pages[at] = {
          ...page,
          [reader]: edit(
            page[reader],
            (other) => other === word,
            () => value,
            `${of} line ${one.line} ${one.field} for ${reader}`,
          ),
        };
      }
    } else {
      const paise = key.subtotals[one.total] ?? key.totals[one.total]!;
      const digits = (Number(paise) / 100).toFixed(2);
      for (const reader of one.both ? readers : (["tesseract"] as const)) {
        let found = false;
        pages.forEach((page, i) => {
          if (!page[reader].words.some(({ text }) => plain(text) === digits))
            return;
          found = true;
          pages[i] = {
            ...page,
            [reader]: edit(
              page[reader],
              ({ text }) => plain(text) === digits,
              ({ text }) => {
                let at = -1;
                return text.replace(/\d/g, (digit) =>
                  ++at === one.digit ? String((Number(digit) + 3) % 10) : digit,
                );
              },
              `${of} ${one.total}`,
            ),
          };
        });
        if (!found) throw new Error(`Nothing to plant: ${of} ${one.total}`);
      }
    }
  return { key, pages };
}

export const keyOf = (bill: string) =>
  answers("60").find((key) => key.bill === bill)!;
