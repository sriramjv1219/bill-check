import { nightsBetween } from "../bill";
import words from "../data/words.json" with { type: "json" };
import type { CheckBill, CheckLine, Reason } from "./types";

// What the checks on the stay and the rooms share.

export type Stay = { from: string; to: string; nights: number };

/**
 * The dates the bill is for. An interim bill runs to the bill date; only a bill that says it is interim. Null if a
 * date is missing or they are the wrong way round.
 */
export function stayOf({
  admitted,
  discharged,
  billDate,
  billType,
}: CheckBill): Stay | null {
  const to = billType === "interim" ? billDate : discharged;
  if (!admitted || !to) return null;
  const nights = nightsBetween(admitted, to);
  return nights === null ? null : { from: admitted, to, nights };
}

/**
 * A bed or a room that is charged by the day. An attendant's bed is no day of the patient's room.
 */
export const isRoom = ({ perDay, category, itemId }: CheckLine) =>
  perDay &&
  (category === "room" || category === "icu") &&
  !words.attendant.includes(itemId ?? "");

/** "Room Rent" does not say which room. */
export const namesRoom = (line: CheckLine) =>
  !words.unnamed.includes(line.itemId ?? "");

/** Charged by the day, not by the meal or the feed. */
export const byTheDay = ({ itemId, text }: CheckLine) =>
  !words.notPerDay.includes(itemId ?? "") &&
  !new RegExp(words.byMeal, "i").test(text);

/**
 * The days a line is charged for, or why they cannot be counted. A figure above twice the stay can be hours, and no
 * number of days is read from it.
 */
export function daysOf(
  { qtyMilli, unit, unreadFigures }: CheckLine,
  nights: number,
): number | Reason {
  // Hours, shifts and visits are not days.
  if (unit && !/^(days?|nights?|nos?)\.?$/i.test(unit.trim())) return "hours";
  if (qtyMilli === null)
    return unreadFigures.includes("qty") ? "figure_not_read" : "not_printed";
  if (qtyMilli % 1000 !== 0 || qtyMilli > 2 * (nights + 1) * 1000)
    return "hours";
  return qtyMilli / 1000;
}

/**
 * Whether one named room is charged under two names, such as "ICU Bed Charges" and "ICU Charges". One of the two can be
 * a fee, and no bed.
 */
export const hasTwoNames = (rooms: CheckLine[]) =>
  rooms
    .filter(namesRoom)
    .some((a) =>
      rooms.some(
        (b) =>
          a.itemId === b.itemId &&
          a.text.toLowerCase() !== b.text.toLowerCase(),
      ),
    );

/**
 * Whether a newborn's intensive care stands beside another room. The bill can then be of two patients, the mother and
 * the baby.
 */
export const hasBaby = (rooms: CheckLine[]) => {
  const ofBaby = rooms.filter(({ itemId }) =>
    words.baby.includes(itemId ?? ""),
  );
  return ofBaby.length > 0 && ofBaby.length < rooms.length;
};

/** Whether a line or its heading has such a word, as printed ("N.Delivery") or without its dots ("L.S.C.S."). */
const speaksOf = (words: string) => {
  const word = new RegExp(words, "i");
  return ({ text, section }: CheckLine) =>
    [text, section ?? ""].some(
      (one) => word.test(one) || word.test(one.replaceAll(".", "")),
    );
};
const ofNewborn = speaksOf(words.newborn);
const ofBirth = speaksOf(words.birth);
const bedWord = new RegExp(words.bed, "i");

/** Whether anything on the bill speaks of a newborn or a birth, such as "Baby Cot" or "Maternity Suite". */
export const speaksOfNewborn = ({ lines }: CheckBill) =>
  lines.some(
    (line) =>
      words.baby.includes(line.itemId ?? "") ||
      ofNewborn(line) ||
      ofBirth(line),
  );

/**
 * Whether every bed on the bill is a newborn's intensive care, so that the baby is the only patient. With a birth on
 * the bill, the mother is one too.
 */
export function isOnlyBaby({ lines }: CheckBill) {
  const beds = lines.filter(
    (line) =>
      isRoom(line) || bedWord.test(line.text) || line.category === "package",
  );
  return (
    beds.length > 0 &&
    beds.every(({ itemId }) => words.baby.includes(itemId ?? "")) &&
    !lines.some(ofBirth)
  );
}

/**
 * The rooms that do not say which room they are, where the bill has rooms at more than one rate. They cannot be compared.
 */
export const notNamed = (rooms: CheckLine[]) =>
  new Set(rooms.map(({ ratePaise }) => ratePaise)).size > 1
    ? rooms.filter((line) => !namesRoom(line))
    : [];

/** A row that costs nothing is no day that is charged. */
export const isCharged = ({ amountPaise, ratePaise }: CheckLine) =>
  amountPaise !== 0 && ratePaise !== 0;

/** Money or days given back. */
export const isReturn = ({ amountPaise, qtyMilli }: CheckLine) =>
  (amountPaise ?? 0) < 0 || (qtyMilli ?? 0) < 0;

/** The rows that could not be counted, one entry for each reason. */
export function unchecked(rows: [Reason, CheckLine][]) {
  const reasons = [...new Set(rows.map(([reason]) => reason))];
  return reasons.map((reason) => {
    const lines = [
      ...new Set(
        rows.filter(([one]) => one === reason).map(([, line]) => line),
      ),
    ];
    return {
      reason,
      pages: [...new Set(lines.map(({ page }) => page))],
      lineIds: lines.map(({ id }) => id),
    };
  });
}

/** Shares an amount over lines, from the last, no line with more than its own amount. */
export function overLines(lines: CheckLine[], paise: number) {
  const share: Record<string, number> = {};
  let left = paise;
  for (const { id, amountPaise } of [...lines].reverse()) {
    const part = Math.min(left, Math.max(amountPaise ?? 0, 0));
    if (part) share[id] = part;
    left -= part;
  }
  return share;
}
