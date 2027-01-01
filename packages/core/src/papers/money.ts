import type { Bill, Shown } from "../bill";
import { toBreakdown } from "../breakdown";
import { rupees } from "../show";
import { say, wording } from "../wording";
import { saySecondLook, secondLook } from "../wording/second-look";
import type { Block } from "./types";

const words = wording.firstLook;
const { money } = words;
const { advance, grossTotal } = wording.terms;

const row = (
  label: string,
  shown: Shown<number>,
  write = rupees,
  strong = false,
): Block => ({
  is: "row",
  label,
  strong,
  value: `${write(shown.value)}${shown.clear ? "" : `, ${words.notClear}`}`,
  ...(shown.readAs !== undefined && {
    note: `${secondLook.workedOut}. ${saySecondLook.weRead(
      shown.readAs === null ? null : write(shown.readAs),
    )}`,
  }),
});

const less = (paise: number) => rupees(-Math.abs(paise));

/** "Where the money went", with the words of the screen. */
export function moneyBlocks(bill: Bill): Block[] {
  const { groups, linesPaise, total, gapPaise, discountInLines, after } =
    toBreakdown(bill);
  const { discount, tax, roundOff, net, credited, balance } = after;
  const allRead = bill.pages.every(({ status }) => status === "read");
  const blocks: Block[] = groups.map(({ category, paise }) => ({
    is: "row",
    label: money.categories[category],
    value: rupees(paise),
  }));
  const soft = (text: string): Block => ({ is: "text", text, soft: true });
  blocks.push({ is: "rule" });
  if (total) {
    if (gapPaise! > 0)
      blocks.push({
        is: "row",
        label: money.notItemised,
        value: rupees(gapPaise!),
      });
    if (gapPaise! < 0)
      blocks.push({ is: "text", text: say.more(rupees(-gapPaise!)) });
    blocks.push(
      row(
        bill.totals.gross ? grossTotal.name : words.total,
        total,
        rupees,
        true,
      ),
    );
  } else {
    blocks.push({
      is: "row",
      label: money.linesTotal,
      value: rupees(linesPaise),
      strong: true,
    });
    if (!allRead) blocks.push(soft(money.totalNotRead));
    if (discountInLines) blocks.push(soft(money.discountInLines));
  }
  if (discount) blocks.push(row(money.discount, discount, less));
  if (tax) blocks.push(row(money.tax, tax));
  if (roundOff) blocks.push(row(money.roundOff, roundOff));
  if (net && net.value !== total?.value)
    blocks.push(row(money.net, net, rupees, true));
  if (credited)
    blocks.push(row(`${advance.name} ${money.paid}`, credited, less));
  if (balance)
    blocks.push(
      row(
        balance.value < 0 ? money.refund : money.balance,
        balance,
        (paise) => rupees(Math.abs(paise)),
        true,
      ),
    );
  return blocks;
}
