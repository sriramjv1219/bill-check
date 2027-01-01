# F6. Take it to the billing desk

Status: written while the founder was away, waiting for approval.
Date: 1 January 2027

Sources: the feature plan (F6), the approved mockup, the version 4 design (mainly `05-screens-phone-failures.md` "Report and letters") and the PRD, all outside this repository. Where they differ, follow "If two documents disagree" in `design-v4/README.md`. This feature builds on [F3](F3-see-what-to-question.md), [F4](F4-sort-out-pages.md) and [F5](F5-trust-a-photo.md). Every choice the founder has not seen is a numbered question in [F6-open-questions.md](F6-open-questions.md), with all new sentences together under Q1.

## Feature description

**What it is.** From the bill check, the family chooses what to ask about and gets four papers, made on the phone: a one-page Billing Desk Summary, a query letter, an itemised bill request and a full report. They can change the words of both letters, download each paper as a PDF, and finish.

**Why it matters.** It turns the points into something short and courteous that hospital staff can act on.

**What a family sees**

1. On the bill check, "Choose what to ask" (with points) or "See the report and letters" (without).
2. "What would you like to ask about?": each point with "Will ask" and "Not pursuing".
3. "Your papers for the hospital": what to do next for their moment, and the four papers, each with "Open" and "Download".
4. "I am done with this bill", then "Before you go" with a download reminder, then "Finished. The bill is erased from this phone".

**Not in F6**

| Left out                                                        | Comes with          |
| --------------------------------------------------------------- | ------------------- |
| Rating points, usefulness, plans, saving a copy, deletion codes | F7                  |
| Counting "report opened" without names                          | F7                  |
| Downloads on a real phone and inside messaging apps             | The postponed tests |
| Hindi or regional letters in the PDF (Q5)                       | Not planned         |

## Words used here

- **Paper:** one of the four documents. **Letter:** the query letter or the itemised bill request.
- **Point:** a finding that holds. A point still being checked, and one that could not be confirmed, is not a point.
- **Own words:** a letter the family has changed.

## What F6 replaces

| Before                                                                | Now                                                             |
| --------------------------------------------------------------------- | --------------------------------------------------------------- |
| F4 S60.2, Q8: a summary bill offers no letter                         | "See the request letter" (S70.2)                                |
| F2: "We could not read this bill today" offers no letter              | "See the request letter" (S70.2)                                |
| F5 S52.5, Q1: "These are left out of the points above."               | "…the points above, the letters and the summary."               |
| F3: "Will ask" and "Not pursuing" are only on the screen of one point | Also together, on one screen (S66). The marks are the same ones |
| The design's "Before you go" has ratings and saving                   | Only the download reminder (Q6)                                 |

## S66. Choose what to ask

- **S66.1** The bill check has "Choose what to ask" if there are points, and "See the report and letters" if there are none.
- **S66.2** "What would you like to ask about?" shows every point with its class, title, amount and first sentence, with "Will ask" and "Not pursuing". Nothing is chosen in advance. It says how many are marked "Will ask".
- **S66.3** A mark is the same mark as on the screen of the point (F3), and stays after a reload, a correction and an added page.
- **S66.4** "← Back" goes to the bill check. A reload returns to the same screen. While an added page is read, neither button of S66.1 can be tapped.
- **S66.5** "Your papers for the hospital" and part 6 of the report say what to do next for the moment the family chose: still in hospital, at discharge, or already paid, in the words of the mockup. With no point to ask about, the box is left out and the report says "No points to ask about" (Q12).

## S67. Get the full report

- **S67.1** The report has seven parts, in this order: Summary, Where the money went, Points to ask about, Every line, Checks, Next steps, Notes and versions. Part 1, on page 1, holds the disclaimer: a computer may have misread the bill, the points are questions and not conclusions, and this is not medical, legal or financial advice.
- **S67.2** Points to ask about holds every point, also "Not pursuing", each with its class, "Complex" where it applies, its sentences, what to ask, the amount and the paper to ask for. With no point it says what the bill check says.
- **S67.3** Every page that was not read is named with the reason in plain words: it could not be read, only part of it was read, AI help was not available, the family stopped before it was read, or they went on without it. A missing page is said too. If the bill's own total was not read, the report says so, and that the page with it was not read if that is so.
- **S67.4** Checks lists the checks that ran, and what was not completed: checks that did not run with their reason, and what could not be confirmed, with no amount.
- **S67.5** Notes and versions gives the rules version, the item list version and how the bill was read: on the phone, or with help from an AI service.
- **S67.6** The hospital and dates are those the family corrected, where they did. What is not known is left blank.

## S68. Get the one-page summary

- **S68.1** The Billing Desk Summary has the hospital, the dates of the stay, blank lines for patient name, hospital number and bill number, and up to five points as questions, each with page, row and amount, and a closing line that they are questions.
- **S68.2** "Will ask" points come first, then unmarked ones, each in the order of the bill check. A "Not pursuing" point is never on it.
- **S68.3** It is always one page, also with long names (Q3).
- **S68.4** With no point to put on it, it says "No points to ask about."

## S69. Get the query letter

- **S69.1** It holds only the "Will ask" points, as numbered questions, each with the paper that would help, and ends with the approved closing line.
- **S69.2** With none marked, the screen says "No questions chosen yet" and nothing can be downloaded, also if the family had changed the letter. It leads to choosing, or back to the papers if there are no points. Their words are kept, and are there again once a point is marked (Q9).
- **S69.3** It is addressed to the billing department and the hospital, with blank lines for patient name, hospital number and bill number, and for the family's name, phone and date.

## S70. Ask for an itemised bill

- **S70.1** The request asks for item, date, quantity, rate, MRP and batch number. It holds no point.
- **S70.2** It can be opened from the papers, from a summary bill, and when nothing on the bill could be read. From a summary bill, "← Back" returns to that question, which is still open.
- **S70.3** A hospital name or stay that is not known is a blank line.
- **S70.4** "This looks like a summary bill" ends with "We have a short letter you can use to ask for one." in place of the sentence of F4 about the billing desk. "← Back" from a letter that was opened from "We could not read this bill today" returns there.

## S71. Change a letter

- **S71.1** Both letters can be edited. The family's words stay after a reload, on this phone only. Patient name, hospital number and bill number are never asked for, and the lines for them are blank (they are written by hand).
- **S71.2** The approved disclaimer is printed at the bottom of each letter, below the signature lines. It is shown under the editor and is not part of the text that can be changed.
- **S71.3** An accusatory word gets a gentle warning that names the word. The download still works. No sentence the app writes holds one.
- **S71.4** A letter in the family's own words is not replaced when what it was made from changes: they are told, and choose "Keep my letter" or "Make a new letter". For the query letter that is the marks, points, hospital and dates. For the request it is the hospital and dates (Q4). A letter they have not changed is always up to date.

## S72. Download a paper

- **S72.1** Each paper is a PDF made on the phone, with ₹ shown. The PDF builder and the font are no part of any page. They are loaded in the background once the family has agreed, so that a release during the visit does not take them away, from our own site, and work under the security policy. If a file of the builder or the font is gone, the screen says "The app was updated. Tap to reload.", the tap reloads, and the bill is kept.
- **S72.2** The text of each PDF reads back as the words on the screen, and a letter ends with its disclaimer. The one exception is a summary that had to be made smaller to fit its page (Q3).
- **S72.3** Characters that the font cannot draw are shown as "?", and the screen says so before the download (Q5).
- **S72.4** If the PDF cannot be made, the screen says so, and it can be tried again.
- **S72.5** File names say which paper it is, and hold no hospital name, date or number.
- **S72.6** "Download" on the papers opens the paper instead, if there is something the family has to see first: a letter made from earlier points or details, or characters that will show as "?".

## S73. Keep the papers true

- **S73.1** After a correction, a new photo or an added page, every paper shows the new result. Marks stay.
- **S73.2** A point still being checked, or one that could not be confirmed, is in no letter and not on the summary.
- **S73.3** No paper suggests withholding payment, and the app contacts nobody.
- **S73.4** "Change the hospital or dates" says "Your change is used in the report and letters." before "A hospital name you type is never saved by us."

## S74. Finish

- **S74.1** "I am done with this bill" opens "Before you go", with "← Back" to the papers. If nothing was downloaded, it says so and offers "Go to my papers".
- **S74.2** "Finish and erase the bill" erases everything, as "Discard everything" does, and says that downloaded papers stay on the phone (Q6).
- **S74.3** The warning after 25 idle minutes offers "Go to my papers" from the bill check onwards. Never on the first look.

## S75. Keep it private and small

- **S75.1** No request carries a paper, a letter or anything typed in one.
- **S75.2** No page grows past 300 KB of JavaScript because of F6. The builder and the font are not part of any page, and the build reports their size.
- **S75.3** Every new screen works at 360 pixels, on desktop and at 200% zoom, with the keyboard, with no sideways scrolling and no automatic accessibility failures.

## Build order

1. Test material: made-up results for every case, and a check that reads the text back out of a PDF.
2. What each paper says, as plain code in `packages/core/src/papers`, one function for each.
3. The PDF: one renderer for all four, in `apps/web/lib/papers`.
4. Screens.
5. Final tests.

## Where each requirement is covered

| Requirement                                       | Stories             |
| ------------------------------------------------- | ------------------- |
| FR2.1 upload, review, download in one session     | S72, S74            |
| FR2.7 prompt for download before the session ends | S74.1, S74.3        |
| FR9.4 two editable letters with blank lines       | S69, S70, S71       |
| FR9.6 factual and respectful letters              | S69, S70, S71.3     |
| FR10.1 seven-part report                          | S67                 |
| FR10.2 one-page summary                           | S68                 |
| FR10.3 PDF built on the device                    | S72.1, S75.1        |
| FR10.5 refresh after pages or corrections         | S73.1, S71.4        |
| FR10.6 limitations on the first page              | S67.1               |
| FR11.1 "Will ask" or "Not pursuing"               | S66                 |
| FR11.3 never contact a hospital or insurer        | S73.3               |
| FR13.1 disclaimers on reports and letters         | S67.1, S68.1, S71.2 |
| FR13.2 words a family types                       | S71.3               |
| FR13.3 never encourage withholding payment        | S73.3               |

| Feature plan criterion                                       | Stories      |
| ------------------------------------------------------------ | ------------ |
| B1 seven parts, limits on page 1, unread pages and total     | S67.1, S67.3 |
| B2 summary fits one page, at most five, never "Not pursuing" | S68.2, S68.3 |
| B3 query letter: only "Will ask", closing line               | S69.1        |
| B4 disclaimer on both letters, also after editing            | S71.2, S72.2 |
| B5 request from a summary bill, no points, nothing read      | S70.2, S70.3 |
| B6 unconfirmed items never in letters or summary             | S73.2        |
| B7 no request carries the report or a letter                 | S75.1        |
| B8 refresh, marks stay, told before an edited letter changes | S73.1, S71.4 |
| B9 no withholding of payment, nobody contacted               | S73.3        |

## Progress

Kept up to date while building, so a new session can continue from here.

| Stage             | State                                                                                                                        |
| ----------------- | ---------------------------------------------------------------------------------------------------------------------------- |
| 0. Starting point | Done. The 2 failing F4 browser tests were a test fault (the clock was held while AI help was due); fixed                     |
| 1. This document  | Done. 3 review rounds: 12, 2 and 2 findings, all fixed                                                                       |
| 2. Test material  | Done. Review: 6 findings, 6 fixed                                                                                            |
| 3. Paper contents | Done. Reviews: 8 findings, then 1, all fixed; third round clean                                                              |
| 4. The PDF        | Done. Reviews: 7 findings (6 fixed, 1 was allowed by the founder), then 1, fixed                                             |
| 5. Screens        | Done. Reviews: 9 findings, all fixed, then 3 minor, fixed; third round found 3 small remainders: 1 fixed, 2 left (see below) |
| 6. Final tests    | Done. Whole-branch review: 7 findings, 6 fixed and 1 recorded as Q13; then 1 minor, recorded in Q11. Founder answered Q1-Q14 |

Left from the third screen review, both rare:

- "Go to my papers" on Start, with no signal, opens the browser's own offline page. The check is kept.
- If the item list fails to load again after a reload, the result says "We have not checked it for possible errors yet", as it did before F6.

Final tests: `npm run check` passes. The last full browser run had 1191 passed, 4 failed and 15 skipped. Two failures were a new test that moved the clock too early, fixed and passed three times over. The other two:

- "S25.4 too little time" passes alone (44 s of its 60 s) and timed out in the full run.
- "S35.1 five made-up pages" times out here, and on `main` without F6.

Not tested: a real phone, messaging-app browsers, the postponed phone tests and the 20-photo test.
