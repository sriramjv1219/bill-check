import { describe, expect, test } from "vitest";
import lock from "../data/rules.lock.json" with { type: "json" };
import { rulesFile } from "./rules";
import { rulesProblems } from "./rules-shape";
import { runChecks } from "./run";
import { emptyBill, line } from "./test-bill";
import { checkIds, type Check, type RulesFile } from "./types";

const copy = () =>
  JSON.parse(JSON.stringify(rulesFile)) as unknown as Record<string, unknown> &
    RulesFile;
const fields = [
  "setting",
  "owner",
  "source",
  "from",
  "until",
  "reviewedOn",
  "reviewBy",
  "passedOn",
  "history",
  "class",
  "allowancePaise",
  "allowancePercent",
] as const;

describe("S36 rules.json", () => {
  test("S36.1 has one entry for each of the 16 checks and can be used", () => {
    expect(rulesProblems(rulesFile)).toEqual([]);
    expect(rulesFile.rules.map(({ checkId }) => checkId).sort()).toEqual(
      [...checkIds].sort(),
    );
  });

  test("S36.2 a missing entry is found", () => {
    const file = copy();
    file.rules.pop();
    expect(rulesProblems(file)).not.toEqual([]);
  });

  test.each(fields)("S36.2 a missing %s is found", (field) => {
    const file = copy();
    delete (file.rules[0] as Record<string, unknown>)[field];
    expect(rulesProblems(file)).not.toEqual([]);
  });

  test("S36.2 a live check needs a recorded pass", () => {
    const file = copy();
    Object.assign(file.rules[0]!, { setting: "live", passedOn: null });
    expect(rulesProblems(file)).toContain(
      "CAL-01: live without a recorded pass",
    );
  });

  /** What makes a rule what it is. Its pass date and history can change without a new version. */
  const substance = (rules: RulesFile["rules"]) =>
    rules.map((rule) =>
      Object.fromEntries(
        Object.entries(rule).filter(
          ([name]) =>
            !["history", "passedOn", "reviewedOn", "reviewBy"].includes(name),
        ),
      ),
    );
  // rules.lock.json keeps a copy of every version. To change a rule, raise the version, say why in its history, and
  // add a copy. An old copy is never edited.
  const locked = lock as unknown as RulesFile[];
  const changed = (before: RulesFile, after: RulesFile) =>
    substance(after.rules).filter(
      (rule, i) =>
        JSON.stringify(rule) !== JSON.stringify(substance(before.rules)[i]),
    );

  test("S36.2 the rules are those of the last copy", () => {
    expect(rulesFile.version).toBe(locked.at(-1)!.version);
    expect(changed(locked.at(-1)!, rulesFile)).toEqual([]);
    expect(locked.map(({ version }) => version)).toEqual(
      locked.map((_, i) => i + 1),
    );
  });

  test("S36.2 each rule that a version changed says why", () => {
    for (const [i, after] of locked.slice(1).entries())
      for (const { checkId } of changed(locked[i]!, after))
        expect(
          rulesFile.rules
            .find((rule) => rule.checkId === checkId)!
            .history.map(({ version }) => version),
        ).toContain(after.version);
  });

  test("S36.2 a changed allowance is seen", () => {
    const file = copy();
    file.rules[0]!.allowancePaise = 0;
    expect(changed(locked.at(-1)!, file)).toHaveLength(1);
  });

  test("S36.3 the founder owns all 16, and history names a role", () => {
    for (const rule of rulesFile.rules) {
      expect(rule.owner).toBe("founder");
      for (const { by } of rule.history) expect(by).toBe("founder");
    }
  });
});

const found: Check = () => ({
  found: [
    {
      group: "a",
      lineIds: ["1.1"],
      perLine: { "1.1": 100 },
      atStakePaise: 100,
      template: "t",
      values: {},
    },
  ],
  notRun: [{ reason: "not_printed", pages: [], lineIds: [] }],
});
const only = (setting: "live" | "shadow" | "off"): RulesFile => ({
  version: 1,
  rules: [{ ...rulesFile.rules[0]!, setting }],
});
const bill = { ...emptyBill(), lines: [line()] };

test("S36.4 a check in shadow shows nothing", () => {
  expect(runChecks(bill, only("shadow"), { "CAL-01": found })).toEqual({
    findings: [],
    notRun: [],
  });
});

test("S36.4 a check that is off gives no point and is listed as not run", () => {
  expect(runChecks(bill, only("off"), { "CAL-01": found })).toEqual({
    findings: [],
    notRun: [
      { checkId: "CAL-01", reason: "switched_off", pages: [], lineIds: [] },
    ],
  });
});

test("S41.1 a point has its class, places, amount and rules version", () => {
  expect(
    runChecks(bill, only("live"), { "CAL-01": found }).findings[0],
  ).toMatchObject({
    class: "likely_error",
    places: [{ page: 1, serial: 1, at: 1 }],
    atStakePaise: 100,
    complex: false,
    rulesVersion: 1,
  });
});

test("S44.3 a point on a corrected line is worth asking at most", () => {
  const corrected = { ...bill, lines: [line({ corrected: true })] };
  expect(
    runChecks(corrected, only("live"), { "CAL-01": found }).findings[0]!.class,
  ).toBe("worth_asking");
});
