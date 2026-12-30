# F3. See what to question

Status: written overnight, waiting for the founder's approval.
Date: 29 December 2026

Sources: the feature plan (F3), the approved mockup, the version 4 design (mainly `04-checks.md`) and the PRD, all outside this repository. Where they differ, follow "If two documents disagree" in `design-v4/README.md`. This feature builds on [F2](F2-add-a-bill.md). The founder's answers to the choices Q1 to Q23 are in [F3-open-questions.md](F3-open-questions.md).

## Feature description

**What it is.** After a PDF bill is read, fixed rules run 16 checks. The family sees polite questions, each with its page, row and amount, and a list of what could not be checked.

**Who it is for.** Families checking a hospital bill, often at the billing desk.

**Why it matters.** It is the core promise of the app. A wrong question on a correct bill is the worst thing it can do.

**What a family sees, for a PDF bill**

1. **Bill check:** how many points, the amount in question, the top 3, the other points, where the money went, what we could not check, and every line.
2. **One point:** the row from the bill, why we noticed it, what to ask, the paper to ask for, who to ask, and "Will ask" or "Not pursuing".
3. **Correct a line, or the hospital and dates,** and the checks run again. Nobody is asked to check anything.

A bill with any page read as a photo keeps the F2 screen and says "Findings from photos are not checked yet." A bill that mixes PDF and photo pages says "Some pages of this bill are photos. We cannot check a bill that mixes PDF and photo pages yet." (Q1) Where only the text of a PDF page could not be used, the screen names the page instead, and there are still no points.

**Not in F3**

| Left out                                                | Comes with |
| ------------------------------------------------------- | ---------- |
| Questions about pages, and "Is every page here?"        | F4         |
| Findings from photos, "could not confirm", second looks | F5         |
| "Choose what to ask", report, letters and downloads     | F6         |
| Ratings, saving, deletion code                          | F7         |

## How to read the stories

Each story has criteria (S36.1) that a test names. "Bill" always means a made-up bill.

## S36. Know that every rule has an owner and a history

- **S36.1** `rules.json` has exactly one entry for each of the 16 checks, with every field of the design, and one version number.
- **S36.2** A missing entry or field, a live check with no `passedOn`, or a changed rule without a new version and a history line fails `npm run check`.
- **S36.3** The owner of all 16 is "founder". No person's name is in the file.
- **S36.4** A check set to "shadow" or "off" shows the family nothing as a finding. "Off" is listed as not run.
- **S36.5** `test-bills/verify.py` follows the current rules and shares no code with the app. The harder bills of `08-tests-and-build.md` that F3 needs, and a bill for each rule under "Rules where the design is silent", have their own answer keys.

## S37. Have the arithmetic of the bill checked

CAL-01, CAL-02, CAL-03, CAL-04, CAL-06, CAL-07, as in the table of `04-checks.md`.

- **S37.1** Each finds every expected error on the 60 answer keys and nothing extra. A check that a key lists as `may_also_flag` may flag that bill.
- **S37.2** Each passes on at least 10 bills with the error and 30 without.
- **S37.3** 1,000 random correct bills give no arithmetic findings.
- **S37.4** Each "could not check" case of `04-checks.md` that applies to a PDF has a bill: missing or unread page, unread row, no rate or quantity, unread tax or discount, part discount, two percentages, pages not proven complete.
- **S37.5** Line tax and discount, in rupees or %, a discount on the total, tax, round-off and a refund on correct bills give nothing.
- **S37.6** No finding is stronger than the class in the table of `04-checks.md`, and its amount is the one that table gives (FR8.18).

## S38. Have the price checked against the printed MRP

- **S38.1** RX-01 and CON-04 pass S37.1 and S37.2.
- **S38.2** A rate of 3 or more times the MRP is "Worth asking" about pack size.
- **S38.3** A row with no MRP is listed as not checked, with the reason. A bill with no MRP at all says so once.

## S39. Have the stay and the rooms checked

LOS-01, LOS-03, RM-02, ROOM-OVERLAP, DAILY-EXCESS.

- **S39.1** Each passes S37.1 and S37.2.
- **S39.2** LOS-01 is always "Worth asking".
- **S39.3** A correct transfer day gives nothing.
- **S39.4** A missing date, or hours and half days, give "could not check".
- **S39.5** An interim bill uses the bill date, and needs no discharge date.

## S40. Have repeated, changed and vague charges checked

DUP-01, RX-03, UNEXPLAINED.

- **S40.1** Each passes S37.1 and S37.2.
- **S40.2** The same medicine on different days, and a rate within 1%, give nothing.

## S41. Get one clear list

- **S41.1** Every finding has page, row, amount, class, who to ask, the paper to ask for and the rules version.
- **S41.2** No rupee is counted twice: each line counts once, at its largest finding, up to its amount. LOS-01 and ROOM-OVERLAP share the room nights. Findings about totals are never added to line amounts.
- **S41.3** Similar findings are grouped into one.
- **S41.4** ICU, operation theatre, procedure, anaesthesia and blood lines say "Complex".
- **S41.5** Order: "Likely error" first, then larger amount, then page order. The first 3 are the top 3.
- **S41.6** Every check that did not run is listed with its reason.
- **S41.7** The same bill and rules always give the same findings.
- **S41.8** No finding is shown for a bill with a photo page.
- **S41.9** Pages count as complete only if proven: printed page numbers with none missing and a known count, or row numbers unbroken from 1 to the last row before the totals, or one whole PDF file with its own text that holds the final total.
- **S41.10** A column that is printed but could not be read blocks the checks that need it. They are listed as not run.

## S42. See the bill check

- **S42.1** A PDF bill opens "Bill check" with the points, the amount in question, the top 3 and the other points.
- **S42.2** With no point, I read "We found nothing to question in the checks we could run" and "This does not confirm that every charge is correct." If part of the bill was not read: "in the part we could check". Never that the bill is correct.
- **S42.3** A point opens its detail: the row from the bill, what we saw, why we noticed it, what to ask, the amount, the paper to ask for, and who to ask ("Ask the hospital." or "Complex: consider professional advice"). Questions go only to the hospital. Back returns to the list.
- **S42.4** "What we could not check" lists every reason in plain words.
- **S42.5** "Will ask" and "Not pursuing" are kept after a reload and after checking again.
- **S42.6** All 30 PDF bills give their expected findings in the browser, with no AI.
- **S42.7** As on the F2 screen, part of the bill not being checked is said once with its reason, with "Try again", "Read the remaining pages" or "Add a clearer photo of page 4". "Where the money went", every line, "Change the hospital or dates" and "Add more pages" stay.

## S43. Understand a billing word

- **S43.1** About 40 words have one plain sentence each, in a data file. Known words can be tapped.
- **S43.2** No sentence says what a medicine or test is for, or uses an insurance term.

## S44. Correct a line and check again

- **S44.1** I can correct the text, quantity, rate and amount of any line. Nothing asks me to.
- **S44.2** The checks run again, and a point that no longer holds disappears.
- **S44.3** A point that rests on a correction is "Worth asking" at most.
- **S44.4** Changing the hospital or dates runs the checks again. A typed hospital name is never saved by us.
- **S44.5** A correction is kept after a reload, and dropped if that page is read again.

## S45. Only ever read polite, fixed words

- **S45.1** Every sentence is a template in the wording file.
- **S45.2** No template has a blocked word: fraud, scam, cheat, illegal, overcharge, guilty, refund promised or money "saved".

## Finished means

The table "Finished means" of [F1](F1-start-a-private-check.md) holds for every story, all F1 and F2 tests pass, and `/verify` passes.

## Build order

| Stage | What                                           | Stories       |
| ----- | ---------------------------------------------- | ------------- |
| 0     | Starting point                                 |               |
| 1     | This document                                  |               |
| 2     | Checker, harder bills, rules file, score sheet | S36           |
| 3     | Arithmetic and MRP                             | S37, S38      |
| 4     | Stay and room                                  | S39           |
| 5     | The other checks and all 16 together           | S40, S41, S45 |
| 6     | Screens                                        | S42, S43, S44 |
| 7     | Final tests                                    | S42.6         |

## Rules where the design is silent

Each shows a family less where two readings were possible. The number in brackets is the question.

**Which differences are points (Q10).** CAL-01, CAL-02, CAL-03, CAL-04, CAL-06 and CAL-07 give a point only when the difference is against the family: they are charged more, or credited less, than the bill's own figures give. CAL-01 says nothing about a return (a row with a negative quantity or amount).

**Page numbers.** A printed page number that is out of step with the pages here means that the pages are not proven, also when the rows or the file look whole. That includes numbers that start again in an annexure.

**What a missing part blocks.** A page that is missing, unread, skipped or only partly read: CAL-03 and CAL-06 do not run, and CAL-02 does not run for a section that touches it. A row that nobody could read, such as a jump in row numbers or a line in a regional language: CAL-02 does not run for its section, nor CAL-03 on a bill without subtotals. When pages are not proven complete and the printed total is higher than the rows, CAL-02 and CAL-03 do not run.

**Subtotals and totals.**

- CAL-02 compares a subtotal only when exactly one subtotal belongs to one unbroken block of lines with that section name, and no subtotal stands inside another. Otherwise it does not run for that section.
- CAL-03 compares the subtotals only if they cover every line exactly once. With no subtotals it compares the lines. Where only some lines are under a subtotal, or subtotals stand inside subtotals, it gives a point only if the lines and the subtotals both differ from the total in the same way, otherwise it does not run.
- A point about a total names the page that prints it, the last one if several do. Where no page prints the figure under that name, the point names no page.
- CAL-04 and CAL-07 use printed totals only. With several discounts, or a discount already taken off in the lines, CAL-04 does not run (`part_discount`). The amount to pay is right if it comes out with or without the tax, and with the round-off added or taken off.
- When a discount is already taken off in the lines, the amount to pay is also right if it equals the total without taking the discount off again.
- What an insurer, the patient or someone else has paid is taken off with the advance: balance = amount to pay - advance - other payments (Q11). A point that rests on such a payment is "Worth asking". The balance part of CAL-07 does not run if a line does not clearly say what was paid (approved, claimed, payable or a share), the same line is there twice, payments add up to the advance or a receipt, the balance holds with only some of the payments, with none of them or with no advance beside them, the amount to pay is not the whole bill, or AI read a page. A payment that the balance leaves out looks the same as one that is inside the advance, so neither is a point.
- Tax columns such as "CGST %" and "SGST Amt" are read and added up (Q21). Where they cannot be added up, a row that is dearer by no more than 28% is "could not check".

**Totals that can be read two ways.** A check does not run where a printed figure can mean something else.

- "Grand Total" is read as the total before discount. CAL-07 does not raise its first part if that total is below the lines, or nothing is taken off it and it is not the sum of the lines. CAL-04 takes the percentage of the total or of the lines, whichever is smaller.
- A "Sub Total" under the last heading can be of several sections or of the whole bill. CAL-02 then does not run for that section.
- A subtotal or total can be of the amounts before the discount of each line, or have the tax of the lines in it. Neither is a point.
- A bare figure under "GST %" or "Disc %" is taken as rupees or as a percentage, whichever agrees.
- Tax in several lines: CAL-07 raises no point on the amount to pay.
- CAL-06 does not run with a refund, a second line of advance, or a receipt that is not in a list of advances or deposits. The balance part of CAL-07 does not run with these either.
- A balance equal to the amount to pay is a point only if that amount is the whole bill, and not what is left after the advance.
- A subtotal that is above its rows by no more than the tax of the bill is not a point.
- RX-01 and CON-04 claim nothing for a medicine or item that also has a return on the bill, and list it as not checked.
- A balance on a bill with more advance than its amount is not checked.

**CAL-06 (Q3, Q4).** Only receipts in a list headed as advances or deposits, with no refund, no repeated number and a printed line of credit. Otherwise it does not run. More credit than the receipts show is no point: it is listed as not checked.

**Rooms and days (Q12, Q13).**

- A bill with no subtotals lists CAL-02 as not run, and one with no date on any charge lists LOS-03. A room that does not say which room it is, on a bill with rooms at more than one rate, is listed by RM-02 and ROOM-OVERLAP.
- A bill headed "Interim Bill" is an interim bill, as is one whose bill type says so.
- A point is "Complex" for the groups of S41.4, and for any line whose name says ICU, ICCU, CCU, NICU or PICU.
- A room line is one whose name is a room or bed in the item list, in the room or ICU group. An attendant's bed is not a room day. Another line under a room heading, such as linen, is not a room line.
- The nights of a line are read from its quantity: if it equals the days from the first date to the last, the last date is the day of leaving; if one more, it is the last night. If it is neither, the dates of that line are unknown, so two rooms on one night cannot be checked.
- "Room Rent", "Room Charges" and "Bed Charges" do not say which room. RM-02 compares only lines that name the same kind of room, and ROOM-OVERLAP counts two rooms only when both names say which room.
- DAILY-EXCESS covers only per-day nursing charges. Rows of one item are added up. The day of a move can be charged in both rooms, so each change of the rate allows one day more, and each change of the room, or of its rate, does where the charge stands on several rows. One row at one rate gets no extra day. A diet charge can count meals without saying so, so it is not covered (Q12). Oxygen, pumps and monitors can be charged by the hour or by the machine, so they are not covered.
- A quantity in hours or half days: LOS-01 and DAILY-EXCESS do not run on that line.
- A room or daily quantity above twice the nights and one can be hours, and is not counted.
- Meals, food and feeds are not charges by the day.
- LOS-01 and ROOM-OVERLAP do not run when a room line is a return. RM-02 and DAILY-EXCESS leave that item out.
- LOS-03 does not run when most dated charges are outside the stay: then the dates of the stay are doubted.
- LOS-03 says nothing about a date more than 60 days from the stay, such as when a medicine expires.
- A row that costs nothing is no day that is charged. A single day at half the usual rate or less can be a part of a day, so RM-02 does not run for that room.
- One named room under two names can be a bed and a fee: LOS-01, RM-02 and ROOM-OVERLAP do not run.
- A newborn's intensive care beside another room can mean two patients: LOS-01 and ROOM-OVERLAP do not run.
- Where anything on the bill speaks of a newborn or a birth, DAILY-EXCESS does not run. It still does for one row of a charge where every bed is a newborn's intensive care and nothing speaks of a birth, because the baby is then the only patient.
- Where a line with an amount speaks of an insurer, a scheme or a claim, CAL-06 and the balance part of CAL-07 do not run, also if the line was read as a charge. A clear number, such as "Policy No", and a fee for work on a claim do not count. The balance still runs if every such line clearly says what was paid.
- A bill saved on the phone before the checks existed is not checked: it lacks what the checks need to know, such as tax that was not read.
- A daily charge under two names can be a charge and a fee: DAILY-EXCESS leaves it out.
- A quantity counted in anything but days or nights, such as shifts or visits, is not counted.
- Two pages with the same rows can be one page added twice: then no check runs.
- Only a bill that says it is interim uses the bill date. A final bill with no discharge date is "dates unknown".

**Lines.**

- DUP-01 compares the whole printed name, so two doctors are not a repeat. A line with no date is never a repeat.
- RX-03 compares rows with the same printed name (Q17), and not across another MRP or a pack size.
- DUP-01, RX-03 and UNEXPLAINED say nothing about an item that has a return on the bill.
- DUP-01 does not compare rows under two headings. RX-03 compares only rows that name a medicine (in the item list, or with a form or a strength in the name), of the same MRP, and needs the price after any discount to differ too.
- A day that LOS-01, ROOM-OVERLAP or DAILY-EXCESS counts is not added again where DUP-01 or LOS-03 has counted one of its rows. The amount in question is never more than the rows asked about come to.
- UNEXPLAINED flags a line if its whole name is one of the vague names, or if its name holds "misc", "miscellaneous", "sundry" or "sundries" (Q8).
- RX-01 and CON-04 give nothing when the discount on the line brings the amount to quantity × MRP or less.

## Where the documents disagree, and what we do

| Found                                                                                                      | What F3 does                                                |
| ---------------------------------------------------------------------------------------------------------- | ----------------------------------------------------------- |
| F2 leaves comparing advance receipts to F5, but CAL-06 is one of the 16 checks of F3                       | CAL-06 is built here (Q3)                                   |
| F2 does not save which amount of a payment list was paid                                                   | Such a bill gives "could not check" for CAL-06 (Q3)         |
| `04-checks.md` says "differ" for CAL-06                                                                    | Only a receipt that is not credited is a point (Q4)         |
| The mockup has "Will ask" on the point and "Choose what to ask" on the list. The list button belongs to F6 | F3 has the two marks, not the list button (Q5)              |
| The mockup's notes on unread pages depend on questions of F4                                               | F3 asks nothing about pages. Unproven pages are listed (Q6) |
| `04-checks.md` wants a page and row, but some bills print no row numbers                                   | "line N" of the page is shown (Q7)                          |
| The PRD's "Explained" and "You can sort this out" labels                                                   | Defined, not used, as the plan says                         |

## Where each requirement is covered

| Requirement              | Here            |
| ------------------------ | --------------- |
| FR5.8 correct and re-run | S44             |
| FR7.3 checks not run     | S41.6, S42.4    |
| FR8.1, FR8.2             | S36, S37 to S40 |
| FR8.4, FR14.4            | S36.4           |
| FR8.5–8.11               | S37 to S40      |
| FR8.12, FR8.17           | S41.1           |
| FR8.13, FR8.14           | S41.2, S41.3    |
| FR8.16                   | S41.4           |
| FR8.18, FR8.20           | S41.1           |
| FR9.1, FR9.2, FR9.8      | S41.1, S42.3    |
| FR9.3                    | S41.5           |
| FR10.4                   | S43             |
| FR13.2                   | S45             |
| FR14.2, FR14.3, FR14.6   | S36             |
| FR15.1                   | S36.2           |
| FR16.1, FR16.12          | S37.2, S37.3    |

## Where each criterion of the feature plan is covered

| Criterion                                     | Here                |
| --------------------------------------------- | ------------------- |
| Expected findings and no extra; 10 and 30     | S37.1, S37.2, S42.6 |
| 1,000 random correct bills                    | S37.3               |
| `rules.json` fields and build failure         | S36                 |
| Page, row, amount, class, who, paper, version | S41.1 to S41.3      |
| "Complex"                                     | S41.4               |
| "Nothing found"                               | S42.2               |
| Checks not run listed; shadow shows nothing   | S41.6, S36.4        |
| Correction re-runs, "Worth asking" at most    | S44.2, S44.3        |
| No blocked word; same result every time       | S45.2, S41.7        |

## Progress

Kept up to date while building, so a new session can continue from here.

| Stage                                   | State                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                               |
| --------------------------------------- | --------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| 0. Starting point                       | Done on 29 December 2026. On main, `npm run check` passed and `npm run e2e` had 756 passed, 14 skipped. Branch `f3-see-what-to-question` created                                                                                                                                                                                                                                                                                                                                                                                                    |
| 1. This document                        | Done. Three reviews against the design: 18, then 6, then 0 findings. All 24 fixed. Waits for the founder's approval                                                                                                                                                                                                                                                                                                                                                                                                                                 |
| 2. Checker, bills, rules                | Done. Three reviews: 11, then 8, then 3 findings. Fixed all but two small gaps in the score sheet, which the tests of each check cover in Stages 3 to 5: five harder bills that the phone sends to AI are not scored, and "CAL-07 balance" is not told apart from the rest of CAL-07. Q16 records one finding not changed                                                                                                                                                                                                                           |
| 3. Arithmetic and MRP                   | Done. Eight checks are live: CAL-01, 02, 03, 04, 06, 07, RX-01 and CON-04. Three reviews: 14, then 11, then 5 findings. All fixed except one that follows the rule above (a list of receipts under a heading such as "Receipt Details" gives "could not check"). The fixes of the third review were not reviewed again: three rounds is the limit                                                                                                                                                                                                   |
| 4. Stay and room                        | Done. LOS-01, LOS-03, RM-02, ROOM-OVERLAP and DAILY-EXCESS are live. Three reviews: 9, then 7, then 5 findings, all fixed. The fixes of the third review were not reviewed again. Two points that follow the rules could still be raised on a correct bill: nursing charged at both ward rates on the day of a move, and "Diet Charges" counted by the meal. Both were fixed later (Q12)                                                                                                                                                            |
| 5. The other checks and all 16 together | Done. DUP-01, RX-03 and UNEXPLAINED are live, so all 16 are. Three reviews: 8, then 6, then 2 findings, all fixed. The fixes of the third review were not reviewed again. One thing seen and not changed: "Misc" and "Misc." on one bill make two points and not one                                                                                                                                                                                                                                                                                |
| 6. Screens                              | Done. "Bill check", a point, every line, correcting a line and the billing words. Three reviews: 12, then 4, then 1 findings, all fixed. The fix of the third review was not reviewed again by itself; the whole-branch review of Stage 7 covers it. Left: a mark on a point about several rows can be lost if a renamed row splits it                                                                                                                                                                                                              |
| 7. Whole branch                         | Done on 30 December 2026. All 60 answer keys directly: missed 0, extra 0. The 30 PDF bills in the browser with no AI give the same points. Three reviews of the whole branch: 10, then 4, then 3 findings. All fixed, except two left on purpose: the rule dates (Q16) and matching a return by part of its name (Q23). The fixes of the third review were not reviewed again. `npm run check` passed and `npm run e2e` had 826 passed, 14 skipped. Left for F5: the made-up AI reader has not been checked for tax columns that are not read (Q21) |
| 8. The founder's answers                | Done on 30 December 2026. Q1, Q4, Q8, Q11, Q15 and Q21 changed something. Two reviews: 10, then 6 findings, all fixed. The fixes of the second review were not reviewed again. A taxed bill with no subtotal, whose amounts have the tax in them, is still not read, as before this stage.                                                                                                                                                                                                                                                          |
| 9. Audit of the criteria                | Done on 30 December 2026. An audit found 9 of 47 criteria partly met. Fixed: S36.5, S39.5, S41.3, S41.4, S41.6, S42.3 and some weak tests. Then decided by the founder and done: a PDF page that cannot be read is named as such (still no points), points about totals name their page, and "Anaesthesia" is reworded. One review of the fixes: 10 findings, the ones that could mislead fixed.                                                                                                                                                    |
