import type { CountStage } from "@bill-check/core/record-counts";
import {
  countStages,
  type BillRecord,
  type LineEdit,
  type PageRecord,
} from "@bill-check/core";
import { toCode } from "@bill-check/core/record-code";
import { plans, ratings } from "@bill-check/core/record-types";
import { firstProblem, type Answers } from "./answers";

// What is kept for a check, and how to recognise it when it comes back. The pages are kept apart, one by one.

/** The screens a family can return to. Nothing is kept before they agree. */
export type SavedScreen =
  | "consent"
  | "moment"
  | "upload"
  | "reading"
  /** F4: a question about the pages. */
  | "page_question"
  | "unreadable"
  | "nothing_read"
  | "first_look"
  | PaperScreen;

/** F6: the screens of the papers. A reload returns to the same one. */
export type PaperScreen =
  | "choose"
  | "papers"
  | "summary"
  | "report"
  | "query"
  | "item"
  | "leaving"
  | "save";

const paperScreens: PaperScreen[] = [
  "choose",
  "papers",
  "summary",
  "report",
  "query",
  "item",
  "leaving",
  "save",
];
export const isPaperScreen = (screen: string): screen is PaperScreen =>
  (paperScreens as string[]).includes(screen);

/** Goes up when an older app could not understand what this one saves, or the other way round. */
const version = 3;

export type Saved = {
  version: typeof version;
  screen: SavedScreen;
  answers: Answers;
  /** From "Read my bill" on. */
  bill: BillRecord | null;
};

export const toSave = (rest: Omit<Saved, "version">): Saved => ({
  version,
  ...rest,
});

const withoutBill: SavedScreen[] = ["consent", "moment", "upload"];
const withBill: SavedScreen[] = [
  "reading",
  "page_question",
  "unreadable",
  "nothing_read",
  "first_look",
  ...paperScreens,
];
/** The screens from "Read my bill" on. */
export const isAfterUpload = (screen: string) =>
  (withBill as string[]).includes(screen);
const relationships = ["self", "minor", "adult", "passed"];
const moments = [null, "stay", "discharge", "paid"];

/** Returns the saved check, or null if it is damaged or from another version of the app. */
export function readSaved(value: unknown): Saved | null {
  const found = (value ?? {}) as Partial<Saved>;
  const { screen, answers, bill = null } = found;
  if (found.version !== version || !answers) return null;
  if (![...withoutBill, ...withBill].includes(screen!)) return null;
  const { relationship, guardian, agreement, moment } = answers;
  if (
    !relationships.includes(relationship!) ||
    typeof guardian !== "boolean" ||
    typeof agreement !== "boolean" ||
    // On Consent the family may be changing them. Only "Agree and continue" leads on from there.
    (screen !== "consent" && firstProblem(answers)) ||
    !moments.includes(moment) ||
    (screen !== "consent" && screen !== "moment" && !moment) ||
    (bill ? !isBill(bill) : withBill.includes(screen!))
  )
    return null;
  return {
    version,
    screen: screen!,
    answers: { relationship, guardian, agreement, moment },
    bill,
  };
}

/** Null: the family took it out. Undefined: they did not change it. */
const isText = (value: unknown) =>
  value === null || value === undefined || typeof value === "string";

const isFigure = (value: unknown) =>
  value === null || Number.isSafeInteger(value);

const isEdit = (edit: Partial<LineEdit> | null) =>
  !!edit &&
  [edit.file, edit.at, edit.line].every(Number.isInteger) &&
  typeof edit.text === "string" &&
  (edit.row === undefined ||
    (typeof edit.row?.id === "string" &&
      [edit.row.qtyMilli, edit.row.ratePaise, edit.row.amountPaise].every(
        isFigure,
      ))) &&
  [edit.qtyMilli, edit.ratePaise, edit.amountPaise].every(isFigure) &&
  typeof edit.was === "object" &&
  typeof edit.was?.text === "string" &&
  [edit.was.qtyMilli, edit.was.ratePaise, edit.was.amountPaise].every(isFigure);

const isPlace = (value: unknown) => {
  const place = value as { file?: unknown; at?: unknown } | null;
  return !!place && Number.isInteger(place.file) && Number.isInteger(place.at);
};

const isAnswer = (value: unknown) =>
  typeof (value as { ask?: unknown } | null)?.ask === "string";

const isLetter = (value: unknown) => {
  const letter = value as { text?: unknown; basis?: unknown } | null;
  return typeof letter?.text === "string" && typeof letter.basis === "string";
};

const isScore = (value: unknown, least: number, most: number) =>
  value === undefined ||
  (Number.isInteger(value) &&
    (value as number) >= least &&
    (value as number) <= most);

const isList = (value: unknown, each: (one: unknown) => boolean) =>
  value === undefined || (Array.isArray(value) && value.every(each));

/** F7: the answers of "Before you go", the copy, and what was counted. */
const isFeedback = ({
  ratings: rated,
  usefulness,
  recommend,
  plan,
  copy,
  counted,
}: BillRecord) =>
  isList(counted, (one) => countStages.includes(one as CountStage)) &&
  (rated === undefined ||
    (typeof rated === "object" &&
      rated !== null &&
      Object.values(rated).every((one) => ratings.includes(one)))) &&
  isScore(usefulness, 1, 5) &&
  isScore(recommend, 0, 10) &&
  (plan === undefined || plans.includes(plan)) &&
  (copy === undefined ||
    (typeof copy?.code === "string" &&
      toCode(copy.code) === copy.code &&
      ["made", "sent", "saved", "deleted"].includes(copy.state)));

const isBill = (bill: BillRecord) =>
  isFeedback(bill) &&
  isList(bill.removed, isPlace) &&
  isList(bill.order, isPlace) &&
  isList(bill.answers, isAnswer) &&
  (bill.edits === undefined ||
    (Array.isArray(bill.edits) && bill.edits.every(isEdit))) &&
  (bill.letters === undefined ||
    (typeof bill.letters === "object" &&
      bill.letters !== null &&
      Object.values(bill.letters).every(isLetter))) &&
  (bill.downloaded === undefined || typeof bill.downloaded === "boolean") &&
  (bill.marks === undefined ||
    (typeof bill.marks === "object" &&
      bill.marks !== null &&
      Object.values(bill.marks).every(
        (mark) => mark === "ask" || mark === "not_pursuing",
      ))) &&
  (bill.corrected === null ||
    (typeof bill.corrected === "object" &&
      [
        bill.corrected.hospital,
        bill.corrected.admitted,
        bill.corrected.discharged,
      ].every(isText))) &&
  typeof bill.readers === "string" &&
  [
    bill.deviceMs,
    bill.photoPages,
    bill.timeouts,
    bill.pagesReserved,
    bill.extraLooks,
    bill.looksUsed,
  ].every((count) => Number.isFinite(count) && count >= 0);

/** The pages that were read, or null if one is damaged. They were written by the same version as the check. */
export function readPages(values: unknown[]): PageRecord[] | null {
  const pages = values as Partial<PageRecord>[];
  const isPage = (page: Partial<PageRecord> | null) =>
    !!page &&
    Number.isInteger(page.file) &&
    Number.isInteger(page.at) &&
    (page.handledAs === "pdf" || page.handledAs === "photo") &&
    typeof page.results === "object" &&
    Number.isInteger(page.interruptions);
  return pages.every(isPage) ? (pages as PageRecord[]) : null;
}
