import { day } from "../show";
import { nameOf, nothing, placeOf, returnedNames } from "./shared";
import type { Check, CheckLine } from "./types";

/** DUP-01: the same item, date, quantity and rate on two rows. */
export const dup01: Check = (bill) => {
  const result = nothing();
  const returned = returnedNames(bill.lines);
  const first = new Map<string, CheckLine>();
  for (const line of bill.lines) {
    const { from, to, qtyMilli, ratePaise, amountPaise } = line;
    const name = nameOf(line);
    // A row with no date is never a repeat.
    if (
      !from ||
      qtyMilli === null ||
      ratePaise === null ||
      (amountPaise ?? 0) <= 0 ||
      returned.has(name)
    )
      continue;
    const key = [name, from, to, qtyMilli, ratePaise, amountPaise].join("|");
    const other = first.get(key);
    if (!other) {
      first.set(key, line);
      continue;
    }
    const together =
      other.page === line.page && other.serial !== null && line.serial !== null;
    result.found.push({
      group: name,
      lineIds: [other.id, line.id],
      perLine: { [line.id]: amountPaise! },
      atStakePaise: amountPaise!,
      template: together ? "repeat" : "repeatApart",
      values: {
        page: String(line.page),
        a: String(other.serial),
        b: String(line.serial),
        place: placeOf(other),
        other: placeOf(line),
        item: line.text,
        date: day(from),
      },
    });
  }
  return result;
};
