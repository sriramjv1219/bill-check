// The site is not built with a rules file that is incomplete.
import { readFileSync } from "node:fs";
import { rulesProblems } from "../../../packages/core/src/checks/rules-shape.ts";

const file = new URL(
  "../../../packages/core/src/data/rules.json",
  import.meta.url,
);
const problems = rulesProblems(JSON.parse(readFileSync(file, "utf8")));
if (problems.length) {
  console.error(`rules.json cannot be used:\n${problems.join("\n")}`);
  process.exit(1);
}
