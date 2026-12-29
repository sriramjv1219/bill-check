import { day } from "../show";
import { cannot, nothing, placeOf } from "./shared";
import { stayOf } from "./stay";
import type { Check } from "./types";

/** LOS-03: a charge dated before the stay or after it. */
export const los03: Check = (bill) => {
  const result = nothing();
  const stay = stayOf(bill);
  if (!stay) return cannot("dates_unknown");
  const dated = bill.lines.filter(
    ({ from, amountPaise }) => from !== null && (amountPaise ?? 0) > 0,
  );
  const outside = dated.flatMap((line) => {
    const date =
      line.from! < stay.from
        ? line.from!
        : (line.to ?? line.from!) > stay.to
          ? (line.to ?? line.from!)
          : null;
    return date ? [{ line, date }] : [];
  });
  // Where most charges stand outside the stay, it is the dates of the stay that were misread.
  if (outside.length > 1 && outside.length * 2 > dated.length)
    return cannot("dates_unknown");
  for (const { line, date } of outside)
    result.found.push({
      group: line.itemId ?? line.text,
      lineIds: [line.id],
      perLine: { [line.id]: line.amountPaise! },
      atStakePaise: line.amountPaise!,
      template: bill.billType === "interim" ? "outsideBill" : "outsideStay",
      values: {
        place: placeOf(line),
        date: day(date),
        from: day(stay.from),
        to: day(stay.to),
      },
      soft: bill.datesCorrected,
    });
  return result;
};
