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
- **Sure:** a bill number or page number copied from PDF text, or the same in two readings. Only a sure number raises or answers a question.
- **Read page:** every row of it was seen. A page that is not read (failed, skipped, waiting for AI) is never the subject of a page question, except "hard to read".
- **Removed:** left out by an answer. It has no rows, totals, points or marks, is never sent to AI, and stays counted in the page allowance.

## How to read the stories

Each story has criteria (S55.1) that a test names. "Bill" always means a made-up bill. The last F5 story is S54. A1 to A9 are the acceptance criteria of the feature plan, in its order.

## S55. Be asked about pages only when something is wrong

- **S55.1** Every complete single bill in `test-bills`, read as it is or with the mistakes of the readers, brings no question about pages (A1).
- **S55.2** Questions come after the first reading and before the first look, one at a time, in this order: two bills, same page twice, missing page, wrong order, summary bill, not a bill, page hard to read. Each is a function of its own.
- **S55.3** An answer is kept on the phone. After a reload the same question is shown, and an answered one does not come back.
- **S55.4** A bill number or page number counts only if it is sure. One reader alone, or two that differ, give no question (A1).
- **S55.5** A page that was not read because AI was not available or used up is never the subject of a page question, and while such a page is there, no missing page is claimed (A8).
- **S55.6** A removed page is in no figure, point, list or mark, and no request for it is sent after the answer. It stays counted in the allowance (A2).
- **S55.7** The bill number is never saved in a record, logged or sent.
- **S55.8** Every sentence is a fixed template that passes the blocked-word test. No question asks about a figure.

## S56. Choose which bill to check

- **S56.1** Two bills are seen if sure bill numbers differ by more than one character (Q2), or if printed page numbers start again at 1 after a page with a final total and the new part has a final total of its own (Q3).
- **S56.2** The screen says "We found two bills. Which one should we check?" Each choice shows the hospital, date, total and pages, as far as they are known (A2). A third bill is listed too.
- **S56.3** Choosing one removes the pages of the others. "These are one bill" keeps all.
- **S56.4** Silent: several receipt numbers; an interim and a final number on one page; a number that one reader misread; page numbers that start again inside one bill.

## S57. Choose between two copies of a page

- **S57.1** Two pages are one page if their rows are exactly alike, or, for photos, by the rule of F5 Q21, which is more careful than the design's 80% (Q4).
- **S57.2** "Pages 2 and 3 look the same. Which one should we keep?" "Keep page 2" and "Keep page 3" remove the other one. "They are different pages" keeps both, and the checks then run on both (Q5).
- **S57.3** Silent: two days with the same services.
- **S57.4** Until it is answered, nothing is checked, as in F5.

## S58. Be told that a page is missing

- **S58.1** A printed page number is missing if every page of the bill is read and has a sure number, no number is there twice, the pages agree on how many there are, and a number is absent. The screen names it (A5).
- **S58.2** With no printed numbers, a jump of at least 5 row numbers between two read pages names the place: "after page 2" (Q6).
- **S58.3** "Add page 3" goes to "Add every page of the bill". "I do not have it" goes on, and the checks that need that page say "could not check" (A4, A5).
- **S58.4** A missing page is asked about once.

## S59. Have pages put in order

- **S59.1** Pages with sure, different printed numbers are sorted by them, without a question (A5).
- **S59.2** Otherwise by row numbers, if every page has them and their ranges do not overlap, without a question.
- **S59.3** Only with neither, and only if the page with the final total stands before the page with the stay dates, it asks "Which page comes first?" (Q7).
- **S59.4** A sorted bill gives the same points as the same bill added in order.

## S60. Be told that it is a summary bill

- **S60.1** A bill is a summary bill if every page is read, no row has a quantity or a rate, any rows are named like sections, and at least two section totals are printed (Q9).
- **S60.2** The screen explains it, with "I have the itemised bill" and "Continue without it". No letter is offered until F6 (A6, Q8).
- **S60.3** Silent: a bill that lists items with quantities and has no Rate column, and a bill of names and amounts that are no section names (A6).

## S61. Remove or keep a page that is not a bill

- **S61.1** A page with text but no money figure at all, or one that AI calls no bill, brings "Page 6 does not look like a bill." with "Remove page 6" and "Keep it" (A7).
- **S61.2** A kept page counts as read, the app says "Page 6 was kept. It has nothing on it to check.", and no check is held back by it, also not by its missing page number.
- **S61.3** It is never sent to AI by the app's own choice.

## S62. Go on without a page that is hard to read

- **S62.1** The screen of F2 (S29.1) comes last of the page questions.

## S63. Say whether every page is here

- **S63.1** `nextStep` alone asks "Is every page of the bill here?", only if a printed total is higher than its rows and the pages are not proven complete, at most once for a bill (A3).
- **S63.2** A complete bill is never asked: its total is not higher than its rows.
- **S63.3** "Yes, every page is here": the bill's total and section totals are checked, and those points say "Worth asking" at most, also for a PDF.
- **S63.4** "I am not sure": the total is listed under "could not check".
- **S63.5** "No, let me add a page" goes to Upload. Once a page is added, the answer counts as "I am not sure", unless the pages are then proven complete.
- **S63.6** A family that skips the question, such as by a reload on another screen, is treated as "I am not sure" until it is answered.

## S64. Add a page later

- **S64.1** A page can be added from a question, from the first look and from the finished bill check.
- **S64.2** The new page is read on the phone first (A9).
- **S64.3** The old result stays on the screen until the new one is ready (A9).
- **S64.4** If the new page cannot be read, or AI help is refused, the points of the old pages stay, the page is named as not read, and it can be tried again (A9, Q10).
- **S64.5** The answers about a missing page and about the order are dropped. Corrections and marks on other pages stay.

## S65. Know how good it is

- **S65.1** A made-up bill, as PDF and as photos, for each page problem, and look-alikes that must stay silent. New answer keys. The independent checker reads them.
- **S65.2** Every page problem goes through the browser, as PDF and as photos, with AI help and with AI blocked.
- **S65.3** The simulation of F5 runs with one page missing and with "yes", "no" and "not sure". The results stand beside the design's figures. No rule is loosened to reach them.
- **S65.4** All earlier bills give the same points as before F4.
- **S65.5** Every question screen works at 360 pixels and on desktop, with no sideways scrolling and no automatic accessibility failures.

## What F4 replaces

| Written there                                                     | From F4 on                                                                                         |
| ----------------------------------------------------------------- | -------------------------------------------------------------------------------------------------- |
| F2 S29.5: a page with text but no amounts is kept without asking  | It is asked about (S61)                                                                            |
| F3 Q6: pages not proven complete are listed, and nothing is asked | If a total is higher than its rows, it is asked once (S63). "I am not sure" keeps the F3 behaviour |
| F5 Q21: two photos of one page, nothing is checked                | The family is asked (S57). The F5 rule for what counts as one page stays                           |
| `pageGap` in `nextStep` was always empty                          | It is filled (S63)                                                                                 |
| F2 S29.3: a clearer photo keeps the result                        | The same now holds for added pages (S64.3)                                                         |

## Assumed

Each is a question in [F4-open-questions.md](F4-open-questions.md). The ones that decide what a family is asked are Q2, Q3, Q4, Q6, Q7 and Q9.

## Build order

| Stage                    | Stories                                                                                 |
| ------------------------ | --------------------------------------------------------------------------------------- |
| 1. This document         | All                                                                                     |
| 2. Test bills            | S65.1                                                                                   |
| 3. Finding page problems | S55.1, S55.4, S55.5, S56.1, S56.4, S57.1, S57.3, S58.1, S58.2, S59, S60.1, S60.3, S61.1 |
| 4. Asking and answering  | S55.2, S55.3, S55.6 to S55.8, S56 to S63                                                |
| 5. Adding a page later   | S64                                                                                     |
| 6. Final tests           | S65.2 to S65.5                                                                          |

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
| A8  | A page not read for want of AI is never a page problem                                                    | S55.5               |
| A9  | An added page is read on the phone first; the result stays                                                | S64.2 to S64.4      |

## Finished means

The table "Finished means" of [F1](F1-start-a-private-check.md) holds for every story, all F1, F2, F3 and F5 tests pass, and `/verify` passes. The postponed phone tests and the 20-photo test stay open.

## Progress

Kept up to date while building, so a new session can continue from here.

| Stage             | State                                                         |
| ----------------- | ------------------------------------------------------------- |
| 0. Starting point | Local main was already at e41f8f3. Branch `f4-sort-out-pages` |
| 1. This document  | Written                                                       |
