import type { Category } from "../categories";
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

export type Checked = { findings: Finding[]; notRun: NotRun[] };

function toFinding(
  rule: Rule,
  version: number,
  lines: Map<string, CheckLine>,
  raws: Raw[],
): Finding {
  const ids = [...new Set(raws.flatMap(({ lineIds }) => lineIds))];
  const of = ids
    .map((id) => lines.get(id)!)
    .sort((a, b) => a.page - b.page || a.at - b.at);
  const perLine: Record<string, number> = {};
  for (const raw of raws)
    for (const [id, paise] of Object.entries(raw.perLine))
      perLine[id] = Math.max(perLine[id] ?? 0, paise);
  const soft =
    raws.some(({ soft }) => soft) || of.some(({ corrected }) => corrected);
  return {
    key: `${rule.checkId} ${raws[0]!.group}`,
    checkId: rule.checkId,
    class: soft ? "worth_asking" : rule.class,
    lineIds: of.map(({ id }) => id),
    places: of.map(({ page, serial, at }) => ({ page, serial, at })),
    atStakePaise: raws.reduce((sum, { atStakePaise }) => sum + atStakePaise, 0),
    perLine,
    complex: of.some(({ category }) => complexGroups.includes(category)),
    cases: raws.map(({ template, values }) => ({ template, values })),
    rulesVersion: version,
  };
}

/** "Likely error" first, then the larger amount, then the order on the bill. */
function inOrder(a: Finding, b: Finding) {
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

/** Runs every check. The same bill and rules always give the same findings. */
export function runChecks(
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
    const groups = new Map<string, Raw[]>();
    for (const raw of result.found)
      groups.set(raw.group, [...(groups.get(raw.group) ?? []), raw]);
    for (const raws of groups.values())
      findings.push(toFinding(rule, version, lines, raws));
    notRun.push(
      ...result.notRun.map((one) => ({ ...one, checkId: rule.checkId })),
    );
  }
  return { findings: findings.sort(inOrder), notRun };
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
  // These count days, and no particular row: a row that another point has counted already can be the extra day.
  const days: CheckId[][] = [["LOS-01", "ROOM-OVERLAP"], ["DAILY-EXCESS"]];
  const counted = new Map<string, number>();
  for (const { checkId, perLine } of findings)
    if (!days.flat().includes(checkId))
      for (const [id, paise] of Object.entries(perLine))
        counted.set(id, Math.max(counted.get(id) ?? 0, paise));
  const upTo = (id: string, paise: number) =>
    Math.min(paise, Math.max(amounts.get(id) ?? 0, 0));
  let total = 0;
  for (const [id, paise] of counted) total += upTo(id, paise);
  for (const pool of days) {
    // The two checks on room nights share their nights, so only the larger counts.
    const more = pool.map((checkId) => {
      let stake = 0;
      let already = 0;
      for (const finding of findings) {
        if (finding.checkId !== checkId) continue;
        for (const [id, paise] of Object.entries(finding.perLine))
          stake += upTo(id, paise);
        for (const id of finding.lineIds)
          already += upTo(id, counted.get(id) ?? 0);
      }
      return Math.max(stake - already, 0);
    });
    total += Math.max(...more);
  }
  return total;
}
