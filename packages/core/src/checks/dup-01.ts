import { day } from "../show";
import { nameOf, nothing, placeOf, returnedOn } from "./shared";
import { unchecked } from "./stay";
import type { Check, CheckLine, Reason } from "./types";

/** DUP-01: the same item, date, quantity and rate on two rows. */
export const dup01: Check = (bill) => {
  const result = nothing();
  const returned = returnedOn(bill.lines);
  const first = new Map<string, CheckLine>();
  const undated = new Map<string, CheckLine>();
  const bare = new Map<string, CheckLine>();
  const left: [Reason, CheckLine][] = [];
  for (const line of bill.lines) {
    const { from, to, qtyMilli, ratePaise, amountPaise } = line;
    const name = nameOf(line);
    if ((amountPaise ?? 0) <= 0 || returned(line)) continue;
    // With no quantity or rate two rows cannot be told to be the same. Where they look like one, they are listed.
    if (qtyMilli === null || ratePaise === null) {
      const same = [line.section, name, from, amountPaise].join("|");
      const before = bare.get(same);
      const reason = line.unreadFigures.some((figure) => figure !== "mrp")
        ? "figure_not_read"
        : "not_printed";
      if (before) left.push([reason, before], [reason, line]);
      else bare.set(same, line);
      continue;
    }
    // A row with no date is never a repeat. Where it looks like one, it is listed.
    if (!from) {
      const same = [line.section, name, qtyMilli, ratePaise].join("|");
      const before = undated.get(same);
      if (before) left.push(["dates_unknown", before], ["dates_unknown", line]);
      else undated.set(same, line);
      continue;
    }
    // Under another heading it can be another doctor or place.
    const key = [
      line.section,
      name,
      from,
      to,
      qtyMilli,
      ratePaise,
      amountPaise,
      // Another MRP is another batch.
      line.mrpPaise,
    ].join("|");
    const other = first.get(key);
    if (!other) {
      first.set(key, line);
      continue;
    }
    const together =
      other.page === line.page &&
      other.serial !== null &&
      line.serial !== null &&
      other.serial !== line.serial;
    const twins = other.page === line.page && other.serial === line.serial;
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
        // Row numbers can start again on a page. Then the line says which is which.
        place: placeOf(twins ? { ...other, serial: null } : other),
        other: placeOf(twins ? { ...line, serial: null } : line),
        item: line.text,
        date: day(from),
      },
    });
  }
  result.notRun.push(...unchecked(left));
  return result;
};
