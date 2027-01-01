import { type Paper, type PaperInput, type PaperKind } from "@bill-check/core";
import {
  toItemRequest,
  toQueryLetter,
  toReport,
  toSummary,
} from "@bill-check/core/papers";

/** One of the four papers. "own" is a letter in the family's own words. */
export function paperOf(
  kind: PaperKind,
  input: PaperInput,
  own?: string,
): Paper {
  if (kind === "query") return toQueryLetter(input, own);
  if (kind === "item") return toItemRequest(input, own);
  return kind === "report" ? toReport(input) : toSummary(input);
}
