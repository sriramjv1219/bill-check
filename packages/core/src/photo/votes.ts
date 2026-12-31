import type { Reader, Vote } from "../schema";
import type { Figure, SeenRow, Trust } from "./types";

// Counts the readings of one figure. The table of votes is the same on every route.

/** With two AIs, the first and the third look come from the same one. It repeating itself is not a second reading. */
const voiceOf = (reader: Reader) => (reader === "ai_3" ? "ai_1" : reader);

const trusted: readonly Trust[] = [
  "exact_text",
  "read_twice",
  "adds_up",
  "corrected",
];

export const isTrusted = (figure: Figure<unknown> | undefined): boolean =>
  !!figure && figure.value !== null && trusted.includes(figure.trust);

/** Whether a figure has a value that two readings gave, or that was copied. No sum counts here. */
export const isReadTwice = (figure: Figure<unknown> | undefined): boolean =>
  isTrusted(figure) && figure!.trust !== "adds_up";

const isAi = ({ reader }: Vote<unknown>) => reader.startsWith("ai");

/** AI looked at this figure and gave a value. An answer without one says nothing about it. */
export const isReadByAi = (figure: Figure<unknown> | undefined): boolean =>
  !!figure?.votes.some((vote) => isAi(vote) && vote.value !== null);

/** How many different readings there are among some. */
export const voices = (readers: Reader[]) => new Set(readers.map(voiceOf)).size;

/**
 * AI and another reading looked, and nobody saw anything but a dash or a zero. The phone alone does not tell: it reads a
 * dash and a figure that is too faint in the same way.
 */
export const isSeenEmpty = (votes: Vote<unknown>[]) =>
  votes.every(({ value }) => value === null || value === 0) &&
  votes.some(isAi) &&
  voices(votes.map(({ reader }) => reader)) > 1;

/** Two different readings have the row. */
export const isSeenTwice = ({ exact, readers }: SeenRow) =>
  exact || voices(readers) > 1;

/** The value to show while the readings differ: the newest of AI, otherwise the first reader's of the phone. */
const newest = <T>(votes: Vote<T>[]) =>
  votes.findLast((vote) => isAi(vote) && vote.value !== null)?.value ??
  votes.find(({ value }) => value !== null)?.value ??
  null;

/**
 * Both readers of the phone agree, the whole page of AI says something else, and nobody has looked again. AI never
 * simply wins, and neither does the phone.
 */
function isOpen<T>(votes: Vote<T>[], agreed: string, keyOf: (of: T) => string) {
  if (votes.some(({ reader }) => reader === "ai_2" || reader === "ai_3"))
    return false;
  const whole = votes.find(({ reader }) => reader === "ai_1")?.value ?? null;
  return whole !== null && keyOf(whole) !== agreed;
}

/** What the readings of one figure say together. "keyOf" tells when two values are the same. */
export function resolve<T>(
  votes: Vote<T>[],
  keyOf: (value: T) => string = String,
): Figure<T> {
  const seen = votes.flatMap(({ reader, value }) =>
    value === null ? [] : [{ reader, value, key: keyOf(value) }],
  );
  const keys = [...new Set(seen.map(({ key }) => key))];
  const twice = keys.filter(
    (key) =>
      voices(seen.flatMap((one) => (one.key === key ? one.reader : []))) > 1,
  );
  const [winner] = twice;
  if (
    winner !== undefined &&
    twice.length === 1 &&
    !isOpen(votes, winner, keyOf)
  )
    return {
      value: seen.find(({ key }) => key === winner)!.value,
      trust: "read_twice",
      votes,
    };
  return {
    value: newest(votes),
    trust: keys.length > 1 ? "disputed" : "read_once",
    votes,
  };
}

/** Copied from PDF text. */
export const exact = <T>(value: T | null): Figure<T> => ({
  value,
  trust: "exact_text",
  votes: [{ reader: "pdf_text", value }],
});

/** The value that one reading gave. */
export const readBy = <T>(figure: Figure<T> | undefined, reader: Reader) =>
  figure?.votes.find((vote) => vote.reader === reader)?.value ?? null;
