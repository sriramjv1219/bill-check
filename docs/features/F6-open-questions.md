# F6 open questions

Every choice here is "assumed, waiting for the founder" unless it says otherwise. The ones that matter most to families come first. The number of a question never changes, so the order is not by number.

## Q2. Does the summary fill up with points that have no mark?

**Built:** "Will ask" points come first, then points with no mark, up to five. "Not pursuing" never.

**Why:** the feature plan says the summary takes "Will ask" items first, and the design says up to five findings. A family that marked nothing still gets a useful page.

**Other option:** only "Will ask" points: a family that marked nothing would show an empty page at the counter.

**To change:** `summaryPoints` in `packages/core/src/papers/summary.ts`, S68.2 tests in `papers.test.ts`. Small.

**Status:** assumed, waiting for the founder.

## Q6. How does a family finish, before ratings and saving exist?

**Built:** "Before you go" shows only whether a paper was downloaded, with "Go to my papers". Its one other button is "Finish and erase the bill", which erases at once and shows "Finished".

**Why:** ratings and saving are F7, and a question whose answer goes nowhere would waste a tired family's time.

**Other options:** (a) no "Before you go" screen until F7: a family could finish without noticing that they downloaded nothing. (b) Build the ratings now and throw the answers away: asks more of a family for nothing.

**To change:** `leaving.tsx`, the wording, S74 tests. Small.

**Status:** assumed, waiting for the founder.

## Q4. Is the itemised bill request also kept when the hospital or dates change?

The mockup asks "Keep my letter" or "Make a new letter" for the query letter only.

**Built:** both letters ask, if the family has changed the words. The request says "The bill details have changed".

**Why:** the feature plan says the family is told before an edited letter changes.

**Other option:** the request keeps the family's words and says nothing: it could go out with the old hospital name.

**To change:** the function that says what a letter was made from (`packages/core/src/papers/letters.ts`), S71.4 tests. Small.

**Status:** assumed, waiting for the founder.

## Q3. What gives way when the summary would not fit on one page?

**Built:** first long item names are shortened, then the text gets smaller (never below 9 points), and last the lowest question is left off, with "More points are in the full report." A single point of very many rows then says its first sentence and how many other rows it is about.

**Other options:** a second page (breaks the rule of one page), or always fewer than five questions (a family with five short ones would lose some for nothing).

**To change:** the fit steps in `apps/web/lib/papers`, `packages/core/src/data/papers.json`, S68.3 tests in `papers.test.ts` and `pdf.test.ts` there. Small.

**Status:** assumed, waiting for the founder.

## Q5. What happens to letters that the PDF font cannot draw, such as Hindi?

**Built:** they show as "?" in the PDF, and the screen says so before the download. This also covers Hindi, whose letters the font has but the builder cannot join. The app is in English only.

**Why:** the builder cannot join the letters of Indian scripts correctly, so a Hindi font would print broken words.

**Other options:** say nothing (words vanish without notice), or add a second font and a text shaper (a much larger download and a new package).

**To change:** one function in `apps/web/lib/papers`, S72.3 tests beside it. Small to leave silent, large to draw Hindi.

**Status:** assumed, waiting for the founder.

## Q8. What papers does a bill get that could not be checked?

Rare: a bill whose pages could not be checked at all, such as one begun before photos were checked.

**Built:** only the itemised bill request.

**Other option:** a report with lines and no checks.

**To change:** `apps/web/components/check/first-look.tsx` and the test "S70.2 a bill that no check can run on" in `bill-check.test.tsx`. Small.

**Status:** assumed, waiting for the founder.

## Q9. What shows when a family has unmarked every point of a letter they had changed?

**Built:** "No questions chosen yet", as in the mockup. Their words are kept, and come back once a point is marked, with "Your points have changed" if the points now differ.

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

## Q10. The PDF library has code we do not use, which the security tests caught

**Question.** The PDF library (jsPDF) can also open a PDF in a new browser window. For that it carries the name of the pdf.js viewer and the address of a script on another website. The test "S34.6 the viewer and the script sandbox of pdf.js are not on the site" failed because of it. What should happen?

- **Built:** a small step in the build takes this code out of the library before it goes into the site (`apps/web/scripts/strip-jspdf.cjs`). We only make files, so nothing is lost. The build stops if a new version of the library is written differently.
- Another option: let the test allow the name. The test would then be weaker, so I did not.
- Another option: another PDF library. That is a new choice of package.

**A family would see:** no difference with any option.

**To change:** `strip-jspdf.cjs` and one rule in `next.config.ts`. Small.

Status: assumed, waiting for the founder.

## Q1. Are the new sentences right?

All are drafts. Sentences of the approved mockup and of the design are used as they are and are not listed.

| Where                                     | Sentence                                                                                                                                                                                                                  |
| ----------------------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| A changed request letter, heading (Q4)    | The bill details have changed                                                                                                                                                                                             |
| A changed request letter, text (Q4)       | Your edited letter still has the earlier details.                                                                                                                                                                         |
| Summary that had to leave points off (Q3) | More points are in the full report.                                                                                                                                                                                       |
| Report, total not read                    | The bill's own total was not read.                                                                                                                                                                                        |
| Report, a page not there                  | A page of the bill is missing.                                                                                                                                                                                            |
| Report, each page not read                | Page 2 could not be read. / Only part of page 3 was read. / Page 4 was not read, because AI help was not available. / Page 5 was not read: you stopped before it was read. / Page 6 was left out: you went on without it. |
| Report, counts and evidence               | 1 point to ask about. / 3 points to ask about. (without an amount) / Paper to ask for: ... (without an amount)                                                                                                            |
| Summary, one point of very many rows (Q3) | The same applies to 40 more rows.                                                                                                                                                                                         |
| Finish button (Q6)                        | Finish and erase the bill                                                                                                                                                                                                 |
| A PDF that could not be made              | We could not make the PDF. Please try again.                                                                                                                                                                              |
| Characters the PDF cannot show (Q5)       | Some letters or signs cannot be shown in the PDF. They will appear as "?".                                                                                                                                                |

**To change:** `packages/core/src/wording/papers.ts` and the tests that quote it. Small.

**Status:** assumed, waiting for the founder.
