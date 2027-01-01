// How a point reads: on the screens and on the papers alike.

import type { CheckBill, Finding } from "../checks/types";
import type { Mark } from "../reading";
import { markKeys } from "../checks/run";
import { checkScreen, sayCheck } from "../wording/check";
import { place, points, type Template } from "../wording/points";

export const titleOf = (finding: Finding, { lines }: CheckBill) =>
  lines.find(({ id }) => id === finding.lineIds[0])?.text ??
  checkScreen.totalTitles[finding.checkId]!;

export const sentencesOf = ({ cases }: Finding) =>
  cases.map(({ template, values }) =>
    points[template as Template].what(values),
  );

export const asksOf = ({ cases }: Finding) => [
  ...new Set(cases.map(({ template }) => points[template as Template].ask)),
];

/** The rows of a grouped point that the sentences above do not speak of, or null. */
export function restOf(
  { places, lineIds, cases }: Finding,
  said = cases.slice(0, 1),
) {
  const rest = places.filter(
    (_, i) => !said.some((one) => one.lineIds.includes(lineIds[i]!)),
  );
  return rest.length
    ? sayCheck.same(
        rest.length,
        rest.map(({ page, serial, at }) => place(page, serial, at)).join("; "),
      )
    : null;
}

export const markOf = <T = Mark>(
  marks: Record<string, T>,
  finding: Finding,
): T | undefined =>
  markKeys(finding)
    .map((key) => marks[key])
    .find(Boolean);

/** Everything that a point says: each case, and the rows that are not named in them. */
export const textOf = (finding: Finding) =>
  [...sentencesOf(finding), restOf(finding, finding.cases) ?? ""]
    .filter(Boolean)
    .join(" ");
