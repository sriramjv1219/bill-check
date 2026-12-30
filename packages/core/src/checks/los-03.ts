import { nightsBetween } from "../bill";
import { day } from "../show";
import { cannot, nothing, placeOf, returnedOn } from "./shared";
import { stayOf } from "./stay";
import type { Check, CheckLine } from "./types";

/** LOS-03: a charge dated before the stay or after it. */
export const los03: Check = (bill) => {
  const result = nothing();
  const stay = stayOf(bill);
  if (!stay) return cannot("dates_unknown");
  const dated = bill.lines.filter(
    ({ from, amountPaise }) => from !== null && (amountPaise ?? 0) > 0,
  );
  // With no date on any charge, nothing was compared.
  if (!dated.length) return cannot("not_printed");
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
  // A date months from the stay is no day of a charge: it can be when a medicine expires, or a misread year.
  const far = outside.filter(
    ({ date }) =>
      (nightsBetween(stay.to, date) ?? 0) > 60 ||
      (nightsBetween(date, stay.from) ?? 0) > 60,
  );
  if (far.length)
    result.notRun.push({
      reason: "dates_unknown",
      pages: [...new Set(far.map(({ line }) => line.page))],
      lineIds: far.map(({ line }) => line.id),
    });
  // Q23: decided by the founder. A charge that the bill itself gives back is not asked about.
  const returned = returnedOn(bill.lines);
  const reversed: CheckLine[] = [];
  for (const { line, date } of outside.filter((one) => !far.includes(one))) {
    if (returned(line)) {
      reversed.push(line);
      continue;
    }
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
  }
  if (reversed.length)
    result.notRun.push({
      reason: "totals_unclear",
      pages: [...new Set(reversed.map(({ page }) => page))],
      lineIds: reversed.map(({ id }) => id),
    });
  return result;
};
