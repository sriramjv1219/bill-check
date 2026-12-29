# F1. Start a private check

Status: built on the branch `f1-start-a-private-check`, and accepted by the founder on 28 December 2026. Checks that are still open are in [F1-open-questions.md](F1-open-questions.md).
Date: 26 December 2026, updated for design version 4 on 27 December 2026

Sources: the feature plan (F1), the approved mockup (`design-v4/mockup-v4.html`), the version 4 design (`design-v4/`) and the PRD. All are outside this repository. Where they differ, follow "If two documents disagree" in `design-v4/README.md`.

## Feature description

**What it is.** The first part of Bill Check: everything that happens before a family adds a bill. They learn what the app does, agree to how the bill is handled, say whose bill it is and where things stand. They can leave at any moment with nothing left behind.

**Who it is for.** A patient or family member in India, often tired or worried, usually on a phone at a hospital.

**Why it matters.** A hospital bill is private. Families need to trust the app before they hand it over.

**What a family sees**

1. **Start:** what the app does and does not do.
2. **Consent:** what happens to the bill, the app's limits, whose bill it is, and agreement.
3. **Declined:** shown only if they do not agree.
4. **Moment:** still in hospital, at discharge or already paid.
5. **Add the bill:** a placeholder in F1. Choosing files comes in F2.

A Menu is on every screen. Two more things appear only when needed: a warning after 25 idle minutes, and "Your session has ended" after 30.

**Not in F1**

| Left out                                          | Comes with               |
| ------------------------------------------------- | ------------------------ |
| Choosing photos or PDFs, and reading the bill     | F2                       |
| "Go to my papers" in the idle warning             | F6                       |
| "Delete my saved data", and agreeing to save data | F7                       |
| Final legal wording                               | Release gate             |
| Automated checks on GitHub                        | Once GitHub is connected |

## How to read the stories

- **Acceptance criteria** say what the app must do. Each one passes or fails.
- **Success criteria** say what result proves the story is worth calling finished.
- **Tested alone by** says how to test the story without walking through the others. Tests can start from any screen by preparing the saved state first.

Exact wording comes from the approved mockup unless a story says otherwise.

| Story | Title                                 | Main requirements              |
| ----- | ------------------------------------- | ------------------------------ |
| S1    | Understand the app before starting    | FR1.1, FR1.9, FR1.10, FR13.4   |
| S2    | Agree, and say whose bill it is       | FR1.2, FR1.3, FR1.5–1.7, FR1.9 |
| S3    | Say no, and leave nothing behind      | FR1.11                         |
| S4    | Say where things are with the bill    | Journey step 3                 |
| S5    | Know where I am and get help          | FR3.3                          |
| S6    | Keep my check locked on my phone      | FR2.2, FR2.3, FR2.10           |
| S7    | Carry on after a reload               | FR2.12                         |
| S8    | Discard everything                    | FR1.8, FR2.3                   |
| S9    | Be warned, then erased, when idle     | FR2.3, FR2.8                   |
| S10   | Leave nothing for the next person     | FR2.3, FR2.12                  |
| S11   | Trust that only Bill Check is running | FR13.4, NFR7, NFR21            |

---

## S1. Understand the app before starting

**As a** worried family member, **I want** to see quickly what this app does and does not do, **so that** I can decide whether to use it.

**Acceptance criteria**

- **S1.1** Given I open the site, then I see what the app does, that it is free with no sign-up, that my phone reads the bill first and an AI service helps only with what it cannot read clearly, that pages are never kept on a server, and that my phone's copy is erased when I finish.
- **S1.2** Given I am on Start, then I see that it gives no medical or legal advice, cannot prove a bill right or wrong, and does not contact the hospital.
- **S1.3** Given I am on Start, when I choose "Check a bill", then the Consent screen opens.
- **S1.4** Given any F1 screen, then nothing asks for an account, name, phone number or email, and there are no adverts or referral links.
- **S1.5** Given any F1 screen, then all text is in English.

**Success criteria**

- Consent is one tap away from Start.
- At 360 pixels wide, "Check a bill" can be seen without scrolling.
- Your own check: someone new to the app can say what it does, and one thing it does not do, after reading Start once.

**Tested alone by** opening Start. No saved state is needed.

## S2. Agree, and say whose bill it is

**As a** family member, **I want** to know what happens to the bill before I agree, **so that** I make a real choice and only share a bill I have the right to share.

**Acceptance criteria**

- **S2.1** Given I open Consent, then before the agreement box I see that my phone reads the bill first, that photos may first need a download of about 20 MB, that any page or part my phone cannot read clearly goes through Vercel to an AI service on AWS, that this can be the whole bill and can include names and medical details, that the AI and storage are in India, that a page may briefly pass through another country, that no page is kept on a server, that the AI service is set up not to keep it, that I can erase everything, and that saving a copy without names in a database in India is a separate choice at the end, which I can refuse and still get the full report.
- **S2.2** Given I open Consent, then I also see that the app can misread a bill and that a question does not mean the hospital made a mistake.
- **S2.3** Given I open Consent for the first time, then no relationship is chosen and no box is ticked.
- **S2.4** Given I have not chosen a relationship, when I choose "Agree and continue", then I stay on Consent and see "Please choose whose bill this is."
- **S2.5** Given I chose a child's bill, then a parent or guardian confirmation appears. If it is not ticked, I cannot continue and am told why.
- **S2.6** Given I ticked the guardian confirmation, when I change to another relationship and back, then it is no longer ticked.
- **S2.7** Given I have not ticked the agreement, when I choose "Agree and continue", then I stay on Consent and am told what to do.
- **S2.8** Given a complete answer for any of the four relationships (my own, a child's, another adult's with permission or authority, a family member who has passed away), when I choose "Agree and continue", then the Moment screen opens.
- **S2.9** Given I have not agreed, when I open `/check` directly or use the browser's Back and Forward buttons, then I cannot reach Moment or "Add the bill".

**Success criteria**

- All 4 relationship routes can be completed.
- Every incomplete combination of answers is refused: 0 ways through.
- Each message names the one thing to fix, and is read out by a screen reader.

**Tested alone by** opening `/check` with nothing saved, and by unit tests that try every combination of answers.

## S3. Say no, and leave nothing behind

**As a** family member who is not comfortable, **I want** to say no without any cost, **so that** I stay in control.

**Acceptance criteria**

- **S3.1** Given I am on Consent, when I choose "I do not agree", then I see "That is fine. Nothing was sent", even if I had filled in some answers.
- **S3.2** Given I declined, then nothing I chose is saved on my phone and nothing is sent.
- **S3.3** Given I declined, then I am told I can still ask the hospital for an itemised bill, and what that means.
- **S3.4** Given I declined, when I choose "Read the notice again", then Consent opens with nothing chosen or ticked.
- **S3.5** Given I declined, when I choose "Back to start", then Start opens.

**Success criteria**

- After declining, the browser's storage for the site holds 0 answers.
- 0 requests carry an answer, and 0 requests go to other websites.
- There is always a way back: both buttons work.

**Tested alone by** opening Consent, filling in answers, declining, then looking directly at the browser's storage and network requests.

## S4. Say where things are with the bill

**As a** family member, **I want** to say whether we are still in hospital, at discharge or have already paid, **so that** the next steps fit our situation.

**Acceptance criteria**

- **S4.1** Given I have agreed, then I can choose "Still in hospital", "At discharge" or "Already paid".
- **S4.2** Given I am on Moment, then I am told this changes only the wording and next steps, never the checks.
- **S4.3** Given the bill is for someone who has passed away, then the heading begins "We are sorry for your loss." It does not appear for the other three relationships.
- **S4.4** Given I choose any answer, then my choice is remembered and "Add the bill" opens.
- **S4.5** Given I am on "Add the bill" in F1, then it says plainly that adding a bill is not ready yet, and shows no button that does nothing.

**Success criteria**

- All 3 choices lead to "Add the bill" in one tap.
- The heading is right for all 4 relationships.
- Your own check: you approve the three next-step sentences below. Families first see them in later features.

| Choice            | Next step shown later                                                                                               |
| ----------------- | ------------------------------------------------------------------------------------------------------------------- |
| Still in hospital | You can ask these questions now, before the final bill is prepared. Check the final bill again when you receive it. |
| At discharge      | Show the one-page summary at the billing desk. It has up to five questions, with page and row numbers.              |
| Already paid      | Send the query letter to the hospital's billing department, and keep a copy.                                        |

**Tested alone by** starting from a prepared "agreed" state, once for each relationship.

## S5. Know where I am and get help

**As a** tired family member, **I want** to see how far I have come and what comes next, **so that** I do not feel lost.

**Acceptance criteria**

- **S5.1** Given I am on Consent, Declined or Moment, then I see "Step 1 of 5: Before you start".
- **S5.2** Given I am on "Add the bill", then I see "Step 2 of 5: Add the bill".
- **S5.3** Given any F1 screen, when I open the Menu, then I see "How this works", "Discard everything" and "Close".
- **S5.4** Given I open "How this works", then I read that my phone reads the bill, that an AI service helps with parts my phone cannot read clearly, and that fixed rules, not AI, run the checks and choose the wording.
- **S5.5** Given a menu or message is open, when I close it or press Escape, then I return to where I was with my answers unchanged.
- **S5.6** Given I move to a new screen, then a screen reader announces its heading.
- **S5.7** Given I am on Moment or "Add the bill", when I choose "← Back", then the previous screen opens with my answers kept.
- **S5.8** Given I went back to Consent after agreeing, when I choose "I do not agree", then everything saved so far is erased, as in S3.

**Success criteria**

- Progress is written in words on every step, never shown by colour alone.
- The Menu works on every F1 screen, by touch and by keyboard alone.

**Tested alone by** opening each screen from a prepared state.

## S6. Keep my check locked on my phone

**As a** family member, **I want** my answers and the bill locked on my own phone, **so that** nobody else can read them.

**Acceptance criteria**

- **S6.1** Given I have not agreed, then none of my answers are saved.
- **S6.2** Given I agreed, when someone looks directly at the browser's storage, then they cannot read my answers.
- **S6.3** Given a made-up test page is saved, when someone looks directly at the browser's storage, then they cannot read its contents or file name.
- **S6.4** Given the same tab, then the saved answers and test page open again exactly as they were.
- **S6.5** Given a different tab without the key, then the saved data cannot be opened.
- **S6.6** Given any F1 screen, then nothing saved identifies me or my phone, no cookie is set, and no answer is sent to a server.
- **S6.7** Given the browser cannot lock data safely, when I choose "Agree and continue", then nothing is saved and I am told to try another browser.

**Success criteria**

- A search of all browser storage finds 0 readable answers, file names or page contents.
- The test page comes back identical, byte for byte.
- 0 cookies, and 0 requests carrying an answer.

**Tested alone by** a browser test that saves a made-up file and inspects storage directly. Families cannot add files until F2.

## S7. Carry on after a reload

**As a** family member with a poor signal or a restarted page, **I want** to return to where I was, **so that** I do not start again.

**Acceptance criteria**

- **S7.1** Given I am on Moment or "Add the bill", when I reload within 30 minutes of last using the app, then the same screen returns with my answers kept.
- **S7.2** Given a made-up test page is saved, when I reload within 30 minutes, then the page is still there.
- **S7.3** Given I go back to Start in the same tab, when I choose "Check a bill" within 30 minutes, then I return to my unfinished check.
- **S7.4** Given I am on Consent and have not agreed, when I reload, then Consent opens with nothing chosen, because nothing was saved.
- **S7.5** Given a reload, then no other screen appears for a moment before the right one.
- **S7.6** Given I went back to Consent after agreeing, when I reload within 30 minutes, then Consent returns with my answers kept. The idle time still runs.

**Success criteria**

- Every screen after agreement survives a reload: 3 of 3 in F1, counting Consent reached with "← Back".
- A reload at 29 minutes 59 seconds recovers the check. At 30 minutes it does not.

**Tested alone by** starting from a prepared state and reloading, with a controlled clock.

## S8. Discard everything

**As a** family member who changes their mind, **I want** to erase everything at once, **so that** I can leave with nothing behind.

**Acceptance criteria**

- **S8.1** Given any F1 screen, when I open the Menu and choose "Discard everything", then I am asked once to confirm and told it cannot be undone.
- **S8.2** Given I am asked, when I choose "Keep going", then nothing is erased and I stay where I was.
- **S8.3** Given I confirm, then my answers, any saved page and the key are erased, and Start opens with "Everything was erased from this phone."
- **S8.4** Given I discarded, when I press Back or reload, then none of my answers return.
- **S8.5** Given a check is open in another tab, when I discard, then that check is erased too and its tab returns to Start.
- **S8.6** Given erasing does not finish, then the app does not claim that it did. It tells me what to do next.
- **S8.7** Given work is in progress, such as a download, reading on the phone or a request for AI help, when I discard, then it stops at once. Anything that arrives later is thrown away and changes nothing.

**Success criteria**

- Discard works from every F1 screen.
- Afterwards, browser storage holds 0 answers, 0 pages and 0 keys.
- Afterwards, 0 background workers and 0 requests are still running.
- It takes no more than 3 taps from any screen: Menu, Discard everything, confirm.

**Tested alone by** starting from a prepared state with a made-up page, discarding from each screen, then inspecting storage. A dummy worker and a slow dummy request stand in for reading, which comes in F2.

## S9. Be warned, then erased, when idle

**As a** family member who may put the phone down at a hospital, **I want** a forgotten check to erase itself, **so that** nobody else sees the bill.

**Acceptance criteria**

- **S9.1** Given I agreed and then do nothing for 25 minutes, then I see "Are you still there?" and am told the bill will be erased in 5 minutes.
- **S9.2** Given the warning is open, when I choose "Keep going", then nothing is erased and the 30 minutes start again.
- **S9.3** Given I do nothing for 30 minutes, then everything is erased and I see "Your session has ended", with the reason and "Start again".
- **S9.4** Given I tap, type or scroll before the warning appears, then the 30 minutes start again.
- **S9.5** Given the app is downloading the reading tools, reading on the phone or waiting for the AI, then that time does not count as idle while it makes progress, and no warning appears. Counting starts when the work ends. Waiting for me or for a signal does count.
- **S9.6** Given my phone slept past 30 minutes, when I return, then the check is erased before I can use it, even if I never saw the warning.
- **S9.7** Given the phone's clock was moved back to before I last used the app, when I return, then the check is erased, because the idle time cannot be trusted.
- **S9.8** Given I have not agreed yet, then no warning appears, because nothing is saved.

**Success criteria**

- No warning at 24:59, and a warning at 25:00.
- Nothing erased at 29:59, and everything erased at 30:00.
- After erasing, browser storage holds 0 answers, 0 pages and 0 keys.

**Tested alone by** unit tests with a fake clock, and browser tests that move the clock forward. The download, reading and AI wait are simulated, because they come in later features.

## S10. Leave nothing for the next person

**As a** family member using a shared or borrowed phone, **I want** my check to stay closed once I leave, **so that** the next person sees nothing.

**Acceptance criteria**

- **S10.1** Given I closed the tab, when someone opens Bill Check in a new tab, then they see a fresh start and none of my answers.
- **S10.2** Given the browser brings back my closed tab after 30 minutes, then everything is erased before any screen appears, and "Your session has ended" is shown.
- **S10.3** Given data more than 30 minutes old was left by a closed tab, when any Bill Check page opens, then that data is erased.
- **S10.4** Given a check ended or was discarded, when someone presses Back, then no earlier screen or answer appears.

**Success criteria**

- None of my answers appear in any reopening test: new tab, restored tab and Back button.
- After any page opens, 0 saved items more than 30 minutes old remain.

**Known limits, already accepted in the design**

- A website cannot erase anything while it is closed. Until Bill Check is opened again, locked data can stay on the phone, but its key goes when the tab closes.
- Some browsers bring back a closed tab together with its key. Within 30 minutes, that tab returns to the unfinished check.

**Tested alone by** preparing saved data with an old last-used time, then opening the site in new and restored tabs.

## S11. Trust that only Bill Check is running

**As a** family member, **I want** only Bill Check's own code on the page, **so that** no other company can see what I do.

**Acceptance criteria**

- **S11.1** Given any F1 screen, then every request goes to Bill Check's own address.
- **S11.2** Given a script that is not ours is added to a page, then the browser refuses to run it.
- **S11.3** Given another website tries to show Bill Check inside its own page, then the browser refuses.
- **S11.4** Given the finished site, then every screen works with these protections on, with no errors in the browser console.
- **S11.5** Given the site is built or run, then Next.js usage reporting is off.
- **S11.6** Given the finished site, then every script a background worker can start from is sent with its own protection rules, because a worker does not follow the page's rules.
- **S11.7** Given a small WebAssembly test worker, then it starts under these rules, without allowing `'unsafe-eval'` or `blob:` workers. If it tries to reach another website, the browser refuses.

**Success criteria**

- 0 requests to other websites across the whole F1 journey.
- The planted test script is blocked on every page.
- 0 worker scripts are sent without their protection rules.
- The protection never allows all inline scripts as a shortcut.

**Tested alone by** opening each page of the finished site, planting a harmless test script, starting the test worker and recording all requests.

---

## Finished means

These apply to every story, as well as its own criteria:

| Area          | Must be true                                                                                                               |
| ------------- | -------------------------------------------------------------------------------------------------------------------------- |
| Phone         | Works at 360 pixels wide with no sideways scrolling, and on desktop                                                        |
| Accessibility | No automated WCAG 2.2 AA failures, usable by keyboard alone, text at least 16 pixels, buttons at least 44                  |
| Size          | No page downloads more than 300 KB of JavaScript                                                                           |
| Wording       | All sentences are in one file, and none contains a blocked word                                                            |
| Tests         | Every acceptance criterion has a test. At least 80% of lines in each workspace are tested, and `npm test` fails below that |
| Whole project | `/verify` passes, and you have seen the result in the browser                                                              |

The 80% check needs one more development package, `@vitest/coverage-v8`. It is added only after your yes.

## Build order

S11 comes first because its result could change how pages are built, and because reading photos in F2 depends on its worker test. Then S1, S2, S3, S6, S4, S5, S7, S8, S9 and S10.

Each story can be tested alone. In the code, S4 and S7 to S10 use the locked storage from S6.

## Check on a real phone

This is a risk to test, not a story. On some Android phones, opening the camera may close the tab and lose the key. It needs a real Android phone and a USB cable. If no phone is available, F1 can be finished, but this risk stays open and must be settled before F2 is finished.

## Questions settled

Settled on 27 December 2026:

- "← Back" is added to Moment and "Add the bill" (S5.7 and S5.8).
- "Discard everything" erases the checks in every open tab (S8.5).
- These three sentences are approved. The mockup does not show these cases.

| Where | Approved wording                                                                                            |
| ----- | ----------------------------------------------------------------------------------------------------------- |
| S4.5  | Adding a bill is not ready yet. This is as far as you can go for now.                                       |
| S6.7  | This browser cannot keep the bill locked on your phone, so we have not started. Please try another browser. |
| S8.6  | We could not erase everything. Please close any other Bill Check tabs, then try again.                      |

Settled on 27 December 2026, while building:

- When 30 idle minutes end in one tab, the checks in every tab are erased. "I do not agree" erases only the check of its own tab.
- Use in one tab does not keep the check open in the other tabs. An erased tab always shows the same sentence, even if it was in use. Confirmed on 28 December 2026.
- Any step back of the phone's clock erases the check, even a few seconds. Confirmed on 28 December 2026.
- After the review on 28 December 2026: a tab that hears late of a discard leaves newer checks alone. Changes on Consent after "← Back" are saved at once. "I do not agree" first finishes a discard that failed. Saving is given up after 5 seconds and opening after 10, with a message, so stuck storage never leaves a dead button or an empty page.
- After the second review on 28 December 2026: a saved check that is not there at all was erased elsewhere, so Start says "Everything was erased from this phone.", after a reload and in a tab that is still open. A damaged one still says that it could not be opened. A discard that is tried again erases every check begun before it, also one used since, so each saved check notes when it was begun. The page for an unexpected failure has the Menu.
- The idle warning always says "in 5 minutes". Escape means "Keep going".
- "Your session has ended" leaves out the sentence about downloaded papers until F6.
- "Delete my saved data" is left out of the Menu until F7.
- The browser's Back button from the check goes to Start, and "Check a bill" returns to the check. "← Back" moves between screens.
- The three next-step sentences under S4 are approved.
- These sentences are approved.

| Where                       | Approved wording                                                                                         |
| --------------------------- | -------------------------------------------------------------------------------------------------------- |
| S9.7                        | We could not tell how long this page was left, so we erased the bill from this phone to keep it private. |
| A saved check does not open | We could not open your check, so we erased it from this phone. Please start again.                       |
| An unknown address          | We could not find this page.                                                                             |
| An unexpected failure       | Something went wrong. Please try again.                                                                  |

## Where each requirement is covered

| Requirement                                       | Story                                        |
| ------------------------------------------------- | -------------------------------------------- |
| FR1.1 No account or contact details               | S1                                           |
| FR1.2 Privacy notice before upload                | S2                                           |
| FR1.3 Processing consent before upload            | S2                                           |
| FR1.5 Relationship and authority                  | S2                                           |
| FR1.6 Guardian declaration for a minor            | S2                                           |
| FR1.7 Consent or authority for another adult      | S2                                           |
| FR1.8 Discard at any time                         | S8                                           |
| FR1.9 Limits explained before consent             | S1, S2                                       |
| FR1.10 English only                               | S1                                           |
| FR1.11 Declined consent                           | S3                                           |
| FR2.2 No profile or device identifier             | S6                                           |
| FR2.3 Originals only on the device, then erased   | S6, S8, S9, S10                              |
| FR2.8 Warning at 25 minutes, end at 30            | S9                                           |
| FR2.10 Encrypted copy, nothing cached on a server | S6                                           |
| FR2.12 Recover an unfinished session              | S7, S10                                      |
| FR3.3 Progress and next step                      | S5                                           |
| FR13.4 No adverts or referral links               | S1, S11                                      |
| NFR7 Security                                     | S6, S11                                      |
| NFR11, NFR12, NFR17, NFR20                        | Finished means                               |
| NFR13 Text separate from code                     | Finished means. F1 shows no amounts or dates |
| NFR21 Usage reporting off                         | S11                                          |
