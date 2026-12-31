# F4 open questions

Written while the founder was away, on 31 December 2026. Each is decided the way Claude would recommend. If two choices are equally good, the one that asks a family less and claims less is taken. The questions that matter most to families come first. **None of them has been seen by the founder.**

"Small" means one setting, sentence or function. "Medium" means one function and several tests. "Large" means more than one part of the app.

## Q1. Are these new sentences right?

Sentences from the approved mockup and design are used as they are. These are new. All are in `packages/core/src/wording/`, so a change is one line there and in `wording.test.ts`.

| Where                                        | Sentence                                                                                                            |
| -------------------------------------------- | ------------------------------------------------------------------------------------------------------------------- |
| Missing page, several                        | "Pages {pages} seem to be missing"                                                                                  |
| Missing page, the bill prints no "of N"      | "The bill says "Page 2", and the next page we have says "Page 4"."                                                  |
| Missing first page                           | "The bill says "Page 2 of 6", and we do not have page 1."                                                           |
| Missing last page                            | "The bill says "Page 4 of 6", and it is the last page we have."                                                     |
| Missing page, several, button                | "Add pages {pages}", "I do not have them"                                                                           |
| Missing page, found by row numbers           | "A page seems to be missing after page {page}"                                                                      |
| The same, below it                           | "The rows go from {last} to {next}, so some rows are not here."                                                     |
| The same, buttons                            | "Add the page", "I do not have it"                                                                                  |
| Summary bill, instead of the letter sentence | "Hospitals can give an itemised bill. It lists every charge on its own line. You can ask the billing desk for one." |
| Order question, the two choices              | "Page {page} comes first" (spoken for "This one")                                                                   |
| Added page not read, on the result           | the approved "Page {page} could not be read."                                                                       |

- **Options:** (a) these; (b) your own words.
- **Choice:** (a). They name what was seen, and blame nobody.
- **What a family would see with (b):** only other words.
- **Change:** small.
- **Status:** assumed, waiting for the founder.

## Q2. When do two different bill numbers mean two bills?

- **Options:** (a) if two sure numbers differ by more than one character, as the design says; (b) any difference.
- **Choice:** (a). A number that one character apart is usually a misread. It also means that bills numbered one after the other, such as F/1041 and F/1042, are **not** seen as two bills. A page with two different bill numbers on it counts as having none.
- **What a family would see with (b):** the question for consecutive numbers, and now and then for one bill with a misread number.
- **Files:** `packages/core/src/pages/two-bills.ts` and its tests. **Change:** small.
- **Status:** assumed, waiting for the founder.

## Q3. Page numbers start again at 1 after a final total. Is that two bills?

- **Options:** (a) only if the part after the restart has a final total of its own, and the bill numbers do not say it is one bill; (b) every restart after a final total, as the design says.
- **Choice:** (a). An annexure with the details often follows the summary and starts again at page 1. With (b) such a complete bill would be asked about.
- **What a family would see with (b):** the question on bills with an annexure, and on a second bill that has no total.
- **Files:** `packages/core/src/pages/two-bills.ts`. **Change:** small.
- **Status:** assumed, waiting for the founder.

## Q4. How alike must two pages be to ask which to keep?

Your request says to keep the more careful rule of F5.

- **Options:** (a) the F5 rule: exactly alike, or for photos 8 of 10 rows in date, amount and name, with the short-page rule; (b) the design's 80% of rows.
- **Choice:** (a). Two days with the same services stay two pages.
- **What a family would see with (b):** the question for pages that only look similar.
- **Files:** `arePhotosOfOnePage` in `packages/core/src/checks/input.ts`. **Change:** small.
- **Status:** assumed, waiting for the founder.

## Q5. The family says "They are different pages". How strongly are points worded?

- **Options:** (a) as for any pages; (b) "Worth asking" at most for points with a row of those pages.
- **Choice:** (a), as the design says "keeps both". A wrong answer makes repeated charges show, and those are questions.
- **What a family would see with (b):** softer wording on those points.
- **Files:** `packages/core/src/checks/input.ts`. **Change:** medium.
- **Status:** assumed, waiting for the founder.

## Q6. How far must row numbers jump to mean a missing page?

- **Options:** (a) at least 5 numbers, between two read pages, and only with no printed page numbers; (b) any jump.
- **Choice:** (a). One or two missing numbers are usually a row that was not read, or a line the hospital took out. That row is already "could not check".
- **What a family would see with (b):** a question about a missing page for one skipped number.
- **Files:** `rowsForAPage` in `packages/core/src/data/reading.json`. **Change:** small.
- **Status:** assumed, waiting for the founder.

## Q7. When is the family asked about the order?

The design says to ask "only if neither is printed and sections do not continue". Many complete bills print neither.

- **Options:** (a) only if the page with the final total stands before the page with the stay dates, which shows that the order is off; (b) whenever neither is printed and no section goes on from page to page.
- **Choice:** (a). With (b) a complete bill, added in order, could be asked. With (a) a bill whose middle pages are mixed up is not noticed, and no check depends on their order except row numbers, which it has not.
- **What a family would see with (b):** the question on many bills without page numbers.
- **Files:** `packages/core/src/pages/order.ts`. **Change:** small.
- **Status:** assumed, waiting for the founder.

## Q8. A summary bill: what is offered until F6 writes the letter?

- **Options:** (a) the explanation, "I have the itemised bill" and "Continue without it"; (b) a button to a letter that does not exist yet.
- **Choice:** (a). Your request says not to show a button that leads nowhere.
- **What a family would see with (b):** "See the request letter", leading to nothing.
- **Files:** `apps/web/components/check/page-question.tsx`. **Change:** small, once F6 exists.
- **Status:** assumed, waiting for the founder.

## Q9. What is a summary bill?

The design says "if no row has a quantity or rate".

- **Options:** (a) also: any rows are named like sections, and at least two section totals are printed; (b) only the design's words.
- **Choice:** (a). With (b), a complete bill that prints only names and amounts would be called a summary.
- **What a family would see with (b):** "This looks like a summary bill" on such a bill.
- **Files:** `packages/core/src/pages/summary.ts`. **Change:** small.
- **Status:** assumed, waiting for the founder.

## Q10. An added page cannot be read. What is the result?

- **Options:** (a) the points of the other pages stay as they were, and the page is named as not read; (b) the bill counts it as a page with a gap, and checks that need every page stop.
- **Choice:** (a), "the old result stays". A page that was in the bill from the start still counts as (b), as before.
- **What a family would see with (b):** fewer points after adding a page that failed.
- **Files:** `packages/core/src/pages/view.ts`. **Change:** small.
- **Status:** assumed, waiting for the founder.

## Q11. A page is removed. What are the other pages called?

- **Options:** (a) the pages that are left are numbered from 1 again; (b) each keeps its number.
- **Choice:** (a), as after removing a file today. Points, marks and corrections stay with their page.
- **What a family would see with (b):** a bill with pages 1, 3 and 4.
- **Files:** `placesOf` in `apps/web/lib/check/reading.ts`. **Change:** medium.
- **Status:** assumed, waiting for the founder.

## Never assumed

What needed the founder and was left out.

Nothing yet.
