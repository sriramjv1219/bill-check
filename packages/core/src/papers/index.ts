export { paperWords, sayPapers } from "../wording/papers";
export * from "./types";
export * from "./points";
export * from "./letters";
export { toSummary, summaryPoints, type Fit } from "./summary";
export { toReport } from "./report";
export { notCheckedItems } from "./not-checked";
export { accusingWord } from "./words";
export { line } from "./parts";
import paperLimits from "../data/papers.json" with { type: "json" };
/** F6 Q3: assumed. The limits of the summary. */
export { paperLimits };
