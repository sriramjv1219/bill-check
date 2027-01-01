import type { Bill, Line, LineFigure } from "../bill";
import { quantity, rupees } from "../show";
import { say, wording } from "../wording";
import { checkScreen } from "../wording/check";
import { saySecondLook } from "../wording/second-look";
import type { Block } from "./types";

const { lines: words, notRead, pageNotRead } = wording.firstLook;
const figures: Record<LineFigure, string> = {
  qty: words.quantity,
  rate: words.rate,
  amount: words.amount,
};
const capital = (word: string) => word[0]!.toUpperCase() + word.slice(1);

/** 2 × ₹12.00. A figure on its own says what it is. */
function sumOf(qtyMilli: number | null, ratePaise: number | null) {
  if (qtyMilli !== null && ratePaise !== null)
    return `${quantity(qtyMilli)} × ${rupees(ratePaise)}`;
  if (qtyMilli !== null) return say.quantityOnly(quantity(qtyMilli));
  return ratePaise === null ? "" : say.rateOnly(rupees(ratePaise));
}

const detail = ({
  qtyMilli,
  ratePaise,
  notClear,
  corrected,
  readAs = {},
}: Line) =>
  [
    [
      sumOf(qtyMilli, ratePaise),
      ...notClear.map((name) => say.notClear(figures[name])),
      corrected ? checkScreen.correctedByYou : "",
    ]
      .filter(Boolean)
      .join(", "),
    ...Object.entries(readAs).map(([name, read]) =>
      saySecondLook.workedOut(
        capital(figures[name as LineFigure]),
        read === null ? null : name === "qty" ? quantity(read) : rupees(read),
      ),
    ),
  ]
    .filter(Boolean)
    .join(". ");

/** Every line, page by page, as it is printed. */
export function lineBlocks({ pages }: Bill): Block[] {
  return pages.flatMap(({ number, status, lines, unread }): Block[] => {
    const blocks: Block[] = [
      { is: "text", text: say.page(number), strong: true },
    ];
    if (!lines.length && status !== "read")
      blocks.push({ is: "text", text: pageNotRead });
    for (const one of lines) {
      const note = detail(one);
      blocks.push({
        is: "row",
        label: one.serial === null ? one.text : `${one.serial}. ${one.text}`,
        value: one.amountPaise === null ? notRead : rupees(one.amountPaise),
        ...(note && { note }),
      });
    }
    if (unread.some(({ reason }) => reason === "language"))
      blocks.push({ is: "text", text: words.regionalHere, soft: true });
    if (unread.some(({ reason }) => reason === "other"))
      blocks.push({ is: "text", text: words.unreadHere, soft: true });
    return blocks;
  });
}
