# F4. Sort out page problems

Status: written while the founder was away, waiting for approval.
Date: 31 December 2026

Sources: the feature plan (F4), the approved mockup, the version 4 design (mainly `05-screens-phone-failures.md` "Page problems" and `01-reading.md` "Is every page here?") and the PRD, all outside this repository. Where they differ, follow "If two documents disagree" in `design-v4/README.md`. This feature builds on [F2](F2-add-a-bill.md), [F3](F3-see-what-to-question.md) and [F5](F5-trust-a-photo.md). Every choice the founder has not seen is a numbered question in [F4-open-questions.md](F4-open-questions.md), with all new sentences together under Q1.

## Feature description

**What it is.** After the pages are read, the app looks for something wrong with the pages: a page that is missing, here twice, out of order or of another bill, a summary bill, or a page that is no bill. Only then does it ask. A page can also be added later.

**Who it is for.** Families who photograph a bill in a hurry, or hold only a part of it.

**Why it matters.** A missing or repeated page makes a correct bill look wrong. A question about pages on a complete bill is a bug: if the app is not sure, it stays silent and treats the pages as not proven complete.

**What a family sees**

1. Nothing new, for a complete bill.
2. Otherwise one question at a time, before the first look: two bills, the same page twice, a missing page, the order, a summary bill, a page that is not a bill, a page that is hard to read. Every question has a way to continue.
3. "Is every page of the bill here?", at most once, only when a total is higher than its lines and nothing proves that all pages are here.
4. "Add more pages" on the first look and the bill check. The result stays until the new one is ready.

**Not in F4**

| Left out                                             | Comes with          |
| ---------------------------------------------------- | ------------------- |
| The itemised bill request letter and its button (Q8) | F6                  |
| Counting answers without names                       | F7                  |
| Page questions on a real phone and real photos       | The postponed tests |

## Words used here

- **Page:** a photo or one page of a PDF. The page numbers that the app shows are its own, in the order of the bill. A **printed number** is what the page says, such as "Page 2 of 6".
- **Sure:** a bill number, page number or row number copied from PDF text, or the same in two readings. Only a sure number raises or answers a question. For a photo's bill number this comparison is new: the two readers of the phone, or AI and one of them.
- **Read page:** every row of it was seen. A page that is not read (failed, skipped, waiting for AI, partly read) is never the subject of a page question, except "hard to read".
- **Removed:** left out by an answer: the other bill's pages, the copy of a page, or "Remove page 6". It has no rows, totals, points or marks, nothing of it is sent after the answer (no second look, retry, "Try again" or "Read the remaining pages"), and it stays counted in the page allowance. It may have been sent once before the answer, when the whole page was read. A page left out as hard to read ("Continue without page 4") is **not** removed: it stays a page that was not read, and checks that need it say "could not check".
- **Bill page:** a page that is neither removed nor kept as "not a bill". Whether every page is here, and the order, are worked out over bill pages only.
- **Final total:** a printed gross or net amount of the whole bill.

## How to read the stories

Each story has criteria (S55.1) that a test names. "Bill" always means a made-up bill. The last F5 story is S54. A1 to A9 are the acceptance criteria of the feature plan, in its order.

## S55. Be asked about pages only when something is wrong

- **S55.1** Every complete single bill in `test-bills` brings no question about pages, as PDF text and with what the readers of the phone really saw (`readings.json.gz`, `photo-readings.json.gz`) (A1). The one exception is named in S63.2.
- **S55.2** Questions come after the first reading and before the first look (for a bill of PDF text only, before the bill check), one at a time, in this order: two bills, same page twice, missing page, wrong order, summary bill, not a bill, page hard to read, and last "Is every page here?" (which can come later, S63.6). Pages are sorted without a question (S59.1, S59.2) after the removals and before a missing page is looked for. Each problem is a function of its own.
- **S55.3** An answer is kept on the phone. After a reload the same open question is shown, and an answered one does not come back.
- **S55.4** A number counts only if it is sure. One reader alone, or two that differ, give no question (A1).
- **S55.5** A page that was not read because AI was not available or used up is never the subject of a page question, and while any page is not read, no order problem is claimed (A8). A missing page is still named if the printed page numbers show it, also if the page that was not read could be that one (Q17). Then, if that page has no page number, the screen says: The bill says "Page 1 of 3". We could not read every page you added. If you added pages 2 and 3, add clearer photos of them. A button under it replaces each such page with a clearer photo. If the family stopped before reading it, the screen says instead that it was not read, and offers "Read the remaining pages".
- **S55.6** A removed page is in no figure, point, list or mark, and no request for it is sent after the answer. It stays counted in the allowance (A2).
- **S55.7** The bill number stays on the phone, in the locked storage of the session at most. No request carries it as a field of its own, and no saved record or log holds it. A page sent to be read may show it.
- **S55.8** Every sentence is a fixed template that passes the blocked-word test. No question asks about a figure.
- **S55.9** Every question has a button that goes on. If an answer leaves no bill page, "Add every page of the bill" is shown.
- **S55.10** A question is asked once for the same pages. It can come again only after a page was added.

## S56. Choose which bill to check

- **S56.1** Two bills are seen if two sure bill numbers differ by more than one character, changed, added or lost (Q2), or if printed page numbers start again at 1 after a page with a final total, no sure bill number says that both parts are one bill, the first page of the new part is no copy of an earlier one (S57.1), and the new part has a final total of its own that is clearly another bill's (Q3): gross is compared with gross and net with net, and its amount is none of the earlier part's totals, section totals or row amounts. If it cannot be compared, nothing is asked.
- **S56.2** The screen says "We found two bills. Which one should we check?" and "We check one bill at a time. You can check the other one afterwards." Each choice shows the hospital, the date of the stay or of the bill, the total and the pages, as far as they are known; what is unknown is left out (A2). A third bill is listed too.
- **S56.3** Choosing one removes the pages of the others. A page without a sure number goes with the numbered page before it, or the first after it (Q13). "These are one bill" keeps all. The other bill is checked by starting over, as for any new bill.
- **S56.4** Silent: several receipt numbers; an interim and a final number on one page (a page with two different bill numbers counts as having none); a number that one reader misread; page numbers that start again inside one bill. An annexure with a sure number of its own is asked about (Q14). An interim and a final bill with different numbers are two bills.

## S57. Choose between two copies of a page

- **S57.1** Two pages are one page if their rows are exactly alike, or, if either is a photo, by the rule of F5 Q21, which is more careful than the design's 80% (Q4). Pages without rows are not compared (Q15).
- **S57.2** "Pages 2 and 3 look the same. Which one should we keep?" "Keep page 2" and "Keep page 3" remove the other one. "They are different pages" keeps both, and the checks then run on both (Q5) (A5). Three copies are asked about two at a time.
- **S57.3** Silent: two days with the same services. Two different pages with the same printed number are not one page.
- **S57.4** Until it is answered, nothing is checked, as in F5.

## S58. Be told that a page is missing

- **S58.1** A printed page number is missing if every bill page that is read has a sure number, no number is there twice, and a number before the highest one is absent. The last pages are missing only if every page agrees on "of N". Pages that disagree on N give no question (A5).
- **S58.2** If no page shows a printed number at all and every bill page is read, a jump in row numbers with at least 5 numbers absent, from the last row of one page to the first row of the next, names the place: "after page 2" (Q6). Both of those row numbers must be sure. Numbering that starts again in sections gives no question.
- **S58.3** "Add page 3" goes to "Add every page of the bill", and back from there the question is still open. "I do not have it" goes on; CAL-03, CAL-06 and CAL-02 for a section that touches the gap then say "could not check" (A4, A5).

## S59. Have pages put in order

- **S59.1** If every bill page has a sure, different printed number, they are sorted by it, without a question (A5).
- **S59.2** Otherwise by row numbers, if every page has sure ones and their ranges do not overlap, without a question.
- **S59.3** Only with neither: it asks "Which page comes first?" if the page with the final total has item rows and no stay dates, at least one other page has stay dates and all such pages stand after it, and no section goes on from one page to another (Q7). The two choices are the page with the total and the first page with the dates. The one chosen moves to the front.
- **S59.4** A sorted bill gives the same sections and points as the same bill added in order.

## S60. Be told that it is a summary bill

- **S60.1** A bill is a summary bill if every page is read, no reader saw a quantity or rate column or figure, every row, if there are rows, is named like a section, and the rows and section totals together give at least two amounts named like sections (Q9).
- **S60.2** The screen explains it, with "I have the itemised bill", which goes to "Add every page of the bill", and "Continue without it", which goes on to the bill check. No letter is offered until F6 (A6, Q8). Once any page lists items, it is no summary bill, and the summary pages are kept.
- **S60.3** Silent: a bill that lists items with quantities and has no Rate column, and a bill of names and amounts with any name that is no section name (A6).

## S61. Remove or keep a page that is not a bill

- **S61.1** A page brings "Page 6 does not look like a bill." with "Remove page 6" and "Keep it" if it has text (on a photo, at least 50 letters) and no money figure at all, or if AI calls it no bill and the phone read no line on it (A7). If the phone read lines, they stay, as F2 decided.
- **S61.2** A kept page counts as read, the app says "Page 6 was kept. It has nothing on it to check.", and no check is held back by it: a kept or removed page never counts against the page numbers, the page count, or the proof that one PDF holds the whole bill. The sure printed number of a kept page, or of one removed with "Remove page 6", still counts as present, so it is never named as missing. A copy that was removed adds no number: if the number it printed is on no page that is left, it is missing. The pages of another bill count for nothing: no numbers, no "of N", no totals (Q16).
- **S61.3** A page that the phone found to have no money figure is not sent to AI, before or after the answer.

## S62. Go on without a page that is hard to read

- **S62.1** The screen of F2 (S29.1), with "Continue without page 4", comes after the other page questions and before S63. It is not shown for a page that waits for AI. A bill with a page left out this way is never asked "Is every page here?".

## S63. Say whether every page is here

- **S63.1** `nextStep` alone asks "Is every page of the bill here?", at most once for a bill, and only if all of these hold (A3, Q12):
  - CAL-02 or CAL-03, run as if the pages were proven, would show a point that a total is higher than its rows. So whatever those checks allow for (tax, round-off, line discounts, running or nested subtotals) is allowed for here. Net amount, balance and advances do not count;
  - the pages are not proven complete;
  - every bill page is read, no row is unreadable, and no page is known to be missing or was left out;
  - that total and every row under it are sure, so no second look is still to settle them. If a look is to come, nothing is asked until it has ended;
  - it is not a summary bill that is still unanswered or was continued without items.
- **S63.2** Never asked: a complete bill whose figures add up; a bill with a page not read, partly read or waiting for AI; a bill with an unreadable row; a bill with a doubtful amount. A complete bill with a real error in its total, and nothing to prove its pages, **is** asked (Q12).
- **S63.3** "Yes, every page is here": the bill's total and section totals are checked (CAL-03, CAL-02), and those points say "Worth asking" at most, also for a PDF. A printed number out of step where no page is known to be missing (S58) only means that the pages are not proven: this answer, and the run "as if proven" of S63.1, go past it. A page that S58 found missing still blocks, also after "I do not have it".
- **S63.4** "I am not sure": CAL-02 (for the section concerned) and CAL-03 are listed under "could not check". The same while the question is unanswered.
- **S63.5** "No, let me add a page" goes to "Add every page of the bill"; back from there the question is still open.
- **S63.6** If a look is still to come when the first look is shown, the question is asked when the family goes on from the first look, once the looks have ended, and before the bill check. Until then the first look is as in F5 (Q18).

## S64. Add a page later

- **S64.1** A page can be added from a question, from the first look ("Add more pages", new there) and from the finished bill check (there already, F3 Q20). The limits of files and pages of F2 apply.
- **S64.2** The new page is read on the phone first, unless this phone or the setting `ai_first` sends it to AI as for any page (A9).
- **S64.3** The old result stays on the screen until the new one is ready (A9). Second looks that are running go on.
- **S64.4** If the new page cannot be read, or AI help is refused, the points of the old pages stay, the page is named as not read, and it can be tried again (A9, Q10).
- **S64.5** Once a page is added, the page problems are looked for again. The answers about a missing page and about the order are dropped, and "Yes, every page is here" counts as "I am not sure" unless the pages are now proven complete. Other answers stay.
- **S64.6** Corrections, marks and answers follow their page, also when pages get other numbers by sorting, adding or removing by an answer.

## S65. Know how good it is

- **S65.1** A made-up bill, as PDF and as photos, for each page problem, and look-alikes that must stay silent. New answer keys, checked by a second program that shares no code with the generator or the app.
- **S65.2** Every page problem goes through the browser, as PDF and as photos, with both values of the reading setting, with AI help, with AI blocked and with AI failing halfway.
- **S65.3** The simulation of F5 runs with one page missing, with "yes", "no" and "not sure". The results are reported beside the design's figures (75% "Worth asking" right at 97%; "Likely error" 95% right at 98% with at most 2 wrong in 100 correct bills). No rule is loosened to reach them. A complete bill that is asked is a failure, except the case of S63.2.
- **S65.4** All earlier bills give the same points as before F4, when a question is not answered or is answered "I am not sure" or "I do not have it".
- **S65.5** Every question screen works at 360 pixels, on desktop and at 200% zoom, with the keyboard and a screen reader, with no sideways scrolling and no automatic accessibility failures.

## What F4 replaces

| Written there                                                     | From F4 on                                                                                         |
| ----------------------------------------------------------------- | -------------------------------------------------------------------------------------------------- |
| F2 S29.5: a page with text but no amounts is kept without asking  | It is asked about (S61). "AI says not a bill, but lines were read" stays as F2 decided             |
| F3 Q6: pages not proven complete are listed, and nothing is asked | If a total is higher than its rows, it is asked once (S63). "I am not sure" keeps the F3 behaviour |
| F3 "Page numbers": a printed number out of step means not proven  | Pages are first sorted (S59), and only bill pages count (S61.2)                                    |
| F3: two pages with the same rows, no check runs                   | The family is asked (S57). Until then, as before                                                   |
| F5 Q21: two photos of one page, nothing is checked                | The family is asked (S57). The F5 rule for what counts as one page stays                           |
| `pageGap` in `nextStep` was always empty                          | It is filled (S63)                                                                                 |

Kept, and extended: the result stays while a clearer photo is read (F2 S29.3), now also for added pages (S64.3). Removing a file still clears marks (F3 Q5).

## Where the documents disagree

| Point                 | One says                                                 | The other says                                        | Taken                                |
| --------------------- | -------------------------------------------------------- | ----------------------------------------------------- | ------------------------------------ |
| Same page             | 05: 80% of rows                                          | F5 Q21 and the founder's request: the careful F5 rule | F5                                   |
| Added page that fails | 04 and F5 S50.6: a page not read stops CAL-03 and CAL-06 | 05: "the old result stays"                            | The old result stays (Q10)           |
| Summary bill          | 05 and the mockup: offer the request letter              | The letter is F6                                      | No letter button (Q8)                |
| Restart at page 1     | 05: two bills                                            | An annexure restarts too                              | Also needs a second final total (Q3) |

## Assumed

Each is a question in [F4-open-questions.md](F4-open-questions.md). The ones that decide what a family is asked are Q2, Q3, Q4, Q6, Q7, Q9, Q12, Q14, Q15 and Q18.

## Build order

| Stage                             | Criteria                                                                                        |
| --------------------------------- | ----------------------------------------------------------------------------------------------- |
| 1. This document                  | All                                                                                             |
| 2. Test bills                     | S65.1                                                                                           |
| 3. Finding page problems, sorting | S55.1, S55.4, S55.5, S56.1, S56.4, S57.1, S57.3, S58.1, S58.2, S59, S60.1, S60.3, S61.1         |
| 4. Asking and answering           | S55.2, S55.3, S55.6 to S55.10, S56.2, S56.3, S57.2, S57.4, S58.3, S60.2, S61.2, S61.3, S62, S63 |
| 5. Adding a page later            | S64                                                                                             |
| 6. Final tests                    | S65.2 to S65.5                                                                                  |

## Where each requirement is covered

| Requirement                                          | Here                          |
| ---------------------------------------------------- | ----------------------------- |
| FR4.6 missing, duplicate and out-of-order pages      | S57, S58, S59                 |
| FR4.8 summary bills, and help to request itemisation | S60. The letter comes with F6 |
| FR4.11 add pages after the report                    | S64                           |
| FR4.12 two different bills                           | S56                           |
| FR4.13 "Is every page here?"                         | S63                           |

## Where each criterion of the feature plan is covered

| #   | Criterion                                                                                                 | Here                |
| --- | --------------------------------------------------------------------------------------------------------- | ------------------- |
| A1  | A complete bill brings no question; a number needs PDF text or two readings                               | S55.1, S55.4        |
| A2  | Two bills: each choice shows hospital, date, total, pages; the other pages leave; no second look for them | S56.2, S55.6        |
| A3  | "Is every page here?" at most once, only when a total is higher and pages are unproven                    | S63.1               |
| A4  | A family without the page can continue; checks say "could not check"                                      | S58.3               |
| A5  | Repeated and missing pages are named; out-of-order pages are sorted                                       | S57.2, S58.1, S59.1 |
| A6  | A summary bill is recognised; no Rate column alone is not one                                             | S60                 |
| A7  | No money figure brings "Remove it or keep it?"                                                            | S61.1               |
| A8  | A page not read for want of AI is never a page problem (but see Q17)                                      | S55.5               |
| A9  | An added page is read on the phone first; the result stays                                                | S64.2 to S64.4      |

## Finished means

The table "Finished means" of [F1](F1-start-a-private-check.md) holds for every story, all F1, F2, F3 and F5 tests pass, and `/verify` passes. The postponed phone tests and the 20-photo test stay open.

## Progress

Kept up to date while building, so a new session can continue from here.

| Stage                    | State                                                                                                                                                                                                                                                                                                   |
| ------------------------ | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| 0. Starting point        | Local main was already at e41f8f3. Branch `f4-sort-out-pages`. Baseline below                                                                                                                                                                                                                           |
| 1. This document         | Written. Review 1: 35 findings, all taken in. Review 2: 9, all taken in. Review 3: 5, all taken in; three rounds are done, so these last fixes have had no review. Code reviews of stages 3 and 4 check them again                                                                                      |
| 2. Test bills            | Done. 25 bills, each as PDF and photos: `test-bills/pages.mjs`, checked by `verify-pages.mjs`. 3 review rounds: 9, 5 and 5 findings (and one smaller), all fixed but the smaller one (a last page left out), which unit tests of stage 3 cover. The third round's fixes have had no review of their own |
| 3. Finding page problems | Done. Review 1: 7 findings; review 2: 4; all 11 fixed, each with a test that failed first. The fix for the second review's "Bill No" finding broke the number of a later page, which a new test caught. No third review: the whole-branch review of stage 6 covers these                                |
| 4. Asking and answering  | Done. Screen tests in `page-question.test.tsx`, browser tests in `s55-page-questions.tools.spec.ts`                                                                                                                                                                                                     |
| 5. Adding a page later   | Done. Stages 4 and 5 were reviewed together: 11, 7 and 3 findings, all 21 fixed. Each got a test that failed first, except one (a doubtful added page), which is tested at the rules, not on a screen. Three rounds are done, so the last three fixes have had no review of their own                   |
| 6. Final tests           | Done, with the failures below. Whole-branch review: 6, 3 and 2 findings                                                                                                                                                                                                                                 |

**Baseline on main, before F4.** This checkout is a new clone: only the first 60 made-up bills could be had (copied from `../test-bills/bills`), and `uv`, which makes the rest, is not installed (see "Never assumed" in the open questions).

- `npm run check`: core 982 tests and server 48 tests pass. Web fails: tests that need the missing bills, and tests that are too slow for their time limit on this computer. With long limits: 724 pass, 6 fail, 84 skipped, and 8 test files fail.
- `npm run e2e`: the whole run stops before any test, because one file (`s25-fallbacks.tools.spec.ts`) needs a missing bill when it loads. The other 39 files are run without it.

**A mistake found in stage 6.** The browser tests that use test tools run a separate test build (`.next-test`). `npm run build` does not rebuild it, so their results in stages 3 to 5 were of older code. Both builds were made again in stage 6, and the tests run again. `npm run e2e` builds both by itself.

**Stage 6 review of the whole branch.** Round 1: 6 findings. Five were fixed, each with a test that failed before the fix: nothing was checked after "They are different pages"; "Back" showed a result for a bill with no bill page; an old answer about order or a summary bill applied to files added in place of deleted ones; dead buttons while an added page was read; a comment left behind. The sixth is not from F4 and is left for the founder: `.claude/launch.json`, already on `main`, names a folder of this computer. Round 2: 3 findings, all fixed (dead buttons on the other result screens; a summary bill answer kept by a kept page). Round 3: 2 findings, both in the round 2 fix, both fixed (too much was switched off, also "Try again" after a failed stop). Three rounds are done, so the round 3 fixes have had no review of their own.

**Seen, not from F4, not changed.** Dates or a hospital that the family typed stay after every file is deleted, and apply to files added after that.

**Stage 6 simulation.** Run on the made-up bills that this computer has, with 8 seeds (F5 reported 4, so counts here are about double), before the review fixes of stage 6, which change no check of a bill without a "different pages" answer. AI repeats 30% of its misreads (one AI), or two share 30%. "No, let me add a page" ends with every page there, which is the "all pages" rows. "Wrong point" is counted over all bills, as F5 counted it.

| Pages, answer                  | Route          | AI  | "Worth asking" right at 97% (target 75%) | at 98% | Bills with any wrong point at 97% | Design says       |
| ------------------------------ | -------------- | --- | ---------------------------------------- | ------ | --------------------------------- | ----------------- |
| All pages                      | `device_first` | one | 99.6%                                    | 99.6%  | 0.8%                              |                   |
| All pages                      | `device_first` | two | 99.6%                                    | 99.6%  | 0.8%                              |                   |
| All pages                      | `ai_first`     | one | 90.5%                                    | 93.3%  | 15.0%                             |                   |
| All pages                      | `ai_first`     | two | 86.1%                                    | 90.3%  | 21.5%                             |                   |
| One missing, "not sure"        | `device_first` | one | 97.2%                                    | 97.0%  | 5.0%                              | about 9 in 10     |
| One missing, "not sure"        | `device_first` | two | 97.2%                                    | 97.0%  | 5.0%                              | about 9 in 10     |
| One missing, "not sure"        | `ai_first`     | one | 86.6%                                    | 92.9%  | 18.3%                             | about 9 in 10     |
| One missing, "not sure"        | `ai_first`     | two | 82.1%                                    | 90.0%  | 24.0%                             | about 9 in 10     |
| One missing, "yes, every page" | `device_first` | one | 96.8%                                    | 96.6%  | 5.8%                              | only about a half |
| One missing, "yes, every page" | `device_first` | two | 96.8%                                    | 96.6%  | 5.8%                              | only about a half |
| One missing, "yes, every page" | `ai_first`     | one | 86.6%                                    | 92.9%  | 18.3%                             | only about a half |
| One missing, "yes, every page" | `ai_first`     | two | 82.1%                                    | 90.0%  | 24.0%                             | only about a half |

- A wrong "yes" costs far less than the design feared, because the missing page is usually seen by its page or row number, and then "Is every page here?" is not asked (2 times in 240 bills on `device_first`, never on `ai_first`).
- No correct bill got a wrong "Likely error", with the setting on in the simulation only.
- With one page missing, `device_first` trusted a wrong figure 5 times in 133,438 at 97% and twice at 98%. F5 saw it once, with half as many seeds. It was not compared with `main`.

**Stage 6 checks.** Browser tests: every page bill as PDF and as photos, with AI help and with AI blocked, at phone and desktop size, with each question also at twice the text size and answered with the keyboard. One case is not tested: a bill that AI reads first, with AI reading the whole of it, because the made-up AI does not know the page bills. That route is tested with AI blocked and with AI ending halfway.

**Last runs, 1 January 2027.** `npm run check`: formatting, lint, types and build pass; core 1075 and server 48 tests pass. Web, with long time limits: 942 pass, 14 fail, 92 skipped, and 8 test files fail: missing made-up bills, tests too slow for their limit on this computer, and the recorded list of S36.5. With the normal limits 46 fail. Browser, without `s25-fallbacks`: 1085 pass, 40 fail, 15 skipped; on `main` 35 failed. Six of the 40 are not among those: one is the size limit of `/` (S34.4: about 3 KB over, Q20), and the other five passed when run one at a time.

**To watch.** The list of harder bills that the phone does not read by itself (S36.5, in `score.test.ts`) may change for `missing-page`, which the phone should now read. This computer has no copy of that bill, so the recorded list was not changed.
