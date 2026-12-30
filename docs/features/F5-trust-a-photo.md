# F5. Trust the result from a photo

Status: written while the founder was away, waiting for approval.
Date: 30 December 2026

Sources: the feature plan (F5), the approved mockup, the version 4 design (mainly `01-reading.md`) and the PRD, all outside this repository. Where they differ, follow "If two documents disagree" in `design-v4/README.md`. This feature builds on [F2](F2-add-a-bill.md) and [F3](F3-see-what-to-question.md). Every choice the founder has not seen is a numbered question in [F5-open-questions.md](F5-open-questions.md), with all new sentences together under Q1.

## Feature description

**What it is.** A bill read from photos gets the same 16 checks as a PDF. First the app decides, for every figure, whether it can be trusted. What stays doubtful is looked at once more by AI, as a small cut-out of the page. What is still doubtful is left out of the points and listed.

**Who it is for.** Families at a billing counter who have only photos.

**Why it matters.** A misread must never become an accusation. One wrong figure that is accepted is worse than many rows we could not confirm.

**What a family sees, for a photo bill**

1. **First look:** the hospital, the stay and where the money went, then possible points marked "Still being checked". "This may change" stays on screen while rows are read again. Nothing to answer.
2. **A button, "See the bill check".** The screen never moves on by itself.
3. **Bill check:** as for a PDF, but every point that rests on a photo says "Worth asking". A new list, "What we could not confirm", names page and row, with no amount.
4. **Every line:** a figure that was worked out says so, beside what was read. A figure that differs between readings says "not clear".
5. **If AI help fails:** the breakdown and the points the phone proved stay, and "Try again" is offered.

A bill read only from PDF text looks exactly as it did in F3.

**Not in F5**

| Left out                                                             | Comes with                                                                |
| -------------------------------------------------------------------- | ------------------------------------------------------------------------- |
| Questions about pages, and "Is every page here?"                     | F4                                                                        |
| Downloads and letters, and the proof that first-look points stay out | F6                                                                        |
| Anonymous counts of what was read again                              | F7                                                                        |
| Real AI, its accuracy, and the choice of one AI or two               | F8                                                                        |
| "Likely error" on photos                                             | After the photo test. The rules are built, and one setting keeps them off |

## Words used here

- **Reading:** what one reader saw. The phone has two readers. AI can add up to three.
- **Trusted:** `exact_text` (copied from PDF text), `read_twice` (two readings agree), `adds_up` (the design's strict sums, or a money rule), or `corrected` (the family changed it). `read_once` and `disputed` are not trusted.
- **Group:** the rows of one printed section, or the whole bill if it prints no subtotals.
- **Blocked group:** a row of it is known to be there and nobody could read it, or a row has no amount in any reading.

## How to read the stories

Each story has criteria (S46.1) that a test names. "Bill" always means a made-up bill. The last F3 story is S45.

## S46. Have every reading of a figure compared

- **S46.1** A figure is `read_twice` only if two different readers gave the same value, by the table "Compare each figure". One reader alone never makes a figure trusted, except through S47.
- **S46.2** With an AI cut-out, any two of three equal readings win. If both phone readers agree and AI differs on a cut-out, the phone's value stays `read_twice`.
- **S46.3** With a whole page read by AI, there is still one table of votes. If both phone readers agree and AI differs, the figure is `disputed`, unless a sum that the printed group total supports settles it.
- **S46.4** After a second look, the value with at least two votes wins if no other value also has two. With two AIs, the first and third look come from one AI and count as one vote.
- **S46.5** A row that both phone readers saw and AI's whole page lacks stays, is doubtful, and blocks its group until it is settled.
- **S46.6** A column is "not printed" only if neither reader found its heading and neither found a value in it on that page. If the heading or one value was seen, an empty figure is doubtful.
- **S46.7** AI's rows are matched by item text and order, then amount, rate, quantity and date. Never by row number.
- **S46.8** A figure that is `disputed` to the end is shown with AI's value, otherwise PaddleOCR's, marked "not clear".
- **S46.9** Figures copied from PDF text are `exact_text`. Nothing in F5 changes them, and the 30 PDF bills give the same findings as before F5.

## S47. Have a sum prove figures, within strict limits

- **S47.1** One reading's quantity, rate and amount become `adds_up` only if they multiply to the paisa, the other reader saw the row, and it has no different number for any of the three.
- **S47.2** For a quantity of 1, 10, 100 or 1,000, the other reader must also have the same rate or the same amount. On every route.
- **S47.3** When all readings differ, a reading that multiplies is used only if the printed group total supports its amount: two readings of that total agree, no row is missing, every other amount in the group is trusted, and the group fits exactly. Otherwise `disputed`.
- **S47.4** Total proof: amounts become `adds_up` only if one reader has an amount on every row of the group, the other has no extra row, no row is missing, those amounts come from that reader alone over all pages of the section, and they add up exactly to a total that two readings agree on.
- **S47.5** Every case in the design's table "Total proof" is a named test and gives the expected result. Two misreads by one reader that cancel out are counted and reported on every photo set.
- **S47.6** Total proof covers amounts only. It can support CAL-02 and CAL-03 of other groups and the breakdown, never CAL-01.

## S48. Have a misread told apart from a billing error

- **S48.1** M0 to M4 run in order after every reading, on photo pages only, on groups that are not blocked. Each rule is its own function.
- **S48.2** Each rule has a test where it applies, one where the gap is off by more than ₹1, one with a missing row, and one where two things could explain the gap. In the last three, nothing changes.
- **S48.3** A changed figure keeps what was read, and is shown as "worked out from the total" beside it.
- **S48.4** A real error carried into the printed total is never repaired: 5 × ₹11.70 charged as ₹91.50 stays, and CAL-01 reports it.
- **S48.5** On all 60 answer keys, read without a mistake, the money rules hide no expected finding and add none.

## S49. Have only the doubtful parts looked at again

- **S49.1** A figure is doubtful by the table "What is still doubtful?", and by nothing else. A doubtful figure that no check needs starts no request.
- **S49.2** Up to 40% doubtful rows on a page sends only cut-outs (`rows_disagree`, `total_doubtful`, `dates_doubtful`). More than 40% sends the whole page (`too_doubtful`). Tested at exactly 40% and just above.
- **S49.3** A photo bill that needs no AI sends nothing at all: no page, no cut-out, no allowance request.
- **S49.4** `nextReading` alone starts a page's reading and its cut-outs. `nextStep` alone starts a second look after a whole page, a third look, and `confirm`. A test searches the code for any other caller.
- **S49.5** `nextStep` passes the design's 19 cases and 10,000 random bills. No item is sent twice for one look, except after a reload or a retry.
- **S49.6** At most three requests for a page's cut-outs, in the order rows, totals, dates. The first uses the page's first reading, the others are extra looks.
- **S49.7** A rows cut-out holds the doubtful rows and three rows on each side, from the full-size photo, turned and straightened, with the heading line above. Rows more than 10 rows apart are stacked blocks. Checked against the row positions in the answer keys, on straight, tilted and turned photos.
- **S49.8** A totals cut-out goes from the first to the last doubtful total with two lines on each side. A dates cut-out has the lines with the stay dates, otherwise the top quarter of page 1. A total with no position sends the whole page, and asks only for totals.
- **S49.9** A request for another look has the item names and what is wanted. It never has a figure that was read, and never says that readers disagreed.
- **S49.10** With one AI, there is no third look. With two, the first AI reads the same cut-out once more when the readings differ.

## S50. Lose nothing when AI help fails

- **S50.1** Every look is saved as "sent" before it leaves, then as "read" or "failed". An item whose look was read or failed is never sent for that look again. A reload in the middle sends it once more, as one extra look.
- **S50.2** AI busy, offline or at a limit: nothing is recorded for the look, the result is shown, and "Try again" sends only what is left. Parts already read are kept.
- **S50.3** `BAD_READING` twice, or `UNREADABLE`: the look failed, and its items go to "could not confirm". A failed second look has no third.
- **S50.4** A rows cut-out that is cut off is split into two requests. If fewer than two extra looks are left, or if it holds totals or dates, it counts as `BAD_READING`.
- **S50.5** `NO_LOOKS_LEFT`: the rest goes to "could not confirm".
- **S50.6** A page that failed is never treated as read. A row nobody could read blocks CAL-02, CAL-03 without subtotals, total proof and M0 to M4 for its group.
- **S50.7** Discard, 30 idle minutes, and a late reply after either leave nothing behind, also during a look.

## S51. See points from photos that rest on trusted figures only

- **S51.1** After every allowed reading, no point rests on a figure that is not trusted. Each check needs the figures in the design's table "What must be trusted".
- **S51.2** CAL-01 on a photo: a small misread of the quantity or rate that would explain it sends it to "could not confirm". A small misread of the amount, in a group that does not add up, needs one more look (`confirm`), and is shown only if AI reads the same amount.
- **S51.3** CAL-02, and CAL-03 without subtotals, also need every row of the group in two readings.
- **S51.4** LOS-03 with more than three lines outside the stay says "could not check". Stay checks need stay dates that two readings agree on.
- **S51.5** RX-03, RM-02 and DUP-01 need both lines trusted.
- **S51.6** A figure with paise that belongs to no column stops CAL-01 on that row (`unplaced_figure`). An MRP that only one reader found is "could not confirm". An MRP column with nothing on the row in any reading is "could not check" (`figure_not_read`).
- **S51.7** The rules for "Likely error" on photos are built and tested with the setting on. In the app the setting is off, so every point that rests on a photo says "Worth asking", and no look is sent for "Likely error".
- **S51.8** A point that rests only on PDF text, in a bill that also has photos, keeps its own wording. A point follows its weakest page.
- **S51.9** `04-checks.md` "When a check says could not check" holds for photo pages too, including tax or discount columns that nobody could read.
- **S51.10** The same readings always give the same points, the same lists and the same next look.

## S52. See what could not be confirmed

- **S52.1** Each possible point that the rules keep out is listed once under "What we could not confirm", with page and row (or line, if no row number is printed), and never an amount.
- **S52.2** It is listed only if a possible point rests on it. A doubtful figure that no check needs is not listed.
- **S52.3** No screen and no message asks the family to check a figure.
- **S52.4** With nothing to show and something not confirmed, the heading is "We found nothing to question in the part we could check".

## S53. Follow the first look

- **S53.1** A bill with a photo page opens on "First look at your bill", with "Still being checked" on every possible point. The family leaves it with "See the bill check". It never moves on by itself.
- **S53.2** If no row needs another look, it opens finished, with the button there from the start. A bill read only from PDF text skips it.
- **S53.3** While rows are read again: "2 of 7 done", "This may change", and nothing to do. The progress is announced to screen readers.
- **S53.4** First-look points are marked in the data as not allowed in downloads or letters.
- **S53.5** After a reload, the family is on the screen they were on.
- **S53.6** When a page is added, retaken or tried again after the bill check, the first look opens again.
- **S53.7** If looking again failed: the approved box, "Try again", and only the points that do not depend on those rows.
- **S53.8** Text at 360 pixels and at 200% zoom needs no sideways scrolling, and there are no automatic accessibility failures.

## S54. Know how good it is

- **S54.1** On the saved readings of the 30 made-up photo bills, wrong figures accepted: 0. Rows trusted on the phone, for good and poor photos: no worse than 2 points below the design's table.
- **S54.2** Wrong figures that both readers agree on are counted on their own, for each field and each page style. Target 0.
- **S54.3** Each hard page style has its own bill, readings and result.
- **S54.4** The design's simulation runs through `packages/core`, for one AI and two, and for both values of `READING_ROUTE`, with the phone readers' measured mistakes: "Worth asking" right at least 75% of the time at 97% of lines, "Likely error" at least 95% at 98%, and a wrong "Likely error" on at most 2 in 100 correct bills.
- **S54.5** A photo bill goes through the browser with AI help, with AI blocked from the start, and with AI failing halfway.

## What F5 replaces in F2 and F3

| Written there                                                                                                                                            | From F5 on                                                                                                                                                  |
| -------------------------------------------------------------------------------------------------------------------------------------------------------- | ----------------------------------------------------------------------------------------------------------------------------------------------------------- |
| F3 Q1: no points for a bill with a photo page                                                                                                            | Replaced. `canCheck` asks only that every page was read by a version that notes what the checks need. Photo and mixed bills are checked, by the rules above |
| F3 Q1: "Some pages of this bill are photos. We cannot check a bill that mixes PDF and photo pages yet.", and "Findings from photos are not checked yet." | Not shown any more                                                                                                                                          |
| F3, third gap: a PDF page whose text could not be used turns off every point                                                                             | Replaced. The page is read as a photo, so its figures follow the photo rules. If it could not be read at all, it is a missing page                          |
| F3 S41.8: no finding for a bill with a photo page                                                                                                        | Replaced by S51.1. Its tests now prove that no finding rests on an untrusted figure                                                                         |
| F2: doubtful rows were not passed to `nextReading`                                                                                                       | Done in S49                                                                                                                                                 |
| F2: `leftOver` was not used                                                                                                                              | Used in S49.1 and S51.6                                                                                                                                     |
| F2: a page that lists advances does not say what was paid                                                                                                | Stays unknown. CAL-06 and the balance part of CAL-07 do not run (Q13)                                                                                       |
| F3 Q21: tax columns that AI does not report                                                                                                              | AI's answer has no word for "there is a tax column". See Q12                                                                                                |

**A bill that is partly PDF and partly photo.** The pages are one bill. Sections and totals run over both kinds of page. Every figure keeps its own trust: `exact_text` on the PDF page, the photo rules on the other. The money rules change only figures on photo pages. A point that uses any photo figure is a photo point. F3 feared that a misread photo page would turn a correct PDF page into a point. It cannot, because a total needs every row behind it trusted and in two readings.

## Rules where the design is silent

These are assumptions. Each has its question.

- **A money rule makes a figure trusted only from trusted figures.** Otherwise it changes what is shown, and the row stays doubtful (Q2).
- **The money rules run before `confirm`,** so 5 × ₹11.70 read as ₹53.50 by both readers is corrected by M1 when the gap is exactly ₹5.00. `confirm` is for a group that does not add up in another way (Q3).
- **A row that only AI sees, inside a cut-out,** is a row the phone missed. It is not added. Its group is blocked (Q4).
- **A row with a doubtful figure is "could not confirm" for CAL-01** if any mix of the readings of that row fails to multiply (Q5).
- **A doubtful page when AI cannot help** still counts as read, because every row was seen. Its doubtful figures stay untrusted (Q6).
- **What a phone reader notes about payments, tax and discounts** counts if either reader saw it (Q13).

## Build order

| Stage                             | Stories                                    |
| --------------------------------- | ------------------------------------------ |
| 1. This document                  |                                            |
| 2. Test material and measurements | S54.2, S54.3, the stand-in for S49 and S50 |
| 3. What can be trusted            | S46, S47, S48                              |
| 4. What is looked at again        | S49, S50                                   |
| 5. Findings from photos           | S51, and the data of S52                   |
| 6. The screens                    | S52, S53, S48.3                            |
| 7. Simulation and final tests     | S54                                        |

## Where the documents disagree, and what we do

| Found                                                                                                                         | What F5 does                                                                                          |
| ----------------------------------------------------------------------------------------------------------------------------- | ----------------------------------------------------------------------------------------------------- |
| The trap "₹58.50 printed, both read ₹53.50" expects `confirm`. M1 corrects the same case first                                | Order of the design: money first (Q3)                                                                 |
| "If both readers agree on a mismatch, it is a possible billing error, not a misread", but M1 changes an agreed amount         | M1 needs the printed total to prove it. Without that, nothing is changed                              |
| `04-checks.md`: CAL-02 can be "Likely error" on PDFs. The mixed bill is not mentioned                                         | A point follows its weakest page (S51.8)                                                              |
| The mockup's `confirm` for "Likely error". `01-reading.md` says it is not sent while the photo test is not passed             | Not sent. Built, and tested with the setting on                                                       |
| The design stores votes "until the last crop is finished"                                                                     | The raw readings are kept, and the votes are worked out from them each time. They go with the session |
| The design reserves the allowance before the first look, then sends crops. F2 reserves when a page needs AI                   | The allowance is raised for pages that need only a cut-out                                            |
| `statusOf`: the design has "read" for a page that is kept after the phone read it. F2 says "partly" for one with missing rows | F2's "partly" stays for missing rows. A page with doubtful figures only is "read"                     |
| The design's simulation misreads whole rows. The phone's own mistakes come from saved readings                                | Both are used: measured rates for the phone, the invented model for AI                                |
| The plan says F5 runs before F4, and `nextStep` can ask about pages                                                           | It is built and answers "not sure". No question is shown (S54.4)                                      |
| The PRD (FR7.4) lets "confirmed" points into downloads. F6 is not built                                                       | The mark is in the data (S53.4). F6 proves the rest                                                   |
| The design counts pages for "Could not check" once. F3 lists each check                                                       | F3's list stays                                                                                       |

## Where each requirement is covered

| Requirement                                     | Here          |
| ----------------------------------------------- | ------------- |
| FR5.7 trust level for each figure               | S46, S47      |
| FR5.9 two readers, crops, second look           | S46, S49, S50 |
| FR7.2 reading errors apart from billing errors  | S48, S51.2    |
| FR7.4 possible issues, marked, not in downloads | S53.1, S53.4  |
| FR7.5 the first look may change                 | S53.3         |
| FR7.6 "could not confirm", no amount            | S52           |
| FR8.19 no finding on an unconfirmed figure      | S51.1         |

## Where each criterion of the feature plan is covered

| Criterion                                                           | Here              |
| ------------------------------------------------------------------- | ----------------- |
| PDF skips the first look; opens finished; leaves with a button      | S53.1, S53.2      |
| First-look points may change, not in downloads or letters           | S53.3, S53.4      |
| No finding on an unconfirmed figure; no wrong figure accepted       | S51.1, S54.1      |
| 40% rule; no AI needed sends no page                                | S49.2, S49.3      |
| Two readings or strict sums; total proof cases                      | S46.1, S47        |
| "Could not confirm" with page and row; no screen asks for a check   | S52               |
| An error in the total is reported; a misread is corrected or listed | S48, S51.2, S54.4 |
| AI help fails: breakdown, points and retry                          | S50, S53.7        |
| A failed page is never read; an unread row blocks                   | S50.6             |
| Simulation, one AI and two, both routes                             | S54.4             |

## Still open after F5

- The postponed phone tests and the 20-photo test of F2. They are not run here.
- Real AI. Its misread rates in the simulation are assumed until F8.

## Progress

Kept up to date while building, so a new session can continue from here.

| Stage             | State                                                                                                                                                                                           |
| ----------------- | ----------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| 0. Starting point | Done on 30 December 2026. Local main brought up to date with a fast-forward to d13bb8b. `npm run check` passed, and `npm run e2e` had 826 passed, 14 skipped. Branch `f5-trust-a-photo` created |
| 1. This document  | Written. Review comes next                                                                                                                                                                      |
