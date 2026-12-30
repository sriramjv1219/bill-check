# F5 open questions

Written while the founder was away, from 30 December 2026. Each is decided the way Claude would recommend. If two choices are equally good, the one that shows a family less is taken. The questions that matter most to families come first. **The founder answered all 21 on 30 December 2026.** Only Q4 differs from what was assumed. Which of them are already built is in "Progress" of [F5-trust-a-photo.md](F5-trust-a-photo.md).

"Small" means one setting, sentence or function. "Medium" means one function and several tests. "Large" means more than one part of the app.

## Q1. Are these new sentences right?

Approved sentences are used exactly as they are. These are new. All are in `packages/core/src/wording/`, so a change is one line there and in `wording.test.ts`.

| Where                                                                 | Sentence                                                                                                                                                                                                  |
| --------------------------------------------------------------------- | --------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Could not confirm, a figure of a row                                  | "We could not read the {figure} on page {page}, row {row} clearly, so we left it out." The mockup has it for the MRP. Here {figure} can also be: description, quantity, rate, amount, discount, tax, date |
| The same, for a row with no printed number                            | "We could not read the {figure} on page {page}, line {line} clearly, so we left it out."                                                                                                                  |
| Could not confirm, a total                                            | "We could not read the {total} on page {page} clearly, so we left it out." {total} is: subtotal, total, discount, tax, round-off, amount to pay, advance, advance receipt, balance                        |
| Could not confirm, the stay                                           | "We could not read the stay dates on page {page} clearly, so we left out what depends on them."                                                                                                           |
| Could not confirm, a row where one digit could explain the difference | "We could not be sure of the figures on page {page}, row {row}, so we left it out.", or "line {line}" where no row number is printed                                                                      |
| The same, where the page is all that is known                         | "We could not be sure of the figures on page {page}, so we left it out."                                                                                                                                  |
| Could not check, a figure that fits no column                         | "A figure on the row belongs to no column that we know."                                                                                                                                                  |
| Every line, a figure that was worked out                              | "{Figure} worked out from the total. We read {read}.", or "We could not read it." where nothing was read                                                                                                  |
| The totals, a figure that was worked out                              | "Worked out from the other figures. We read {read}.", or "We could not read it."                                                                                                                          |
| On a point about a total that was worked out                          | "{Total}: worked out from the other figures. We read {read}."                                                                                                                                             |
| Under "What we could not confirm"                                     | "These are left out of the points above." The approved sentence goes on with ", the letters and the summary". It comes back in full with F6                                                               |
| Every line, a row that was read twice                                 | "One row here was read twice, so it is counted once."                                                                                                                                                     |
| Above the points, on a bill with PDF and photo pages                  | "Some pages of this bill were read from photos. Points from those pages say "Worth asking"."                                                                                                              |

- **Options:** (a) these; (b) your own words.
- **Choice:** (a). They name a place, not a mistake by anyone. "Worked out from the other figures" is not the approved "worked out from the total", because a total can be worked out from rows, a percentage or receipts.
- **What a family would see with (b):** only other words.
- **Change:** small.
- **Status:** answered by the founder on 30 December 2026: (a), use these sentences.

## Q2. A bill that is partly PDF and partly photo: does it get points?

F3 Q1 said no. Your F5 request asks what F5 replaces there.

- **Options:** (a) yes, by the rules for photos; (b) no points until the photo test has been passed.
- **Choice:** (a), because the design says "in a mixed bill, each finding follows its weakest page". **It shows a family more than (b).** Every point that uses a photo figure says "Worth asking".
- **Not changed:** a PDF page whose text could not be used still turns off every point, as you decided on 30 December 2026.
- **What a family would see with (b):** the sentence of F3, "We cannot check a bill that mixes PDF and photo pages yet."
- **Files:** `canCheck` in `packages/core/src/checks/input.ts` and its tests. **Change:** small.
- **Status:** answered by the founder on 30 December 2026: (a), keep it.

## Q3. When a money rule works out a figure, is it trusted?

- **Options:** (a) only if every figure it used was itself trusted; (b) always, as the design's table of trust levels can be read.
- **Choice:** (a). With (b), one reader's misread quantity and rate could prove a wrong amount. With (a) the figure is still shown as worked out, and the row is looked at again.
- **What a family would see with (b):** a few more points, and fewer rows under "could not confirm". Also a small chance of a wrong one.
- **Files:** `packages/core/src/photo/money.ts` and its tests. **Change:** small.
- **Status:** answered by the founder on 30 December 2026: (a), keep it.

## Q4. An amount does not fit quantity × rate, and the group is wrong by exactly that much. Correct it, or ask AI once more?

- **Options:** (a) correct it by M1, marked "worked out from the total"; (b) always ask AI first.
- **First choice:** (a), the order in the design. The printed total proves which amount was charged. `confirm` is used when the group does not add up in some other way.
- **What a family would see with (b):** the same after AI has answered. Without AI, an amount that was read too high would be under "could not confirm".
- **As built now:** the amount stays as it was read, and counts as doubtful, until AI has read it. No point rests on it or on the sum of its group. If it begins to wait after the cut-out of its page was used, it gets a look of its own. Then the line is corrected as in (a). If AI does not answer or cannot read the amount, nothing is corrected and what depends on it is under "could not confirm". This also holds for an amount that was read too low, because the sum of its group could otherwise give a wrong point.
- **Files:** `afterAi` in `packages/core/src/photo/money.ts`. **Change:** medium.
- **Status:** answered by the founder on 30 December 2026: (b), always ask AI first. Built on the same day.

## Q5. A point on one page depends on words on another page that is a doubtful photo. Is it shown?

Example: a medicine is charged on a PDF page. A photo page has a line that one reader reads as a return of it, and the other does not.

- **Options:** (a) no, a point must hold under each reader's version of the doubtful rows; (b) yes, only the figures the point itself uses have to be trusted, as the design says for PDF pages.
- **Choice:** (a). It shows less. With (b), a correct bill could get a point because a photo row was misread.
- **What a family would see with (b):** a few more points on bills that have both kinds of page.
- **Files:** `packages/core/src/photo/versions.ts`. **Change:** small.
- **Status:** answered by the founder on 30 December 2026: (a), keep it.

## Q6. Only one reader found the MRP of a row. Is the row always listed under "could not confirm"?

- **Options:** (a) only if that MRP is below the rate, so that a point is possible; (b) always.
- **Choice:** (a). On a poor photo, one reader misses the MRP of many rows. With (b) the list would be long, and hide what matters.
- **What a family would see with (b):** many more lines in that list, for prices that look right.
- **Files:** `packages/core/src/photo/versions.ts`. **Change:** small.
- **Status:** answered by the founder on 30 December 2026: (a), keep it.

## Q7. When is a doubtful row listed under "could not confirm"?

- **Options:** (a) if any mix of its readings would make a point; (b) only if the value shown in the list would make one; (c) every doubtful row.
- **Choice:** (a). (b) can stay silent about a real error. (c) lists rows that no point could rest on, and the design says not to.
- **What a family would see:** with (b) a shorter list, with (c) a longer one.
- **What is still not named:** three or more misreads that act together on one bill. In 24,000 random made-up bills with about ten times the measured mistakes, read by the phone alone, about 50 of 23,600 planted errors were neither shown nor named. No point was wrong. The rows themselves still count as doubtful, so AI is asked about them.
- **Files:** `packages/core/src/photo/versions.ts`. **Change:** small.
- **Status:** answered by the founder on 30 December 2026: (a), keep it.

## Q8. More than 40% of a page is doubtful, and AI cannot help. What is the page?

The design gives two answers: two files say "read", two say "not read".

- **Options:** (a) "read"; (b) "partly read"; (c) "not read".
- **Choice:** (b), as F2 does for a page with a missing row. Its lines are shown. Checks that need every page, such as the total of the bill and the advances, do not run, and a clearer photo is offered.
- **What a family would see:** with (a) also points about the totals of such a bill, with (c) none of the lines of that page.
- **Files:** `statusOf` in `packages/core/src/reading.ts`. **Change:** small.
- **Status:** answered by the founder on 30 December 2026: (b), partly read. Keep it.

## Q9. An amount looks one digit wrong, and there is no total to test it against. Is the point shown?

- **Options:** (a) only after AI has read the same amount once more; (b) shown at once.
- **Choice:** (a). Without a total, a shared misread by both readers cannot be told from a billing error.
- **What a family would see with (b):** the same points when AI is not available, instead of "could not confirm".
- **Files:** `packages/core/src/photo/guard.ts`. **Change:** small.
- **Status:** answered by the founder on 30 December 2026: (a), keep it.

## Q10. How many possible points does the first look show while rows are read again?

- **Options:** (a) the first three, as in the mockup; (b) all; (c) only those already proven.
- **Choice:** (a). Some of them can go away, and "This may change" stands above them.
- **What a family would see:** with (b) a longer list that may shrink, with (c) fewer, and none that disappear.
- **Files:** one number in `packages/core/src/data/reading.json`. **Change:** small.
- **Status:** answered by the founder on 30 December 2026: (a), keep it.

## Q11. AI read a whole page alone, and does not say whether there is a tax column. What then?

- **Options:** (a) treat the tax as unknown: a row that is dearer than quantity × rate by up to 28% is "could not check"; (b) trust that there is none; (c) add a field to AI's answer.
- **Choice:** (a), the same rule as F3 Q21 for columns that cannot be added up. (c) changes the format that F8 tests, so it is noted for F8.
- **What a family would see with (b):** a point on a correct bill whose tax column AI left out.
- **What it costs:** measured with a made-up AI that makes no mistake and reads every page first (`ai_first`). 113 of 160 real errors are shown. The other 47 are all in the five checks that have to know what AI left out: CAL-01, CAL-02, CAL-03, CAL-06 and CAL-07. Each says why it could not check. With the phone first, as the app is set today, this touches only pages that AI reads whole.
- **What would bring them back:** (c), a field in which AI says which columns and lines of payment it saw. That is best decided before the AI trial in F8, because the trial would test the new format.
- **Files:** `packages/core/src/checks/input.ts`. **Change:** small for (a) or (b), large for (c).
- **Status:** answered by the founder on 30 December 2026: (a), keep it.

## Q12. How often does AI repeat its own misread, for the simulation?

- **Options:** (a) 30% for one AI, and 30% shared by two; (b) another rate.
- **Choice:** (a), the most the design allows ("at most 30% of the time"). With two AIs, the first one repeats 60% of its own misreads, as in the design. The results at 20%, 40% and 60% are reported beside it. F8 measures the real rate.
- **What came out:** with the phone first, the rate makes no difference. With AI first and two AIs, "Worth asking" is right 70.0% of the time at a rate of 60%, below the target of 75%. All other rates pass. The table is in "Results of Stage 7" of [F5-trust-a-photo.md](F5-trust-a-photo.md).
- **What a family would see:** nothing.
- **Files:** one line in the simulation. **Change:** small.
- **Status:** answered by the founder on 30 December 2026: (a), keep it.

## Q13. What does "2 of 7 done" count?

- **Options:** (a) rows, totals and dates that are asked about; (b) requests; (c) rows only.
- **Choice:** (a). A family thinks in things on the bill, not in requests. A total counts as one, and so do the stay dates.
- **Files:** `packages/core/src/photo/evidence.ts`. **Change:** small.
- **Status:** answered by the founder on 30 December 2026: (a), keep it.

## Q14. A payment, a second tax line or a part discount seen by only one phone reader. Does it count?

- **Options:** (a) yes, either reader is enough to hold a check back; (b) only if both saw it.
- **Choice:** (a). It can only make a check silent, never make a point.
- **Files:** `packages/core/src/photo/as-read.ts`. **Change:** small.
- **Status:** answered by the founder on 30 December 2026: (a), keep it.

## Q15. Is an old photo bill, saved on the phone before this version, checked?

- **Options:** (a) no, it keeps the F2 screen; (b) it is read again.
- **Choice:** (a). It lacks what the checks need. A bill lives on the phone for one visit only, so almost nobody has one.
- **Files:** `canCheck` in `packages/core/src/checks/input.ts`. **Change:** small.
- **Status:** answered by the founder on 30 December 2026: (a), keep it.

## Q16. A family corrects a line, and "Try again" then reads that line differently. Which counts?

- **Options:** (a) the correction is dropped, as in F3 when a page is read again; (b) the correction stays.
- **Choice:** (a), close to F3, which drops it when the whole page is read again. If the line is read the same, the correction stays. The design says that the family's figure "wins", which speaks for (b).
- **What a family would see with (b):** their own figure, beside a newer reading.
- **Files:** `fixedRows` in `packages/core/src/photo/whole-bill.ts`. **Change:** small.
- **Status:** answered by the founder on 30 December 2026: (a), keep it.

## Q17. A discount or tax on one line was seen by one phone reader only. Is the line looked at again?

The design's table of what is asked again does not name the discount or tax of a line.

- **Options:** (a) yes, if a possible point rests on it; (b) no, the point stays under "could not confirm".
- **Choice:** (a). One more look can settle it, and a line without a possible point still starts none.
- **What a family would see with (b):** a few more lines under "could not confirm", also when AI is available.
- **Files:** `others` in `packages/core/src/photo/evidence.ts`, tested in `third-review.test.ts` (14). **Change:** small.
- **Status:** answered by the founder on 30 December 2026: (a), keep it.

## Never assumed

What needed the founder and was left out.

- **A PDF page whose text could not be used** still turns off every point. The design would check it as a photo. That is a recorded answer, so it was not changed.

## Q18. A family corrects a line or the dates, and another row then becomes doubtful. Is it read again?

- **Options:** (a) only if they tap "Try again"; (b) at once, by itself.
- **Choice:** (a). The bill check stays as it is, and nothing is sent that they did not ask for. The box "Some rows could not be checked" stands above the points, with "Try again".
- **What a family would see with (b):** the first look would open again by itself after a correction.
- **Files:** `correct` and `keepOnResult` in `apps/web/lib/check/check.ts`. **Change:** small.
- **Status:** answered by the founder on 30 December 2026: (a), keep it.

## Q19. A bill has used all its looks, and doubtful rows are left. What is said?

- **Options:** (a) the box for a look that failed, "Some rows could not be checked", without "Try again"; (b) a new sentence about the limit.
- **Choice:** (a). The box is approved, and the family can do nothing about a limit of ours.
- **What a family would see with (b):** one more reason, in new words.
- **Files:** `LooksFailed` in `apps/web/components/check/second-look.tsx`. **Change:** small.
- **Status:** answered by the founder on 30 December 2026: (a), keep it.

## Q20. After a reload, a doubtful row stands in a scanned PDF with a password. Is the password asked for again?

- **Options:** (a) yes, once, as for a page that is not read yet; (b) no, the row stays under "could not confirm" until "Try again".
- **Choice:** (a). The password is never saved, and the row cannot be looked at without it. "No" is not counted as a failure, and "Try again" asks once more.
- **What a family would see with (b):** no question, and a few points fewer until they tap "Try again".
- **Files:** `lookAgain` in `apps/web/lib/readers/run-bill.ts`. **Change:** small.
- **Status:** answered by the founder on 30 December 2026: (a), keep it.

## Q21. Two photos look like the same page. What is checked?

A page that was photographed twice would make every charge on it look like a repeat. Two photos are never read exactly alike, so the rule from F3 for two equal pages did not catch it.

- **Options:** (a) nothing is checked, and it says that two pages are the same, as for two equal pages today; (b) only the check for repeated charges is left out; (c) the family is asked, which is a story of F4.
- **Choice:** (a) until F4 asks. Two pages count as the same if 8 of 10 rows agree in date, amount and name. On a short page one row can differ, but only if that row can be the same line misread, and a date or row number agrees on the others. So two days with the same two services stay two pages.
- **What a family would see with (b):** the points of the other checks. Sums and totals over both pages would still be wrong.
- **Files:** `arePhotosOfOnePage` in `packages/core/src/checks/input.ts`. **Change:** small.
- **Status:** answered by the founder on 30 December 2026: (a), keep it.
