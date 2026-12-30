import settings from "../data/reading.json" with { type: "json" };
import type { CheckBill, Finding, FindingClass } from "../checks/types";
import { dueOf, groupsOf, sumOf } from "./groups";
import { isInTotal, slipsOf } from "./guard";
import { rowOfLine, type Need } from "./needs";
import type { SeenPage } from "./types";

// How strongly a point from a photo is worded. "Likely error" needs every rule here.

export type Strength = {
  class: FindingClass;
  /** Only the look of AI that has to confirm the figures is missing for "Likely error". */
  needsLook: boolean;
};
const soft: Strength = { class: "worth_asking", needsLook: false };

/** No single small misread would explain the point. */
function isBeyondSlips(finding: Finding, bill: CheckBill, needs: Need[]) {
  const { checkId, lineIds, atStakePaise } = finding;
  if (!lineIds.length)
    return !needs.some(({ total }) => {
      const value = Math.abs(total?.figure.value ?? 0);
      return (
        value > 0 &&
        slipsOf(value, 2).some(
          (other) => Math.abs(Math.abs(other - value) - atStakePaise) <= 100,
        )
      );
    });
  return lineIds.every((id) => {
    const line = bill.lines.find((one) => one.id === id)!;
    const { qtyMilli, ratePaise: rate, mrpPaise: mrp, amountPaise } = line;
    if (checkId === "CAL-01") {
      const isRight = (qty: number, rate: number, amount: number) =>
        Math.abs(Math.round((qty * rate) / 1000) - amount) <= 100;
      const [qty, amount] = [qtyMilli!, amountPaise!];
      // A whole quantity that would make the row work is no accident.
      return !(
        amount % rate! === 0 ||
        slipsOf(qty, 3).some((one) => isRight(one, rate!, amount)) ||
        slipsOf(rate!, 2).some((one) => isRight(qty, one, amount)) ||
        slipsOf(amount, 2).some((one) => isRight(qty, rate!, one))
      );
    }
    return !(
      slipsOf(rate!, 2).some((one) => one <= mrp!) ||
      slipsOf(mrp!, 2).some((one) => one >= rate!)
    );
  });
}

/** Another line of the same item shows a higher MRP, so this one can be misread. */
const hasOtherMrp = ({ lineIds }: Finding, { lines }: CheckBill) =>
  lineIds.some((id) => {
    const line = lines.find((one) => one.id === id)!;
    return lines.some(
      (one) =>
        one.id !== id &&
        (line.itemId ? one.itemId === line.itemId : one.text === line.text) &&
        (one.mrpPaise ?? 0) > (line.mrpPaise ?? 0),
    );
  });

const allAddUp = (pages: SeenPage[]) => {
  const groups = groupsOf(pages);
  return (
    groups.length > 0 &&
    groups.every(
      (group) => !group.blocked && dueOf(group) === sumOf(group.rows),
    )
  );
};

/** The wording of a point that rests on a photo. "isConfirmed": AI read its figures once more, and nothing changed. */
export function strengthOf(
  finding: Finding,
  bill: CheckBill,
  pages: SeenPage[],
  needs: Need[],
  isConfirmed: boolean,
  photoTestPassed: boolean = settings.photoTestPassed,
): Strength {
  const { checkId, lineIds, cases } = finding;
  if (!photoTestPassed || finding.class === "worth_asking") return soft;
  const isAlwaysSoft =
    checkId === "CAL-02" ||
    (checkId === "CAL-03" && cases[0]!.template === "totalOfRows");
  const addsUp = lineIds.length
    ? lineIds.every((id) => isInTotal(pages, rowOfLine(pages, id)))
    : allAddUp(pages);
  if (
    isAlwaysSoft ||
    !addsUp ||
    !isBeyondSlips(finding, bill, needs) ||
    (["RX-01", "CON-04"].includes(checkId) && hasOtherMrp(finding, bill)) ||
    (checkId === "CAL-03" && !bill.pagesProven)
  )
    return soft;
  return isConfirmed
    ? { class: "likely_error", needsLook: false }
    : { class: "worth_asking", needsLook: true };
}
