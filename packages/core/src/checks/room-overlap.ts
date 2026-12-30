import { nightsBetween } from "../bill";
import { day } from "../show";
import { cannot, placeOf, sum } from "./shared";
import {
  daysOf,
  hasBaby,
  hasTwoNames,
  isCharged,
  isReturn,
  isRoom,
  namesRoom,
  notNamed,
  overLines,
  stayOf,
  unchecked,
} from "./stay";
import type { Check, CheckLine, Reason } from "./types";

const after = (date: string, days: number) =>
  new Date(Date.parse(date) + days * 86_400_000).toISOString().slice(0, 10);

/**
 * The nights of a room line, read from its quantity: the last date is the day of leaving, or the last night. Null if
 * the quantity fits neither.
 */
export function nightsOf({ from, to }: CheckLine, days: number) {
  if (!from) return null;
  const apart = nightsBetween(from, to ?? from);
  if (apart === null || (days !== apart && days !== apart + 1)) return null;
  return Array.from({ length: days }, (_, i) => after(from, i));
}

/** ROOM-OVERLAP: two rooms on one night, and more room days than nights. */
export const roomOverlap: Check = (bill) => {
  const rooms = bill.lines.filter((line) => isRoom(line) && isCharged(line));
  if (new Set(rooms.filter(namesRoom).map(({ itemId }) => itemId)).size < 2)
    return {
      found: [],
      notRun: unchecked(
        notNamed(rooms).map((line): [Reason, CheckLine] => [
          "room_not_named",
          line,
        ]),
      ),
    };
  const stay = stayOf(bill);
  if (!stay) return cannot("dates_unknown");
  if (rooms.some(isReturn) || hasTwoNames(rooms) || hasBaby(rooms))
    return cannot("totals_unclear");
  const left: [Reason, CheckLine][] = [];
  const at = new Map<string, CheckLine[]>();
  let days = 0;
  for (const line of rooms) {
    const count = daysOf(line, stay.nights);
    if (typeof count !== "number") {
      left.push([count, line]);
      continue;
    }
    days += count;
    if (!namesRoom(line)) {
      left.push(["room_not_named", line]);
      continue;
    }
    const nights = nightsOf(line, count);
    if (!nights) left.push(["dates_unknown", line]);
    for (const night of nights ?? [])
      at.set(night, [...(at.get(night) ?? []), line]);
  }
  const shared = [...at]
    .filter(([, lines]) => new Set(lines.map(({ itemId }) => itemId)).size > 1)
    .sort(([a], [b]) => a.localeCompare(b));
  const result = { found: [], notRun: unchecked(left) };
  // No more nights are counted twice than there are days above the nights of the stay.
  const twice = Math.min(shared.length, days - stay.nights);
  if (twice <= 0) return result;
  const cheaper = (lines: CheckLine[]) =>
    [...lines].sort((a, b) => (a.ratePaise ?? 0) - (b.ratePaise ?? 0))[0]!;
  const low = shared.slice(0, twice).map(([, lines]) => cheaper(lines));
  const atStakePaise = sum(low.map(({ ratePaise }) => ratePaise ?? 0));
  if (low.some(({ ratePaise }) => ratePaise === null))
    return {
      found: [],
      notRun: [
        ...result.notRun,
        ...unchecked(
          low.map((line): [Reason, CheckLine] => ["not_printed", line]),
        ),
      ],
    };
  if (!atStakePaise) return result;
  const lines = [...new Set(shared.flatMap(([, lines]) => lines))].sort(
    (a, b) => a.page - b.page || a.at - b.at,
  );
  const first = shared[0]![1][0]!;
  return {
    ...result,
    found: [
      {
        group: "Two rooms",
        lineIds: lines.map(({ id }) => id),
        perLine: overLines([...new Set(low)], atStakePaise),
        atStakePaise,
        template: "twoRooms",
        values: {
          place: placeOf(first),
          other: placeOf(
            shared[0]![1].find(({ itemId }) => itemId !== first.itemId)!,
          ),
          date: day(shared[0]![0]),
        },
        soft: bill.datesCorrected,
      },
    ],
  };
};
