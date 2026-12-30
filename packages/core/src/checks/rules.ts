import file from "../data/rules.json" with { type: "json" };
import { rulesProblems } from "./rules-shape";
import type { RulesFile } from "./types";

const problems = rulesProblems(file);
if (problems.length) throw new Error(`rules.json: ${problems.join("; ")}`);

export const rulesFile = file as RulesFile;
