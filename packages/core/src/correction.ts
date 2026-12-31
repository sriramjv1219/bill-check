import type { Line } from "./bill";
import { toMoney, toQuantity } from "./device-reading/figures";
import type { LineEdit, PageRecord } from "./reading";
import { sourceOf } from "./reading";

// What the family types to set a line right. Nothing here chooses a figure for them.

/** Q14: decided by the founder. These four can be set right. */
export const editFields = ["text", "qty", "rate", "amount"] as const;
export type EditField = (typeof editFields)[number];
export type TypedLine = Record<EditField, string>;

const sign = (value: number) => (value < 0 ? "-" : "");
const money = (paise: number | null) =>
  paise === null
    ? ""
    : `${sign(paise)}${Math.trunc(Math.abs(paise) / 100)}.${String(Math.abs(paise) % 100).padStart(2, "0")}`;
const count = (milli: number | null) => {
  if (milli === null) return "";
  const part = String(Math.abs(milli) % 1000)
    .padStart(3, "0")
    .replace(/0+$/, "");
  return `${sign(milli)}${Math.trunc(Math.abs(milli) / 1000)}${part && `.${part}`}`;
};

/** What the boxes hold before the family types. */
export const typedOf = ({
  text,
  qtyMilli,
  ratePaise,
  amountPaise,
}: Line): TypedLine => ({
  text,
  qty: count(qtyMilli),
  rate: money(ratePaise),
  amount: money(amountPaise),
});

/** A quantity, which can be negative for a return. Null if it is no number. */
function toCount(text: string) {
  const found = toQuantity(text.replace(/^-/, ""));
  if (!found || found.unit) return null;
  return text.startsWith("-") ? -found.milli : found.milli;
}

/** The line that was typed, or the first box that cannot be taken. A box that was empty can stay empty. */
export function lineEdit(
  page: PageRecord,
  line: Line,
  typed: TypedLine,
): { edit: LineEdit } | { wrong: EditField } {
  const text = typed.text.trim();
  if (!text || text.length > 200) return { wrong: "text" };
  const before = typedOf(line);
  // What a sum worked out can have changed since the line was saved. What the family did not type is never theirs.
  const own = (field: "qty" | "rate" | "amount") =>
    !line.typed || line.typed.includes(field);
  const saved = line.corrected ?? line;
  const read = {
    text: saved.text,
    qtyMilli: (own("qty") ? saved : line).qtyMilli,
    ratePaise: (own("rate") ? saved : line).ratePaise,
    amountPaise: (own("amount") ? saved : line).amountPaise,
  };
  const figure = (
    field: "qty" | "rate" | "amount",
    was: number | null,
    asRead: number | null,
    parse: (text: string) => number | null,
  ) => {
    const value = typed[field].trim();
    if (value === before[field]) return was;
    if (!value) return was === null || asRead === null ? null : undefined;
    return parse(value) ?? undefined;
  };
  const qtyMilli = figure("qty", line.qtyMilli, read.qtyMilli, toCount);
  if (qtyMilli === undefined) return { wrong: "qty" };
  const ratePaise = figure("rate", line.ratePaise, read.ratePaise, toMoney);
  if (ratePaise === undefined) return { wrong: "rate" };
  const amountPaise = figure(
    "amount",
    line.amountPaise,
    read.amountPaise,
    toMoney,
  );
  if (amountPaise === undefined) return { wrong: "amount" };
  return {
    edit: {
      file: page.file,
      at: page.at,
      line: line.place,
      ...(line.row && { row: line.row }),
      was: {
        source: sourceOf(page),
        text: read.text,
        qtyMilli: read.qtyMilli,
        ratePaise: read.ratePaise,
        amountPaise: read.amountPaise,
      },
      text,
      qtyMilli,
      ratePaise,
      amountPaise,
    },
  };
}

/** Whether the family left, or put back, everything as it was read. */
const isAsRead = ({ was, ...typed }: LineEdit) =>
  typed.text === was.text &&
  typed.qtyMilli === was.qtyMilli &&
  typed.ratePaise === was.ratePaise &&
  typed.amountPaise === was.amountPaise;

/** On a photo the place of a line can change, such as when a sum takes a row out above it. The row itself stays. */
const isSameLine = (one: LineEdit, other: LineEdit) =>
  one.file === other.file &&
  one.at === other.at &&
  (one.row && other.row
    ? one.row.id === other.row.id
    : one.line === other.line);

/** The new edit takes the place of an older one of the same line. One that changes nothing is not kept. */
export const withEdit = (edits: LineEdit[], edit: LineEdit): LineEdit[] => [
  ...edits.filter((one) => !isSameLine(one, edit)),
  ...(isAsRead(edit) ? [] : [edit]),
];
