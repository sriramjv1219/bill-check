import { cannot, nothing, placeOf, sum } from "./shared";
import {
  daysOf,
  hasTwoNames,
  isReturn,
  isRoom,
  overLines,
  stayOf,
  unchecked,
} from "./stay";
import type { Check, CheckLine, Reason } from "./types";

/** LOS-01: more room days than the nights of the stay and one. */
export const los01: Check = (bill) => {
  // A day that costs nothing is no day that is charged.
  const rooms = bill.lines.filter(
    (line) => isRoom(line) && line.amountPaise !== 0,
  );
  if (!rooms.length) return nothing();
  const stay = stayOf(bill);
  if (!stay) return cannot("dates_unknown");
  // Days that were given back can be taken off in a way that cannot be told.
  if (rooms.some(isReturn) || hasTwoNames(rooms))
    return cannot("totals_unclear");
  const counted: { line: CheckLine; days: number }[] = [];
  const left: [Reason, CheckLine][] = [];
  for (const line of rooms) {
    const days = daysOf(line, stay.nights);
    if (typeof days === "number") counted.push({ line, days });
    else left.push([days, line]);
  }
  const days = sum(counted.map((one) => one.days));
  const extra = days - (stay.nights + 1);
  const rates = counted.flatMap(({ line }) => line.ratePaise ?? []);
  const result = { found: [], notRun: unchecked(left) };
  if (extra <= 0) return result;
  if (!rates.length) return cannot("not_printed");
  const atStakePaise = extra * Math.min(...rates);
  const lines = counted.map(({ line }) => line);
  return {
    ...result,
    found: [
      {
        group: "Room days",
        lineIds: lines.map(({ id }) => id),
        perLine: overLines(lines, atStakePaise),
        atStakePaise,
        template: "roomDays",
        values: {
          place: placeOf(lines[0]!),
          days: String(days),
          nights: String(stay.nights),
        },
        soft: bill.datesCorrected,
      },
    ],
  };
};
