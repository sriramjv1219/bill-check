import {
  firstPage,
  readPhotoPage,
  shown,
  shownName,
  type Ink,
  type PageText,
  type VotedRow,
} from "@bill-check/core";

// S35.8: what both readers saw on a photo of a printed test page, next to the answers of that page.

export type TestLine = {
  no: number;
  item: string;
  qty: number;
  rate: number;
  amount: number;
  mrp: number | null;
  /** The bill prints a sum that is wrong on purpose. */
  sum_wrong: boolean;
};
export type TestPage = { page: number; look: string; lines: TestLine[] };

type Seen = { paddle: PageText; tesseract: PageText; ink: Ink | null };
type Reader = "paddle" | "tesseract";

export type Score = {
  page: number;
  look: string;
  lines: number;
  /** Lines that have a row. */
  found: number;
  /** Lines whose quantity, rate and amount are right: by each reader, and where both agree. */
  right: Record<Reader | "both", number>;
  /** Figures on which both readers agree, and that are wrong. */
  agreedWrong: string[];
  /** What was read of the lines with a wrong sum. */
  wrongSums: string[];
  why: string | null;
};

const figures = ["qty", "rate", "amount"] as const;
const wanted = (line: TestLine) => ({
  qty: line.qty * 1000,
  rate: line.rate,
  amount: line.amount,
  mrp: line.mrp,
});
const plain = (text: string) => text.toLowerCase().replace(/[^a-z0-9]/g, "");

/** How well a row fits a line. Never 0, because a row with every figure wrong still stands in its place. */
function fit(line: TestLine, row: VotedRow) {
  const right = figures.filter((name) =>
    (row.numbers[name] ?? []).some(({ value }) => value === wanted(line)[name]),
  ).length;
  const [name, printed] = [plain(shownName(row)), plain(line.item)];
  const same = name.slice(0, 8) === printed.slice(0, 8);
  return 0.1 + right + (same ? 2 : 0);
}

/** Puts rows and lines side by side, both in the order of the page. */
function align(lines: TestLine[], rows: VotedRow[]) {
  const best = Array.from({ length: lines.length + 1 }, () =>
    Array<number>(rows.length + 1).fill(0),
  );
  for (let i = lines.length - 1; i >= 0; i--)
    for (let j = rows.length - 1; j >= 0; j--)
      best[i]![j] = Math.max(
        best[i + 1]![j]!,
        best[i]![j + 1]!,
        best[i + 1]![j + 1]! + fit(lines[i]!, rows[j]!),
      );
  const pairs: [TestLine, VotedRow][] = [];
  let [i, j] = [0, 0];
  while (i < lines.length && j < rows.length) {
    const here = best[i]![j]!;
    if (here === best[i + 1]![j]) i++;
    else if (here === best[i]![j + 1]) j++;
    else pairs.push([lines[i++]!, rows[j++]!]);
  }
  return { pairs, total: best[0]![0]! };
}

/** The photos have no names that say which page they show, so it is the one that fits best. */
export function scorePhoto(seen: Seen, pages: TestPage[]): Score {
  const { rows, why } = readPhotoPage(seen, seen.ink, firstPage);
  const { key, pairs } = pages
    .map((key) => ({ key, ...align(key.lines, rows) }))
    .reduce((a, b) => (b.total > a.total ? b : a));
  const count = (isRight: (line: TestLine, row: VotedRow) => boolean) =>
    pairs.filter(([line, row]) => isRight(line, row)).length;
  const by = (reader: Reader) =>
    count((line, row) =>
      figures.every(
        (name) =>
          row.numbers[name]?.find((vote) => vote.reader === reader)?.value ===
          wanted(line)[name],
      ),
    );
  const said = (row: VotedRow) =>
    figures
      .map((name) => {
        const sure = row.clear.includes(name) ? "" : " (not clear)";
        return `${name} ${shown(row.numbers[name]) ?? "nothing"}${sure}`;
      })
      .join(", ");
  return {
    page: key.page,
    look: key.look,
    lines: key.lines.length,
    found: pairs.length,
    right: {
      paddle: by("paddle"),
      tesseract: by("tesseract"),
      both: count((line, row) =>
        figures.every(
          (name) =>
            row.clear.includes(name) &&
            shown(row.numbers[name]) === wanted(line)[name],
        ),
      ),
    },
    agreedWrong: pairs.flatMap(([line, row]) =>
      ([...figures, "mrp"] as const).flatMap((name) => {
        const value = shown(row.numbers[name]);
        const isWrong =
          row.clear.includes(name) && value !== wanted(line)[name];
        return isWrong
          ? [
              `row ${line.no}, ${name}: read ${value}, printed ${wanted(line)[name]}`,
            ]
          : [];
      }),
    ),
    wrongSums: key.lines
      .filter((line) => line.sum_wrong)
      .map((line) => {
        const row = pairs.find(([one]) => one === line)?.[1];
        const printed = `printed qty ${line.qty * 1000}, rate ${line.rate}, amount ${line.amount}`;
        return `row ${line.no}: ${printed}; read ${row ? said(row) : "no row"}`;
      }),
    why,
  };
}
