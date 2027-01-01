import { papers as paperFor } from "../wording/points";
import { paperWords, sayPapers } from "../wording/papers";
import { line, stayOf } from "./parts";
import { asksOf, markOf, textOf } from "./points";
import type { Paper, PaperInput } from "./types";

export type LetterKind = "query" | "item";

const words = paperWords.text;

export const willAsk = ({ result, marks }: PaperInput) =>
  (result?.findings ?? []).filter(
    (finding) => markOf(marks, finding) === "ask",
  );

const top = (input: PaperInput) =>
  [
    `${words.to}\n${input.hospital ?? `${words.hospital}: ${line}`}`,
    [
      `${words.patient}: ${line}`,
      `${words.number}: ${line}`,
      `${words.bill}: ${line}`,
      `${words.stay}: ${stayOf(input)}`,
    ].join("\n"),
    words.greeting,
  ].join("\n\n");

const end = [words.thanks, words.sign.map((label) => `${label}: ${line}`)]
  .map((part) => (Array.isArray(part) ? part.join("\n") : part))
  .join("\n\n");

/** The words of a letter, which the family may change. The disclaimer is not in them. */
export function queryText(input: PaperInput): string {
  const questions = willAsk(input)
    .map(
      (finding, i) =>
        `${i + 1}. ${textOf(finding)} ${asksOf(finding).join(" ")}\n   ${sayPapers.paper(paperFor[finding.checkId])}`,
    )
    .join("\n\n");
  return [top(input), words.query, questions, words.closing, end].join("\n\n");
}

export const itemText = (input: PaperInput): string =>
  [top(input), ...words.item, end].join("\n\n");

export const letterText = (kind: LetterKind, input: PaperInput) =>
  kind === "query" ? queryText(input) : itemText(input);

/**
 * F6 S71.4, Q4: assumed. What a letter was made from. If it changes, a letter in the family's own words is not replaced:
 * they are asked.
 */
export const letterBasis = (kind: LetterKind, input: PaperInput) =>
  JSON.stringify([
    input.hospital,
    input.admitted,
    input.discharged,
    kind === "query"
      ? willAsk(input).map((finding) => [finding.key, textOf(finding)])
      : [],
  ]);

/** A letter as it is printed: the words, and the fixed disclaimer at the bottom. */
export const toLetter = (kind: LetterKind, text: string): Paper => ({
  kind,
  blocks: [
    { is: "text", text },
    { is: "rule" },
    { is: "text", text: paperWords.disclaimers[kind], soft: true },
  ],
});

export const toQueryLetter = (input: PaperInput, own?: string) =>
  toLetter("query", own ?? queryText(input));

export const toItemRequest = (input: PaperInput, own?: string) =>
  toLetter("item", own ?? itemText(input));
