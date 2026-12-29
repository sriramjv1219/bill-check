import words from "../data/words.json" with { type: "json" };
import { rupees } from "../show";
import { nameOf, nothing, placeOf, returnedNames } from "./shared";
import type { Check } from "./types";

// "Misc." and "Misc" are the same name.
const bare = (text: string) => nameOf({ text }).replaceAll(".", "");
const vague = new Set(words.vague.map(bare));

/** UNEXPLAINED: a charge whose whole name says nothing about it. */
export const unexplained: Check = (bill) => {
  const result = nothing();
  const returned = returnedNames(bill.lines);
  for (const line of bill.lines) {
    const name = nameOf(line);
    const amount = line.amountPaise ?? 0;
    if (!vague.has(bare(line.text)) || amount <= 0 || returned.has(name))
      continue;
    result.found.push({
      group: name,
      lineIds: [line.id],
      perLine: { [line.id]: amount },
      atStakePaise: amount,
      template: "noDetail",
      values: {
        place: placeOf(line),
        item: line.text,
        amount: rupees(amount),
      },
    });
  }
  return result;
};
