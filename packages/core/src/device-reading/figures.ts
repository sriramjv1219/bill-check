import type { IsoDate } from "../schema";

// Turns printed figures into numbers. A figure is never changed to make it fit: what is not clear is null.

/** ₹, Rs and /- say that it is money. They are not part of the number. */
const plain = (text: string) =>
  text
    .replace(/₹|\brs\b\.?|\binr\b|\/-/gi, "")
    .replace(/\s+/g, "")
    .replace(/[−–—]/g, "-");

const western = /^\d{1,3}(,\d{3})+$/;
const indian = /^\d{1,2}(,\d{2})*,\d{3}$/;

/** Whole paise, or null if it is not money as printed on Indian bills: 1,25,000.00 or 125,000 or (450.00). */
export function toPaise(text: string | null): number | null {
  if (text === null) return null;
  const found = /^(-|\()?([\d,]+)(?:\.(\d{2}))?(\))?(-)?$/.exec(plain(text));
  if (!found) return null;
  const [, before, whole = "", paise = "00", closed, after] = found;
  if ((before === "(") !== (closed === ")")) return null;
  if (whole.includes(",") && !western.test(whole) && !indian.test(whole))
    return null;
  const value = Number(whole.replaceAll(",", "") + paise);
  if (!Number.isSafeInteger(value)) return null;
  return before || after ? -value || 0 : value;
}

/** Money in a column for money: "8.5" is 8.50 there. In any other place, it can be a quantity. */
export const toMoney = (text: string | null): number | null =>
  text !== null && /\.\d\)?-?$/.test(plain(text))
    ? toPaise(plain(text).replace(/\.\d/, "$&0"))
    : toPaise(text);

/** Whether it has the two decimals that only money has. */
export const hasPaise = (text: string) =>
  /\.\d{2}\)?-?$/.test(plain(text)) && toPaise(text) !== null;

/** Whole thousandths and the unit after it, such as "2 days", or null. */
export function toQuantity(
  text: string | null,
): { milli: number; unit: string | null } | null {
  const found =
    /^(\d{1,6}|\d{1,3}(?:,\d{2,3})+)(?:\.(\d{1,3}))?\s*([a-z][a-z.]{0,9})?$/i.exec(
      text?.trim() ?? "",
    );
  if (!found) return null;
  const [, whole = "", part = "", unit = null] = found;
  if (whole.includes(",") && !western.test(whole) && !indian.test(whole))
    return null;
  const milli = Number(whole.replaceAll(",", "") + part.padEnd(3, "0"));
  return { milli, unit };
}

/** "12 half days" is no quantity that can be counted, but it says what it is counted in. */
export const timeUnitOf = (text: string | null) =>
  /(half[\s-]*days?|hours?|hrs?)\b/i.exec(text ?? "")?.[0] ?? null;

/** A dash, "Nil" or zero in a column for a discount or tax: it takes nothing off. */
export const isNothing = (text: string) =>
  /^([\s0.,%()₹*/\-–—]|rs\.?|inr|nil)*$/i.test(text);

const months = "jan feb mar apr may jun jul aug sep oct nov dec".split(" ");
const time = String.raw`(?:,?\s+\d{1,2}[:.]\d{2}(?:[:.]\d{2})?(?:\s*[ap]\.?m\.?)?)?`;
const dayFirst = String.raw`\d{1,2}\s*[-/.]\s*\d{1,2}\s*[-/.]\s*(?:\d{4}|\d{2})`;
/** Only the names of months, because "3 Way 10 cm" is not a date. */
export const monthName =
  "(?:jan(?:uary)?|feb(?:ruary)?|mar(?:ch)?|apr(?:il)?|may|june?|july?|aug(?:ust)?|sep(?:t(?:ember)?)?|oct(?:ober)?|nov(?:ember)?|dec(?:ember)?)";
const named = String.raw`\d{1,2}[-\s]?${monthName}\.?[-\s,]*(?:\d{4}|\d{2})`;
/** A photo reader can take one letter of a month for another: "07-Oet-2026". Which day it was is not known then. */
const misread = String.raw`\d{2}-(?:${months
  .flatMap(([a, b, c]) => [
    `${a}${b}[a-z\\d]`,
    `${a}[a-z\\d]${c}`,
    `[a-z\\d]${b}${c}`,
  ])
  .join("|")})-(?:\d{4}|\d{2})`;
const yearFirst = String.raw`\d{4}-\d{2}-\d{2}`;
const oneDate = `(?:${yearFirst}|${dayFirst}|${named}|${misread})`;
const single = new RegExp(`^(${oneDate})${time}$`, "i");
const range = new RegExp(
  `^(${oneDate})${time}\\s*(?:to|-|–|—)\\s*(${oneDate})${time}$`,
  "i",
);
const atStart = new RegExp(
  `^${oneDate}${time}(?:\\s*(?:to|-|–|—)\\s*${oneDate}${time})?`,
  "i",
);

/** The day comes first. A day that does not exist is null: day and month are never swapped to make it work. */
export function toDate(text: string): IsoDate | null {
  const found = single.exec(text.trim())?.[1];
  if (!found) return null;
  let year: number, month: number, day: number;
  const letters = /[a-z]+/i.exec(found)?.[0];
  const parts = found.match(/\d+/g)!.map(Number);
  if (letters) {
    month = months.indexOf(letters.slice(0, 3).toLowerCase()) + 1;
    [day, year] = parts as [number, number];
  } else if (/^\d{4}/.test(found))
    [year, month, day] = parts as [number, number, number];
  else [day, month, year] = parts as [number, number, number];
  if (year < 100) year += 2000;
  const last = new Date(Date.UTC(year, month, 0)).getUTCDate();
  if (
    month < 1 ||
    month > 12 ||
    day < 1 ||
    day > last ||
    year < 1990 ||
    year > 2099
  )
    return null;
  const two = (n: number) => String(n).padStart(2, "0");
  return `${year}-${two(month)}-${two(day)}`;
}

/** One date, or two joined by "to" or a dash. */
export function toDates(
  text: string,
): { from: IsoDate | null; to: IsoDate | null } | null {
  const both = range.exec(text.trim());
  if (both) return { from: toDate(both[1]!), to: toDate(both[2]!) };
  if (!single.test(text.trim())) return null;
  const day = toDate(text);
  return { from: day, to: day };
}

/** A digit, or a letter that a photo reader takes for one. */
const digit = String.raw`[\dOoQlI|]`;
/**
 * What is left of a second day. It has all three parts of a date, or the marks of one. "T3", "T12 Spine" and
 * "- 2D Echo" are names.
 */
const secondDay = new RegExp(
  String.raw`^(?:(?:t[o0cq]|[-–—])\s*(?=\D{0,2}\d)${digit}{1,2}\s?[-/. ]\s?(?:${digit}{1,2}|${monthName})\s?[-/. ]\s?${digit}{2,4}(?![a-z\d])|(?:t[o0cq]?|[-–—])\s*(?:\d{1,2}\s?[-/.]\s?\d{1,2}\s?[-/.]|\d{1,2}[-/]\d|\d{4}))[\d\W]*`,
  "i",
);

/**
 * Two values can touch, so the name of an item can begin with the dates of its row. If the second date of a stretch
 * cannot be read, it is empty: the stretch did not end on its first day.
 */
export function nameAndDates(
  words: string,
  before: string | null,
): { name: string; from: IsoDate | null; to: IsoDate | null } {
  if (before?.endsWith(" to ?"))
    return {
      name: words.trim(),
      from: toDates(before.slice(0, -5))?.from ?? null,
      to: null,
    };
  const start = before === null ? leadingDates(words) : "";
  const found = toDates(before ?? start.trim()) ?? { from: null, to: null };
  const name = words.slice(start.length).trim();
  const cut = secondDay.exec(name)?.[0];
  return cut && found.from
    ? { name: name.slice(cut.length).trim(), from: found.from, to: null }
    : { name, ...found };
}

/** The date or dates that a text begins with, or "". */
export const leadingDates = (text: string) => atStart.exec(text)?.[0] ?? "";
