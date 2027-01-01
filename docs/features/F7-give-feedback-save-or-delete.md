# F7. Give feedback, save or delete

Status: written while the founder was away, waiting for approval.
Date: 1 January 2027

Sources: the feature plan (F7), the approved mockup, the version 4 design (mainly `03-api-and-limits.md`, `06-database.md`, `07-security.md` and `05-screens-phone-failures.md`), the tested database design and the PRD, all outside this repository. Where they differ, follow "If two documents disagree" in `design-v4/README.md`. This feature builds on [F6](F6-take-it-to-the-billing-desk.md). Every choice the founder has not seen is a numbered question in [F7-open-questions.md](F7-open-questions.md), with all new sentences together in its last question.

## Feature description

**What it is.** Before a family leaves, they can say what was useful, and choose to keep a copy of the result without names. They get a code that deletes that copy later.

**Why it matters.** It shows whether families find the check useful, without weakening the promise of privacy.

**What a family sees**

1. "Before you go": the download reminder, "Rate each point", usefulness out of 5, how likely to recommend out of 10, and "What will you do next?". All are optional.
2. "May we keep a copy without names?": what is kept and what never is, a box to tick, "Save a copy" and "Do not save, finish".
3. "Keep this deletion code": the code, "Copy the code", and "I have kept the code, finish".
4. "Delete my saved data", from Start or the Menu, in any later visit.

**Not in F7**

| Left out                                               | Comes with        |
| ------------------------------------------------------ | ----------------- |
| Page and money counters, real limits on attempts (Q10) | F8                |
| Real Supabase, and the daily job on the live site      | Release gate (Q4) |
| Switching the anonymous counts on                      | The legal check   |
| The accuracy report                                    | F8                |

## Words used here

- **Record:** the copy without names that a family agrees to keep.
- **Code:** the deletion code, 26 letters and numbers, made on the phone. The server gets only its SHA-256.
- **Store:** where records are kept. A test database on this computer in F7; Supabase later.
- **Clear:** a value that was read for certain, as on the bill check.

## What F7 replaces

Only where a copy can be saved (Q4). Elsewhere everything is as F6 left it.

| Before                                                                     | Now                                                                                                             |
| -------------------------------------------------------------------------- | --------------------------------------------------------------------------------------------------------------- |
| F6 S74.1, Q6: "Before you go" shows only whether a paper was downloaded    | It also asks the optional questions (S76)                                                                       |
| F6 S74.2, Q6: "Finish and erase the bill" is the button of "Before you go" | "Continue" leads to the save question. "Do not save, finish" erases, and so does "I have kept the code, finish" |
| F6 S74.2: "Finished" says "We did not keep a copy."                        | It says that only if none was sent. Otherwise what became of the copy (S83)                                     |
| F1: "Discard everything?" warns about the bill, answers and papers         | After saving, it also says that the saved copy stays (S83.1)                                                    |
| F1 and F6: nothing counts that a report was opened                         | The counts of S84, built and switched off                                                                       |
| F1 S8 and the Menu and Start: no way to reach saved data                   | "Delete my saved data" on Start and in the Menu (S81)                                                           |

## S76. Say what was useful

- **S76.1** "Before you go" keeps the download reminder and asks, all optional: a rating for each point ("Helpful", "Not helpful", "Wrong", under "Rate each point"), usefulness from 1 to 5, how likely to recommend from 0 to 10, and "What will you do next?".
- **S76.2** Nothing is chosen in advance, a second tap takes a rating away, and "Continue" works with nothing answered.
- **S76.3** The answers stay after a reload and after "← Back", locked on the phone. Nothing is sent from this screen.
- **S76.4** With no point, there is nothing to rate and the rest is asked as before.

## S77. Agree to keep a copy

- **S77.1** The question comes only after "Before you go", which comes only after the report and letters. No screen before it asks for storage.
- **S77.2** It says what is kept and what never is, in the words of the mockup. The box is not ticked in advance.
- **S77.3** "Save a copy" without the tick says "Please tick the box to agree, or choose "Do not save"." and sends nothing.
- **S77.4** "Do not save, finish" erases everything. Without consent no record exists and no request was sent.
- **S77.5** The report, the letters and the summary are the same with and without consent.
- **S77.6** If the copy cannot be saved, "We could not save a copy" offers "Try again" and "Finish without saving".
- **S77.7** If a copy may have reached us, that screen shows the code too, and says so (Q1). After a clear "no" it shows neither.

## S78. Keep the deletion code

- **S78.1** The code has 26 letters and numbers, made from 130 random bits, and is shown in groups.
- **S78.2** One code is made for a check, kept locked on the phone before anything is sent, and used for every try.
- **S78.3** Only its SHA-256 is sent, both to save and to delete.
- **S78.4** "Copy the code" copies it and says "Code copied.", or asks to write it down.
- **S78.5** A reload shows the same code. After a save no second one is offered for that check, also not after the copy was deleted.

## S79. What a record holds

- **S79.1** It is built from a list of allowed fields, never by removing fields. A field that is not on the list cannot get in.
- **S79.2** From a bill full of names, UHIDs, bill numbers, phones, addresses, policy numbers, exact dates and reasons for admission, none of them is in the record.
- **S79.3** It says which rules and readers were used, whether the bill was PDF, photo or mixed, and how many pages were not read.
- **S79.4** A quantity or rate that is not clear is saved empty. An amount is saved as shown. A line with no amount is not saved.
- **S79.5** The hospital is saved only as read, and only if it reads as the name of a hospital (Q2). A name the family typed is never saved. The city only from the bill, and only from our list (Q3).
- **S79.6** The month is the first day of the month of the bill date, or of the discharge date. The nights are a number. No exact date is saved.
- **S79.7** Item names, printed rows, page pictures, letters and any typed text are never in it.
- **S79.8** For each line: its number, category, item from our list, quantity, rate, amount, and whether the family corrected it. For each point that was shown: its check, class, line numbers, amount at stake, "will ask" or not, and rating.
- **S79.9** The answers of "Before you go" go with it: usefulness, recommend, and the next step. "Go to the billing desk", "Send a letter" and "Ask for an itemised bill" are saved as "ask_hospital", "Nothing" as "nothing", and "Not sure" as "other". So is the version of the consent sentences.

## S80. Save it once, and safely

- **S80.1** The server accepts only the exact shape and sizes of a record. Everything else is refused, and nothing of it is stored. A field it does not know is dropped.
- **S80.2** City, hospital and item that do not pass its own lists become empty. An unknown check or category refuses the record.
- **S80.3** The same record sent again, also with a new session, makes one record, and the family sees "saved" both times.
- **S80.4** Only our own site with a session may ask. The number of tries in a minute is limited (Q10).
- **S80.5** Nothing stored or logged connects a record to a session. No log line holds a record, a code or its hash.
- **S80.6** A database that fails says only that it failed.

## S81. Delete my saved data

- **S81.1** Opened from Start or the Menu, on a later visit too. From the Menu, an open check stays as it is, and "← Back" returns to the same screen.
- **S81.2** The code is accepted with or without dashes and spaces, in capitals or not.
- **S81.3** The right code deletes the record with its lines and points: "Your saved copy is deleted".
- **S81.4** A wrong code deletes nothing and shows nothing of any record: "That code did not match, so nothing was deleted. Please check it and try again."
- **S81.5** If the server cannot be reached, or too many tries were made in the minute, it says that nothing was deleted and to try again.

## S82. Remove records in time

- **S82.1** A daily job removes every record saved 84 or more days before that day, with its lines and points.
- **S82.2** Only a request with the job's secret can start it. Running it twice changes nothing.
- **S82.3** A missed run is caught up by the next one, so that a record is gone by day 85.
- **S82.4** No role of the public can read or call anything in the database.
- **S82.5** The daily job also works out monthly rates, only from groups of 10 or more bills. They hold no record and no code.

## S83. Say what stays

- **S83.1** After a save, "Discard everything?" also says: "The copy you saved stays with us until you delete it with your code."
- **S83.2** "Finished" says that the copy is deleted within 3 months, or sooner with the code; or that no copy was kept; or, if a save was sent and no answer came, that we could not tell (Q1).
- **S83.3** If a save is on its way, or got no answer, "Discard everything?" says that we could not tell whether a copy reached us, and shows the code, which is the only way to delete it.

## S84. Count without names

- **S84.1** With the setting off, which is how it launches, the phone sends no counts and the server counts no event and no reason for asking AI.
- **S84.2** With it on, a check is counted when reading ends, when the rows have been looked at again, and when its report opens: once each, also after a reload. How each page was read and why AI was asked are among the counts.
- **S84.3** Only names from a fixed list go, each with a number from 0 to 2,500. No text of the bill, no amount and nothing about the phone.
- **S84.4** A count that fails changes nothing for the family.

## S85. Keep it private, small and usable

- **S85.1** The only requests F7 adds are to save, to delete and, if switched on, to count. No page, name, letter or typed text is in them.
- **S85.2** Every new screen works at 360 pixels, on desktop and at 200% zoom, with the keyboard, with no sideways scrolling and no automatic accessibility failures.
- **S85.3** No page grows past 300 KB of JavaScript. The test database is not part of the live site.
- **S85.4** "Discard everything" while a save is on its way stops the screen from changing. Every check and finding is as before F7.

## Build order

1. The record, as plain code in `packages/core/src/record`.
2. The database: migration, store, routes and daily job.
3. Screens.
4. Anonymous counts.
5. Final tests.

## Where each requirement is covered

| Requirement                                            | Stories           |
| ------------------------------------------------------ | ----------------- |
| FR1.4 storage consent only after the report            | S77.1             |
| FR2.4 keep nothing without consent                     | S77.4             |
| FR2.5 with consent, structured data only               | S79.1, S80.1      |
| FR2.6 remove name, UHID, phone, address, policy number | S79.2             |
| FR2.9 delete records after 3 months                    | S82               |
| FR2.13 one-time code to delete later                   | S78, S81          |
| FR2.14 never save the reason for admission or dates    | S79.2, S79.6      |
| FR12.1 rate each finding                               | S76.1, S79.8      |
| FR12.2 what the user plans to do next                  | S76.1, S79.9      |
| FR12.3 aggregate feedback from consented sessions only | S77.4, S79        |
| FR15.3 no user case lookup                             | S81.4, S82.4      |
| NFR8 privacy                                           | S79, S80.5, S85.1 |

| Feature plan criterion                                         | Stories           |
| -------------------------------------------------------------- | ----------------- |
| A1 consent only after the report, which is the same either way | S77.1, S77.5      |
| A2 without consent, no record                                  | S77.4             |
| A3 no identifiers, exact date or reason                        | S79.2, S79.6      |
| A4 readers, rules, source, unread pages, unclear empty         | S79.3, S79.4      |
| A5 counts off send nothing; on, once each                      | S84.1, S84.2      |
| A6 one record; no link to a session; code deletes              | S80.3, S80.5, S81 |
| A7 removed by day 85, also after a missed job                  | S82.1, S82.3      |
| A8 discarding later says the record remains                    | S83.1             |

## Progress

Kept up to date while building, so a new session can continue from here.

| Stage             | State   |
| ----------------- | ------- |
| 0. Starting point | Done    |
| 1. This document  | Done    |
| 2. The record     | Done    |
| 3. Database, API  | Done    |
| 4. Screens        | Done    |
| 5. Counts         | Done    |
| 6. Final tests    | Running |

### Stage 0: the starting point, before any F7 code

`npm run check` passed. The full `npm run e2e` run did **not**: 23 failed, 15 skipped, 1172 passed, on a computer whose load reached 50 to 70 on 16 cores. Run again with four workers, 19 of the 23 passed. The other four were "S15.2" (passes alone) and the three below.

- **"S25.4 too little time" and "S27.6 the 4 minutes".** A fault in the tests. With the clock held, each let a fixed 60 seconds pass after the last page question, which took about 31 real seconds, although the result is on the screen after about 3. The rest was the second looks of a ten-page photo bill. Now the clock moves only until the result shows. Both take 21 to 28 seconds of their 60, with four workers and each run twice. No limit changed.
- **Seen on the way, not fixed:** on a ten-page photo bill each reply to a second look blocks the page for about half a second, sometimes three. This is the app's own work and was there before F7.
- **"S35.1 five made-up pages".** Not a fault in the app or the test's logic. Ten real reader runs take about 97 seconds on this Mac against the test's wait of 110. It passes on a quiet computer and fails on a busy one. Left as it is, because the only change that would help is a looser limit.

### Reviews

- **Stages 0 and 1:** eight findings and four small ones. Fixed: counts at three moments, criteria S77.7, S79.8, S79.9, S82.5 and S83.3, the discard case that lost the only code, a browser test race, and wording. One was wrong: it held that the test database package had no approval, but the F7 instruction allows it. The race has no test that fails first, because it cannot be made to happen on demand.
- **Stage 2, round 1:** six findings, each fixed with a test that failed first (hospital name, numbers read as charges, unclear bill date, pages read in part, a quantity too large for the database), one note for F8 (the city comes from the hospital), and two small ones.
- **Stage 3, and round 2 of stage 2:** four findings and three small ones. Fixed with a test that failed first: more ways that a number of a person is labelled, charges such as "Mobile X-Ray" no longer dropped, line numbers past the count of lines, a refused request no longer using up a try, "Shri" hospitals kept, and the daily job says how many rows it removed and added. Recorded, not fixed: a steady flood of well-formed requests can still use up the minute (Q10).
- **Stage 4:** seven findings and three small ones. Fixed: more ways a number of a person is printed, and medicines marked "IP" or "MR" no longer dropped; a database that failed no longer counts as "nothing kept"; after a deletion the box is not still ticked and no old answer shows; another tab that finishes says what became of the copy; the failed screen takes the focus; an old error message goes once a try works. Recorded, not changed: "nothing was deleted" when no answer came (Q1). Found by the browser tests and fixed: the delete screen opened on its last answer, the menu's new link put the check page over its 300 KB limit, and the new sentences and counting code loaded on every page.
- **Stage 5, and round 2 of stage 4:** nine findings. Fixed with a test that failed first: IP, OP and MR numbers at the start of a row caught again; "← Back" hidden while a save is tried again; counts at the right moments, also after "Stop and see what we have", and with the looks at parts of pages; a count store that does not answer holds up no reading; counting never puts back a screen the family left. Recorded, not changed: the events route has no limit of its own, which matters only once a live store exists.
