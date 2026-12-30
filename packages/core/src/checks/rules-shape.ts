// What rules.json has to hold. The build of the site and the tests both use this, so it imports nothing.

const checks = [
  "CAL-01",
  "CAL-02",
  "CAL-03",
  "CAL-04",
  "CAL-06",
  "CAL-07",
  "RX-01",
  "CON-04",
  "LOS-01",
  "LOS-03",
  "RM-02",
  "ROOM-OVERLAP",
  "DAILY-EXCESS",
  "DUP-01",
  "RX-03",
  "UNEXPLAINED",
];
const sources = [
  "arithmetic",
  "printed_on_bill",
  "stay_dates",
  "billing_practice",
  "regulation",
];

const isDate = (value: unknown) =>
  typeof value === "string" &&
  /^\d{4}-\d\d-\d\d$/.test(value) &&
  !Number.isNaN(Date.parse(value)) &&
  new Date(value).toISOString().startsWith(value);
const isText = (value: unknown) =>
  typeof value === "string" && value.trim() !== "";
const isCount = (value: unknown) =>
  typeof value === "number" && Number.isInteger(value) && value >= 0;

/** Everything that is wrong with a rules file. Empty for one that can be used. */
export function rulesProblems(file: unknown): string[] {
  const { version, rules } = (file ?? {}) as Record<string, unknown>;
  if (!isCount(version) || version === 0 || !Array.isArray(rules))
    return ["the file needs a version number and a list of rules"];
  const problems: string[] = [];
  for (const id of checks) {
    const found = rules.filter((rule) => rule?.checkId === id).length;
    if (found !== 1)
      problems.push(`${id}: needs exactly one entry, has ${found}`);
  }
  for (const rule of rules) {
    const bad = (what: string) => problems.push(`${rule?.checkId}: ${what}`);
    if (!checks.includes(rule?.checkId)) bad("is not one of the 16 checks");
    if (!["live", "shadow", "off"].includes(rule.setting)) bad("setting");
    if (!isText(rule.owner)) bad("owner");
    if (!sources.includes(rule.source?.kind) || !isText(rule.source?.note))
      bad("source");
    if (rule.source?.link !== null && !isText(rule.source?.link))
      bad("source link");
    if (rule.source?.kind === "regulation" && !isText(rule.source?.link))
      bad("a regulation needs a link");
    for (const name of ["from", "reviewedOn", "reviewBy"])
      if (!isDate(rule[name])) bad(name);
    for (const name of ["until", "passedOn"])
      if (rule[name] !== null && !isDate(rule[name])) bad(name);
    if (rule.setting === "live" && !rule.passedOn)
      bad("live without a recorded pass");
    if (!["likely_error", "worth_asking"].includes(rule.class)) bad("class");
    if (!isCount(rule.allowancePaise)) bad("allowancePaise");
    if (typeof rule.allowancePercent !== "number" || rule.allowancePercent < 0)
      bad("allowancePercent");
    if (rule.checkId === "DAILY-EXCESS" && !rule.categories?.length)
      bad("categories");
    const history = Array.isArray(rule.history) ? rule.history : [];
    if (!history.length) bad("history");
    for (const line of history)
      if (
        !isCount(line?.version) ||
        line.version > (version as number) ||
        !isDate(line.on) ||
        !isText(line.by) ||
        !isText(line.what) ||
        !isText(line.why)
      )
        bad("a history line");
  }
  return problems;
}
