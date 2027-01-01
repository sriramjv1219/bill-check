# F2. Add a bill and see where the money went

Status: approved by the founder on 28 December 2026. Being built on the branch `f2-add-a-bill`, see Progress at the end.
Date: 28 December 2026

Sources: the feature plan (F2), the approved mockup (`design-v4/mockup-v4.html`), the version 4 design (`design-v4/`) and the PRD. All are outside this repository. Where they differ, follow "If two documents disagree" in `design-v4/README.md`. This feature builds on [F1](F1-start-a-private-check.md).

## Feature description

**What it is.** A family adds photos or a PDF of the bill. The phone reads it. They see every line and where the money went.

**Who it is for.** The same families as F1, now with the bill in hand.

**Why it matters.** It is useful even if nothing on the bill is wrong.

**What a family sees**

1. **Add every page of the bill:** camera, photos, screenshots or a PDF.
2. **Reading your bill:** the progress of each page. Photos may first need the reading tools, about 20 MB.
3. **First look at your bill:** hospital, dates and total, then where the money went, then every line. It is one screen, for PDFs and photos.

Some screens appear only when needed: a PDF password, a file that does not open, a page that is hard to read, and a bill that could not be read.

**Not in F2**

| Left out                                                                               | Comes with |
| -------------------------------------------------------------------------------------- | ---------- |
| Findings, the 16 checks, correcting a line, the billing words                          | F3         |
| Questions about missing, repeated, mixed or unordered pages, and adding pages later    | F4         |
| Settling figures the two readers disagree on, total proof, crops, findings from photos | F5         |
| Report, letters and downloads                                                          | F6         |
| Real AI help, and enforcing the page and money limits                                  | F8         |

## The phone test comes after the build

The plan was to test the photo readers on a real phone before building anything. On 28 December 2026 the founder decided to **build everything first** and test on the phone afterwards, from a private preview, because the phone cannot be connected to the computer.

**Status of the phone test: begun, and the rest postponed.** With 4 threads and both readers at once, the first phone passes the speed test (S35.1). Full pages of a long scan took longer than the mark. The 10-page test and the rest of S35 are not done, and F2 is not finished until they are. The founder accepted F2 on 29 December 2026 with these tests still open. On the same day the founder postponed them, because no phone is at hand: see "Postponed phone tests" in S35.

What this means for the build:

- **Accepted risk.** If a phone is too slow or runs out of memory, the photo part (S22 and S23) and this document may need rework. PDF reading, categories and the breakdown are not affected.
- **The photo readers stay behind one door.** Only `run-page.ts` starts them, so they can be replaced or skipped. `READING_ROUTE` can send photos to AI first.
- **We assume that the camera can close the tab.** Each photo is saved before the camera can open again (S13.4). If the key is lost, the family is told (S17.6).
- **If a page takes far longer than 45 seconds on the phone, or the readers cannot run,** work stops and the founder decides. The options in the design are tesseract.js alone with AI crops, or AI first.

## How to read the stories

As in F1: **acceptance criteria** pass or fail, **success criteria** say what result proves the story, and **tested alone by** says how to test it. Numbers continue from F1, so a test name such as `S13.2` belongs to one criterion only.

Exact wording comes from the mockup and from `05-screens-phone-failures.md`. Sentences that were missing there are listed under "Questions settled". If another one turns out to be missing, the founder is asked first.

| Story | Title                                             | Main requirements           |
| ----- | ------------------------------------------------- | --------------------------- |
|       | **Checkpoint 1: files accepted**                  |                             |
| S12   | Trust what the app says about saving and erasing  | F1 gaps                     |
| S13   | Add photos and screenshots                        | FR4.1–4.3                   |
| S14   | Add a PDF                                         | FR4.1, FR4.2                |
| S15   | Be told plainly why a file cannot be used         | FR4.4                       |
| S16   | Open a protected PDF                              | FR4.9                       |
| S17   | See and keep my pages                             | FR4.2                       |
|       | **Checkpoint 2: pages read on the phone**         |                             |
| S18   | Know that reading can be checked                  | NFR16                       |
| S19   | Have a PDF read exactly                           | FR5.2, FR5.3, FR5.5, FR5.10 |
| S20   | Have a scan treated as a photo                    | FR5.10                      |
| S21   | Get the reading tools                             | NFR11                       |
| S22   | Have a photo read by two readers                  | FR5.2, FR5.3, FR5.5         |
| S23   | Not wait too long                                 | NFR1                        |
| S24   | Know how far the reading is                       | FR3.3 (from F1)             |
| S25   | Have another way when a step fails                | FR5.11, FR5.12              |
| S26   | Still get a result when AI cannot help            | FR5.11                      |
| S27   | Carry on after a reload                           | NFR11                       |
| S28   | Stay in control while the phone reads             | F1 rules                    |
| S29   | Be asked again for a page that cannot be read     | FR4.7                       |
|       | **Checkpoint 3: lines understood**                |                             |
| S30   | See and correct the hospital and dates            | FR3.1, FR3.2, FR5.1         |
| S31   | See every line as printed                         | FR5.2, FR5.6, FR6.1         |
| S32   | Have each line put in the right group             | FR6.1, FR6.2, FR6.7, FR14.5 |
| S33   | See where the money went                          | FR8.15                      |
|       | **For all three**                                 |                             |
| S34   | Trust that the bill stays on the phone            | NFR7, NFR11                 |
| S35   | Know that it works on real phones and real photos | NFR1, NFR11, NFR16          |

---

# Checkpoint 1: files accepted

## S12. Trust what the app says about saving and erasing

**As a** family member, **I want** the app's words about saving and erasing to be true, **so that** I know what is on my phone.

F1 left these gaps. They matter now, because a page can be 25 MB and slow to save.

**Acceptance criteria**

- **S12.1** Given saving takes longer than its limit, then the save is cancelled before I am told that it failed, and a reload does not bring it back.
- **S12.2** Given a page is still being saved, when I discard, then that save is cancelled, everything is erased, and I am not told that erasing failed.
- **S12.3** Given I add several files at once, then the time limit of each save starts when that save begins, not while it waits for the others.
- **S12.4** Given my tab missed a discard and another tab has begun a newer check, then my tab does not say that everything was erased.

**Success criteria**

- 0 pages are found after a save that was called failed.
- 20 slow saves in a row, each within its limit, all succeed.

**Tested alone by** unit tests with slow stand-in storage and a controlled clock, and one browser test with real storage.

## S13. Add photos and screenshots

**As a** family member with a paper bill, **I want** to photograph it or choose pictures I already have, **so that** I can check it now.

**Acceptance criteria**

- **S13.1** Given I am on "Add every page of the bill", then I can take photos or choose photos, screenshots and scans, and I see the limits: 20 files, 25 MB each and 60 pages in all.
- **S13.2** Given I open "Tips for clear photos" or "The bill is on WhatsApp", then I read the approved advice.
- **S13.3** Given I add pictures, then each one appears as a page, in the order I added them.
- **S13.4** Given I took a photo, then it is locked and saved before the camera can be opened again.
- **S13.5** Given a photo was taken sideways, then it is shown and read the way up that the phone recorded.
- **S13.6** Given a picture is prepared to be sent, then it is made again as a JPEG without its location or other hidden data.

**Success criteria**

- 20 photos can be added one after another, and all are there after a reload.
- A test photo with a location has none in the picture that would be sent.

**Tested alone by** starting on the screen and giving the browser made-up pictures. The real camera is part of S35.

## S14. Add a PDF

**As a** family member who got the bill by email or WhatsApp, **I want** to add the PDF as it is, **so that** I do not have to photograph it.

**Acceptance criteria**

- **S14.1** Given I choose a PDF, then I see its name and its number of pages.
- **S14.2** Given I add PDFs and photos together, then all pages are kept in the order I added them.
- **S14.3** Given a PDF contains scripts, forms, links or attachments, then none of them runs or opens.
- **S14.4** Given a PDF cannot be opened or drawn, then I see "We could not open this file" and can take photos or choose another file. Pages already added stay.
- **S14.5** Given a PDF has a picture over 40 million pixels, then that page is never treated as complete.

**Success criteria**

- All 30 made-up PDF bills open with the right number of pages.
- A damaged PDF never leaves an empty or frozen screen.

**Tested alone by** adding made-up PDFs, including a damaged one and one with a script.

## S15. Be told plainly why a file cannot be used

**As a** family member, **I want** to know at once why a file is refused, **so that** I can add another.

**Acceptance criteria**

- **S15.1** Given a 21st file, then it is refused with a plain reason.
- **S15.2** Given a file over 25 MB, then it is refused before it is opened, with a plain reason.
- **S15.3** Given files with more than 60 pages in all, then the file that passes the limit is refused with a plain reason.
- **S15.4** Given a photo over 60 million pixels, then it is refused before it is opened: "This photo is too large to open. Please add a smaller one, or a screenshot."
- **S15.5** Given a file that is not a picture or PDF, whatever its name says, then it is refused with a plain reason. The first bytes decide.
- **S15.6** Given my phone is full, then I see "There is not enough space on your phone to add this page."
- **S15.7** Given one file of several is refused, then the others are added.

**Success criteria**

- Exactly 20 files, 25 MB, 60 pages and 60 million pixels are accepted. One more of each is refused.
- After any refusal, the pages added before are all there.

**Tested alone by** unit tests on file headers, and browser tests at and just over each limit.

## S16. Open a protected PDF

**As a** family member whose PDF has a password, **I want** to open it here, **so that** I do not need another app.

**Acceptance criteria**

- **S16.1** Given a PDF needs a password, then I am asked for it and told that it is never kept.
- **S16.2** Given the right password, then the PDF is added like any other.
- **S16.3** Given a wrong password, then I am told and can try again or use another file.
- **S16.4** Given I entered a password, then it is in no storage, request, web address, log or error message.
- **S16.5** Given a reload while pages of a protected PDF are unread, then I am asked again, and pages already read stay read.

**Success criteria**

- A search of all browser storage and requests finds the password 0 times.

**Tested alone by** adding a made-up protected PDF and searching storage directly.

## S17. See and keep my pages

**As a** family member, **I want** to see what I added and change it, **so that** the right pages are read.

**Acceptance criteria**

- **S17.1** Given I added pages, then I see how many, and can remove each one.
- **S17.2** Given I remove a page, then it is erased from the phone, and only that page.
- **S17.3** Given no page is added, then I am told to add at least one, and cannot start reading.
- **S17.4** Given I choose "← Back" or reload within 30 minutes, then my pages and their order are kept.
- **S17.5** Given pages are saved, when someone looks directly at the browser's storage, then no picture, text or file name can be read.
- **S17.6** Given the phone closed the page and the key is lost, then what is left is erased and I read "Your phone closed this page. Please add the pages again."
- **S17.7** Given many large pages, then only one original is open in memory at a time.
- **S17.8** Given the app was updated while my tab was open and one of its files is gone, then I read "The app was updated. Tap to reload." and my pages are kept.

**Success criteria**

- Every page comes back byte for byte after a reload.

**Tested alone by** adding made-up pages, removing, reloading and inspecting storage.

---

# Checkpoint 2: pages read on the phone

## S18. Know that reading can be checked

**As the** founder, **I want** made-up bills with known answers in the project, **so that** every change to reading is measured.

**Acceptance criteria**

- **S18.1** Given the generator runs, then it makes the same 60 bills as before. Every existing value in the 60 answer keys is unchanged.
- **S18.2** Given an answer key, then it also holds the top and bottom of each row, moved along with a tilted photo.
- **S18.3** Given the repository, then it holds the generator, its checker and the answer keys, and no picture or PDF.
- **S18.4** Given the bills have not been made, then the reading tests fail and say which command makes them. They are never skipped in silence.
- **S18.5** Given saved readings of the made-up photos, then tests fail if the reader or tidying versions differ from the installed ones.
- **S18.6** Given the new cases F2 needs, then these are made too: scans with hidden text, Hindi and regional rows, a protected PDF, a bill without a Rate column, a bill with only a grand total, a ruled table, dot-matrix and faint print, sideways and upside-down pages, and a summary page.

**Success criteria**

- All 60 bills load, and every field that was read is shown.

**Tested alone by** comparing the new keys with the old ones, field by field.

## S19. Have a PDF read exactly

**As a** family member with a PDF bill, **I want** the figures copied exactly, **so that** I can rely on them.

**Acceptance criteria**

- **S19.1** Given the 30 made-up PDF bills, then the phone alone gets every quantity, rate and amount right, with no wrong rows, and at least 98.5% of names. The same with the headings hidden.
- **S19.2** Given Indian numbers, dates with the day first, negative amounts, names on two lines or a section that continues on the next page, then each is read as printed. A date that cannot exist is left empty, never repaired.
- **S19.3** Given 100 PDF pages where one row of the reading is removed or swapped on purpose, then every case is caught. The page goes to AI help, and is read as a photo if that fails.
- **S19.4** Given a complete page whose printed sum is wrong, then it is read as printed. It is not a reading failure.
- **S19.5** Given a PDF bill with real text, then the reading tools are not downloaded and no page is sent.

**Success criteria**

- 6,470 of 6,470 lines have the right quantity, rate and amount.

**Tested alone by** running the rules on the made-up PDFs, without a screen.

## S20. Have a scan treated as a photo

**As a** family member with a scanned PDF, **I want** the app not to trust hidden text, **so that** a scanner's mistake is not taken for the bill.

**Acceptance criteria**

- **S20.1** Given a scan with hidden text, then its page is read as a photo.
- **S20.2** Given any of the 220 digital pages, then none is treated as a scan.
- **S20.3** Given one PDF with digital and scanned pages, then each page is handled by its own kind.

**Success criteria**

- 0 scans read from their hidden text, and 0 digital pages called scans.

**Tested alone by** the made-up scans and the 220 digital pages.

## S21. Get the reading tools

**As a** family member on mobile data, **I want** the download to be needed, shown and done once, **so that** it does not surprise me.

**Acceptance criteria**

- **S21.1** Given I add a first photo, or a PDF page turns out to need the readers, then the download starts, and I can keep adding pages. It never starts on Start, Consent or Moment.
- **S21.2** Given the tools are arriving when I start reading, then I see the real progress as a percentage, never a guessed time.
- **S21.3** Given each file arrives, then its SHA-256 is checked before use. A missing, damaged or stalled file is tried once more. After that the phone counts as `device_unfit`.
- **S21.4** Given data-saver is on or the connection is very slow, then nothing is downloaded unless I agree.
- **S21.5** Given S21.4 and AI is not available, then I am offered the download with its size. Both answers work: "Download and read" and "Continue without it".
- **S21.6** Given the tools are already on the phone, then they are used without a download, also with data-saver on. They stay after a discard, because they hold nothing about the bill.
- **S21.7** Given the phone cannot run the readers, then they are not downloaded.
- **S21.8** Given the built site, then the tools come from our own address, may be kept for a year, and are sent with their own protection rules.

**Success criteria**

- A second visit downloads 0 reading tool files.
- The real download size is measured. If it is not close to 20 MB, the founder is asked, because Consent names it.

**Tested alone by** browser tests that block, damage or slow down one file at a time.

## S22. Have a photo read by two readers

**As a** family member with only photos, **I want** two independent readings, **so that** a misread is noticed.

**Acceptance criteria**

- **S22.1** Given a photo, then it is turned upright, straightened and evenly lit, and PaddleOCR and tesseract.js read it, both at once. PaddleOCR uses 4 threads where the browser allows it, and 1 where it does not or where they fail. (Until 29 December 2026: one after the other, with 1 thread.)
- **S22.2** Given a sideways or upside-down page, then it is turned the right way before it is read. Only PaddleOCR finds out how a page lies, so tesseract.js reads such a page once more.
- **S22.3** Given both readings, then rows are matched by position, and each figure keeps what each reader saw. One reader alone never makes a figure trusted.
- **S22.4** Given the 30 made-up photo bills, then 0 wrong figures are agreed on by both readers, counted for each field and page style.
- **S22.5** Given each reader alone, then its share of right lines is within 2 points of the design's figures. A larger drop is explained first.
- **S22.6** Given both readers together, then the share of lines on which they agree on every figure and are right is no more than 2 points below 95.7% on good photos. Poor photos are reported against 55.8%.
- **S22.7** Given one row painted out on 100 photo pages, then the page never counts as complete.
- **S22.8** Given 10 pages were read, or any error, then both readers are stopped and started again, so memory is given back.

**Success criteria**

- 4 pages are read with the real readers in every browser test run: a good photo, a poor one, a ruled table and a sideways page.

**Tested alone by** saved readings for the rules, and the real readers on the made-up photos.

## S23. Not wait too long

**As a** tired family member, **I want** the wait to have an end, **so that** I am not stuck.

**Acceptance criteria**

- **S23.1** Given one page takes 45 seconds for tidying and both readers together, then it stops and goes to AI help (`reader_failed`). A finished reading is kept. The next page is tried on the phone.
- **S23.2** Given two pages in one bill passed 45 seconds, then the remaining photo pages go to AI help (`too_slow`).
- **S23.3** Given the whole bill would pass 4 minutes, then the phone reads the pages that fit, and only the others go to AI help.
- **S23.4** Given S23.3 and AI is not available, then the phone carries on, I am told that it takes longer than usual, and I can choose "Stop and see what we have" at any moment.
- **S23.5** Given I stopped, then I see what was read and can choose "Read the remaining pages". Only those pages are read, and the result stays meanwhile.
- **S23.6** Given the phone slept or the tab was in the background, then that time does not count towards these limits.

**Success criteria**

- With made-up readers at 30 seconds a page and 12 pages, the phone reads 8, and 4 go to AI help.

**Tested alone by** made-up readers and a controlled clock. No test really waits.

## S24. Know how far the reading is

**As a** family member, **I want** to see each page's progress, **so that** I know that it is working.

**Acceptance criteria**

- **S24.1** Given reading has started, then I see one status line and the list of pages, each with its state in words.
- **S24.2** Given a page is finished, then a screen reader announces it once. It does not announce each percentage.
- **S24.3** Given AI helps, then I am told in the approved words which pages it is helping with.
- **S24.4** Given reading is going on, then the screen is asked to stay on. If the phone refuses, reading continues.
- **S24.5** Given a fallback that needs nothing from me, such as a PDF page read as a photo, then I am not disturbed with a message.

**Success criteria**

- No message names a reader, a file or an error code, or blames the phone, the photo or the family.

**Tested alone by** opening the reading screen in each prepared state.

## S25. Have another way when a step fails

**As a** family member, **I want** the app to find another way by itself, **so that** one problem does not end the check.

**Acceptance criteria**

- **S25.1** Given any page state, then `nextReading` alone chooses the next step. No screen or reader decides by itself, and lint or a test refuses a second place.
- **S25.2** Given the design's 45 cases, then each gives the step the design names. Every branch and every `why` that F2 can cause is reached by a test.
- **S25.3** Given 10,000 random page states, then each one ends, no step runs twice, and no failed page counts as read.
- **S25.4** Given each of these is forced to fail in the browser, then the page goes to the step the design names, with the right `why` and the approved sentence, and the check goes on: no PDF columns, an incomplete or mis-columned PDF page, PDF rules that crash, pdf.js with no text or no answer, AI help on a PDF page that fails or is cut off, no WebAssembly or SIMD, low memory, a missing tool file, a reader that does not start, each reader and both crashing, no columns in a photo, a missing row, too little time.
- **S25.5** Given the phone read a page, then it is not sent anywhere.
- **S25.6** Given a finished page, then the check keeps how it was read and why a fallback was used, with no bill text in that record. Nothing is counted or sent from it.
- **S25.7** Given AI help is asked for, then it goes through the session, allowance and read routes that F8 will use, with only the pages that need help. A bill read fully on the phone calls none of them.
- **S25.8** Given a request with an unknown field, a wrong pair of `look` and `why`, a missing token, another website as its source, or too much data, then the route refuses or drops it as the design says.
- **S25.9** Given two different pages arrive at the server together, then their answers never mix, and nothing of either is kept or logged.
- **S25.10** Given the live build, then the made-up AI answers, the page label and the switches that force failures are not in it. Its AI routes say that AI is not available.

**Success criteria**

- Every fallback in the F2 criterion of the feature plan has its own named browser test.

**Tested alone by** unit tests on `nextReading`, and browser tests on the test build.

## S26. Still get a result when AI cannot help

**As a** family member, **I want** what my phone could read, **so that** a problem elsewhere does not leave me with nothing.

**Acceptance criteria**

- **S26.1** Given the daily limit, the monthly limit or the money limit is reached, then the phone's result is shown, with the approved sentence for that limit and a list of what was not read.
- **S26.2** Given AI is busy, then the app tries again after 2 and 6 seconds, and then shows the phone's result with "Try again".
- **S26.3** Given the signal drops while the phone reads, then reading goes on and I see no message.
- **S26.4** Given the signal drops while a page waits for AI, then I am told, and only that page is sent again.
- **S26.5** Given a limit is reached in the middle of a bill, then the answers already received are used, and the rest is "not read".
- **S26.6** Given an increase of the allowance is refused, then pages reserved earlier can still be read.
- **S26.7** Given the session token has expired, then a new one is made once, and the bill stays.
- **S26.8** Given AI gives a bad answer or none within its limit, then it is asked once more, and then the phone's result is used.
- **S26.9** Given AI's answer for a long page is cut off, then the page is sent as two halves that share some rows, and each row is kept once.
- **S26.10** Given AI is off from the start, then a PDF bill, a good photo bill and a poor photo bill each reach a result, and what was not read is listed.

**Success criteria**

- No limit and no AI failure ends a check.

**Tested alone by** the stand-in, which gives each answer on request.

## S27. Carry on after a reload

**As a** family member whose phone closed the page, **I want** reading to continue where it was, **so that** I do not wait twice.

**Acceptance criteria**

- **S27.1** Given a reload while reading, then finished pages are not read again, and I am told from which page we carried on.
- **S27.2** Given a reload after PaddleOCR has finished a page, then only tesseract.js reads it again. If only tesseract.js had finished, both read it again.
- **S27.3** Given a reload during the download, then finished files are not downloaded again.
- **S27.4** Given the same page was interrupted twice, then it goes to AI help and the rest of the photo pages count as `device_unfit`. The phone never crashes in a loop.
- **S27.5** Given a reload while AI reads a page, then only that page is sent again, as an extra look.
- **S27.6** Given a reload, then the 4 minutes continue from the time already used.
- **S27.7** Given a saved check from another version of the app that cannot be read, then it is erased and I am asked to start again.

**Success criteria**

- For every moment in the design's reload table that F2 has, a page is read at most once more.

**Tested alone by** browser tests that reload at each of these moments, with made-up readers.

## S28. Stay in control while the phone reads

**As a** family member, **I want** to leave at any moment, **so that** the bill does not stay behind.

**Acceptance criteria**

- **S28.1** Given a download, either reader, pdf.js or a request for AI help is running, when I discard, then all of it stops, everything is erased, and anything that arrives later changes nothing. This includes the worker that tesseract.js starts by itself.
- **S28.2** Given reading makes progress for 40 minutes, then nothing is erased and no warning appears.
- **S28.3** Given the phone sleeps for 31 minutes in the middle of reading, then everything is erased before anything is shown.
- **S28.4** Given I am asked something, or a page waits for a signal, then that time counts as idle.
- **S28.5** Given the readers need a picture, then they never receive the key, the token or the locked storage.

**Success criteria**

- After discarding at each of these moments: 0 workers, 0 requests and 0 bytes of the bill are left.

**Tested alone by** discarding from each prepared state, with a controlled clock.

## S29. Be asked again for a page that cannot be read

**As a** family member, **I want** to know which page is the problem, **so that** I can take a better photo or go on without it.

**Acceptance criteria**

- **S29.1** Given AI answers that page 4 cannot be read, then I see "Page 4 is hard to read" and can take it again or continue without it.
- **S29.2** Given everything was tried and page 4 was not read, then the result says so by name and offers a clearer photo, which I may ignore.
- **S29.3** Given I add a clearer photo of page 4, then only that page is read, on the phone first, and the result stays meanwhile.
- **S29.4** Given nothing on the bill could be read, then I see "We could not read this bill today", am told that this does not mean anything is wrong with the bill, and can go back to my pages.
- **S29.5** Given a page has text but no amounts, then it counts as read, with nothing on it to check. The question "Remove it or keep it?" comes in F4.

**Success criteria**

- Every message names the page. None asks the family to check a number.

**Tested alone by** the stand-in, and made-up pages that nobody can read.

---

# Checkpoint 3: lines understood

## S30. See and correct the hospital and dates

**As a** family member, **I want** the hospital and stay filled in for me, **so that** I only change what is wrong.

**Acceptance criteria**

- **S30.1** Given a bill was read, then I see the hospital, the stay dates with the number of nights, and the total on the bill. What was not read says "Not read", never a guess.
- **S30.2** Given I choose "Change the hospital or dates", then I can correct them, and the correction is kept after a reload. I read "A hospital name you type is never saved by us."
- **S30.3** Given I leave the hospital empty or put the discharge before the admission, then I am told what to fix, and nothing changes.
- **S30.4** Given the bill prints a patient name, hospital number, phone or address, then the app has no field for it and shows none.
- **S30.5** Given the date and amount formats, then I see 24 Dec 2026 and ₹1,25,000.00.

**Success criteria**

- Hospital and dates are right on all 30 PDF bills.

**Tested alone by** the answer keys, and a prepared result.

## S31. See every line as printed

**As a** family member, **I want** to see each line with its page and row, **so that** I can find it on the paper.

**Acceptance criteria**

- **S31.1** Given a bill was read, then I can open every line, by page, with its name as printed, quantity, rate and amount.
- **S31.2** Given the two readers differ on a figure, then the line is shown and that figure is marked "not clear". It shows AI's value if AI read it, otherwise PaddleOCR's.
- **S31.3** Given a line in Hindi or a regional language, then it is listed as not read and left out of the sums, and the English lines near it are not affected.
- **S31.4** Given a row that is there but that nobody could read, then its place is listed. It is never hidden.
- **S31.5** Given a page that was not read, then the list says so under that page.
- **S31.6** Given the bill contains text that looks like code, a web address or an instruction, then it is shown as plain text and does nothing.
- **S31.7** Given any line, then nothing asks me to check it.

**Success criteria**

- For all 60 bills, every line in the answer key is shown, or is listed as not read.

**Tested alone by** comparing the 60 bills with their answer keys.

## S32. Have each line put in the right group

**As a** family member, **I want** similar charges together, **so that** the bill makes sense.

**Acceptance criteria**

- **S32.1** Given a line, then it gets one of the 21 approved categories: from the item list, otherwise from its section heading, otherwise "administration or other".
- **S32.2** Given a name with missing spaces, other capitals or joined units, then it matches the same item. The printed name is still shown.
- **S32.3** Given a medicine, then it matches only if its generic name, strength and form are all the same. "Ceftriaxone 1g" and "Ceftriaxone 500mg" are different.
- **S32.4** Given a name that is close but not the same, then it is not matched by a guess.
- **S32.5** Given the item list, then it has about 300 items, a version and no prices, and a test refuses a repeated name or an unknown category.

**Success criteria**

- Every line of the 60 bills gets the category that its item or section says.

**Tested alone by** unit tests on names, and the 60 answer keys.

## S33. See where the money went

**As a** family member, **I want** to see what the largest costs were, **so that** I understand the total.

**Acceptance criteria**

- **S33.1** Given a bill was read, then the groups are shown from largest to smallest with their amounts.
- **S33.2** Given the bill prints a total, then the groups and "Not itemised or not read" equal it to the paisa. If the lines come to more, the difference is stated.
- **S33.3** Given the bill prints a discount, tax, round-off, advance, balance or refund, then each is shown as read.
- **S33.4** Given the page with the total was not read, then I see "Not read" and the total of the lines read, without an advance or balance.
- **S33.5** Given the bill was read from photos, then I see "Findings from photos are not checked yet". The app never says that it found nothing.
- **S33.6** Given a PDF bill, then I see "This shows what is on the bill. We have not checked it for possible errors yet."
- **S33.7** Given the size of a group is shown as a bar, then the amount is also there in figures.

**Success criteria**

- The sum is exact on all 60 bills, in whole paise.

**Tested alone by** the answer keys, and prepared results with a gap in each direction.

---

# For all three checkpoints

## S34. Trust that the bill stays on the phone

**As a** family member, **I want** only Bill Check's own code near my bill, **so that** nobody else sees it.

**Acceptance criteria**

- **S34.1** Given any F2 journey, then 0 requests go to another website, also from pdf.js and both readers.
- **S34.2** Given a PDF bill or a good photo bill that needs no AI, then 0 pages leave the phone.
- **S34.3** Given the built site, then every reader works under the live protection rules, without `'unsafe-eval'` or `blob:` workers, and every worker script carries its own rules.
- **S34.4** Given any page, then its own JavaScript stays within 300 KB (the start page: 310 KB, since F4 Q20) and holds no reader. The PDF, item list and reader files are measured and reported separately. The build fails otherwise.
- **S34.5** Given the packages, then each has one exact version, and a list in the repository names the size, SHA-256, source and licence of each reader file. The build stops if one differs.
- **S34.6** Given the built site, then OpenCV, the native picture program, and the viewer and script sandbox of pdf.js are not in it.
- **S34.7** Given the reader files are published, then their licence texts are published beside them.

**Success criteria**

- The S11 tests of F1 pass on every new screen.

**Tested alone by** browser tests on the built site that record every request.

## S35. Know that it works on real phones and real photos

**As the** founder, **I want** proof from real phones and a real camera, **so that** I know what families will get.

This is Stage 6. It also holds the phone test that was planned first. It has begun: see "First results on a phone" below.

**Acceptance criteria**

- **S35.1** Given a private preview with a small test page, when 5 made-up pages are read on an ordinary Android phone, with 1 thread and then with 4, then the phone model, its memory, the browser version, the time for each page and the memory used are recorded.
- **S35.2** Given the camera is opened 10 times on that phone, then all photos are still there after any reload. If the tab was closed or the key was lost, that is recorded and settled.
- **S35.3** Given a 10-page photo bill on an ordinary phone, then the result appears within 10 minutes with the first download. The middle page time is at most 24 seconds, and at most 1 page in 20 passes 45 seconds.
- **S35.4** Given a 20-page bill of full-size camera photos, then it is read with no tab reload, with the 4-minute limit switched off.
- **S35.5** Given another app is used, or the screen is locked for 5 minutes, then no finished page is lost.
- **S35.6** Given a 3G-speed connection, then there is never more than 10 seconds without progress.
- **S35.7** Given S35.3 to S35.6, then they are run on an ordinary phone and on one with 4 GB of memory or less.
- **S35.8** Given the 20 photos of the printed test pages, then both readers run on them once, before any tuning, and the first result is kept. Wrong figures that both readers agree on are listed one by one.

**Success criteria**

- Each result stands beside its accepted pass mark, passed or not.
- The founder looks at the pass marks again after the first phone test.

**First results on a phone,** 29 December 2026: Motorola edge 40, 8 GB, Android 15, Chrome 159. Made-up pages, and 10 photos taken in the app. What was on those photos is not known.

| Measured                                           | Result                                                                           | Mark                                                       |
| -------------------------------------------------- | -------------------------------------------------------------------------------- | ---------------------------------------------------------- |
| S35.1, 1 thread, as the app read then: middle page | 37.9 s and 38.5 s in two runs. PaddleOCR about 30 s, tesseract.js about 8 s      | At most 24 s: **not passed**                               |
| S35.1, 1 thread: pages over 45 s                   | 0 of 10                                                                          | At most 1 in 20: passed                                    |
| S35.1, 4 threads: middle page                      | 24.7 s and 24.1 s                                                                | Only compared                                              |
| Amounts right on the made-up pages                 | 27 of 27 on each                                                                 | None                                                       |
| S35.2 10 photos, and one reload                    | All there                                                                        | Passed                                                     |
| The 10 photos: pages stopped at 45 s               | 6 of 10, and one more took 45.0 s. The others took 41 to 43 s. 7 min 40 s in all | S35.3 is a test of its own, **not run**. It would not pass |
| Most memory, as the browser tells it               | 357 MB                                                                           | None                                                       |

The founder decided: AI first is the last choice, so faster ways are tested first.

**Faster ways, on the same phone, later the same day.** Middle page time, and the slowest page in brackets.

| Way                                                | 3 made-up pages | 2 photos of the founder |
| -------------------------------------------------- | --------------- | ----------------------- |
| 1 thread, one reader after the other: the app then | 25.9 s (28.0)   | 27.7 s (30.5)           |
| 4 threads, one reader after the other              | 17.0 s (18.9)   | 20.4 s (22.2)           |
| 1 thread, both readers at once                     | 20.7 s (21.2)   | 20.8 s (22.0)           |
| 4 threads, both readers at once                    | 13.5 s (18.0)   | 15.4 s (16.9)           |

- Every way found 27 of 27 amounts on the made-up pages. On the photos both readers agreed on 4 amounts, each way. Whether those are right is not known.
- **The phone itself was faster than before.** "Speed" was run again: 26.5 s with 1 thread and 17.0 s with 4, instead of about 38 s and 24 s. The reason is not known. 1 thread, as the app read then, missed the mark of 24 s both times.
- The faster ways were not run while the phone was slow. Scaled by the first runs, 1 thread with both readers at once would then take about 30 s, and 4 threads with both at once about 20 s. That is an estimate.
- Memory with 1 thread: 373 MB one after the other, 403 MB at once. With 4 threads the browser could not tell it. A phone with 4 GB or less is not tested.
- **A 10-page PDF** was opened and saved in 1.9 s and read in 1.1 s. No page had to be read as a photo.

**The founder chose 4 threads with both readers at once,** and agreed to the two headers that this needs on the live site. The app reads this way since 29 December 2026.

**The app as it reads now, on the same phone,** 29 December 2026. Which build each run used was not written down.

| Measured                                      | Result                                                      | Mark                              |
| --------------------------------------------- | ----------------------------------------------------------- | --------------------------------- |
| S35.1, 4 threads: middle page, 5 pages, twice | 15.1 s and 15.8 s                                           | At most 24 s: **passed**          |
| S35.1, 4 threads: pages over 45 s             | 0 of 10                                                     | At most 1 in 20: passed           |
| S35.1, 1 thread: middle page                  | 22.9 s and 24.6 s                                           | Only compared                     |
| Amounts right on the made-up pages            | 27 of 27 on each                                            | None                              |
| A 6-page PDF with text                        | Opened in 1.2 s, read in 0.8 s                              | None                              |
| A 16-page scan, twice: middle page            | 28.3 s and 27.0 s. Slowest page 32.1 s, none stopped        | None. It would miss the 24 s      |
| The same scan: whole bill                     | 7 min 28 s and 7 min 15 s, something read on 16 of 16 pages | None                              |
| The same scan: battery, reloads               | 3 and 4 points of battery, the page was never opened again  | None                              |
| S35.3, 10 pages                               | **Not tested**                                              | 24 s, 10 minutes, at most 1 in 20 |

- **Full pages take longer.** The time grows with the number of words. Measured on a Mac with invented scans and 4 threads: 1.1 s for 113 words, 1.7 s for 190 and 2.7 s for 325. The pages of the speed test are light, so a pass there does not promise a pass with a full bill.
- **How many threads the app used is not in the results.** From the same measurements, 1 thread would have taken about 60 s for such a page on this phone, so it was most likely 4. "10 pages" with made-up pages will show it: they are the pages of the speed test, so about 16 s each means 4.
- **The 4 minutes for a bill (S23.3)** were over after 9 of the 16 pages. The phone read on because AI help is not connected. Once it is, the other 7 pages of such a bill would go to AI help.
- Not known: whether the phone got hot, and whether battery saver was on.

**Postponed phone tests.** On 29 December 2026 the founder had no phone for them and asked to mark them for later. No date is set. Until then each one is "not tested", never passed. The steps are in [F2-phone-tests.md](F2-phone-tests.md).

- [ ] S35.3, 10 pages, on an ordinary phone. This is the next one.
- [ ] S35.4, 20 full-size photos, on an ordinary phone.
- [ ] S35.5, another app or a locked screen for 5 minutes, on an ordinary phone.
- [ ] S35.6, a 3G-speed connection, on an ordinary phone.
- [ ] S35.7, those four again on a phone with 4 GB of memory or less.
- [ ] The site opened once from a link in WhatsApp, and one photo read there.
- [ ] S35.8, the 20 photos of the printed test pages, read once before any tuning.
- [ ] After these, the founder looks at the pass marks again: the 24 seconds for full pages, and the 4 minutes for a bill (S23.3). The 4 minutes matter as soon as AI help is connected.

**What a private preview cannot show.** Without a cable, the memory figure is an estimate by the browser, if the phone's browser gives one at all.

**Tested alone by** the founder, with the steps in [F2-phone-tests.md](F2-phone-tests.md).

---

## Finished means

- Every criterion above passes. A criterion that was not tested is reported as "not tested", never as passed.
- Every general rule under "Finished means" in F1 still holds, and all F1 tests still pass. S4.5 of F1, "Adding a bill is not ready yet", is replaced by S13.
- `/verify` passes.
- The founder has seen one PDF bill and one photo bill in the browser, at 360 pixels wide and on desktop.

## Build order

One commit for each story whose tests pass. Nothing is pushed without a separate yes.

At the end of every stage, before the founder sees the result, `/code-review high` runs on that stage's changes. Real problems are fixed and tested again. The founder is told what was found, and what was left.

| Stage                      | Stories, in order                                                                                                           | Stops with                                         |
| -------------------------- | --------------------------------------------------------------------------------------------------------------------------- | -------------------------------------------------- |
| 3. Files accepted          | S12, S17, S13, S15, S14, S16                                                                                                | Pages added, kept and removed                      |
| 4. Pages read on the phone | S18, then the shared bill format, S19, S20, `nextReading` and the stand-in from S25, S21, S22, S23, S24, S26, S27, S28, S29 | A PDF and a photo bill read                        |
| 5. Lines understood        | S32, S31, S30, S33                                                                                                          | The whole journey                                  |
| 6. Final tests             | S35.1 and S35.2 first, then the rest of S35                                                                                 | A table of every criterion: pass, fail, not tested |

S34 is tested with every story. PDF reading comes before photo reading, because it does not depend on the phone test.

The photo reading in Stage 4 begins with the real readers on the built site in desktop Chrome. If that fails, work stops there.

## Packages, checked on 28 December 2026

| Package                             | Version       | Licence                                    | Known security problems |
| ----------------------------------- | ------------- | ------------------------------------------ | ----------------------- |
| `pdfjs-dist`                        | 6.5.438       | Apache 2.0, with separate decoder licences | None                    |
| `ppu-paddle-ocr`, `ppu-ocv`         | 6.12.0, 4.0.1 | MIT                                        | None                    |
| `onnxruntime-web`                   | 1.31.1        | MIT                                        | None                    |
| `tesseract.js`, `tesseract.js-core` | 7.0.0         | Apache 2.0                                 | None                    |
| `paddle-ocr-onnx-models`            | 0.2.0         | Apache 2.0, by its LICENSE file only       | None                    |
| `@tesseract.js-data/eng`            | 1.0.0         | MIT, with Apache 2.0 for the original data | None                    |

"None" means that `npm audit` reports nothing for these packages and everything they bring along. The four packages you approved by name are at their newest version today. `tesseract.js-core` is the version that `tesseract.js` 7.0.0 asks for.

- **`paddle-ocr-onnx-models` names no licence in its `package.json`.** Its LICENSE file does. The files were converted by others, so the source and hash of each are recorded.
- **Two packages run a script when installed** (`tesseract.js` and `protobufjs`). Neither script is needed, so both are switched off.
- **`ppu-ocv` brings OpenCV and a native picture program** to the computer that builds the site. S34.6 proves that neither reaches a family. (The test for OpenCV was missing until 29 December 2026.)

## Where the documents disagree, and what we do

| Found                                                                                                                       | What F2 does                                                                                                             |
| --------------------------------------------------------------------------------------------------------------------------- | ------------------------------------------------------------------------------------------------------------------------ |
| The 20-photo test belongs to F2, but two of its pass marks need rules that come in F5: "accepted" and "proven on the phone" | F2 measures each reader, and what both agree on. The other two marks are reported as "not tested until F5"               |
| `nextReading` can ask for a crop or stop at 40% doubtful rows, but those rules belong to F5                                 | The whole function is built and tested now. Until F5, no row is passed to it as doubtful. The line is marked "not clear" |
| `nextReading` can ask "Remove it or keep it?", which belongs to F4                                                          | Until F4 the page is kept, with nothing on it to check (S29.5)                                                           |
| The stand-in knows the answers of the made-up bills. On the live site it would show invented figures for a real bill        | It exists only in the test build. The live site says that AI is not available, until F8 (S25.10)                         |
| One design page keeps the reader files in our repository. Two others copy them from the packages when the site is built     | Copied at build, and checked against a list of hashes. The repository does not grow by 34 MB                             |
| F1 calls the screen "Add the bill". The mockup calls it "Add every page of the bill"                                        | The mockup's heading. The progress line stays "Step 2 of 5: Add the bill"                                                |
| The answer keys must not change, but they need row positions                                                                | Positions are added as new fields. A test proves that every old value is the same (S18.1)                                |
| "Change the hospital or dates" says "Save and check again", but F2 has no checks                                            | A shorter text and "Save", until F3 and F6. Settled below                                                                |

## Left for the first update of a reader

The design keeps the previous reader version for one release, so an old tab can finish. F2 publishes the first version, so there is no previous one yet. The version is already part of the address, and the test comes with the first update.

## Questions settled

Settled on 28 December 2026:

- **1. One result screen for PDF and photo bills.** Its heading is the approved "First look at your bill". It shows the hospital and total, where the money went, then every line. The mockup's second screen, "Bill check", comes with F3.
- A photo bill says "Findings from photos are not checked yet."
- A PDF bill says, until F3: "This shows what is on the bill. We have not checked it for possible errors yet."

- **2. These six sentences are approved.** The mockup and the design do not have them.

| Where                  | Approved wording                                                           |
| ---------------------- | -------------------------------------------------------------------------- |
| S15.1 Too many files   | You can add up to 20 files. We did not add the extra ones.                 |
| S15.2 File too large   | This file is larger than 25 MB. Please add a smaller one, or a screenshot. |
| S15.3 Too many pages   | You can add up to 60 pages. We did not add this file.                      |
| S15.5 Not a bill file  | We can read only photos and PDFs. Please add one of those.                 |
| S16.3 Wrong password   | That password did not open the PDF. Please try again.                      |
| S12.4 A missed discard | This check was erased from this phone.                                     |

The founder approved these after Stages 3 to 5 were tested in a browser:

| Where                           | Approved wording                                              |
| ------------------------------- | ------------------------------------------------------------- |
| S16.3 No password typed         | Please enter the password.                                    |
| S30.2 A date that was taken out | Left empty                                                    |
| S30.3 No hospital               | Please enter the hospital's name.                             |
| S30.3 Half a date               | Please enter the full date, or leave it empty.                |
| S30.3 Discharge first           | Please enter a discharge date on or after the admission date. |
| S30.3 A date still to come      | Please enter a date that is not after today.                  |
| S31.1 Only one of the two       | Quantity 2, or Rate ₹12.00                                    |

Two more were approved while Stage 3 was built: the button "Choose photos" (S13.1), because one button cannot both open the camera and choose several pictures, and "Adding your pages. Please wait." (S13.4).

- **3. "Change the hospital or dates" is shorter for now.** The text is "A hospital name you type is never saved by us." and the button says "Save". "Save and check again" returns with F3, and the sentence about the report and letters with F6.

## Found while building

- **A line in a regional language alone does not ask for a clearer photo** (S29.2), because a photo cannot help with it. It is still named in its place.
- **What the phone saw is kept when AI's answer leaves it out:** a total that both readers saw alike, and a line in a regional language (S31.3).
- A photo that is damaged after its first part can still open, with a blank or grey part. A completely blank one is refused. One with a grey part is accepted, and the family sees that in the small picture. Stage 4 has to make sure that such a page is never treated as complete.
- **Large photos are not decoded at full size for the list.** Measured in desktop Chrome with a photo of 50 million pixels: 31 MB more memory, instead of 118 to 142 MB with `decode()`. Phones are not measured. That is part of S35.
- S1.4 of F1 says that no name, phone number or address is asked. Its test now allows the three file buttons of S13 and the PDF password of S16. It still refuses every other kind of field.

- **If adding stops with an error,** the files that were not added are named, with "Something went wrong. Please try again."
- **A TIFF with more than one picture is not opened,** because only its first page would be added.
- **S14.5 is finished in Stage 4.** pdf.js meets the pictures of a PDF only when a page is read or drawn, and that starts there. Adding a PDF counts its pages and opens the first one.
- **S16.5 is finished in Stage 4,** because no page is read yet. Until then, a protected PDF is marked as such in the locked storage, and its password is forgotten as soon as the PDF is added.
- **`pdfjs-dist` brings `@napi-rs/canvas`,** a native picture program, to the computer that builds the site. It is optional, MIT licensed, and not used. S34.6 proves that it does not reach a family.
- **The older ("legacy") build of `pdfjs-dist` is used,** from the same package and version. The other one needs a browser from the last few months.
- **"We could not open this file" is a message on "Add every page of the bill",** as `05-screens-phone-failures.md` describes. The mockup has it as a screen of its own. All three buttons stay in view, so nothing is one tap further away.

**Stage 4**

- **How well the photos are read, measured on all 233 made-up photos with the real readers.** Lines whose quantity, rate and amount are right:

  | Photos | PaddleOCR | tesseract.js | Both agree on every figure, and are right |
  | ------ | --------- | ------------ | ----------------------------------------- |
  | Good   | 99.6%     | 98.5%        | 97.2%                                     |
  | Poor   | 99.2%     | 82.3%        | 76.8%                                     |

  Wrong figures on which both agree: 0. Rows painted out on purpose: 100 of 100 noticed. These are computer-made photos on a computer. Real photos are part of S35.

- **The download is 20.7 MB from our own test server.** A host that compresses better, as Vercel does, should send about 19.7 MB. The founder changed "about 19 MB" to "about 20 MB" on Consent and in the download question. The mockup still says 19. To be measured on the preview.
- **The answers of AI are checked by our own code,** not by the package Zod that the design names, because no new package was approved.
- **On the live site the AI routes answer that AI is not available,** with an hour to wait, so the phone does not try again and again. Real AI comes with F8.
- **A clearer photo of a page is taken directly from the result,** not by going back to "Add every page of the bill". Only that page is read. The photo it replaces stays on the phone, locked, until the end.
- **"The other pages are fine" is left out** if another page could not be read either, or if there is no other page.
- **"See the request letter" is not on "We could not read this bill today" yet.** The letter comes with F6.
- **A page that was read only in part** says "Some of page 4 could not be read, so some checks are not complete." This sentence is approved. It is used when lines of that page are shown. With no line, the page "could not be read".
- **The very last row of a page cannot be noticed as missing by its row number,** because no number comes after it. If the row is printed, its ink on the photo shows it. If it is covered, nothing on that page does. The proof that all lines add up to the total comes with F5.
- **pdf.js needs files of its own for old fonts, scans and colours.** They come from our site, under `/readers/pdf-VERSION/`, only when a PDF needs them. Its script engine is left out.
- **tesseract.js always gets the same core file and our own addresses.** Otherwise it would choose between several and ask another website.
- **tesseract.js starts a worker inside our worker.** Chrome can do that. The browser inside the Claude desktop app cannot, so there no photo is read on the phone, and the page is listed as not read. S35 also has to try the browsers inside other apps, such as WhatsApp.
- **"Read my bill" is a new try.** A download that failed is tried again, and a family that declined it is asked again. Otherwise a photo bill could never be read any more in the same check.
- **A row that two halves of a long page share has to be sure.** If the bill prints no row numbers, one shared row is not enough, because the same item can be on a page twice. Then the page counts as not read.
- **If only one half of a long page is a bill,** the page counts as not read, because nobody can tell whether a row is missing between the halves.
- **If AI says that a page is not a bill, but the phone read lines on it,** the lines stay on the screen. The family reads "Some of page 4 could not be read".
- **"Read my bill" also reads the pages that the family had stopped waiting for.**
- **A signal that drops uses up no AI look.** The request may still have reached the server, so the real server (F8) has to keep its own count.
- **A slow connection is remembered during one reading.** "Read my bill" and a reload try it again, because the family can be on Wi-Fi by then. Not if they declined the download or are being asked about it.
- **If a part of the app does not load, no page is marked as unreadable.** The family is told that the app was updated, or that something went wrong, and can try again. A photo reader that does not start counts as an update only if a script of the page is really gone from our site. Otherwise this browser cannot run it, a reload would not help, and AI is asked.
- **A file that the browser has lost fails alone,** after a second try. The other pages are read.
- **The files of tesseract.js count as being on the phone only while the browser's own cache has them,** because it takes only addresses. Otherwise they are downloaded and checked again, and the family is asked first if data-saver is on.
- **Page totals and "carried forward" lines are not charges.** They are left out of the lines.
- **S34.4, compressed:** pdf.js 150 KB for the page, and the code around the photo readers about 70 KB. Their large files are the 20.7 MB above.
- **A made-up phone and made-up AI are used in tests.** Only the test build contains them (S25.10).
- **The first look is simple in Stage 4:** the lines by page. Hospital, dates, total, categories and the breakdown come in Stage 5.

**Stage 5**

- **All 60 made-up bills, and the 17 harder ones that the test can read whole, are compared with their answer keys** from the page to the breakdown. Every line is there, in its group, and every sum is exact to the paisa. A figure on a photo that was not read as printed is always marked "not clear".
- **Four mistakes of Stage 4 with photos were found this way, and corrected:** an advance receipt beside a stamp counted as a charge, a row that the two readers put at slightly different heights counted twice, the name of the hospital was cut short, and dirt on the paper could become a section heading.
- **The item list has 326 items, version 1.** It is 9 KB compressed, a file of its own, and is loaded after the family agrees. If it does not load, the result waits for it and the family can try again, because without it some lines would be in another group.
- **The item list is written from general knowledge.** Your billing expert should look at it, and at the category of each of the 75 section headings. Three choices are not obvious: "Investigations" is Laboratory, "Professional fees" is Doctor visits, and ECG is Procedures. They count only where the item itself is not known, except for ECG.
- **Brand names of medicines are not in the list.** Such a line gets the category of its section, usually Medicines.
- **The strength of a medicine is compared as an amount:** 1g is 1000mg. If a bill leaves the strength or the form out, the medicine is not matched.
- **The name of a doctor behind a visit is ignored,** so "Consultant Visit - Dr A" is the item "Consultant Visit". The name on the bill is still shown.
- **If the two readers differ in a letter of a name,** the one that is written as in the item list is shown. If they name two items, the line is neither.
- **The hospital is the first text above the table that says it is one,** such as Hospital, Clinic or Medical Centre. Otherwise it is the largest text there, on a photo only if both readers found the same.
- **A date or name that the two readers see differently is shown with "not clear",** like a figure.
- **A bill that prints only what has to be paid:** that is the total, if the bill names no discount or tax, and if it is not what is left after an advance.
- **Receipts of advances are read, but not shown yet.** "Advance paid" is the total that the bill prints itself. Comparing the two is a check of F5.
- **A total of zero does not count as the total of a bill that has charges** (S30.1, S33.2). It is often on a page behind the bill, such as a receipt. The total printed before it is shown. If there is none, the family reads "Not read". What has to be paid can still be zero. Found on 29 December 2026 with a scanned bill.
- **The hospital and dates can be changed when nothing is being read.** A date can be left empty, because a family may not know it. The hospital cannot (S30.3).
- **Only what the family changes is kept as their correction.** The rest can still be filled by a page that is read later, such as a clearer photo.
- **A section heading that is not in our list gives "Administration or other",** also if it looks like another one: "CT Charges" is not "OT Charges". Only a long word can have a wrong letter.
- **A figure that neither reader could see is marked "not clear" too.** If the bill leaves it empty, the mark is not needed. On the made-up bills it was printed all 5 times, so hiding the mark would hide real misses.
- **A check from before Stage 5 cannot be opened,** because more is saved now. The family is asked to start again. Nothing is live yet, so this concerns only our own tests.

**Stage 6**

- **The phone tests have a page of their own,** `/phone-test`. Only a private preview and the test build contain it. The live build does not, and a test proves it. Vercel's build cache is told the two apart, so files of a preview never reach the live site.
- **A preview sends our own site's cookies.** Vercel's sign-in protects a preview, and our requests without cookies were refused there, so no photo could be read. Found on the first preview, on 29 December 2026. The live site still sends no cookies, and a test proves it.
- **The app does not know of the tests.** A recorder watches what it shows and saves. It keeps times and counts in this browser, nothing of a bill, and sends nothing.
- **4 threads work under our security policy.** On a fast Mac the first reader then took about 2 seconds a page instead of 4.5, and found the same. The app uses them since the founder chose so (S35).
- **Two headers keep our pages apart from every other website** (COOP `same-origin`, COEP `require-corp`). A browser allows threads only with them. A file from another website would be refused, and we have none. The design says "do not depend on them", so without threads the app reads with 1.
- **4 threads see the same as 1.** All 233 made-up photos were read again with 4 threads. Both readers found exactly what they found with 1, so the accuracy figures above still hold.
- **If the threads do not start within 20 seconds, or a reader breaks,** PaddleOCR goes on with 1 thread for that bill. The same when the tab was closed while a page was read, because the phone may have been short of memory.
- **If PaddleOCR does not finish a page, what tesseract.js has finished is kept** (S22.1, S23.1), after 45 seconds or an error. The lines are shown as not clear, because one reader alone proves nothing. How the page lies is not known then, but a turned page gives no text that fits a table. Until PaddleOCR ends, nothing of it is saved. Changed on 29 December 2026 after the review: before, such a page had no lines at all.
- **A browser cannot tell the memory while threads are used,** because threads that wait for work do not answer.
- **While one photo is read, nothing on the screen changes** except the turning circle: about 7 seconds on a fast Mac, so longer on a phone. S35.6 is judged on the download, and this time is reported next to it.
- **The rate can stand before the quantity** (S19.2, S22). Quantity × rate is the same either way round, so the sums do not say which is which. A heading does, or paise, which only a rate has. Otherwise the first and smaller number is the quantity. If it is only one of these, neither is shown and the page counts as not complete. Before, 5 × 34.00 was shown as 34 × 5.00.
- **A discount in a row counts when its sum is checked** (S19.4), as an amount or a percentage. Before, many rows with a discount made a page "not complete".
- **The total of a group can stand above its rows,** on one or two levels. It is one only if the rows below it add up to it to the paisa. If a page has proved that it is made this way, other bold lines like it count too. It is never a charge. The rows go under the name that is in our list: "Consultation Charges" and not "CARDIOLOGY".
- **Names under a heading that we do not know are still shown.** Before, the lines had no name, and a photo said that they were in a regional language. A page where no line has a name counts as not complete.
- **Headings that are printed without a space between them are taken apart,** such as "Service CodeServices".
- **Money with one decimal is read in a column for money** (S19.2): a rate of 8.5 is ₹8.50. Before, the rate was left out and nothing said so. In a photo it stays "not clear", because a reader can lose the last digit. A rate with three or more decimals is still left out, because money is whole paise.
- **A bill can print several discounts,** such as "Hospital Discount". They are added up, unless the bill prints one for all. A discount below zero among the lines stays a line.
- **A bill can print discounts and what is to be paid, but no full total** (S33.3). Both are shown below "Total of the lines read", if every page was read. "Total on the bill" stays "Not read". If the lines come to what is to be paid, to within ₹1, the discount is already in them. Then it is not shown again, because it would look as if it is taken off twice. The family reads "The discounts on the bill are already taken off in these amounts." (approved by the founder on 29 December 2026).
- **Some hospitals drop zeros at the end of a number** (S22, S31.1): they print 500, 12.5 and 12.55, and never 500.00. In a photo, the app took 500 beside 12.55 for a number that lost its point, and left it out. On one scanned bill of 16 pages, about 50 of 513 lines had no amount. Such a bill is known by two signs in a column: at least two numbers with one decimal, and next to none with two decimals that ends in zero. The sign goes on to the next pages, until a page shows otherwise. Totals are judged apart from the lines, because some bills print only those with their zeros. On all other bills, a number that lost its point is still not shown, so 600.00 never becomes 60000.
- **A page behind the bill that lists advances is read, and its payments are no charges.** Such a line has a day, one or more amounts, and "Advance", "Deposit" or "Receipt" behind them. A charge has its name before its amounts. Which of the amounts was paid is not known, so none is saved. F5 has to know this when it compares advances. The family reads "Page 16 has the totals only."
- **A time behind a day is no money:** "10:55" can be read as 10.55.
- **A short name halfway between two headings is still the name of its line.** Before, a photo said that the line was in a regional language, which was not true.
- **Zeros that add up to a total of zero do not say which column has the amounts.**
- **A review of the whole branch found 11 faults, and all are fixed** (29 December 2026). Each has a test that failed before, and the correct bills beside it still pass (`look-alikes.test.ts`, `bill.test.ts`, `reading.test.ts`). The next points say what was decided.
- **"Tax Amount", "Discount Amount" and the like name the tax and the discount of a line,** and never what it costs. "Service Description" is one heading.
- **An amount before or after a discount is no discount.** "Amount after discount" is what is to be paid, and "Total before discount" the full total, but only if the bill does not print them under their own names. "Consultation after discount" is a charge.
- **Discounts on two pages are added up.** One that is printed again on the next page counts once. "Overall Discount" and the like count for all, and so does the last of three or more if it is what the others come to.
- **Tax and rounding count when the app decides if a discount is in the lines already** (S33.3). If both answers fit, the discount is shown.
- **A charge can be named like a section,** such as "Nursing Charges". It is a charge if the bill prints only names and amounts, at least half of these names are no sections, and nothing says "summary". It is also one if the total of the bill fits only with it. Otherwise it stays a total of a section, as before, because a summary must not be charged twice. So on a bill with dates and no total, such a line without a date is still left out of the lines.
- **A charge without a section heading above it, whose own name is one, is counted there** (S32.1): "Pharmacy" under medicines, and not under "administration or other".
- **The total of a group ends at its last row.** If one more row follows, the sum was chance, and the line is a charge. It is also one if the total of the bill fits only with it. For that, each page knows what the lines before it come to. If a line or a page was not read, this proof is not used.
- **On a photo of a bill with only amounts, dropped zeros are known too,** and an amount that lost its last digit leaves a gap (S31.4).
- **A photo row keeps a mark if one more figure in it fits no column** (`leftOver`). Nothing uses it yet. F5 decides what is doubtful.
- **These rules were changed before the 20 photos were read.** The founder decided that on 29 December 2026, because wrong figures were shown as sure. They were tested only with invented bills, and the 60 made-up bills still pass. None of the 20 photos was used.
- **A second review found 5 faults, and all are fixed** (29 December 2026, `footer.test.ts`). The next four points say what was decided.
- **A total can print more than its amount,** such as "Total 4 7,000.00" with the sum of the quantities. It is a total if its words are those of the full total, what is to be paid or a subtotal, and it has no date and no row number. One that prints only the sum of the quantities or rates is left out.
- **The last review found 2 more faults, and both are fixed** (29 December 2026). Totals that a bill prints under "Rate" or "Qty" were left out as sums of the rates. They count now if they are what the rows come to, or if an amount such as "Net Payable" stands there too. And on a photo "Patient Care" was taken for "Patient Share", so that label has to be spelled exactly.
- **"Total Deposit" is the advance, and "Total Due", "Total Balance" and "Net Due" are the balance.** A refund is below zero, however it is printed.
- **A line that says who pays is no charge,** such as "Paid by Patient", "Patient Payable" or "Insurance Approved Amount". It is not shown, because "Advance paid" and "Balance on the bill" would not be true of all of them.
- **A quantity can have commas, and a time can stand behind a date** in brackets, after a dash or after "at".

## Where each requirement is covered

| Requirement                                              | Story              |
| -------------------------------------------------------- | ------------------ |
| FR3.1 Record hospital and dates                          | S30                |
| FR3.2 Fill in details, and let users correct them        | S30                |
| FR4.1 Accept hospital bills                              | S13, S14           |
| FR4.2 PDFs, scans, photos and screenshots                | S13, S14, S17, S20 |
| FR4.3 Guide the camera and WhatsApp                      | S13                |
| FR4.4 20 files, 25 MB each, 60 pages                     | S15                |
| FR4.7 Ask again for unreadable pages, by name            | S29                |
| FR4.9 Protected PDFs, password not stored                | S16                |
| FR5.1 Header details                                     | S30                |
| FR5.2 Every line                                         | S19, S22, S31      |
| FR5.3 Totals, discounts, taxes and payments              | S19, S22, S33      |
| FR5.5 Indian formats, stamps and split tables            | S19, S22           |
| FR5.6 Hindi and regional lines                           | S31                |
| FR5.10 PDF figures copied from the text, scans as photos | S19, S20           |
| FR5.11 AI if the phone cannot, and a result without it   | S25, S26           |
| FR5.12 Record how each page was read                     | S25                |
| FR6.1 Map lines to the item list, keep the original text | S31, S32           |
| FR6.2 Medicines by generic, strength and form            | S32                |
| FR6.7 21 categories                                      | S32                |
| FR8.15 A breakdown that adds up                          | S33                |
| FR14.5 A versioned item list                             | S32                |
| NFR1, NFR11 First measurements on a phone                | S35                |
| NFR16 Reader changes are tested again                    | S18, S22           |

## Where each criterion of the feature plan is covered

| Criterion for F2 in the feature plan                                           | Here                                   |
| ------------------------------------------------------------------------------ | -------------------------------------- |
| PaddleOCR on a real phone, 5 pages, 1 and 4 threads, before any screen         | S35.1, **after the build**, as decided |
| Files, sizes, pages and pixels over the limit are refused                      | S15.1–S15.4                            |
| All 60 bills load, fields shown, original text kept                            | S18, S31.1                             |
| 30 PDF bills: every quantity, rate and amount right, no wrong rows             | S19.1                                  |
| The breakdown equals the total, or states the difference                       | S33.2                                  |
| Hindi and regional lines listed as unread and left out                         | S31.3                                  |
| Scans with hidden text are photos, digital pages are not                       | S20.1, S20.2                           |
| 100 pages with rows removed or swapped are all caught                          | S19.3                                  |
| Password never stored                                                          | S16.4                                  |
| Signal drops: the phone reads on, only the waiting page is sent again          | S26.3, S26.4                           |
| Limit reached or no AI: the result is shown, with what was not read            | S26.1, S26.2, S26.10                   |
| Every fallback for a page is forced to fail                                    | S25.4                                  |
| 45 seconds, 4 minutes, "Stop and see what we have", "Read the remaining pages" | S23                                    |
| Data-saver or a slow connection: no download without a yes                     | S21.4, S21.5                           |
| Reload: finished pages are not read again, no crash loop                       | S27.1, S27.4                           |
| No request to another website                                                  | S34.1                                  |
| Where the readers differ, the line is marked "not clear"                       | S31.2                                  |
| Real phone tests and the 20 photos                                             | S35                                    |
| A photo bill never says "nothing found"                                        | S33.5                                  |

## Final table

As of 29 December 2026: 152 criteria, 146 pass, none fails, 6 are not tested. The third column names the tests that prove a criterion, or the phone.

- **AI help is not connected.** What the app does with an answer of AI, such as in S26 and S29.1, is tested with made-up answers.
- **"Pass" means on a computer,** except for S35.1 and S35.2. The bills are the made-up ones.
- **S35.3 to S35.8 are postponed:** see "Postponed phone tests" in S35. Two pass marks of the 20 photos need rules of F5 and stay "not tested until F5".
- **The rest of "Finished means":** the F1 tests and `/verify` pass. One made-up PDF bill (215 lines) and one made-up photo bill (141 lines) were read at phone and desktop size, with a reload halfway. Every amount was the one in the answer key, with no error in the console and no request to another website.

| Criterion | Result         | Proved by                                                                                                                                                                                   |
| --------- | -------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| S12.1     | Pass           | `s12-true-words.tools.spec.ts`, `check.test.ts`, `lane.test.ts`                                                                                                                             |
| S12.2     | Pass           | `s12-true-words.tools.spec.ts`, `check.test.ts`, `lane.test.ts`                                                                                                                             |
| S12.3     | Pass           | `lane.test.ts`                                                                                                                                                                              |
| S12.4     | Pass           | `s8-discard.spec.ts`, `check.test.ts`                                                                                                                                                       |
| S13.1     | Pass           | `upload.test.tsx`, `s13-photos.tools.spec.ts`                                                                                                                                               |
| S13.2     | Pass           | `upload.test.tsx`, `s13-photos.tools.spec.ts`                                                                                                                                               |
| S13.3     | Pass           | `upload.test.tsx`, `s13-photos.tools.spec.ts`, `adding.test.ts`, `check.test.ts`                                                                                                            |
| S13.4     | Pass           | `upload.test.tsx`, `s13-photos.tools.spec.ts`, `adding.test.ts`, `check.test.ts`                                                                                                            |
| S13.5     | Pass           | `s13-photos.tools.spec.ts`                                                                                                                                                                  |
| S13.6     | Pass           | `s13-photos.tools.spec.ts`                                                                                                                                                                  |
| S14.1     | Pass           | `upload.test.tsx`, `s14-pdf.tools.spec.ts`, `adding.test.ts`, `pdf.test.ts`                                                                                                                 |
| S14.2     | Pass           | `upload.test.tsx`, `s14-pdf.tools.spec.ts`, `adding.test.ts`                                                                                                                                |
| S14.3     | Pass           | `s14-pdf.tools.spec.ts`, `pdf.test.ts`                                                                                                                                                      |
| S14.4     | Pass           | `upload.test.tsx`, `s13-photos.tools.spec.ts`, `s14-pdf.tools.spec.ts`, `adding.test.ts`, `pdf.test.ts`                                                                                     |
| S14.5     | Pass           | `s34-on-the-phone.tools.spec.ts`, `pdf.test.ts`                                                                                                                                             |
| S15.1     | Pass           | `upload.test.tsx`, `s15-limits.tools.spec.ts`, `adding.test.ts`                                                                                                                             |
| S15.2     | Pass           | `s15-limits.tools.spec.ts`, `adding.test.ts`                                                                                                                                                |
| S15.3     | Pass           | `s14-pdf.tools.spec.ts`, `adding.test.ts`                                                                                                                                                   |
| S15.4     | Pass           | `s15-limits.tools.spec.ts`, `adding.test.ts`, `kind.test.ts`                                                                                                                                |
| S15.5     | Pass           | `s15-limits.tools.spec.ts`, `adding.test.ts`, `kind.test.ts`                                                                                                                                |
| S15.6     | Pass           | `s15-limits.tools.spec.ts`, `check.test.ts`                                                                                                                                                 |
| S15.7     | Pass           | `upload.test.tsx`, `s13-photos.tools.spec.ts`, `s14-pdf.tools.spec.ts`, `s15-limits.tools.spec.ts`, `adding.test.ts`, `check.test.ts`                                                       |
| S16.1     | Pass           | `wording.test.ts`, `upload.test.tsx`, `s16-password.tools.spec.ts`, `check.test.ts`, `pdf.test.ts`                                                                                          |
| S16.2     | Pass           | `s16-password.tools.spec.ts`, `adding.test.ts`, `check.test.ts`                                                                                                                             |
| S16.3     | Pass           | `wording.test.ts`, `upload.test.tsx`, `s16-password.tools.spec.ts`, `adding.test.ts`, `check.test.ts`                                                                                       |
| S16.4     | Pass           | `s16-password.tools.spec.ts`, `check.test.ts`, `pdf.test.ts`                                                                                                                                |
| S16.5     | Pass           | `s34-on-the-phone.tools.spec.ts`, `check-reading.test.ts`, `reading.test.ts`                                                                                                                |
| S17.1     | Pass           | `wording.test.ts`, `upload.test.tsx`, `s14-pdf.tools.spec.ts`, `s17-pages.tools.spec.ts`                                                                                                    |
| S17.2     | Pass           | `s17-pages.tools.spec.ts`, `check-reading.test.ts`, `check.test.ts`, `vault.test.ts`                                                                                                        |
| S17.3     | Pass           | `wording.test.ts`, `upload.test.tsx`, `s4-moment.spec.ts`                                                                                                                                   |
| S17.4     | Pass           | `s13-photos.tools.spec.ts`, `s16-password.tools.spec.ts`, `s17-pages.tools.spec.ts`, `check.test.ts`                                                                                        |
| S17.5     | Pass           | `s17-pages.tools.spec.ts`, `vault.test.ts`                                                                                                                                                  |
| S17.6     | Pass           | `wording.test.ts`, `s17-pages.tools.spec.ts`, `check.test.ts`                                                                                                                               |
| S17.7     | Pass           | `s14-pdf.tools.spec.ts`, `adding.test.ts`, `vault.test.ts`                                                                                                                                  |
| S17.8     | Pass           | `upload.test.tsx`, `s14-pdf.tools.spec.ts`, `s34-published.spec.ts`, `check-reading.test.ts`, `check.test.ts`, `pdf.test.ts`, `download.test.ts`, `readers.test.ts`                         |
| S18.1     | Pass           | `bills.test.ts`                                                                                                                                                                             |
| S18.2     | Pass           | `bills.test.ts`                                                                                                                                                                             |
| S18.3     | Pass           | `bills.test.ts`                                                                                                                                                                             |
| S18.4     | Pass           | `bills.test.ts`                                                                                                                                                                             |
| S18.5     | Pass           | `photos.test.ts`                                                                                                                                                                            |
| S18.6     | Pass           | `look-alikes.test.ts`, `bills.test.ts`                                                                                                                                                      |
| S19.1     | Pass           | `pdf-text.test.ts`                                                                                                                                                                          |
| S19.2     | Pass           | `dropped-zeros.test.ts`, `figures.test.ts`, `footer.test.ts`, `look-alikes.test.ts`, `payments.test.ts`, `rate-first.test.ts`, `read-pdf.test.ts`                                           |
| S19.3     | Pass           | `pdf-text.test.ts`                                                                                                                                                                          |
| S19.4     | Pass           | `rate-first.test.ts`, `read-pdf.test.ts`                                                                                                                                                    |
| S19.5     | Pass           | `s34-on-the-phone.tools.spec.ts`, `s34-published.spec.ts`, `reading.test.ts`                                                                                                                |
| S20.1     | Pass           | `pdf-text.test.ts`                                                                                                                                                                          |
| S20.2     | Pass           | `pdf-text.test.ts`                                                                                                                                                                          |
| S20.3     | Pass           | `s24-progress.tools.spec.ts`, `pdf.test.ts`, `reading.test.ts`, `pdf-text.test.ts`                                                                                                          |
| S21.1     | Pass           | `s21-reading-tools.tools.spec.ts`, `reading.test.ts`                                                                                                                                        |
| S21.2     | Pass           | `wording.test.ts`, `s21-reading-tools.tools.spec.ts`, `reading.test.ts`, `download.test.ts`                                                                                                 |
| S21.3     | Pass           | `s21-reading-tools.tools.spec.ts`, `download.test.ts`                                                                                                                                       |
| S21.4     | Pass           | `s21-reading-tools.tools.spec.ts`, `check-reading.test.ts`, `reading.test.ts`, `browser-phone.test.ts`, `download.test.ts`                                                                  |
| S21.5     | Pass           | `reading.test.tsx`, `s21-reading-tools.tools.spec.ts`, `check-reading.test.ts`, `reading.test.ts`, `download.test.ts`                                                                       |
| S21.6     | Pass           | `s21-reading-tools.tools.spec.ts`, `reading.test.ts`, `download.test.ts`                                                                                                                    |
| S21.7     | Pass           | `s21-reading-tools.tools.spec.ts`, `reading.test.ts`, `browser-phone.test.ts`                                                                                                               |
| S21.8     | Pass           | `s34-published.spec.ts`                                                                                                                                                                     |
| S22.1     | Pass           | `footer.test.ts`, `look-alikes.test.ts`, `payments.test.ts`, `s22-photo-readers.tools.spec.ts`, `s34-published.spec.ts`, `reading.test.ts`, `browser-phone.test.ts`, `tidy-picture.test.ts` |
| S22.2     | Pass           | `s22-photo-readers.tools.spec.ts`, `reading.test.ts`, `photos.test.ts`                                                                                                                      |
| S22.3     | Pass           | `read-photo.test.ts`, `photos.test.ts`                                                                                                                                                      |
| S22.4     | Pass           | `photos.test.ts`                                                                                                                                                                            |
| S22.5     | Pass           | `photos.test.ts`                                                                                                                                                                            |
| S22.6     | Pass           | `photos.test.ts`                                                                                                                                                                            |
| S22.7     | Pass           | `read-photo.test.ts`, `photos.test.ts`                                                                                                                                                      |
| S22.8     | Pass           | `reading.test.ts`                                                                                                                                                                           |
| S23.1     | Pass           | `s25-fallbacks.tools.spec.ts`, `reading.test.ts`                                                                                                                                            |
| S23.2     | Pass           | `reading.test.ts`                                                                                                                                                                           |
| S23.3     | Pass           | `reading.test.ts`, `reading.test.tsx`, `s25-fallbacks.tools.spec.ts`                                                                                                                        |
| S23.4     | Pass           | `wording.test.ts`, `s29-hard-pages.tools.spec.ts`, `check-reading.test.ts`, `reading.test.ts`                                                                                               |
| S23.5     | Pass           | `wording.test.ts`, `reading.test.tsx`, `s29-hard-pages.tools.spec.ts`, `check-reading.test.ts`, `reading.test.ts`                                                                           |
| S23.6     | Pass           | `reading.test.ts`                                                                                                                                                                           |
| S24.1     | Pass           | `wording.test.ts`, `reading.test.tsx`, `s24-progress.tools.spec.ts`                                                                                                                         |
| S24.2     | Pass           | `s24-progress.tools.spec.ts`                                                                                                                                                                |
| S24.3     | Pass           | `wording.test.ts`, `reading.test.tsx`, `s24-progress.tools.spec.ts`                                                                                                                         |
| S24.4     | Pass           | `s24-progress.tools.spec.ts`, `reading.test.ts`, `browser-phone.test.ts`                                                                                                                    |
| S24.5     | Pass           | `s24-progress.tools.spec.ts`                                                                                                                                                                |
| S25.1     | Pass           | `one-door.test.ts`                                                                                                                                                                          |
| S25.2     | Pass           | `ladder.test.ts`                                                                                                                                                                            |
| S25.3     | Pass           | `ladder.test.ts`                                                                                                                                                                            |
| S25.4     | Pass           | `s21-reading-tools.tools.spec.ts`, `s25-fallbacks.tools.spec.ts`, `s34-on-the-phone.tools.spec.ts`, `s34-published.spec.ts`, `reading.test.ts`, `cut-off.test.ts`, `readers.test.ts`        |
| S25.5     | Pass           | `check-reading.test.ts`, `reading.test.ts`                                                                                                                                                  |
| S25.6     | Pass           | `s25-fallbacks.tools.spec.ts`, `reading.test.ts`                                                                                                                                            |
| S25.7     | Pass           | `handle.test.ts`, `reading.test.ts`, `browser-phone.test.ts`, `site-cookies.test.ts`                                                                                                        |
| S25.8     | Pass           | `reading.test.ts`, `handle.test.ts`                                                                                                                                                         |
| S25.9     | Pass           | `handle.test.ts`                                                                                                                                                                            |
| S25.10    | Pass           | `handle.test.ts`, `routes.test.ts`, `s34-published.spec.ts`                                                                                                                                 |
| S26.1     | Pass           | `wording.test.ts`, `reading.test.tsx`, `s26-without-ai.tools.spec.ts`, `reading.test.ts`                                                                                                    |
| S26.2     | Pass           | `wording.test.ts`, `s26-without-ai.tools.spec.ts`, `check-reading.test.ts`, `reading.test.ts`                                                                                               |
| S26.3     | Pass           | `s26-without-ai.tools.spec.ts`, `reading.test.ts`                                                                                                                                           |
| S26.4     | Pass           | `wording.test.ts`, `s26-without-ai.tools.spec.ts`, `check-reading.test.ts`, `reading.test.ts`                                                                                               |
| S26.5     | Pass           | `s26-without-ai.tools.spec.ts`, `reading.test.ts`                                                                                                                                           |
| S26.6     | Pass           | `reading.test.ts`                                                                                                                                                                           |
| S26.7     | Pass           | `s26-without-ai.tools.spec.ts`, `reading.test.ts`                                                                                                                                           |
| S26.8     | Pass           | `reading.test.ts`, `s26-without-ai.tools.spec.ts`                                                                                                                                           |
| S26.9     | Pass           | `reading.test.ts`, `s26-without-ai.tools.spec.ts`                                                                                                                                           |
| S26.10    | Pass           | `reading.test.tsx`, `s26-without-ai.tools.spec.ts`, `reading.test.ts`                                                                                                                       |
| S27.1     | Pass           | `wording.test.ts`, `s27-carry-on.tools.spec.ts`, `check-reading.test.ts`, `reading.test.ts`, `saved.test.ts`                                                                                |
| S27.2     | Pass           | `s27-carry-on.tools.spec.ts`, `reading.test.ts`                                                                                                                                             |
| S27.3     | Pass           | `s21-reading-tools.tools.spec.ts`, `download.test.ts`                                                                                                                                       |
| S27.4     | Pass           | `s27-carry-on.tools.spec.ts`, `check-reading.test.ts`, `reading.test.ts`                                                                                                                    |
| S27.5     | Pass           | `s27-carry-on.tools.spec.ts`, `reading.test.ts`                                                                                                                                             |
| S27.6     | Pass           | `s27-carry-on.tools.spec.ts`, `reading.test.ts`                                                                                                                                             |
| S27.7     | Pass           | `s27-carry-on.tools.spec.ts`, `check-reading.test.ts`, `saved.test.ts`                                                                                                                      |
| S28.1     | Pass           | `s28-in-control.tools.spec.ts`, `check-reading.test.ts`, `pdf.test.ts`, `reading.test.ts`, `download.test.ts`, `readers.test.ts`                                                            |
| S28.2     | Pass           | `reading.test.ts`                                                                                                                                                                           |
| S28.3     | Pass           | `s28-in-control.tools.spec.ts`                                                                                                                                                              |
| S28.4     | Pass           | `s26-without-ai.tools.spec.ts`, `check-reading.test.ts`, `reading.test.ts`                                                                                                                  |
| S28.5     | Pass           | `one-door.test.ts`, `readers.test.ts`                                                                                                                                                       |
| S29.1     | Pass           | `wording.test.ts`, `reading.test.tsx`, `s29-hard-pages.tools.spec.ts`, `check-reading.test.ts`, `reading.test.ts`                                                                           |
| S29.2     | Pass           | `wording.test.ts`, `reading.test.tsx`, `s29-hard-pages.tools.spec.ts`                                                                                                                       |
| S29.3     | Pass           | `s29-hard-pages.tools.spec.ts`, `check-reading.test.ts`, `reading.test.ts`                                                                                                                  |
| S29.4     | Pass           | `wording.test.ts`, `s29-hard-pages.tools.spec.ts`, `check-reading.test.ts`, `reading.test.ts`                                                                                               |
| S29.5     | Pass           | `reading.test.ts`                                                                                                                                                                           |
| S30.1     | Pass           | `bill.test.ts`, `wording.test.ts`, `reading.test.tsx`, `s30-first-look.tools.spec.ts`, `whole-bills.test.ts`                                                                                |
| S30.2     | Pass           | `bill.test.ts`, `wording.test.ts`, `reading.test.tsx`, `s30-first-look.tools.spec.ts`, `check-reading.test.ts`                                                                              |
| S30.3     | Pass           | `bill.test.ts`, `wording.test.ts`, `s30-first-look.tools.spec.ts`, `check-reading.test.ts`, `today.test.ts`                                                                                 |
| S30.4     | Pass           | `bill.test.ts`, `reading.test.tsx`, `whole-bills.test.ts`                                                                                                                                   |
| S30.5     | Pass           | `show.test.ts`                                                                                                                                                                              |
| S31.1     | Pass           | `bill.test.ts`, `dropped-zeros.test.ts`, `look-alikes.test.ts`, `payments.test.ts`, `reading.test.tsx`, `s30-first-look.tools.spec.ts`, `whole-bills.test.ts`                               |
| S31.2     | Pass           | `bill.test.ts`, `wording.test.ts`, `reading.test.tsx`                                                                                                                                       |
| S31.3     | Pass           | `bill.test.ts`, `wording.test.ts`, `s30-first-look.tools.spec.ts`, `whole-bills.test.ts`                                                                                                    |
| S31.4     | Pass           | `bill.test.ts`, `dropped-zeros.test.ts`, `rate-first.test.ts`, `read-photo.test.ts`, `wording.test.ts`, `reading.test.tsx`                                                                  |
| S31.5     | Pass           | `reading.test.tsx`                                                                                                                                                                          |
| S31.6     | Pass           | `reading.test.tsx`                                                                                                                                                                          |
| S31.7     | Pass           | `reading.test.tsx`                                                                                                                                                                          |
| S32.1     | Pass           | `bill.test.ts`, `items.test.ts`, `check-reading.test.ts`, `whole-bills.test.ts`                                                                                                             |
| S32.2     | Pass           | `items.test.ts`                                                                                                                                                                             |
| S32.3     | Pass           | `items.test.ts`                                                                                                                                                                             |
| S32.4     | Pass           | `bill.test.ts`, `items.test.ts`                                                                                                                                                             |
| S32.5     | Pass           | `items.test.ts`                                                                                                                                                                             |
| S33.1     | Pass           | `reading.test.tsx`, `s30-first-look.tools.spec.ts`, `whole-bills.test.ts`                                                                                                                   |
| S33.2     | Pass           | `bill.test.ts`, `wording.test.ts`, `reading.test.tsx`, `s30-first-look.tools.spec.ts`, `whole-bills.test.ts`                                                                                |
| S33.3     | Pass           | `bill.test.ts`, `footer.test.ts`, `reading.test.tsx`, `s30-first-look.tools.spec.ts`, `whole-bills.test.ts`                                                                                 |
| S33.4     | Pass           | `bill.test.ts`, `reading.test.tsx`                                                                                                                                                          |
| S33.5     | Pass           | `reading.test.tsx`, `s30-first-look.tools.spec.ts`                                                                                                                                          |
| S33.6     | Pass           | `reading.test.tsx`, `s30-first-look.tools.spec.ts`                                                                                                                                          |
| S33.7     | Pass           | `reading.test.tsx`                                                                                                                                                                          |
| S34.1     | Pass           | `s14-pdf.tools.spec.ts`, `s34-on-the-phone.tools.spec.ts`                                                                                                                                   |
| S34.2     | Pass           | `s34-on-the-phone.tools.spec.ts`, `s34-published.spec.ts`                                                                                                                                   |
| S34.3     | Pass           | `s14-pdf.tools.spec.ts`                                                                                                                                                                     |
| S34.4     | Pass           | `every-page.spec.ts`                                                                                                                                                                        |
| S34.5     | Pass           | `copy-readers.test.ts`                                                                                                                                                                      |
| S34.6     | Pass           | `s11-security-policy.spec.ts`                                                                                                                                                               |
| S34.7     | Pass           | `s34-published.spec.ts`, `copy-readers.test.ts`                                                                                                                                             |
| S35.1     | Pass           | Motorola edge 40. The browser could not tell the memory with 4 threads                                                                                                                      |
| S35.2     | Pass           | Motorola edge 40                                                                                                                                                                            |
| S35.3     | **Not tested** | Postponed                                                                                                                                                                                   |
| S35.4     | **Not tested** | Postponed                                                                                                                                                                                   |
| S35.5     | **Not tested** | Postponed                                                                                                                                                                                   |
| S35.6     | **Not tested** | Postponed                                                                                                                                                                                   |
| S35.7     | **Not tested** | Postponed                                                                                                                                                                                   |
| S35.8     | **Not tested** | Postponed                                                                                                                                                                                   |

## Progress

Kept up to date while building, so a new session can continue from here.

| Stage                      | State                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                   |
| -------------------------- | --------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| 0. Starting point          | Done on 28 December 2026. All checks and F1 tests pass on main                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                          |
| 1. Phone test              | **Speed passed** on the first phone on 29 December 2026, with 4 threads and both readers at once. It did not pass before that. Moved after the build, by decision of the founder (S35)                                                                                                                                                                                                                                                                                                                                                                                                                                                  |
| 2. This document           | Approved on 28 December 2026                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                            |
| 3. Files accepted          | Done, S12 to S17. Accepted by the founder                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                               |
| 4. Pages read on the phone | Built and tested, S14.5, S16.5 and S18 to S29, on a computer. Nothing is tested on a phone (S35). Accepted by the founder                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                               |
| 5. Lines understood        | Built and tested, S30 to S33 and the rest of S34.4, on a computer. Accepted by the founder on 29 December 2026                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                          |
| 6. Final tests             | The test page, its steps and the scorer for the 20 photos are built and tried in desktop Chrome. The founder chose 4 threads with both readers at once. **On the first phone that passes the speed test, but full pages of a long scan are slower than the mark** (see S35). A layout with the rate before the quantity is read correctly since 29 December 2026. The last review, the demo and the final table are done. **Accepted by the founder on 29 December 2026, with the postponed phone tests still open.** **The other phone tests are postponed** by the founder since 29 December 2026: see "Postponed phone tests" in S35 |
