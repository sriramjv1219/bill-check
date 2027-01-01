import type { Bill, BillPage, Line, LineFigure } from "../bill";
import { quantity, rupees } from "../show";
import { say, wording } from "../wording";
import { checkScreen } from "../wording/check";
import { saySecondLook, secondLook } from "../wording/second-look";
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

/** What could not be read, or was read twice, after the row with this place. 0: above the first. */
function between(
  { lines, unread, readTwice = [] }: BillPage,
  after: number,
): Block[] {
  const row = lines[after - 1]?.serial ?? null;
  return [
    ...unread
      .filter((one) => one.after === after)
      .map(({ reason }) => {
        if (reason === "language")
          return row === null ? words.regionalHere : say.regionalAfter(row);
        return row === null ? words.unreadHere : say.unreadAfter(row);
      }),
    ...readTwice.filter((at) => at === after).map(() => secondLook.readTwice),
  ].map((text): Block => ({ is: "text", text, soft: true }));
}

function pageBlocks(page: BillPage): Block[] {
  const { number, status, lines, unread, hasTotals } = page;
  if (!lines.length && !unread.length) {
    if (status !== "read") return [{ is: "text", text: pageNotRead }];
    return hasTotals ? [{ is: "text", text: say.totalsOnly(number) }] : [];
  }
  return [
    ...between(page, 0),
    ...lines.flatMap((one, i): Block[] => {
      const note = detail(one);
      return [
        ...(one.section && one.section !== lines[i - 1]?.section
          ? [{ is: "text", text: one.section, strong: true } as const]
          : []),
        {
          is: "row",
          label: one.serial === null ? one.text : `${one.serial}. ${one.text}`,
          value: one.amountPaise === null ? notRead : rupees(one.amountPaise),
          ...(note && { note }),
        },
        ...between(page, i + 1),
      ];
    }),
  ];
}

/** Every line, page by page, as it is printed. */
export function lineBlocks({ pages }: Bill): Block[] {
  return pages.flatMap((page): Block[] => [
    { is: "text", text: say.page(page.number), strong: true },
    ...pageBlocks(page),
  ]);
}
