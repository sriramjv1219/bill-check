import {
  firstPage,
  readPhotoPage,
  type LineField,
  type PhotoReading,
  type VotedRow,
} from "@bill-check/core";
import { answers, type AnswerLine, type Answers } from "./bills";
import { loadReadings, type SavedPage } from "./readings";

// The made-up photos as the phone reads them, from the saved readings, beside what is really printed.

export type PhotoPage = {
  file: string;
  seen: SavedPage;
  reading: PhotoReading;
  /** What the pages before it left for this one. */
  carry: PhotoReading["carry"];
  lines: AnswerLine[];
  key: Answers;
};

const saved = {
  "60": loadReadings().pages,
  more: loadReadings().pages,
  photos: loadReadings("photos").pages,
  pages: loadReadings("pages").pages,
};

export const photoKeys = (set: keyof typeof saved) =>
  answers(set).filter(({ kind }) => kind !== "pdf");

/** The pages of one bill. */
export function photosOf(key: Answers, set: keyof typeof saved): PhotoPage[] {
  let carry = firstPage;
  return key.files.map((file, i) => {
    const seen = saved[set].get(file)!;
    const before = carry;
    const reading = readPhotoPage(seen, seen.ink, before);
    ({ carry } = reading);
    const lines = key.lines.filter(({ page }) => page === i + 1);
    return { file, seen, reading, carry: before, lines, key };
  });
}

export const readPhotos = (set: keyof typeof saved): PhotoPage[] =>
  photoKeys(set).flatMap((key) => photosOf(key, set));

export const middleOf = (place: { top?: number; bottom?: number }) =>
  (place.top! + place.bottom!) / 2;

/** Each printed line with the row that stands where it is printed. */
export const match = ({
  lines,
  reading,
}: Pick<PhotoPage, "lines" | "reading">): [AnswerLine, VotedRow | null][] => {
  const free = new Set(reading.rows);
  // Small print stands closer together.
  const gaps = lines
    .slice(1)
    .map((line, i) => middleOf(line) - middleOf(lines[i]!));
  const most = Math.min(
    1.3,
    0.6 * Math.min(...gaps.filter((gap) => gap > 0.1)),
  );
  return lines.map((line) => {
    const near = [...free].sort(
      (a, b) =>
        Math.abs(middleOf(a) - middleOf(line)) -
        Math.abs(middleOf(b) - middleOf(line)),
    )[0];
    // A turned photo has no places in its answers.
    const row =
      line.top === undefined
        ? [...free].find(({ serial }) => serial === line.no)
        : near && Math.abs(middleOf(near) - middleOf(line)) < most
          ? near
          : undefined;
    if (row) free.delete(row);
    return [line, row ?? null];
  });
};

/** What is printed on a line, as the readers give it. */
export const wanted = (line: AnswerLine) => ({
  qty: line.qty * 1000,
  rate: line.rate,
  mrp: line.mrp,
  amount: line.amount,
  from: line.date,
  to: line.end_date,
});
export type Wanted = keyof ReturnType<typeof wanted>;

export const votesOf = (row: VotedRow, name: LineField) =>
  name === "from" || name === "to"
    ? row.dates[name]
    : name === "text"
      ? row.text
      : (row.numbers[name] ?? []);

/** The style of a page: the 60 bills by how they were photographed, the fresh set, and the harder ones by their name. */
export const styleOf = ({ bill, kind }: Answers) =>
  bill.startsWith("bill-")
    ? kind
    : bill.startsWith("fresh-")
      ? `fresh ${kind}`
      : bill;
