# F6 open questions

Every choice here is "assumed, waiting for the founder" unless it says otherwise. The ones that matter most to families come first. The number of a question never changes, so the order is not by number.

## Q2. Does the summary fill up with points that have no mark?

**Planned:** "Will ask" points come first, then points with no mark, up to five. "Not pursuing" never.

**Why:** the feature plan says the summary takes "Will ask" items first, and the design says up to five findings. A family that marked nothing still gets a useful page.

**Other option:** only "Will ask" points: a family that marked nothing would show an empty page at the counter.

**To change:** `summaryPoints` in `packages/core/src/papers/summary.ts`, S68.2 tests in `papers.test.ts`. Small.

**Status:** assumed, waiting for the founder.

## Q6. How does a family finish, before ratings and saving exist?

**Planned:** "Before you go" shows only whether a paper was downloaded, with "Go to my papers". Its one other button is "Finish and erase the bill", which erases at once and shows "Finished".

**Why:** ratings and saving are F7, and a question whose answer goes nowhere would waste a tired family's time.

**Other options:** (a) no "Before you go" screen until F7: a family could finish without noticing that they downloaded nothing. (b) Build the ratings now and throw the answers away: asks more of a family for nothing.

**To change:** `leaving.tsx`, the wording, S74 tests. Small.

**Status:** assumed, waiting for the founder.

## Q4. Is the itemised bill request also kept when the hospital or dates change?

The mockup asks "Keep my letter" or "Make a new letter" for the query letter only.

**Planned:** both letters ask, if the family has changed the words. The request says "The bill details have changed".

**Why:** the feature plan says the family is told before an edited letter changes.

**Other option:** the request keeps the family's words and says nothing: it could go out with the old hospital name.

**To change:** the function that says what a letter was made from (`packages/core/src/papers/letters.ts`), S71.4 tests. Small.

**Status:** assumed, waiting for the founder.

## Q3. What gives way when the summary would not fit on one page?

**Planned:** first long item names are shortened, then the text gets smaller (never below 9 points), and last the lowest question is left off, with "More points are in the full report."

**Other options:** a second page (breaks the rule of one page), or always fewer than five questions (a family with five short ones would lose some for nothing).

**To change:** the fit steps in `apps/web/lib/papers`, `packages/core/src/data/papers.json`, S68.3 tests in `papers.test.ts` and `pdf.test.ts` there. Small.

**Status:** assumed, waiting for the founder.

## Q5. What happens to letters that the PDF font cannot draw, such as Hindi?

**Planned:** they show as "?" in the PDF, and the screen says so before the download. The app is in English only.

**Why:** the builder cannot join the letters of Indian scripts correctly, so a Hindi font would print broken words.

**Other options:** say nothing (words vanish without notice), or add a second font and a text shaper (a much larger download and a new package).

**To change:** one function in `apps/web/lib/papers`, S72.3 tests beside it. Small to leave silent, large to draw Hindi.

**Status:** assumed, waiting for the founder.

## Q8. What papers does a bill get that could not be checked?

Rare: a bill whose pages could not be checked at all, such as one begun before photos were checked.

**Planned:** only the itemised bill request.

**Other option:** a report with lines and no checks.

**To change:** `apps/web/components/check/first-look.tsx` and its S70 screen test. Small.

**Status:** assumed, waiting for the founder.

## Q9. What shows when a family has unmarked every point of a letter they had changed?

**Planned:** "No questions chosen yet", as in the mockup. Their words are kept, and come back once a point is marked, with "Your points have changed" if the points now differ.

**Why:** a letter with questions that the family has since unmarked should not be downloaded by mistake.

**Other option:** keep showing their letter, with "Keep my letter" or "Make a new letter".

**To change:** `apps/web/components/check/letter.tsx` and its S69.2 screen test. Small.

**Status:** assumed, waiting for the founder.

## Q7. Which PDF library and font?

**Built:** jsPDF 4.2.1 (MIT) makes the PDFs on the phone. The font is Noto Sans, regular and bold, from `@expo-google-fonts/noto-sans` 0.4.2 (package MIT, font SIL OFL 1.1). It has the ₹ sign. Both are served from our own site and send nothing anywhere. The security policy is unchanged.

**Size:** each font file is about 630 KB, so a family downloads about 1.3 MB of font, once, after agreeing. It is no part of any page. The copy of the licence is served beside the font.

**Rejected:** pdf-lib (needs a second package, `@pdf-lib/fontkit`, not maintained since 2022); pdfmake 0.3 (larger); the Liberation Sans that ships with pdf.js (it has no ₹ sign); a smaller cut of the font (needs one more tool).

**Noted:** jsPDF names optional packages (html2canvas, dompurify, canvg) for features we do not use. They are installed with it, and their code is loaded only if those features are called.

**A family would see:** nothing different with another library. With a smaller font, a faster first download.

**To change:** `apps/web/lib/papers/make.ts` and `apps/web/scripts/copy-papers.mjs`. Medium.

**Status:** assumed, waiting for the founder.

## Q1. Are the new sentences right?

All are drafts. Sentences of the approved mockup and of the design are used as they are and are not listed.

**Status:** the list is filled in as the screens are built. Assumed, waiting for the founder.
