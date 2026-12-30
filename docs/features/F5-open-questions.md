# F5 open questions

Written while the founder was away, from 30 December 2026. Each was decided the way Claude would recommend, and built. If two choices were equally good, the one that shows a family less was taken. The questions that matter most to families come first. **None of these is approved.**

"Small" means one setting, sentence or function. "Medium" means one function and several tests. "Large" means more than one part of the app.

## Q1. Are these new sentences right?

Approved sentences are used exactly as they are. These are new. All are in `packages/core/src/wording/`, so a change is one line there and in `wording.test.ts`.

| Where                                                                                   | Sentence                                                                                                                                                                            |
| --------------------------------------------------------------------------------------- | ----------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Could not confirm, a figure of a row                                                    | "We could not read the {figure} on page {page}, row {row} clearly, so we left it out." The mockup has it for the MRP. Here {figure} can also be: item, quantity, rate, amount, date |
| Could not confirm, a total                                                              | "We could not read the {total} on page {page} clearly, so we left it out." {total} is: subtotal, total, discount, tax, advance, amount to pay, balance                              |
| Could not confirm, the stay                                                             | "We could not read the stay dates clearly, so we left out what depends on them."                                                                                                    |
| Could not confirm, the figures of a row do not multiply, and one digit could explain it | "We could not be sure of the figures on page {page}, row {row}, so we left it out."                                                                                                 |
| Could not check, `unplaced_figure`                                                      | "A figure on the row belongs to no column that we know."                                                                                                                            |
| Every line, a figure that was worked out                                                | "{figure} worked out from the total. We read {read}."                                                                                                                               |
| Every line, a figure that differs between readings                                      | "not clear", as in F2                                                                                                                                                               |
| A bill with PDF and photo pages, above the points                                       | "Some pages of this bill were read from photos. Points from those pages say "Worth asking"."                                                                                        |

- **Options:** (a) these; (b) your own words.
- **Built:** (a). They name a place, not a mistake by anyone.
- **What a family would see with (b):** only other words.
- **Change:** small.
- **Status:** assumed, waiting for the founder.

## Q2. When a money rule works out a figure, is it trusted?

- **Options:** (a) only if every figure it used was itself trusted; (b) always, as the design's table of trust levels can be read.
- **Built:** (a). With (b), one reader's misread quantity and rate could prove a wrong amount. With (a) the figure is still shown as worked out, and the row is looked at again.
- **What a family would see with (b):** a few more points, and fewer rows under "could not confirm". Also a small chance of a wrong one.
- **Files:** `packages/core/src/photo/money.ts` and its tests. **Change:** small.
- **Status:** assumed, waiting for the founder.

## Q3. Both readers read ₹53.50, quantity × rate is ₹58.50, and the group is ₹5.00 short. Correct it, or ask AI once more?

- **Options:** (a) correct it by M1, marked "worked out from the total"; (b) always ask AI first.
- **Built:** (a), the order in the design. The printed total proves that ₹58.50 was charged. `confirm` is used when the group does not add up in some other way.
- **What a family would see with (b):** the same, unless AI is not available. Then the row would be under "could not confirm".
- **Files:** the order of steps in `packages/core/src/photo/settle-bill.ts`. **Change:** medium.
- **Status:** assumed, waiting for the founder.

## Q4. AI sees a row inside a cut-out that neither phone reader saw. Is it added?

- **Options:** (a) not added, and its group is treated as having a row nobody could read; (b) added as a line that only one reader saw.
- **Built:** (a). It shows less, and a row invented by AI never enters the bill.
- **What a family would see with (b):** one more line in the list, marked "not clear", and a different sum of the lines.
- **Files:** `packages/core/src/photo/match-ai.ts`. **Change:** medium.
- **Status:** assumed, waiting for the founder.

## Q5. When is a doubtful row listed under "could not confirm"?

- **Options:** (a) if any mix of its readings would make a point; (b) only if the value shown in the list would make one; (c) every doubtful row.
- **Built:** (a). (b) can stay silent about a real error. (c) lists rows that no point could rest on, and the design says not to.
- **What a family would see:** with (b) a shorter list, with (c) a longer one.
- **Files:** `packages/core/src/photo/possible.ts`. **Change:** small.
- **Status:** assumed, waiting for the founder.

## Q6. More than 40% of a page is doubtful, and AI cannot help. Is the page "read"?

- **Options:** (a) read, with its doubtful figures left out; (b) "partly read", which also stops the checks on totals and offers a clearer photo.
- **Built:** (a), because every row was seen. The checks on totals stay silent anyway: they need every row trusted.
- **What a family would see with (b):** "Page 2 was only partly read" and a button for a clearer photo.
- **Files:** `statusOf` in `packages/core/src/reading.ts`. **Change:** small.
- **Status:** assumed, waiting for the founder.

## Q7. Does a family see the first look again after "Try again"?

- **Options:** (a) yes; (b) they stay on the bill check, and it changes there.
- **Built:** (a), as in the design's table of screens. Points on the bill check would otherwise change while someone reads them.
- **Files:** `apps/web/lib/check/check.ts`. **Change:** small.
- **Status:** assumed, waiting for the founder.

## Q8. A bill with both PDF and photo pages: does it go through the first look?

- **Options:** (a) yes; (b) only if rows are read again.
- **Built:** (a). The design says "a bill with any page read as a photo".
- **What a family would see with (b):** one tap less.
- **Files:** `apps/web/lib/check/check.ts`. **Change:** small.
- **Status:** assumed, waiting for the founder.

## Q9. What does "2 of 7 done" count?

- **Options:** (a) rows, totals and dates that are asked about; (b) requests; (c) rows only.
- **Built:** (a). A family thinks in things on the bill, not in requests. A total counts as one, and so do the stay dates.
- **Files:** `packages/core/src/photo/evidence.ts`. **Change:** small.
- **Status:** assumed, waiting for the founder.

## Q10. Which possible points does the first look show while rows are read again?

- **Options:** (a) all that the figures shown would give, marked "Still being checked"; (b) only those that are already proven.
- **Built:** (a), as FR7.4 and the mockup say. Those that turn out doubtful then go, with "This may change" on the screen.
- **What a family would see with (b):** fewer points at first, and none that disappear.
- **Files:** `packages/core/src/photo/check-photos.ts`. **Change:** small.
- **Status:** assumed, waiting for the founder.

## Q11. Is an old photo bill, saved on the phone before this version, checked?

- **Options:** (a) no, it keeps the F2 screen; (b) it is read again.
- **Built:** (a). It lacks what the checks need. A bill lives on the phone for one visit only, so almost nobody has one.
- **Files:** `canCheck` in `packages/core/src/checks/input.ts`. **Change:** small.
- **Status:** assumed, waiting for the founder.

## Q12. AI read a whole page alone, and does not say whether there is a tax column. What then?

- **Options:** (a) treat the tax as unknown: a row that is dearer than quantity × rate by up to 28% is "could not check"; (b) trust that there is none; (c) add a field to AI's answer.
- **Built:** (a), the same rule as F3 Q21 for columns that cannot be added up. (c) changes the format that F8 tests, so it is noted for F8.
- **What a family would see with (b):** a point on a correct bill whose tax column AI left out.
- **Files:** `packages/core/src/checks/input.ts`. **Change:** small for (a) or (b), large for (c).
- **Status:** assumed, waiting for the founder.

## Q13. A payment, a second tax line or a part discount seen by only one phone reader. Does it count?

- **Options:** (a) yes, either reader is enough to hold a check back; (b) only if both saw it.
- **Built:** (a). It can only make a check silent, never make a point.
- **Files:** `packages/core/src/photo/notes.ts`. **Change:** small.
- **Status:** assumed, waiting for the founder.

## Never assumed

What needed the founder and was left out. Nothing so far.
