# F3 open questions

Written overnight on 29 December 2026. Nothing here is approved. Each entry says what was built, so that a different answer can be applied. The most important for families come first. "Small" means one setting, data file or function; "medium" means a function and its screen; "large" means several parts.

Status of every question: **assumed, waiting for the founder**.

## Q1. A bill that is partly photos: are any points shown?

- **Options:** (a) no points at all; (b) points from the PDF pages only.
- **Built:** (a). Totals and sections run across pages, so a misread photo page could turn a correct PDF page into a point.
- **With (b):** a family with a scanned page would see some points.
- **To change:** `checks/run.ts`, the function that says whether a bill can be checked, and its test. Medium.

## Q2. Are the new sentences right?

The mockup has sentences for only some checks. All new ones are listed under "Drafted wording" below.

- **To change:** `wording/findings.ts` only. Small.

## Q3. CAL-06, advance receipts

- **Options:** (a) build it in F3; (b) leave it to F5, as the F2 document says.
- **Built:** (a). If the bill has a list of payments where we cannot tell which amount was paid, the check says "could not check".
- **With (b):** no point about advances.
- **To change:** the setting of CAL-06 in `data/rules.json` ("off"). Small.

## Q4. CAL-06 when more was credited than the receipts show

- **Options:** (a) no point, and say the receipts may not all be listed; (b) a point, as for the other direction.
- **Built:** (a).
- **With (b):** a family would be asked about money in their favour.
- **To change:** `checks/cal-06.ts`. Small.

## Q5. "Will ask" and "Not pursuing" before there are letters

- **Options:** (a) show the two marks now; (b) wait for F6.
- **Built:** (a). They are kept on the phone and used by nothing yet.
- **With (b):** the two buttons are not on the point's screen.
- **To change:** the finding screen. Small.

## Q6. Pages that are not proven complete

- **Options:** (a) ask nothing, list the check as not run; (b) ask "Is every page of the bill here?" now.
- **Built:** (a). The question belongs to F4.
- **With (b):** the family could unlock two checks, which would then say "Worth asking".
- **To change:** large, it is F4's screen.

## Q7. A bill with no row numbers

- **Options:** (a) "Page 2, line 14", counted on the page; (b) show the item name only.
- **Built:** (a). The word "line" tells it apart from a printed row number.
- **To change:** one function in `wording/findings.ts`. Small.

Further questions are added below as they come up.

## Drafted wording

To be filled in as each check is built.
