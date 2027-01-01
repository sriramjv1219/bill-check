# F4 open questions

Written while the founder was away, on 31 December 2026. Each is to be built the way Claude would recommend. If two choices are equally good, the one that asks a family less and claims less is taken. The questions that matter most to families come first. **The founder answered all of them on 1 January 2027.** Q17 and Q20 were decided differently, and are built.

Files under `packages/core/src/pages/`, `page-question.tsx` and the setting `rowsForAPage` are new with F4. "Small" means one setting, sentence or function. "Medium" means one function and several tests. "Large" means more than one part of the app.

## Q1. Are these new sentences right?

Sentences from the approved mockup and design are used as they are. These are new. All are in `packages/core/src/wording/`, most in `pages.ts`, so a change is one line there.

| Where                                        | Sentence                                                                                                             |
| -------------------------------------------- | -------------------------------------------------------------------------------------------------------------------- |
| Missing page, several                        | "Pages {pages} seem to be missing"                                                                                   |
| Missing page, the bill prints no "of N"      | "The bill says "Page 2", and the next page we have says "Page 4"."                                                   |
| Missing first page                           | "The bill says "Page 2 of 6", and we do not have page 1."                                                            |
| Missing last page                            | "The bill says "Page 4 of 6", and it is the last page we have."                                                      |
| Missing page, several, button                | "Add pages {pages}", "I do not have them"                                                                            |
| Missing page, found by row numbers           | "A page seems to be missing after page {page}"                                                                       |
| The same, below it                           | "The rows go from {last} to {next}, so some rows are not here."                                                      |
| The same, buttons                            | "Add the page", "I do not have it"                                                                                   |
| Summary bill, the second button              | "Continue without it"                                                                                                |
| Missing page, several, below the line        | "You can add them now. If you do not have them, we will check the other pages and tell you what we could not check." |
| Two bills, pages that are not side by side   | "Pages {pages}", such as "Pages 1, 3 and 4"                                                                          |
| Summary bill, instead of the letter sentence | "Hospitals can give an itemised bill. It lists every charge on its own line. You can ask the billing desk for one."  |
| Order question, the two choices              | "Page {page}" above "This one"                                                                                       |
| Added page not read, on the result           | the approved "Page {page} could not be read."                                                                        |

- **Options:** (a) these; (b) your own words.
- **Choice:** (a). They name what was seen, and blame nobody.
- **What a family would see with (b):** only other words.
- **Change:** small.
- **Status:** confirmed by the founder, 1 January 2027: (a).

## Q2. When do two different bill numbers mean two bills?

- **Options:** (a) if two sure numbers differ by more than one character. The design says "more than one digit"; numbers hold letters too, so a changed, added or lost character counts; (b) any difference.
- **Choice:** (a). A number that is one character apart is usually a misread. It also means that bills numbered one after the other, such as F/1041 and F/1042, are **not** seen as two bills. A page with two different bill numbers on it counts as having none.
- **What a family would see with (b):** the question for consecutive numbers, and now and then for one bill with a misread number.
- **Files:** `packages/core/src/pages/two-bills.ts` and its tests. **Tests:** `packages/core/src/pages/two-bills.test.ts` (new). **Change:** small.
- **Status:** confirmed by the founder, 1 January 2027: (a).

## Q3. Page numbers start again at 1 after a final total. Is that two bills?

- **Options:** (a) only if the part after the restart has a final total of its own that can be compared with the first one (gross with gross, net with net) and is none of its totals, section totals or rows, its first page is no copy of an earlier one, and the bill numbers do not say it is one bill; (b) every restart after a final total, as the design says.
- **Choice:** (a). An annexure with the details often follows the summary and starts again at page 1. With (b) such a complete bill would be asked about.
- **What a family would see with (b):** the question on bills with an annexure, and on a second bill that has no total.
- **Files:** `packages/core/src/pages/two-bills.ts`. **Tests:** `packages/core/src/pages/two-bills.test.ts` (new). **Change:** small.
- **Status:** confirmed by the founder, 1 January 2027: (a).

## Q4. How alike must two pages be to ask which to keep?

Your request says to keep the more careful rule of F5.

- **Options:** (a) the F5 rule: exactly alike, or for photos 8 of 10 rows in date, amount and name, with the short-page rule; (b) the design's 80% of rows.
- **Choice:** (a). Two days with the same services stay two pages.
- **What a family would see with (b):** the question for pages that only look similar.
- **Files:** `arePhotosOfOnePage` in `packages/core/src/checks/input.ts`. **Tests:** `packages/core/src/pages/same-page.test.ts` (new). **Change:** small.
- **Status:** confirmed by the founder, 1 January 2027: (a).

## Q5. The family says "They are different pages". How strongly are points worded?

- **Options:** (a) as for any pages; (b) "Worth asking" at most for points with a row of those pages.
- **Choice:** (a), as the design says "keeps both". A wrong answer makes repeated charges show, and those are questions.
- **What a family would see with (b):** softer wording on those points.
- **Files:** `packages/core/src/checks/input.ts`. **Tests:** `packages/core/src/pages/same-page.test.ts` (new). **Change:** medium.
- **Status:** confirmed by the founder, 1 January 2027: (a).

## Q6. How far must row numbers jump to mean a missing page?

- **Options:** (a) at least 5 numbers, between two read pages, and only with no printed page numbers; (b) any jump.
- **Choice:** (a). One or two missing numbers are usually a row that was not read, or a line the hospital took out. That row is already "could not check".
- **What a family would see with (b):** a question about a missing page for one skipped number.
- **Files:** `rowsForAPage` in `packages/core/src/data/reading.json`. **Tests:** `packages/core/src/pages/missing-page.test.ts` (new). **Change:** small.
- **Status:** confirmed by the founder, 1 January 2027: (a).

## Q7. When is the family asked about the order?

The design says to ask "only if neither is printed and sections do not continue". Many complete bills print neither.

- **Options:** (a) only if a page with item rows, the final total and no stay dates stands before every page with stay dates, of which there is at least one, and no section goes on from page to page, which shows that the order is off; (b) whenever neither is printed and no section goes on from page to page.
- **Choice:** (a). With (b) a complete bill, added in order, could be asked. With (a) a bill whose middle pages are mixed up is not noticed, and a section heading that goes on over the pages can then be wrong, as it can be today: a row under the wrong section can give a wrong point about a section total.
- **What a family would see with (b):** the question on many bills without page numbers.
- **Files:** `packages/core/src/pages/order.ts`. **Tests:** `packages/core/src/pages/order.test.ts` (new). **Change:** small.
- **Status:** confirmed by the founder, 1 January 2027: (a).

## Q8. A summary bill: what is offered until F6 writes the letter?

- **Options:** (a) the explanation, "I have the itemised bill" and "Continue without it"; (b) a button to a letter that does not exist yet.
- **Choice:** (a). Your request says not to show a button that leads nowhere.
- **What a family would see with (b):** "See the request letter", leading to nothing.
- **Files:** `apps/web/components/check/page-question.tsx`. **Tests:** `packages/core/src/pages/summary.test.ts` (new). **Change:** small, once F6 exists.
- **Status:** confirmed by the founder, 1 January 2027: (a).

## Q9. What is a summary bill?

The design says "if no row has a quantity or rate".

- **Options:** (a) also: any rows are named like sections, and at least two section totals are printed; (b) only the design's words.
- **Choice:** (a). With (b), a complete bill that prints only names and amounts would be called a summary.
- **What a family would see with (b):** "This looks like a summary bill" on such a bill.
- **Files:** `packages/core/src/pages/summary.ts`. **Tests:** `packages/core/src/pages/summary.test.ts` (new). **Change:** small.
- **Status:** confirmed by the founder, 1 January 2027: (a).

## Q10. An added page cannot be read. What is the result?

- **Options:** (a) the points of the other pages stay as they were, and the page is named as not read; (b) the bill counts it as a page with a gap, and checks that need every page stop.
- **Choice:** (a), "the old result stays". A page that was in the bill from the start still counts as (b), as before. An added page that was only partly read is kept out of the checks in the same way.
- **What a family would see with (b):** fewer points after adding a page that failed.
- **Files:** `isCounted` in `packages/core/src/reading.ts`. **Tests:** `apps/web/components/check/page-question.test.tsx` (S64.4). **Change:** small.
- **Status:** confirmed by the founder, 1 January 2027: (a).

## Q11. A page is removed. What are the other pages called?

- **Options:** (a) the pages that are left are numbered from 1 again; (b) each keeps its number.
- **Choice:** (a), as after removing a file today. Points, marks and corrections stay with their page.
- **What a family would see with (b):** a bill with pages 1, 3 and 4.
- **Files:** `placesOf` in `apps/web/lib/check/reading.ts`. **Tests:** `packages/core/src/pages/view.test.ts` (new). **Change:** medium.
- **Status:** confirmed by the founder, 1 January 2027: (a).

## Q12. When is "Is every page here?" asked?

- **Options:** (a) only when every page and every figure concerned was read surely, and the total is the gross or a section total; (b) whenever a total is higher than the rows and nothing proves the pages, as the design says.
- **Choice:** (a). A doubtful or unread row can make a complete bill look short. A complete bill with a real error in its total, and nothing to prove its pages, is still asked: that is the case FR4.13 is for. If the figures are doubtful, it is asked only after the second looks.
- **What a family would see with (b):** the question on complete bills with a doubtful row.
- **Files and tests:** `packages/core/src/pages/every-page.ts` and its test. "Sure" is decided by judging the bill as it would be after "Yes": it is asked only if that shows a point about a total.
- **Change:** small.
- **Status:** confirmed by the founder, 1 January 2027: (a).

## Q13. Which bill does a page without a bill number belong to?

- **Options:** (a) to the numbered page before it, else the first after it; (b) stay silent about two bills if any page has no number.
- **Choice:** (a). The number is usually printed on the first page only.
- **What a family would see with (b):** almost no question about two bills.
- **Files and tests:** `packages/core/src/pages/two-bills.ts` and its test.
- **Change:** small.
- **Status:** confirmed by the founder, 1 January 2027: (a).

## Q14. An annexure or pharmacy bill has a number of its own. Is it another bill?

- **Options:** (a) yes, ask, as the design says; the family can say "These are one bill"; (b) ask only if the two hospital names or stay dates also differ.
- **Choice:** (a). It is the design's rule, and one button keeps everything. It can ask about a complete bill that has such an annexure.
- **What a family would see with (b):** no question for annexures, and none for two bills of one stay.
- **Files and tests:** `packages/core/src/pages/two-bills.ts` and its test.
- **Change:** medium.
- **Status:** confirmed by the founder, 1 January 2027: (a).

## Q15. A page with only totals or receipts is there twice. Is that asked?

- **Options:** (a) no, pages without rows are not compared; (b) ask if their totals and receipts are exactly alike.
- **Choice:** (a). A summary at the front and the totals at the end often show the same figures on a complete bill. A doubled receipts page is then not noticed.
- **What a family would see with (b):** the question, also on some complete bills with a summary page.
- **Files and tests:** `packages/core/src/pages/same-page.ts` and its test.
- **Change:** small.
- **Status:** confirmed by the founder, 1 January 2027: (a).

## Q16. Do kept or removed pages count when we ask whether every page is here?

- **Options:** (a) no: a kept or removed page never counts against the page numbers, "of N" or the one-PDF proof, though the sure printed number of a kept or "not a bill" page counts as present, while the pages of another bill count for nothing; (b) every page counts in full.
- **Choice:** (a). "No other check is held back".
- **What a family would see with (b):** a bill with a kept cover letter is not proven complete, and can be asked about.
- **Files and tests:** `packages/core/src/checks/input.ts` and its tests.
- **Change:** medium.
- **Status:** confirmed by the founder, 1 January 2027: (a).

## Q17. One page could not be read. Is a missing page still named?

- **Options:** (a) no, not while any page is unread; (b) yes, if the other numbers show it.
- **Choice:** (a). The unread page can be the one that seems to be missing.
- **What a family would see with (b):** a question naming a page that is there.
- **Files and tests:** `packages/core/src/pages/missing-page.ts` and its test.
- **Change:** small.
- **Status:** decided by the founder, 1 January 2027: (b), name the missing page even when a page is unread. Built for printed page numbers; a jump in row numbers still says nothing while a page is unread. The founder also approved the sentence for this case: "We could not read every page you added…".

## Q18. A figure is still doubtful. When is "Is every page here?" asked?

- **Options:** (a) after the second looks have ended, when the family goes on from the first look; (b) before them, as the design orders it.
- **Choice:** (a). Before them, a misread amount could bring the question on a complete bill. The second looks may then be spent on a bill with a page missing.
- **What a family would see with (b):** the question a little earlier, also on some complete bills with a doubtful amount.
- **Files and tests:** `packages/core/src/pages/every-page.ts` and its test.
- **Change:** medium.
- **Status:** confirmed by the founder, 1 January 2027: (a).

## Q19. When can pages be added while doubtful rows are looked at again?

- **Options:** (a) "Add more pages" waits until the second looks have ended, as "See the bill check" does; (b) it works during them.
- **Choice:** (a). The looks go on undisturbed, and nothing is read twice.
- **What a family would see with (b):** the button a few seconds earlier.
- **Files and tests:** `addMorePages` in `apps/web/lib/check/check.ts`, `first-look.tsx`. **Change:** medium.
- **Status:** confirmed by the founder, 1 January 2027: (a).

## Q20. The start page is about 3 KB over its limit (a test fails)

- **What happens:** S34.4 allows 300 KB of JavaScript on every page. The start page was 295 KB before F4 and is about 303 KB with it (302,419 and 310,758 bytes as the test counts them; the limit is 307,200). `/check` passes. The test is left as it is and reported as failing.
- **Why:** the menu and the idle timer on every page hold the whole check, so everything a check needs is on the start page. F4 added code to it.
- **Tried:** loading the page rules with the item list (saved about 4 KB), moving the new sentences with them, loading the question screen when a bill is added, marking the core package free of side effects (made it bigger), loading the correction forms on a tap (no change).
- **Options:** (a) change the menu and the timer to load the check only once one is begun, so the start page is far under the limit again; (b) raise the limit. **Recommended: (a)**, as a change of its own, because it touches how every page starts.
- **What a family would see:** with 3 KB, nothing to notice.
- **Change:** large for (a).
- **Status:** decided by the founder, 1 January 2027: raise the limit, for the start page only. Done: 310 KB.

## Never assumed

What needed the founder and was left out.

- **The made-up bills of `more.py`, `checks.py` and `photos.py`.** This checkout has none of them, and making them needs `uv`, which is not installed and would have to be downloaded with Python packages. That was not done. The first 60 bills were copied from `../test-bills/bills`. Every earlier test that needs the other three sets fails here and is reported as failing. To run them: install [uv](https://docs.astral.sh/uv/), then `npm run test-bills`.
