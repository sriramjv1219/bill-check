import { rupees } from "../show";
import { nothing, placeOf, sum } from "./shared";
import { daysOf, isReturn, isRoom, namesRoom, unchecked } from "./stay";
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
    for (const line of lines)
      if (line.ratePaise === null) left.push(["not_printed", line]);
    const rated = lines.filter(({ ratePaise }) => ratePaise !== null);
    const rates = rated.map(({ ratePaise }) => ratePaise!);
    const low = Math.min(...rates);
    const higher = rated.flatMap((line) => {
      const days = daysOf(line, Infinity);
      return line.ratePaise! > low && typeof days === "number"
        ? [{ line, stake: days * (line.ratePaise! - low) }]
        : [];
    });
    if (!higher.length) continue;
    const first = higher[0]!.line;
    const other = rated.find(({ ratePaise }) => ratePaise === low)!;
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
