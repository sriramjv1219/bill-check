import { day } from "../show";
import { paperWords, sayPapers } from "../wording/papers";
import type { Block, PaperInput } from "./types";

const words = paperWords.text;

/** A line for the family to write on, by hand. */
export const line = "____________________";

/** The dates of the stay. What is not known is a blank line. */
export const stayOf = ({ admitted, discharged }: PaperInput) =>
  admitted || discharged
    ? sayPapers.stay(
        admitted ? day(admitted) : line,
        discharged ? day(discharged) : line,
      )
    : line;

/** F6 S68.1, S69.3: never asked for, and never filled in. */
export const blanks: Block[] = [words.patient, words.number, words.bill].map(
  (label) => ({ is: "blank", label }),
);
