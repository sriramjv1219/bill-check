# F5. Trust the result from a photo

Status: written while the founder was away. The founder answered all 21 questions on 30 December 2026. The document as a whole still waits for approval.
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
- **Blocked group:** a row of it is missing. Nobody could read it, no reading has its amount, or both phone readers saw it and AI lacks it. No money rule and no total proof runs, and nothing rests on its total.
- **A row in one reading only,** where two readings covered that part of the page: no point rests on that row or on the total of its group. The money rules still run, so a row that was read twice can be found.
- **Unusable PDF page:** a page with real text of its own that our rules could not use (`P1.why` is set). A scan has no such text. It is a photo page.

## How to read the stories

Each story has criteria (S46.1) that a test names. "Bill" always means a made-up bill. The last F3 story is S45.

## S46. Have every reading of a figure compared

- **S46.1** A figure is `read_twice` only if two different readings gave the same value, by the table "Compare each figure". A quantity that one reader missed also counts, if the rate and amount agree and the sum fits exactly. The first and second look of AI are two readings. One reader alone never makes a figure trusted, except through S47.
- **S46.2** With an AI cut-out, any two of three equal readings win. If both phone readers agree and AI differs on a cut-out, the phone's value stays `read_twice`.
- **S46.3** With a whole page read by AI, there is still one table of votes. If both phone readers agree and AI differs, the figure is `disputed`, unless a sum that the printed group total supports settles it.
- **S46.4** After a second look, the value with at least two votes wins if no other value also has two. With two AIs, the first and third look come from one AI and count as one vote.
- **S46.5** A row that both phone readers saw and AI's whole page lacks stays, is doubtful, and blocks its group until the second look settles it. A row that only one reading has, also one that only AI sees in a cut-out, stays in the list as `read_once`. No point rests on it or on the total of its group. With two AIs, the third look can confirm it.
- **S46.6** A column is "not printed" only if neither reader found its heading and neither found a value in it on that page. If the heading or one value was seen, an empty figure is doubtful.
- **S46.7** AI's rows are matched by item text and order, then amount, rate, quantity and date. Never by row number.
- **S46.8** A figure that is `disputed` to the end is shown with AI's value, otherwise PaddleOCR's, marked "not clear".
- **S46.9** Figures copied from PDF text are `exact_text`. Nothing in F5 changes them, and the 30 PDF bills give the same findings as before F5.

## S47. Have a sum prove figures, within strict limits

- **S47.1** One reading's quantity, rate and amount become `adds_up` only if they multiply to the paisa, the other reader saw the row, and it has no different number for any of the three.
- **S47.2** For a quantity of 1, 10, 100 or 1,000, the other reader must also have the same rate or the same amount. On every route.
- **S47.3** When all readings differ, a reading that multiplies is used only if the printed group total supports its amount: two readings of that total agree, no row is missing, every other amount in the group is trusted, and the group fits exactly. Otherwise `disputed`.
- **S47.4** Total proof: amounts become `adds_up` only if one reader has an amount on every row of the group, the other has no extra row, no row is missing, those amounts come from that reader alone over all pages of the section, and they add up exactly to a total that two readings agree on. If the two readers' amounts differ and both add up, nothing is proven. The reader may have a row that the other lacks. A discount or tax line between the rows and the total stops it, unless that line is read twice and the sum is exact with it.
- **S47.5** Every case in the design's table "Total proof" is a named test and gives the expected result, as does "both add up". An amount with a real error is reported by CAL-01 only if it was also read twice. If only the total proves it, the row is "could not confirm". Two misreads by one reader that cancel out are counted and reported on every photo set. Target 0.
- **S47.6** Total proof covers amounts only. It can support CAL-02 and CAL-03 of other groups and the breakdown, never CAL-01.

## S48. Have a misread told apart from a billing error

- **S48.1** M0 to M4 run in order after every reading, on photo pages only, on groups that are not blocked. Each rule is its own function. M1 corrects an amount only after AI has read it. Until then the amount stays as it was read, and is doubtful (Q4).
- **S48.2** Each rule has a test where it applies, one where the gap is off by more than ₹1, one with a missing row, and one where two things could explain the gap. In the last three, nothing changes.
- **S48.3** Every change can be seen, beside what was read: "worked out from the total" on a line, and the sentence of Q1 on a total. A row that was read twice is named where it was taken out. A row that moved to its own heading has no changed figure, so it has no mark.
- **S48.4** A real error carried into the printed total is never repaired: 5 × ₹11.70 charged as ₹91.50 stays, and CAL-01 reports it.
- **S48.5** No money rule changes a figure or date that the family corrected, and it starts no look. If a later reading of that line differs from the one that was corrected, the correction is dropped (Q16).
- **S48.6** On all 60 answer keys, read without a mistake, the money rules hide no expected finding and add none.

## S49. Have only the doubtful parts looked at again

- **S49.1** On a page the phone read, a figure is doubtful by the table "What is still doubtful?". On a page AI read whole, only these are: a row or total behind a possible point, any row of a group that does not add up, a row that both phone readers saw and AI lacks if a check needs its group, and the stay dates. A doubtful figure that no check needs starts no request.
- **S49.2** Up to 40% doubtful rows on a page sends only cut-outs (`rows_disagree`, `total_doubtful`, `dates_doubtful`). More than 40% sends the whole page (`too_doubtful`). Tested at exactly 40% and just above.
- **S49.3** A photo bill that needs no AI sends nothing at all: no page, no cut-out, no allowance request.
- **S49.4** `nextReading` alone starts a page's reading and its cut-outs. `nextStep` alone starts a second look after a whole page, a third look, `confirm`, and a look at an amount that began to wait for AI after the cut-out of its page (Q4). A test searches the code for any other caller.
- **S49.5** `nextStep` passes the design's 19 cases and 10,000 random bills. No item is sent twice for one look, except after a reload or a retry.
- **S49.6** At most three cut-outs for a page, in the order rows, totals, dates. The first uses the page's first reading, unless AI was already asked about this page. The others are extra looks. A split (S50.4) or a retry adds a request, each as an extra look.
- **S49.7** A rows cut-out holds the doubtful rows and three rows on each side, from the full-size photo, turned and straightened, with the heading line above. Rows more than 10 rows apart are stacked blocks. Checked against the row positions in the answer keys, on straight, tilted and turned photos. At least 98% of the cut-outs hold the right rows. AI's own positions are measured in F8.
- **S49.8** A totals cut-out goes from the first to the last doubtful total with two lines on each side. A dates cut-out has the lines with the stay dates. If they were not found on a page the phone read, it is the top quarter of page 1. A total with no position, and on a page AI read whole also a date with none, sends the whole page and asks only for that.
- **S49.9** On a page AI read whole, the place of a row comes from a phone reader if one saw it. Otherwise it comes from AI, if AI's places run in order and do not overlap. If they do not, the whole page is sent.
- **S49.10** A rows or totals cut-out never holds the top of the page with the patient's details. Only a dates cut-out or a whole page can.
- **S49.11** A request for another look has the item names and what is wanted. It never has a figure that was read, and never says that readers disagreed.
- **S49.12** With one AI, there is no third look. With two, the first AI reads the same cut-out once more when the readings differ.

## S50. Lose nothing when AI help fails

- **S50.1** Every look is saved as "sent" before it leaves, then as "read" or "failed". An item whose look was read or failed is not sent for that look again, except when the family taps "Try again" after a failure. A reload in the middle sends it once more, as one extra look.
- **S50.2** AI busy, offline or at a limit: nothing is recorded for the look, the result is shown, and "Try again" sends only what is left. Parts already read are kept. At a limit, the button comes only after the time the server gave.
- **S50.3** `BAD_READING` twice, or `UNREADABLE`: the look failed, and its items go to "could not confirm". A failed second look has no third.
- **S50.4** A rows cut-out that is cut off is split into two requests, and neither is split again. If fewer than two extra looks are left, or if it holds totals or dates, it counts as `BAD_READING`.
- **S50.5** `NO_LOOKS_LEFT`: the rest goes to "could not confirm", and no "Try again" is offered for it.
- **S50.6** A page that failed is never treated as read. A row nobody could read blocks CAL-02, CAL-03 without subtotals, total proof and M0 to M4 for its group.
- **S50.7** Every check that could not finish because AI help failed is named, with its page and row where it has them.
- **S50.8** Discard, 30 idle minutes, and a late reply after either leave nothing behind, also during a look.

## S51. See points from photos that rest on trusted figures only

- **S51.1** After every allowed reading, no point rests on a figure that is not trusted. Each check needs the figures in the design's table "What must be trusted".
- **S51.2** CAL-01 on a photo: a small misread of the quantity or rate that would explain it sends it to "could not confirm". If a small misread of the amount would explain it, it needs one more look (`confirm`), and is shown only if AI reads the same amount. Only a group that is proven to add up with the printed amount needs no such look. As decided in F3 (Q10), only an amount above quantity × rate is a point at all.
- **S51.3** CAL-02, and CAL-03 without subtotals, also need every row of the group in two readings.
- **S51.4** LOS-03 with more than three lines outside the stay says "could not check". Stay checks need stay dates that two readings agree on.
- **S51.5** RX-03, RM-02 and DUP-01 need both lines trusted.
- **S51.6** A figure with paise that belongs to no column stops CAL-01 on that row (`unplaced_figure`). An MRP that only one reader found is never the base of a point: it is "could not confirm" if it is below the rate (Q6). An MRP column with nothing on the row in any reading is "could not check" (`figure_not_read`).
- **S51.7** The rules for "Likely error" on photos are built and tested with the setting on. In the app the setting is off, so every point that rests on a photo says "Worth asking", and no look is sent for "Likely error".
- **S51.8** A point that rests only on PDF text, in a bill that also has photos, keeps its own wording. A point follows its weakest page.
- **S51.9** `04-checks.md` "When a check says could not check" holds for photo pages too, including tax or discount columns that nobody could read.
- **S51.10** A point must hold under each reader's version of the doubtful figures and names that its check reads: its rows, its group, returns, insurer and newborn words, room names and stay dates. Text that would silence a check silences it if any reading has it, also for a point on a PDF page of a mixed bill (Q5).
- **S51.11** On photo pages, page numbers and row numbers prove that every page is here only if two readings agree on them. Otherwise the pages are not proven, and a total above its rows is "could not check".
- **S51.12** A bill with an unusable PDF page stays as in F3: no points, no possible points, no look is sent, and the approved sentence names the page. With and without photos in the bill. A scanned PDF is not such a page: it follows the photo rules.
- **S51.13** The same readings always give the same points, the same lists and the same next look.

## S52. See what could not be confirmed

- **S52.1** Each possible point that the rules keep out is listed once under "What we could not confirm", with its page, and its row or line where it has one. Never an amount.
- **S52.2** It is listed only if a possible point rests on it. A doubtful figure that no check needs is not listed.
- **S52.3** No screen and no message asks the family to check a figure.
- **S52.4** With no point left after a look failed, the heading is "We could not finish checking the photos", with "The breakdown is shown below. No points are shown until the check is finished." If something was not read, or AI help was unavailable, at a limit or out of looks, it is "in the part we could check". Otherwise "in the checks we could run".
- **S52.5** Above the points: "This bill was read from photos, so every point says "Worth asking"." if every page is a photo, and the sentence of Q1 if some are. Under the new list, the approved sentence is "These are left out of the points above, the letters and the summary." Letters come with F6, so until then it ends after "above" (Q1).

## S53. Follow the first look

- **S53.1** A bill with a photo page opens on "First look at your bill". Two bills do not: one saved before F5 (Q15), and one of S51.12. While rows are looked at again, the first three possible points (Q10) stand under "Possible points, still being checked", with "Still checking. These points cannot be downloaded yet." and no button to go on. When the looks are finished, given up or not needed, the button "See the bill check" appears and the list of possible points goes. The screen never moves on by itself.
- **S53.2** The text of the finished screen, the first that fits: if AI help was not available, a look failed, or a page was not read, the heading stays "First look at your bill", with "Some of the bill was not checked. See below." If no row needed another look, it opens finished with "Your bill check is ready" and "No rows needed to be read again." Otherwise "The second look is finished" and "We read the doubtful rows again." A bill read only from PDF text skips this screen.
- **S53.3** While rows are read again: "2 of 7 done", "This may change", and nothing to do. It counts the rows, totals and stay dates that were asked about (Q13). The progress is announced to screen readers.
- **S53.4** First-look points are marked in the data as not allowed in downloads or letters.
- **S53.5** After a reload, the family is on the screen they were on.
- **S53.6** On a bill with a photo page, the first look opens again after a page is added or retaken, or after "Try again". If a whole page is waiting, "Try again" goes to reading first. The current result stays until the new one is ready.
- **S53.7** If looking again failed: the approved box, "Try again", and only the points that do not depend on those rows.
- **S53.8** Text at 360 pixels and at 200% zoom needs no sideways scrolling, and there are no automatic accessibility failures.

## S54. Know how good it is

- **S54.1** On the saved readings of the 30 made-up photo bills, wrong figures accepted: 0. Rows trusted on the phone, for good and poor photos: no worse than 2 points below the design's table. Pages that need no AI, on good photos: the same.
- **S54.2** Wrong figures that both readers agree on are counted on their own, for each field and each page style. Target 0.
- **S54.3** Each hard page style has its own bill, readings and result. A fresh set, with a new seed and layouts not used before, has 0 wrong figures accepted. Its share of trusted rows is reported.
- **S54.4** The design's simulation runs through `packages/core`, for one AI and two, and for both values of `READING_ROUTE`, with the phone readers' measured mistakes, and with "not sure" as the answer to "Is every page here?". "Worth asking" is right at least 75% of the time at 97% of lines. With the photo setting switched on in the simulation only, "Likely error" is right at least 95% at 98%, and on at most 2 in 100 correct bills wrong. The rates of AI are assumed: one AI repeats 30% of its misreads. Two share 30%, and the first repeats 60% of its own. The results at 20%, 40% and 60% are reported beside it (Q12).
- **S54.5** A good and a poor photo bill go through the browser with AI help, with AI blocked from the start, and with AI failing halfway, for both values of `READING_ROUTE`. Each forced failure of the design that belongs to F5 is a test: 40% and just above, each reason for a cut-out, an answer that is cut off, no looks left, all readings differ, and `confirm`.

## What F5 replaces in F2 and F3

| Written there                                                                                                                                            | From F5 on                                                                                                                                                                                           |
| -------------------------------------------------------------------------------------------------------------------------------------------------------- | ---------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| F3 Q1: no points for a bill with a photo page                                                                                                            | Replaced, also for a bill that is partly PDF and partly photo (Q2). `canCheck` asks that every page was read by a version that notes what the checks need. The rules above keep doubtful figures out |
| F3 Q1: "Some pages of this bill are photos. We cannot check a bill that mixes PDF and photo pages yet.", and "Findings from photos are not checked yet." | Not shown any more, except the second one for a bill saved before F5 (Q15)                                                                                                                           |
| F3, first gap of the audit: a PDF page whose text could not be used turns off every point                                                                | **Not replaced.** The founder decided it, and nothing says that F5 changes it. The sentence and the behaviour stay, also if the bill has photos as well                                              |
| F3 S41.8: no finding for a bill with a photo page                                                                                                        | Replaced by S51.1. Its tests now prove that no finding rests on an untrusted figure                                                                                                                  |
| F2: doubtful rows were not passed to `nextReading`                                                                                                       | Done in S49                                                                                                                                                                                          |
| F2: `leftOver` was not used                                                                                                                              | Used in S49.1 and S51.6                                                                                                                                                                              |
| F2: a page that lists advances does not say what was paid                                                                                                | Stays unknown. CAL-06 and the balance part of CAL-07 do not run, as in F3 (Q3 and Q11 there)                                                                                                         |
| F3 Q21: tax columns that AI does not report                                                                                                              | AI's answer has no word for "there is a tax column". See Q11                                                                                                                                         |

**A bill that is partly PDF and partly photo.** The pages are one bill. Sections and totals run over both kinds of page. Every figure keeps its own trust: `exact_text` on the PDF page, the photo rules on the other. The money rules change only figures on photo pages. A point that uses any photo figure is a photo point. F3 feared that a misread photo page would turn a correct PDF page into a point. Two rules stop that: every figure behind a point must be trusted, and a point must hold under every reading of what is doubtful elsewhere on the bill (S51.10, Q5).

## Rules where the design is silent

Each has its question, and the founder answered them on 30 December 2026.

- **A money rule makes a figure trusted only from trusted figures.** Otherwise it changes what is shown, and the row stays doubtful (Q3).
- **M1 asks AI first.** The design corrects the amount at once. The founder chose on 30 December 2026 to have AI read it before (Q4). It goes in the cut-out of the doubtful rows. `confirm` is for a group that does not add up in another way.
- **A row is "could not confirm" for a check** if any mix of its readings would make a point (Q7).
- **A point must hold under each reader's version of what is doubtful** (Q5).
- **A group that cannot be tested against a total** needs the `confirm` look too (Q9).
- **What a phone reader notes about payments, tax and discounts** counts if either reader saw it (Q14).
- **The discount or tax of a line** that one reader saw is asked about again if a possible point rests on it (Q17).

## Finished means

The table "Finished means" of [F1](F1-start-a-private-check.md) holds for every story, all F1, F2 and F3 tests pass, and `/verify` passes.

## Build order

| Stage                             | Stories                                                                                                                                                            |
| --------------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------ |
| 1. This document                  | Done. Three reviews against the design: 26, then 15, then 10 findings. All fixed. The fixes of the third review were not reviewed again: three rounds is the limit |
| 2. Test material and measurements | S54.2, S54.3, the stand-in for S49 and S50                                                                                                                         |
| 3. What can be trusted            | S46, S47, S48                                                                                                                                                      |
| 4. What is looked at again        | S49, S50                                                                                                                                                           |
| 5. Findings from photos           | S51, and the data of S52                                                                                                                                           |
| 6. The screens                    | S52, S53, S48.3                                                                                                                                                    |
| 7. Simulation and final tests     | S54                                                                                                                                                                |

## Where the documents disagree, and what we do

| Found                                                                                                                                                               | What F5 does                                                                                                                                                                    |
| ------------------------------------------------------------------------------------------------------------------------------------------------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| The trap "₹58.50 printed, both read ₹53.50" expects `confirm`. M1 can explain the same case                                                                         | AI reads the amount in the cut-out of the doubtful rows, then M1 corrects it (Q4). `confirm` is tested with an amount that was read too high, in a group that M1 cannot explain |
| "If both readers agree on a mismatch, it is a possible billing error, not a misread", but M1 changes an agreed amount                                               | M1 needs the printed total to prove it. Without that, nothing is changed                                                                                                        |
| `04-checks.md`: CAL-02 can be "Likely error" on PDFs. The mixed bill is not mentioned                                                                               | A point follows its weakest page (S51.8)                                                                                                                                        |
| `08-tests-and-build.md` and `03-api-and-limits.md` have a `confirm` look for "Likely error". `01-reading.md` says it is not sent while the photo test is not passed | Not sent. Built, and tested with the setting on                                                                                                                                 |
| The design stores votes "until the last crop is finished"                                                                                                           | The raw readings are kept, and the votes are worked out from them each time. They go with the session                                                                           |
| The design reserves the allowance before the first look, then sends crops. F2 reserves when a page needs AI                                                         | The allowance is raised for pages that need only a cut-out                                                                                                                      |
| A page that needed whole-page AI, which could not help: `01` and `02` say "read" if the phone read it, `03` and `05` say "not read"                                 | "Partly read", as in F2: its lines are shown, and checks that need every page do not run (Q8). A page that needed only cut-outs is "read"                                       |
| `01`: findings from PDF text "are always shown". In F3, words elsewhere on the bill can silence a check, and on a mixed bill those can be on a doubtful photo row   | Each reading of those words counts (Q5)                                                                                                                                         |
| `04`: an MRP that only one reading found "goes to could not confirm". `05` lists there only what is a possible point                                                | Only if it is below the rate (Q6)                                                                                                                                               |
| `08`: CAL-01 still reports an error in an amount that the total proves. `01`: such an amount can never support CAL-01                                               | Both hold if the amount was also read twice (S47.5)                                                                                                                             |
| `02` puts `money.ts`, `trust.ts` and `evidence.ts` in three places                                                                                                  | One folder, `packages/core/src/photo/`, so each rule is easy to find                                                                                                            |
| `01` says a failed look is never sent again. `05` and the mockup offer "Try again" after a failed look, and `08` allows a retry                                     | "Try again" is the one exception (S50.1)                                                                                                                                        |
| The table "What is still doubtful?" and the text on the second look give two meanings of doubtful, and only another table names a row that AI lacks                 | One meaning for each route, with that row in it (S49.1)                                                                                                                         |
| `02`: a corrected figure of the family "wins". F3 (S44.5) drops a correction if its page is read again                                                              | It is dropped only if that line is read differently (Q16)                                                                                                                       |
| "At most three requests" for cut-outs, and a cut-off one is split in two                                                                                            | Three cut-outs, and a split adds a request (S49.6)                                                                                                                              |
| The design's simulation misreads whole rows. The phone's own mistakes come from saved readings                                                                      | Both are used: measured rates for the phone, the invented model for AI                                                                                                          |
| The plan says F5 runs before F4, and `nextStep` can ask about pages                                                                                                 | It is built and answers "not sure". No question is shown                                                                                                                        |
| The PRD (FR7.4) lets "confirmed" points into downloads. F6 is not built                                                                                             | The mark is in the data (S53.4). F6 proves the rest                                                                                                                             |
| The design counts pages for "Could not check" once. F3 lists each check                                                                                             | F3's list stays                                                                                                                                                                 |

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

| Criterion                                                                | Here                |
| ------------------------------------------------------------------------ | ------------------- |
| PDF skips the first look; opens finished; leaves with a button           | S53.1, S53.2        |
| First-look points may change, not in downloads or letters                | S53.3, S53.4        |
| No finding on an unconfirmed figure; no wrong figure accepted            | S51.1, S54.1        |
| 40% rule; no AI needed sends no page                                     | S49.2, S49.3        |
| Two readings or strict sums; total proof cases                           | S46.1, S47          |
| "Could not confirm" with page and row; no screen asks for a check        | S52                 |
| An error in the total is reported; a misread is corrected or listed      | S48, S51.2, S54.4   |
| AI help fails: breakdown and points stay, unfinished checks named, retry | S50.2, S50.7, S53.7 |
| A failed page is never read; an unread row blocks                        | S50.6               |
| Simulation, one AI and two, both routes                                  | S54.4               |

## Still open after F5

- The postponed phone tests and the 20-photo test of F2. They are not run here.
- Real AI. Its misread rates in the simulation are assumed until F8.

## Progress

Kept up to date while building, so a new session can continue from here.

| Stage                         | State                                                                                                                                                                                                                                                                                                                                                                                                                                                                        |
| ----------------------------- | ---------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| 0. Starting point             | Done on 30 December 2026. Local main brought up to date with a fast-forward to d13bb8b. `npm run check` passed, and `npm run e2e` had 826 passed, 14 skipped. Branch `f5-trust-a-photo` created                                                                                                                                                                                                                                                                              |
| 1. This document              | Done. Three reviews against the design: 26, then 15, then 10 findings. All fixed. The fixes of the third review were not reviewed again: three rounds is the limit                                                                                                                                                                                                                                                                                                           |
| 2. Test material              | Done. Reader versions of the saved readings match the installed ones. New: 10 photo bills with keys and readings (4 hard styles, a fresh set of 6), 14 planted misreads, and a stand-in for AI that answers cut-outs and further looks. On every made-up photo, both readers never agree on a wrong figure or total. First review: 13 findings, second: 6, all fixed. On one fresh photo, 8 lines are read with their row number in the name. Third: 4, all fixed            |
| 3. What can be trusted        | Built in `packages/core/src/photo/`. On the phone alone, quantity, rate and amount are trusted for 99.5% of good and 98.1% of poor photo lines (design: 98.1% and 82.2%). No wrong figure is trusted, and no money rule changes a bill that was read right. First review: 20 findings, second: 17, third: 16, all fixed. The fixes of the third review were not reviewed again by themselves: three rounds is the limit, and the last review of the whole branch covers them |
| 4. What is looked at again    | Built: cut-outs, the 40% rule, `nextStep`, second and third looks, and every failure. First review: 8 findings, second: 7, third (together with Stages 5 and 6): 13 for the three stages, all fixed. Three rounds is the limit, so the last review of the whole branch covers the last fixes                                                                                                                                                                                 |
| 5. Points from photos         | Built: the 16 checks on photos, "could not confirm", and the softer wording. The setting for the photo test is off, so every photo point says "Worth asking". First review: 11 findings, all fixed. Second: part of the 13 above. The worst were wrong points on a correct bill: a doubtful tax beside a subtotal, a tax in % of a doubtful amount, a row nobody read that can have a tax, and a short page photographed twice                                               |
| 6. The screens                | Built: first look, "worked out from the total", "could not confirm", and "Try again". First review: 9 findings, 2 smaller ones and 3 missing tests, all done. Second: part of the 13 above. One was about privacy: a name that the family typed could be sent to AI with a cut-out. It no longer is                                                                                                                                                                          |
| 7. Simulation and final tests | Done. Results are below. The review of the whole branch had three rounds: 6 findings, then 3, then 3. Three more came from random bills. All fixed. The fixes of the third round (3146fc5) were not reviewed again: three rounds is the limit. After the answer to Q4 (ask AI first), the whole branch was reviewed twice more: one finding each time, both fixed                                                                                                            |

### Results of Stage 7

On made-up bills only. The real AI was not used. First measured on commit 3146fc5. The simulation was run again in full on 31 December 2026, on commit f27f986, so with the answer to Q4 (ask AI first) and the fixes of the last two reviews. Of the table of the simulation, one cell changed: "Likely error" on `device_first` with two AIs, from 24 of 24 to 25 of 25. The notes below it stay true. The counts of the 30 photo bills and the hard page styles are fixed in tests, which pass on that commit too. The comparison of the 98 PDF bills with main was not repeated.

**Tests.** `npm run check` passes. `npm run e2e`: 861 passed, 15 skipped. Each skipped test belongs to the other screen size or build. 98 made-up PDF bills, with the 30 of the design, give the same points and the same "could not check" as main before F5.

**The 30 photo bills, from the saved readings**

|                                                  | Good photos | Poor photos |
| ------------------------------------------------ | ----------- | ----------- |
| Lines trusted on the phone                       | 99.5%       | 98.1%       |
| Wrong figures accepted                           | 0           | 0           |
| Wrong figures that both readers agree on         | 0           | 0           |
| Points found, phone alone                        | 89 of 106   | 29 of 47    |
| Points missed, phone alone                       | 17          | 18          |
| Extra points                                     | 0           | 0           |
| Points found, with a made-up AI that reads right | 100 of 106  | 39 of 47    |
| Pages that need AI                               | 45 of 145   | 39 of 78    |

**Hard page styles, lines trusted on the phone:** dot-matrix 61.1%, no rate column 0.0%, ruled table 90.6%, stamp 85.7%, the others 100%. Without a rate column there is no sum that can prove a line.

**The simulation.** Four runs with different random numbers. One AI repeats 30% of its misreads, or two share 30% (Q12). "Is every page here?" is answered "not sure". "Likely error" is switched on in the simulation only.

| Route          | AI  | "Worth asking" right at 97% (target 75%) | "Likely error" right at 98% (target 95%) | Correct bills with a wrong "Likely error" (target at most 2%) | Correct bills with any wrong point at 97% | Real errors shown at 97% |
| -------------- | --- | ---------------------------------------- | ---------------------------------------- | ------------------------------------------------------------- | ----------------------------------------- | ------------------------ |
| `device_first` | one | 99.6%                                    | 23 of 23                                 | 0%                                                            | 0.8%                                      | 82.9%                    |
| `device_first` | two | 99.6%                                    | 25 of 25                                 | 0%                                                            | 0.8%                                      | 82.9%                    |
| `ai_first`     | one | 90.3%                                    | 2 of 2                                   | 0%                                                            | 15.0%                                     | 56.7%                    |
| `ai_first`     | two | 85.7%                                    | 3 of 3                                   | 0%                                                            | 22.1%                                     | 58.1%                    |

Every target is met at 30%. What these numbers do not prove:

- On `ai_first`, "Likely error" was shown 2 or 3 times at 98%, and never at 97%. That is too few to prove 95%.
- On `ai_first`, "Worth asking" falls as AI repeats itself more. At 97% of lines, with one AI: 92.0% at a repeat rate of 20%, 83.9% at 40% and 78.6% at 60%. With two: 87.9%, 77.9% and **70.0%, which is below the target**. On `device_first` it stays at 99.6%.
- On `ai_first`, wrong figures are trusted when AI makes the same mistake twice: at 97%, 199 of 95,285 with one AI and 321 of 96,668 with two. On `device_first` there were none.
- If AI made the same mistake as the phone 30% of the time, `device_first` would trust about 150 of 78,500 figures wrongly, "Worth asking" would be right 97.9% of the time, and 4.2% of correct bills would get a wrong point. F8 has to measure this.
- With one page missing, every target that could be measured is still met. "Worth asking" at 97% is 96.9% on `device_first`, and 86.9% (one AI) or 82.0% (two) on `ai_first`. One wrong figure was trusted on `device_first`.

**In the browser.** A good and a poor photo bill, with AI help, without it, and with AI failing halfway, on both routes, at phone and desktop size. In Chrome with the real phone readers, bill-013 gave exactly the 4 points of its answer key without AI, and no page left the phone.

**Not checked:** a real phone, real photos and the real AI. The browser inside the Claude app stops the photo readers, so photos were not tested there.

**Next:** the founder approves this document. [F5-open-questions.md](F5-open-questions.md) is answered. What stays open is under "Still open after F5".
