import { paperLimits, type Fit } from "@bill-check/core/papers";

/**
 * F6 S68.3, Q3: assumed. What is tried, in this order, until the summary fits one page: long names are shortened, then the
 * text gets smaller, and last the questions at the bottom are left off.
 */
export function summaryFits(): { fit: Fit; size: number }[] {
  const { summaryNameLength, summarySizes, summaryPoints } = paperLimits;
  const names = { nameLength: summaryNameLength };
  const size = summarySizes.at(-1)!;
  return [
    { fit: {}, size: summarySizes[0]! },
    ...summarySizes.map((size) => ({ fit: names, size })),
    ...Array.from({ length: summaryPoints - 1 }, (_, i) => ({
      fit: { ...names, points: summaryPoints - 1 - i },
      size,
    })),
    { fit: { nameLength: paperLimits.summaryShortestName, points: 1 }, size },
    // One point of very many rows: its first sentence, and the rows.
    {
      fit: {
        nameLength: paperLimits.summaryShortestName,
        points: 1,
        firstCase: true,
      },
      size,
    },
  ];
}
