import { arePhotosOfOnePage } from "../checks/input";
import { isSame, type PageRule, type PageView } from "./types";

const exactly = ({ lines }: PageView) =>
  JSON.stringify(
    lines.map((line) => {
      const { text, qtyMilli, amountPaise } = line.corrected ?? line;
      return [line.serial, text, line.printed?.from, qtyMilli, amountPaise];
    }),
  );

/**
 * F4 Q4: assumed, by the careful rule of F5 Q21. F4 Q15: assumed. Pages without rows are not compared, and nor is a
 * page that was not read to the end.
 */
export const isSamePage = (one: PageView, other: PageView) =>
  one.read &&
  other.read &&
  one.lines.length > 0 &&
  other.lines.length > 0 &&
  (exactly(one) === exactly(other) ||
    ((one.isPhoto || other.isPhoto) &&
      arePhotosOfOnePage(one.lines, other.lines)));

/** F4 S57: one page that is here twice. */
export const samePage: PageRule = (pages, answers) => {
  const isDifferent = (a: PageView, b: PageView) =>
    answers.some(
      (answer) =>
        answer.ask === "same_page" &&
        answer.answer === "different" &&
        [a, b].every((page) => answer.pages.some((one) => isSame(one, page))),
    );
  for (const [i, one] of pages.entries())
    for (const other of pages.slice(i + 1))
      if (isSamePage(one, other) && !isDifferent(one, other))
        return {
          ask: "same_page",
          pages: [
            { file: one.file, at: one.at },
            { file: other.file, at: other.at },
          ],
          numbers: [one.number, other.number],
        };
  return null;
};
