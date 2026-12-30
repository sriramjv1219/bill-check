# F5 open questions

Written while the founder was away, from 30 December 2026. Each is decided the way Claude would recommend. If two choices are equally good, the one that shows a family less is taken. The questions that matter most to families come first. **None of these is approved.** Which of them are already built is in "Progress" of [F5-trust-a-photo.md](F5-trust-a-photo.md).

"Small" means one setting, sentence or function. "Medium" means one function and several tests. "Large" means more than one part of the app.

## Q1. Are these new sentences right?

Approved sentences are used exactly as they are. These are new. All are in `packages/core/src/wording/`, so a change is one line there and in `wording.test.ts`.

| Where                                                                 | Sentence                                                                                                                                                                                                  |
| --------------------------------------------------------------------- | --------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Could not confirm, a figure of a row                                  | "We could not read the {figure} on page {page}, row {row} clearly, so we left it out." The mockup has it for the MRP. Here {figure} can also be: description, quantity, rate, amount, discount, tax, date |
| The same, for a row with no printed number                            | "We could not read the {figure} on page {page}, line {line} clearly, so we left it out."                                                                                                                  |
| Could not confirm, a total                                            | "We could not read the {total} on page {page} clearly, so we left it out." {total} is: subtotal, total, discount, tax, round-off, amount to pay, advance, advance receipt, balance                        |
| Could not confirm, the stay                                           | "We could not read the stay dates on page {page} clearly, so we left out what depends on them."                                                                                                           |
| Could not confirm, a row where one digit could explain the difference | "We could not be sure of the figures on page {page}, row {row}, so we left it out."                                                                                                                       |
| Could not check, a figure that fits no column                         | "A figure on the row belongs to no column that we know."                                                                                                                                                  |
| Every line, a figure that was worked out                              | "{Figure} worked out from the total. We read {read}."                                                                                                                                                     |
| The totals, a figure that was worked out                              | "Worked out from the other figures. We read {read}."                                                                                                                                                      |
| Every line, a row that was read twice                                 | "One row here was read twice, so it is counted once."                                                                                                                                                     |
| Above the points, on a bill with PDF and photo pages                  | "Some pages of this bill were read from photos. Points from those pages say "Worth asking"."                                                                                                              |

- **Options:** (a) these; (b) your own words.
- **Choice:** (a). They name a place, not a mistake by anyone.
- **What a family would see with (b):** only other words.
- **Change:** small.
- **Status:** assumed, waiting for the founder.

## Q2. A bill that is partly PDF and partly photo: does it get points?

F3 Q1 said no. Your F5 request asks what F5 replaces there.

- **Options:** (a) yes, by the rules for photos; (b) no points until the photo test has been passed.
- **Choice:** (a), because the design says "in a mixed bill, each finding follows its weakest page". **It shows a family more than (b).** Every point that uses a photo figure says "Worth asking".
- **Not changed:** a PDF page whose text could not be used still turns off every point, as you decided on 30 December 2026.
- **What a family would see with (b):** the sentence of F3, "We cannot check a bill that mixes PDF and photo pages yet."
- **Files:** `canCheck` in `packages/core/src/checks/input.ts` and its tests. **Change:** small.
- **Status:** assumed, waiting for the founder.

## Q3. When a money rule works out a figure, is it trusted?

- **Options:** (a) only if every figure it used was itself trusted; (b) always, as the design's table of trust levels can be read.
- **Choice:** (a). With (b), one reader's misread quantity and rate could prove a wrong amount. With (a) the figure is still shown as worked out, and the row is looked at again.
- **What a family would see with (b):** a few more points, and fewer rows under "could not confirm". Also a small chance of a wrong one.
- **Files:** `packages/core/src/photo/money.ts` and its tests. **Change:** small.
- **Status:** assumed, waiting for the founder.

## Q4. An amount does not fit quantity × rate, and the group is wrong by exactly that much. Correct it, or ask AI once more?

- **Options:** (a) correct it by M1, marked "worked out from the total"; (b) always ask AI first.
- **Choice:** (a), the order in the design. The printed total proves which amount was charged. `confirm` is used when the group does not add up in some other way.
- **What a family would see with (b):** the same after AI has answered. Without AI, an amount that was read too high would be under "could not confirm".
- **Files:** the order of steps in `packages/core/src/photo/settle-bill.ts`. **Change:** medium.
- **Status:** assumed, waiting for the founder.

## Q5. When is a doubtful row listed under "could not confirm"?

- **Options:** (a) if any mix of its readings would make a point; (b) only if the value shown in the list would make one; (c) every doubtful row.
- **Choice:** (a). (b) can stay silent about a real error. (c) lists rows that no point could rest on, and the design says not to.
- **What a family would see:** with (b) a shorter list, with (c) a longer one.
- **Files:** `packages/core/src/photo/possible.ts`. **Change:** small.
- **Status:** assumed, waiting for the founder.

## Q6. More than 40% of a page is doubtful, and AI cannot help. What is the page?

The design gives two answers: "read" in one file, "not read" in two others.

- **Options:** (a) "read"; (b) "partly read"; (c) "not read".
- **Choice:** (b), as F2 does for a page with a missing row. Its lines are shown. Checks that need every page, such as the total of the bill and the advances, do not run, and a clearer photo is offered.
- **What a family would see:** with (a) also points about the totals of such a bill, with (c) none of the lines of that page.
- **Files:** `statusOf` in `packages/core/src/reading.ts`. **Change:** small.
- **Status:** assumed, waiting for the founder.

## Q7. How many possible points does the first look show while rows are read again?

- **Options:** (a) the first three, as in the mockup; (b) all; (c) only those already proven.
- **Choice:** (a). Some of them can go away, and "This may change" stands above them.
- **What a family would see:** with (b) a longer list that may shrink, with (c) fewer, and none that disappear.
- **Files:** one number in `packages/core/src/data/reading.json`. **Change:** small.
- **Status:** assumed, waiting for the founder.

## Q8. AI read a whole page alone, and does not say whether there is a tax column. What then?

- **Options:** (a) treat the tax as unknown: a row that is dearer than quantity × rate by up to 28% is "could not check"; (b) trust that there is none; (c) add a field to AI's answer.
- **Choice:** (a), the same rule as F3 Q21 for columns that cannot be added up. (c) changes the format that F8 tests, so it is noted for F8.
- **What a family would see with (b):** a point on a correct bill whose tax column AI left out.
- **Files:** `packages/core/src/checks/input.ts`. **Change:** small for (a) or (b), large for (c).
- **Status:** assumed, waiting for the founder.

## Q9. How often does AI repeat its own misread, for the simulation?

- **Options:** (a) 30% for one AI, and 30% shared by two; (b) another rate.
- **Choice:** (a), the most the design allows ("at most 30% of the time"). The results at 20%, 40% and 60% are reported beside it. F8 measures the real rate.
- **What a family would see:** nothing.
- **Files:** one line in the simulation. **Change:** small.
- **Status:** assumed, waiting for the founder.

## Q10. What does "2 of 7 done" count?

- **Options:** (a) rows, totals and dates that are asked about; (b) requests; (c) rows only.
- **Choice:** (a). A family thinks in things on the bill, not in requests. A total counts as one, and so do the stay dates.
- **Files:** `packages/core/src/photo/evidence.ts`. **Change:** small.
- **Status:** assumed, waiting for the founder.

## Q11. A payment, a second tax line or a part discount seen by only one phone reader. Does it count?

- **Options:** (a) yes, either reader is enough to hold a check back; (b) only if both saw it.
- **Choice:** (a). It can only make a check silent, never make a point.
- **Files:** `packages/core/src/photo/notes.ts`. **Change:** small.
- **Status:** assumed, waiting for the founder.

## Q12. Is an old photo bill, saved on the phone before this version, checked?

- **Options:** (a) no, it keeps the F2 screen; (b) it is read again.
- **Choice:** (a). It lacks what the checks need. A bill lives on the phone for one visit only, so almost nobody has one.
- **Files:** `canCheck` in `packages/core/src/checks/input.ts`. **Change:** small.
- **Status:** assumed, waiting for the founder.

## Never assumed

What needed the founder and was left out.

- **A PDF page whose text could not be used** still turns off every point. The design would check it as a photo. That is a recorded answer, so it was not changed.
