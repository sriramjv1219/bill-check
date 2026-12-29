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

## Q8. Which charges have "no detail"?

- **Options:** (a) only names made of vague words alone; (b) any name that contains "miscellaneous", "sundry" and the like.
- **Built:** (a), with the word list below.
- **With (b):** more points, some on lines that do say what they are.
- **To change:** `data/words.json`. Small.

## Q9. Are the billing words right?

The list and its sentences are a draft for you and the billing expert. A word is underlined where the app shows it.

- **To change:** `data/terms.json`. Small.

Further questions are added below as they come up.

## Drafted wording

All of it is a draft. Sentences from the approved mockup or design are marked "approved". The rest need your yes. `{...}` is a blank that is filled from the bill.

### Sentences for each point (Q2)

| Check                                       | What we saw                                                                                                                                 | Why we noticed it                                                                         | What you can ask                                           |
| ------------------------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------- | ----------------------------------------------------------------------------------------- | ---------------------------------------------------------- |
| CAL-01                                      | {place}: {qty} × {rate} comes to {due}, but the bill appears to charge {amount}. (approved)                                                 | The quantity, rate and amount on one row should agree. (approved)                         | Could you please check this? (approved)                    |
| CAL-01 with discount or tax                 | {place}: after the discount and tax printed on the line, {qty} × {rate} comes to {due}, but the bill appears to charge {amount}.            | as above                                                                                  | as above                                                   |
| CAL-02                                      | Page {page}: the rows under "{section}" add up to {sum}, but the subtotal printed is {printed}.                                             | A subtotal should be the sum of its rows.                                                 | Could you please check this subtotal?                      |
| CAL-03                                      | The subtotals add up to {sum}, but the total of the bill is {printed}. (Or "The rows add up to ...")                                        | The total should be the sum of what is listed.                                            | Could you please check the total?                          |
| CAL-04                                      | The bill says a discount of {percent}, which is {due}. The discount given appears to be {given}.                                            | The discount given is less than the percentage printed.                                   | Could you please check the discount?                       |
| CAL-06                                      | The advance receipts on the bill add up to {sum}, but the advance taken off is {credited}.                                                  | Each advance paid should be taken off the bill.                                           | Could you please check that every advance is counted?      |
| CAL-07 amount to pay                        | The total, discount, tax and round-off come to {due}, but the amount to pay is {printed}.                                                   | The final figures of the bill should agree.                                               | Could you please check the final amount?                   |
| CAL-07 balance                              | The amount to pay less the advance comes to {due}, but the balance printed is {printed}.                                                    | as above                                                                                  | as above                                                   |
| RX-01, CON-04                               | {place}: the rate is {rate}, and the MRP printed on the bill is {mrp}. (approved)                                                           | The rate appears higher than the MRP printed beside it. (approved)                        | Could you please check the rate? (approved)                |
| RX-01, CON-04, rate 3 times the MRP or more | as above                                                                                                                                    | The MRP may be for a different pack size.                                                 | Could you confirm the pack size and the rate?              |
| LOS-01                                      | {place}: the bill lists {days} room days for a stay of {nights} nights. (approved)                                                          | Hospitals count days in different ways, so this may have a simple explanation. (approved) | Could you explain how the days were counted? (approved)    |
| LOS-03                                      | {place}: this charge is dated {date}, and the stay is {from} to {to}. (approved. For an interim bill: "and the bill is for {from} to {to}") | The date is outside the stay printed on the bill. (approved)                              | Could you please check the date of this charge? (approved) |
| DUP-01                                      | Page {page}, rows {a} and {b}: {item} appears twice on {date}, with the same quantity and rate. (approved)                                  | It may have been done twice, or entered twice. (approved)                                 | Could you confirm whether both are correct? (approved)     |
| RM-02                                       | {place}: {item} is charged at {high} a day here, and at {low} a day on {other}.                                                             | The rate of the same room changes during the stay.                                        | Could you explain why the rate changed?                    |
| RX-03                                       | {place}: {item} is charged at {high}, and at {low} on {other}.                                                                              | The same medicine has more than one rate on this bill.                                    | Could you explain the difference?                          |
| ROOM-OVERLAP                                | {place} and {other}: two rooms appear to be charged for {date}.                                                                             | On the day of a move, both may have been used.                                            | Could you explain how the two rooms were charged?          |
| DAILY-EXCESS                                | {place}: {item} is charged for {days} days for a stay of {nights} nights.                                                                   | A daily charge is usually for no more days than the stay.                                 | Could you explain how the days were counted?               |
| UNEXPLAINED                                 | {place}: {item}, {amount}, has no further detail. (approved)                                                                                | The bill does not say what this charge covers. (approved)                                 | Could you tell us what it is for? (approved)               |
| Grouped points                              | ... The same applies to {n} more: {places}.                                                                                                 |                                                                                           |                                                            |

Paper to ask for: the 13 fixed sentences of `02-code-and-types.md` (approved). Who to ask: "Ask the hospital." (approved) and "Complex: consider professional advice. You can also ask the hospital about this charge." (shortened from the mockup, which says "about how this charge was dated").

### Words that count as "no detail" (Q8)

miscellaneous, misc, sundry, sundries, other, others, general, additional, extra, service, hospital, expenses, items, charge, charges, fee, fees. A line is vague only if **every** word of its name is on this list and at least one is not "hospital", "service", "charge", "charges", "fee" or "fees" alone. "Miscellaneous Charges", "Other Charges", "Sundry Items" and "Hospital Service Charge" are vague. "Nursing Service Charge" is not.

### Billing words (Q9)

The list is in `packages/core/src/data/terms.json` once it is built, and is copied here then.
