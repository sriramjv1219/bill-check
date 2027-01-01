import limits from "../data/papers.json" with { type: "json" };
import type { Finding } from "../checks/types";
import { rupees } from "../show";
import { paperWords, sayPapers } from "../wording/papers";
import { blanks, line, stayOf } from "./parts";
import { asksOf, markOf, sentencesOf, textOf } from "./points";
import type { Block, Paper, PaperInput } from "./types";

/** "Will ask" first, then those with no mark. A "Not pursuing" point is never on the summary. */
export function summaryPoints({ result, marks }: PaperInput): Finding[] {
  const findings = result?.findings ?? [];
  const marked = (mark: "ask" | undefined) =>
    findings.filter((finding) => markOf(marks, finding) === mark);
  return [...marked("ask"), ...marked(undefined)].slice(
    0,
    limits.summaryPoints,
  );
}

const shorten = (text: string, length: number) =>
  text.length > length ? `${text.slice(0, length - 1).trimEnd()}…` : text;

/**
 * F6 S68.3, Q3: assumed. How the summary is made smaller, if it does not fit one page: long names of the hospital and of items are shortened,
 * and then questions are left off from the bottom. The PDF tries smaller text in between.
 */
export type Fit = {
  nameLength?: number;
  points?: number;
  /** A point of many rows says its first sentence, and then only which rows. */
  firstCase?: boolean;
};

/** The first sentence of a point, and only how many other rows it is about. */
function firstOf(finding: Finding) {
  const named = finding.cases[0]!.lineIds;
  const rest = finding.lineIds.filter((id) => !named.includes(id)).length;
  const [first] = sentencesOf(finding);
  return rest ? `${first} ${sayPapers.sameMore(rest)}` : first!;
}

export function toSummary(input: PaperInput, fit: Fit = {}): Paper {
  const words = paperWords.summary;
  const all = summaryPoints(input);
  const shown = all.slice(0, Math.max(1, fit.points ?? all.length));
  const names =
    fit.nameLength === undefined
      ? []
      : [
          input.hospital ?? "",
          ...(input.result?.checkBill.lines ?? []).map(({ text }) => text),
        ].filter((name) => name.length > fit.nameLength!);
  const short = (text: string) =>
    names.reduce(
      (all, name) => all.replaceAll(name, shorten(name, fit.nameLength!)),
      text,
    );
  const blocks: Block[] = [
    { is: "title", text: paperWords.names.summary },
    { is: "heading", text: short(input.hospital ?? line) },
    { is: "text", text: `${paperWords.text.stay}: ${stayOf(input)}` },
    ...blanks,
    { is: "rule" },
    { is: "heading", text: words.points },
    shown.length
      ? {
          is: "numbered",
          items: shown.map((finding) => ({
            text: short(
              `${fit.firstCase ? firstOf(finding) : textOf(finding)} ${asksOf(finding).join(" ")}`,
            ),
            ...(finding.atStakePaise !== 0 && {
              after: sayPapers.amount(rupees(finding.atStakePaise)),
            }),
          })),
        }
      : { is: "text", text: words.none },
  ];
  const asked = (input.result?.findings ?? []).filter(
    (finding) => markOf(input.marks, finding) !== "not_pursuing",
  );
  if (shown.length < asked.length)
    blocks.push({ is: "text", text: words.more });
  blocks.push({ is: "rule" }, { is: "text", text: words.closing });
  return { kind: "summary", blocks };
}
