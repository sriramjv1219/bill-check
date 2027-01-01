# F6 open questions

Every choice here is "assumed, waiting for the founder" unless it says otherwise. The ones that matter most to families come first. The number of a question never changes, so the order is not by number.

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

**Built:** first long item names are shortened, then the text gets smaller (never below 9 points), and last the lowest question is left off, with "More points are in the full report."

**Other options:** a second page (breaks the rule of one page), or always fewer than five questions (a family with five short ones would lose some for nothing).

**To change:** the fit steps in `apps/web/lib/papers`, and the length limit in data. Small.

**Status:** assumed, waiting for the founder.

## Q5. What happens to letters that the PDF font cannot draw, such as Hindi?

**Built:** they show as "?" in the PDF, and the screen says so before the download. The app is in English only.

**Why:** the builder cannot join the letters of Indian scripts correctly, so a Hindi font would print broken words.

**Other options:** say nothing (words vanish without notice), or add a second font and a text shaper (a much larger download and a new package).

**To change:** one function in `apps/web/lib/papers`. Small to leave silent, large to draw Hindi.

**Status:** assumed, waiting for the founder.

## Q8. What papers does a bill get that could not be checked?

Rare: a bill whose pages could not be checked at all, such as one begun before photos were checked.

**Built:** only the itemised bill request.

**Other option:** a report with lines and no checks.

**To change:** the button on that screen. Small.

**Status:** assumed, waiting for the founder.

## Q7. Which PDF library and font?

**Status:** filled in at stage 4.

## Q1. Are the new sentences right?

All are drafts. Sentences of the approved mockup and of the design are used as they are and are not listed.

**Status:** the list is filled in as the screens are built. Assumed, waiting for the founder.
