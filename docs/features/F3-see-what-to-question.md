# F3. See what to question

Status: written overnight, waiting for the founder's approval.
Date: 29 December 2026

Sources: the feature plan (F3), the approved mockup, the version 4 design (mainly `04-checks.md`) and the PRD, all outside this repository. Where they differ, follow "If two documents disagree" in `design-v4/README.md`. This feature builds on [F2](F2-add-a-bill.md). Choices made without the founder are in [F3-open-questions.md](F3-open-questions.md) as Q1, Q2 and so on.

## Feature description

**What it is.** After a PDF bill is read, fixed rules run 16 checks. The family sees polite questions, each with its page, row and amount, and a list of what could not be checked.

**Who it is for.** Families checking a hospital bill, often at the billing desk.

**Why it matters.** It is the core promise of the app. A wrong question on a correct bill is the worst thing it can do.

**What a family sees, for a PDF bill**

1. **Bill check:** how many points, the amount in question, the top 3, the other points, where the money went, what we could not check, and every line.
2. **One point:** the row from the bill, why we noticed it, what to ask, the paper to ask for, who to ask, and "Will ask" or "Not pursuing".
3. **Correct a line, or the hospital and dates,** and the checks run again. Nobody is asked to check anything.

A bill with any page read as a photo keeps the F2 screen and says "Findings from photos are not checked yet." (Q1)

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

## S37. Have the arithmetic of the bill checked

CAL-01, CAL-02, CAL-03, CAL-04, CAL-06, CAL-07, as in the table of `04-checks.md`.

- **S37.1** Each finds every expected error on the 60 answer keys and nothing extra.
- **S37.2** Each passes on at least 10 bills with the error and 30 without.
- **S37.3** 1,000 random correct bills give no arithmetic findings.
- **S37.4** Each "could not check" case of `04-checks.md` that applies to a PDF has a bill: missing or unread page, unread row, no rate or quantity, unread tax or discount, part discount, two percentages, pages not proven complete.
- **S37.5** Line tax and discount, in rupees or %, a discount on the total, tax, round-off and a refund on correct bills give nothing.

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

## S42. See the bill check

- **S42.1** A PDF bill opens "Bill check" with the points, the amount in question, the top 3 and the other points.
- **S42.2** With no point, I read "We found nothing to question in the checks we could run" and "This does not confirm that every charge is correct." If part of the bill was not read: "in the part we could check". Never that the bill is correct.
- **S42.3** A point opens its detail, and Back returns to the list.
- **S42.4** "What we could not check" lists every reason in plain words.
- **S42.5** "Will ask" and "Not pursuing" are kept after a reload and after checking again.
- **S42.6** All 30 PDF bills give their expected findings in the browser, with no AI.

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

## Where the documents disagree, and what we do

| Found                                                                                                      | What F3 does                                                |
| ---------------------------------------------------------------------------------------------------------- | ----------------------------------------------------------- |
| F2 leaves comparing advance receipts to F5, but CAL-06 is one of the 16 checks of F3                       | CAL-06 is built here (Q3)                                   |
| F2 does not save which amount of a payment list was paid                                                   | Such a bill gives "could not check" for CAL-06 (Q3)         |
| `04-checks.md` says "differ" for CAL-06, but more credit than receipts is no loss to the family            | Only receipts above the credit are a point (Q4)             |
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

| Stage             | State                                                                                                                                            |
| ----------------- | ------------------------------------------------------------------------------------------------------------------------------------------------ |
| 0. Starting point | Done on 29 December 2026. On main, `npm run check` passed and `npm run e2e` had 756 passed, 14 skipped. Branch `f3-see-what-to-question` created |
| 1. This document  | Written, in review                                                                                                                               |
