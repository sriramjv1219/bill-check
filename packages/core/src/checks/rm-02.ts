import { rupees } from "../show";
import { nothing, placeOf, sum } from "./shared";
import {
  daysOf,
  hasTwoNames,
  isCharged,
  isReturn,
  isRoom,
  namesRoom,
  stayOf,
  unchecked,
} from "./stay";
import type { Check, CheckLine, Reason } from "./types";

/** RM-02: the same kind of room at two rates. */
export const rm02: Check = (bill) => {
  const result = nothing();
  const rooms = bill.lines.filter(
    (line) => isRoom(line) && namesRoom(line) && line.itemId,
  );
  const left: [Reason, CheckLine][] = [];
  for (const kind of new Set(rooms.map(({ itemId }) => itemId!))) {
    const lines = rooms.filter(({ itemId }) => itemId === kind);
    if (lines.some(isReturn)) {
      left.push(
        ...lines.map((line): [Reason, CheckLine] => ["totals_unclear", line]),
      );
      continue;
    }
    // One room under two names on the same day: one of the two can be a fee.
    if (hasTwoNames(lines)) {
      left.push(
        ...lines.map((line): [Reason, CheckLine] => ["totals_unclear", line]),
      );
      continue;
    }
    // A free day is no rate, and an hourly row has no rate for a day.
    const rated: { line: CheckLine; days: number }[] = [];
    for (const line of lines) {
      if (!isCharged(line)) continue;
      // With no dates for the stay, a month is taken as the longest that a row can be.
      const days = daysOf(line, stayOf(bill)?.nights ?? 30);
      if (line.ratePaise === null) left.push(["not_printed", line]);
      else if (typeof days !== "number") left.push([days, line]);
      else rated.push({ line, days });
    }
    const low = Math.min(...rated.map(({ line }) => line.ratePaise!));
    // One single day at half the usual rate or less can be a part of a day.
    const daysAt = (rate: number) =>
      sum(
        rated
          .filter(({ line }) => line.ratePaise === rate)
          .map(({ days }) => days),
      );
    const partDay = rated.some(
      ({ line }) =>
        daysAt(line.ratePaise!) === 1 &&
        rated.some(
          (one) =>
            line.ratePaise! * 2 <= one.line.ratePaise! &&
            daysAt(one.line.ratePaise!) > 1,
        ),
    );
    if (partDay) {
      left.push(
        ...rated.map(({ line }): [Reason, CheckLine] => [
          "totals_unclear",
          line,
        ]),
      );
      continue;
    }
    const higher = rated.flatMap(({ line, days }) =>
      line.ratePaise! > low
        ? [{ line, stake: days * (line.ratePaise! - low) }]
        : [],
    );
    if (!higher.length) continue;
    const first = higher[0]!.line;
    const other = rated.find(({ line }) => line.ratePaise === low)!.line;
    result.found.push({
      group: kind,
      lineIds: [other.id, ...higher.map(({ line }) => line.id)],
      perLine: Object.fromEntries(
        higher.map(({ line, stake }) => [line.id, stake]),
      ),
      atStakePaise: sum(higher.map(({ stake }) => stake)),
      template: "rateChange",
      values: {
        place: placeOf(first),
        item: first.text,
        high: rupees(first.ratePaise!),
        low: rupees(low),
        other: placeOf(other),
      },
    });
  }
  result.notRun.push(...unchecked(left));
  return result;
};
