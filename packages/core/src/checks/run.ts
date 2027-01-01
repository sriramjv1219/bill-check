import type { Category } from "../categories";
import words from "../data/words.json" with { type: "json" };
import type { Mark } from "../reading";
import { registry } from "./registry";
import { rulesFile } from "./rules";
import { cannot } from "./shared";
import {
  type Check,
  type CheckBill,
  type CheckId,
  type CheckLine,
  type Finding,
  type NotRun,
  type Raw,
  type Rule,
  type RulesFile,
} from "./types";

/** The groups that need a professional to judge them. */
const complexGroups: readonly Category[] = [
  "icu",
  "operation_theatre",
  "procedures",
  "anaesthesia",
  "blood",
];

/** "ICU Nursing Charges" is nursing, and it is still of the ICU. */
const complexWord = new RegExp(`\\b(${words.complexWords.join("|")})\\b`, "i");

export type Checked = { findings: Finding[]; notRun: NotRun[] };

/** These add up or compare several rows, so any correction on the bill can be what made their point. */
const overSeveral: readonly CheckId[] = [
  "LOS-01",
  "ROOM-OVERLAP",
  "DAILY-EXCESS",
  "RM-02",
  "RX-03",
];

/**
 * Q18: decided by the founder. A point rests on a correction if the family changed one of its lines, or if it is about a total or
 * counts over several rows and any line was changed.
 */
const restsOnCorrection = (
  checkId: CheckId,
  own: CheckLine[],
  all: CheckLine[],
) =>
  own.some(({ corrected }) => corrected) ||
  ((own.length === 0 || overSeveral.includes(checkId)) &&
    all.some(({ corrected }) => corrected));

function toFinding(
  rule: Rule,
  version: number,
  lines: Map<string, CheckLine>,
  raw: Raw,
): Finding {
  const { group, atStakePaise, perLine, template, values, lineIds } = raw;
  const of = [...new Set(lineIds)]
    .map((id) => lines.get(id)!)
    .sort((a, b) => a.page - b.page || a.at - b.at);
  const soft =
    !!raw.soft || restsOnCorrection(rule.checkId, of, [...lines.values()]);
  return {
    key: `${rule.checkId} ${group}`,
    checkId: rule.checkId,
    class: soft ? "worth_asking" : rule.class,
    lineIds: of.map(({ id }) => id),
    places: of.map(({ page, serial, at }) => ({ page, serial, at })),
    atStakePaise,
    perLine,
    complex: of.some(
      ({ category, text }) =>
        complexGroups.includes(category) || complexWord.test(text),
    ),
    cases: [{ template, values, lineIds }],
    rulesVersion: version,
  };
}

/**
 * What a mark is kept under. The key of a point can hold the name of its item, which the family can set right, so it
 * is also kept under the lines of the point.
 */
export const markKeys = ({ key, checkId, lineIds, rowIds }: Finding) =>
  lineIds.length ? [key, `${checkId}@${(rowIds ?? lineIds).join(",")}`] : [key];

/** The marks without those kept under a row of this page. After a new photo of it, another row can be in its place. */
export const marksWithoutPage = <T = Mark>(
  marks: Record<string, T>,
  page: number,
): Record<string, T> =>
  Object.fromEntries(
    Object.entries(marks).filter(
      ([key]) =>
        !(key.split("@")[1] ?? "")
          .split(",")
          .some((id) => id.startsWith(`${page}.`)),
    ),
  );

/** "Likely error" first, then the larger amount, then the order on the bill. */
export function inOrder(a: Finding, b: Finding) {
  const [one, two] = [a, b].map(
    ({ places }) => places[0] ?? { page: Infinity, at: 0 },
  );
  return (
    Number(a.class !== "likely_error") - Number(b.class !== "likely_error") ||
    b.atStakePaise - a.atStakePaise ||
    one!.page - two!.page ||
    one!.at - two!.at
  );
}

/** The points of one check about one item or section are shown as one, with a sentence for each case. */
export function inGroups(findings: Finding[]): Finding[] {
  const groups = new Map<string, Finding[]>();
  for (const finding of findings)
    groups.set(finding.key, [...(groups.get(finding.key) ?? []), finding]);
  return [...groups.values()].map((all): Finding => {
    if (all.length === 1) return all[0]!;
    const perLine: Record<string, number> = {};
    for (const one of all)
      for (const [id, paise] of Object.entries(one.perLine))
        perLine[id] = Math.max(perLine[id] ?? 0, paise);
    const places = new Map(
      all.flatMap(({ lineIds, places }) =>
        lineIds.map((id, i) => [id, places[i]!] as const),
      ),
    );
    const of = [...places].sort(
      ([, a], [, b]) => a.page - b.page || a.at - b.at,
    );
    return {
      ...all[0]!,
      // A group is worded like its weakest case.
      class: all.some((one) => one.class === "worth_asking")
        ? "worth_asking"
        : "likely_error",
      lineIds: of.map(([id]) => id),
      places: of.map(([, place]) => place),
      atStakePaise: all.reduce((sum, one) => sum + one.atStakePaise, 0),
      perLine,
      complex: all.some(({ complex }) => complex),
      cases: all.flatMap(({ cases }) => cases),
    };
  });
}

/** Runs every check. The same bill and rules always give the same findings. */
export function runChecks(...what: Parameters<typeof runEach>): Checked {
  const { findings, notRun } = runEach(...what);
  return { findings: inGroups(findings).sort(inOrder), notRun };
}

/** The same, with each case as a point of its own. */
export function runEach(
  bill: CheckBill,
  { version, rules }: RulesFile = rulesFile,
  checks: Partial<Record<CheckId, Check>> = registry,
): Checked {
  const lines = new Map(bill.lines.map((line) => [line.id, line]));
  const findings: Finding[] = [];
  const notRun: NotRun[] = [];
  for (const rule of rules) {
    // A check in shadow shows a family nothing, also not that it could not run.
    if (rule.setting === "shadow") continue;
    const check = checks[rule.checkId];
    if (rule.setting === "off" || !check) {
      notRun.push({
        checkId: rule.checkId,
        reason: "switched_off",
        pages: [],
        lineIds: [],
      });
      continue;
    }
    const result = bill.repeatedPages
      ? cannot("repeated_page")
      : check(bill, rule);
    // F4 S63.3: a total that rests on the family's word that every page is here asks, and says no more.
    const byWord =
      bill.pagesByWord && ["CAL-02", "CAL-03"].includes(rule.checkId);
    for (const raw of result.found)
      findings.push(
        toFinding(rule, version, lines, byWord ? { ...raw, soft: true } : raw),
      );
    notRun.push(
      ...result.notRun.map((one) => ({ ...one, checkId: rule.checkId })),
    );
  }
  return { findings, notRun };
}

/**
 * The amount in question, with each rupee counted once: a line counts at its largest point, up to its own amount.
 * Points about totals are listed, and never added. The two checks on room nights share one pool.
 */
export function amountInQuestion(
  findings: Finding[],
  lines: CheckLine[],
): number {
  const amounts = new Map(
    lines.map(({ id, amountPaise }) => [id, amountPaise ?? 0]),
  );
  // These count days, and no particular row. A repeated row, or one dated outside the stay, can be the extra day.
  const nights: CheckId[] = ["LOS-01", "ROOM-OVERLAP"];
  const days: CheckId[] = [...nights, "DAILY-EXCESS"];
  const counted = new Map<string, number>();
  const repeated = new Map<string, number>();
  for (const { checkId, perLine } of findings)
    if (!days.includes(checkId))
      for (const [id, paise] of Object.entries(perLine)) {
        counted.set(id, Math.max(counted.get(id) ?? 0, paise));
        if (checkId === "DUP-01" || checkId === "LOS-03")
          repeated.set(id, Math.max(repeated.get(id) ?? 0, paise));
      }
  const upTo = (id: string, paise: number) =>
    Math.min(paise, Math.max(amounts.get(id) ?? 0, 0));
  const more = (finding: Finding) => {
    const stake = Object.entries(finding.perLine).reduce(
      (sum, [id, paise]) => sum + upTo(id, paise),
      0,
    );
    const twice = finding.lineIds.reduce(
      (sum, id) => sum + upTo(id, repeated.get(id) ?? 0),
      0,
    );
    return Math.max(stake - twice, 0);
  };
  const of = (checkId: CheckId) =>
    findings
      .filter((finding) => finding.checkId === checkId)
      .reduce((sum, finding) => sum + more(finding), 0);
  let total = 0;
  for (const [id, paise] of counted) total += upTo(id, paise);
  // The two checks on room nights share their nights, so only the larger counts.
  total += Math.max(...nights.map(of)) + of("DAILY-EXCESS");
  // Never more than the rows that are asked about come to.
  const asked = new Set(findings.flatMap(({ lineIds }) => lineIds));
  return Math.min(
    total,
    [...asked].reduce((sum, id) => sum + Math.max(amounts.get(id) ?? 0, 0), 0),
  );
}
