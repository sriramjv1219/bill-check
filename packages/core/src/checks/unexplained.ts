import words from "../data/words.json" with { type: "json" };
import { rupees } from "../show";
import { nameOf, nothing, placeOf, returnedOn } from "./shared";
import type { Check } from "./types";

// "Misc." and "Misc" are the same name.
const bare = (text: string) => nameOf({ text }).replaceAll(".", "");
const vague = new Set(words.vague.map(bare));
const vagueWord = new RegExp(`\\b(${words.vagueWords.join("|")})\\b`, "i");

/** UNEXPLAINED: a charge whose whole name says nothing about it, or that holds a word such as "sundry". */
export const unexplained: Check = (bill) => {
  const result = nothing();
  const returned = returnedOn(bill.lines);
  for (const line of bill.lines) {
    const amount = line.amountPaise ?? 0;
    // Q8: decided by the founder. Such a word counts wherever it stands in the name.
    const isVague = vague.has(bare(line.text)) || vagueWord.test(line.text);
    if (!isVague || amount <= 0 || returned(line)) continue;
    result.found.push({
      // With or without a full stop it is one name.
      group: bare(line.text),
      lineIds: [line.id],
      perLine: { [line.id]: amount },
      atStakePaise: amount,
      template: vague.has(bare(line.text)) ? "noDetail" : "littleDetail",
      values: {
        place: placeOf(line),
        item: line.text,
        amount: rupees(amount),
      },
    });
  }
  return result;
};
