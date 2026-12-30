# F3 open questions

Written overnight on 29 December 2026. The founder answered every question on 30 December 2026. The table says what was decided. The entries below it are kept as they were asked: where an answer differs from what was built, the table counts.

## Answers

| Q   | Decided                                                                               | Changed |
| --- | ------------------------------------------------------------------------------------- | ------- |
| 1   | No points for a bill with photo pages. A mixed bill says why                          | Yes     |
| 2   | The new sentences are approved                                                        | No      |
| 3   | CAL-06 stays in F3                                                                    | No      |
| 4   | More credit than receipts is no point, and is listed as not checked, see below        | Yes     |
| 5   | "Will ask" and "Not pursuing" are shown now                                           | No      |
| 6   | Pages not proven complete: ask nothing, list the check as not run                     | No      |
| 7   | "Page 2, line 14"                                                                     | No      |
| 8   | A vague word anywhere in a name counts: misc, miscellaneous, sundry, sundries         | Yes     |
| 9   | The billing words are approved                                                        | No      |
| 10  | A difference in the family's favour is no point                                       | No      |
| 11  | What others paid is counted in the balance, see below. Such a point is "Worth asking" | Yes     |
| 12  | The daily charges of the F3 document                                                  | No      |
| 13  | A transfer day is read from the quantity                                              | No      |
| 14  | Item, quantity, rate and amount can be corrected                                      | No      |
| 15  | The rules are signed "founder" and are approved                                       | Yes     |
| 16  | "From" and "until" are recorded and not used                                          | No      |
| 17  | Only rows with the same printed name                                                  | No      |
| 18  | Points on the line, on totals and over several rows become "Worth asking"             | No      |
| 19  | The words of the new screens are approved                                             | No      |
| 20  | "Add more pages" and the billing words stay as built                                  | No      |
| 21  | The tax columns are read                                                              | Yes     |
| 22  | No "Amount in question" line when there is no amount                                  | No      |
| 23  | A charge that the bill takes back is not asked about                                  | No      |

**Q4, decided again on 30 December 2026.** It was a point, "Worth asking", for a short time. The money of an insurer or a scheme can be in the credit under any name, so correct bills got the point, and no money of the family was at stake in it.

**Q12, decided again on 30 December 2026.** Diet charges are not checked any more, because a bill often does not say whether it counts days or meals. Nursing may have one day more for each move. Before, a correct bill could get a point in both cases.

**Q11, narrower than agreed.** A balance that ignores a payment is "could not check" and not a point: it looks the same as a payment that is already inside the advance, and a correct bill would get a wrong point.

One sentence written after an audit of the criteria, which the founder has not seen: "The bill does not say which room a charge is for." (under "what we could not check")

**Three gaps from the audit, decided by the founder on 30 December 2026.**

- A PDF page whose text cannot be used for a check still turns off every point, and the screen now says which page could not be read instead of talking about photos.
- A point about a total names the page that prints the total.
- "Anaesthesia" no longer says what a medicine does: "The doctor or charge for anaesthesia during a procedure." (approved as worded)

The exact words of the other two were approved by the founder on 30 December 2026:

- "Page {page} could not be read well enough to check. So we have not checked the bill for possible errors."
- The sentences about totals now begin with "Page {page}: ", such as "Page 3: the rows add up to {sum}, but the total of the bill is {printed}."

Sentences written after these answers, approved by the founder on 30 December 2026:

- "The amount to pay less the advance and the other payments comes to {due}, but the balance printed is {printed}." "Could you please check the balance and the payments counted in it?" (Q11)
- "{place}: {item}, {amount}, is listed as a miscellaneous or sundry charge." "The bill may not say fully what this charge covers." "Could you tell us what it is for?" (Q8)
- "Change only what we misread." and "Save", on the correction screen of a bill that is not checked, such as one with photos.

## Q1. A bill that is partly photos: are any points shown?

- **Options:** (a) no points at all; (b) points from the PDF pages only.
- **Built:** (a). Totals and sections run across pages, so a misread photo page could turn a correct PDF page into a point.
- **With (b):** a family with a scanned page would see some points.
- **To change:** `checks/run.ts`, the function that says whether a bill can be checked, and its test. Medium.

## Q2. Are the new sentences right?

The mockup has sentences for only some checks. All new ones are listed under "Drafted wording" below.

- **To change:** `packages/core/src/wording/points.ts` only. Small.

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

Marks are also cleared when a file is removed: a point of the next file could stand in the same place as a marked one. A mark on a point about several rows can be lost if one of its rows is renamed and the point splits.

## Q6. Pages that are not proven complete

- **Options:** (a) ask nothing, list the check as not run; (b) ask "Is every page of the bill here?" now.
- **Built:** (a). The question belongs to F4.
- **With (b):** the family could unlock two checks, which would then say "Worth asking".
- **To change:** large, it is F4's screen.

## Q7. A bill with no row numbers

- **Options:** (a) "Page 2, line 14", counted on the page; (b) show the item name only.
- **Built:** (a). The word "line" tells it apart from a printed row number.
- **To change:** the function `place` in `packages/core/src/wording/points.ts`. Small.

## Q8. Which charges have "no detail"?

- **Options:** (a) only a line whose whole name is on a list of vague names; (b) any name that contains "miscellaneous", "sundry" and the like.
- **Built:** (a).
- **With (b):** more points, some on lines that do say what they are, such as "Nursing Service Charge".
- **To change:** `data/words.json`. Small.

## Q9. Are the billing words right?

The list and its sentences are a draft for you and the billing expert. A word is underlined where the app shows it.

- **To change:** `data/terms.json`. Small.

## Q10. Is a difference in the family's favour a point?

- **Options:** (a) no, only when the family is charged more or credited less; (b) every difference, as the word "differs" in the design says.
- **Built:** (a).
- **With (b):** a family could be asked to question a charge that is too low.
- **To change:** one function, `againstFamily` in `checks/types.ts`. Small.

## Q11. A balance when someone else has paid

- **Options:** (a) do not check the balance when the bill names an insurer's or patient's payment; (b) take those payments off too.
- **Built:** (a), because which lines are payments is not read reliably.
- **With (b):** more bills have their balance checked.
- **To change:** `checks/cal-07.ts`. The reader now keeps only a mark that such a line was there; for (b) it would keep the amounts too. Medium.

## Q12. Room days and daily charges

- **Options:** (a) as under "Rooms and days" in the F3 document; (b) count every per-day item, oxygen and equipment too.
- **Built:** (a).
- **With (b):** more points, some wrong where the charge is by the hour or by the machine.
- **To change:** the settings of DAILY-EXCESS in `data/rules.json`, and `data/words.json` for attendant beds. Small.

## Q13. How is a transfer day told apart from a double charge?

- **Options:** (a) read from each line's quantity whether its last date is a night or the day of leaving; (b) always treat the last date as a night.
- **Built:** (a).
- **With (b):** many correct transfers would look like two rooms on one night.
- **To change:** one function, `nightsOf` in `checks/room.ts`. Small.

## Q14. Which fields can be corrected?

- **Options:** (a) item, quantity, rate and amount, as in the mockup; (b) also the MRP and the dates of a line.
- **Built:** (a). A misread MRP or line date cannot be corrected.
- **With (b):** longer correction screen.
- **To change:** the correction screen and record. Medium.

## Q15. Who signs off the rules?

- **Options:** (a) the history of each rule says "founder" and that it waits for approval; (b) you name a reviewer.
- **Built:** (a). No person's name is written.
- **With (b):** nothing on the screen changes.
- **To change:** `history` and `reviewedOn` in `data/rules.json`, then `rules.lock.json`. Small.

## Q16. When does a rule apply?

The design records "from" and "until" for each rule, and does not say which date of a bill they are compared with. No rule at launch rests on a regulation or a price list.

- **Options:** (a) record them and do not use them; (b) compare them with the discharge date.
- **Built:** (a).
- **With (b):** a bill from before "from" would not be checked by that rule, so "from" would need an early date.
- **To change:** `checks/run.ts`. Small.

Further questions are added below as they come up.

## Q17. When are two medicines "the same" for RX-03?

- **Options:** (a) only rows with the same printed name; (b) also two brands with the same generic name, strength and form.
- **Built:** (a). Two brands can cost different amounts. Rows with another printed MRP, or three times the rate, are not compared either: they are another batch or pack.
- **With (b):** a family would be asked about more price differences, many of them normal.
- **To change:** `checks/rx-03.ts`. Small.

## Q18. After a correction, which points become "Worth asking"?

- **Options:** (a) a point on a corrected line, and any point about a total or one that counts over several rows (room days, two rooms, daily charges, rate changes) once any line is corrected; (b) every point after any correction; (c) only points on the corrected line.
- **Built:** (a).
- **With (b):** fewer "Likely error" points. **With (c):** a total could be called a likely error although it rests on a figure you typed.
- **To change:** the function `restsOnCorrection` in `checks/run.ts`, and its S44.3 test. Small.

## Q19. Are the words of the new screens right?

The mockup's sentences are used as they are. These are new: the reason for each check that could not run, a short name for each check, the titles of points about totals, "corrected by you", the four messages on the correction screen, and "Top thing to do now" for a single point. A bill that is not checked, such as one with photos, has "Change only what we misread." and "Save" on the correction screen. "Bill check" is the heading of the F3 stories; the screen itself starts with the number of points, as the mockup does.

- **To change:** `packages/core/src/wording/check.ts`. Small.

## Q20. What do "Add more pages" and the billing words look like?

- **"Add more pages"** was not on the F2 screen. It opens the upload screen, and "Read my bill" reads only the new pages.
- **Billing words** can be tapped in line names, in the sentences of a point and in the paper to ask for. Section headings stay exactly as printed.
- **To change:** the two screens. Small.

## Q21. What about a tax column that the app does not read?

A bill can print tax in columns such as "CGST %" and "SGST %". The app does not read them, so a row with tax looks dearer than its quantity and rate.

- **Options:** (a) on such a bill, say "could not check" for a row that is dearer than its quantity and rate by no more than 28%, which is more than any tax on a hospital bill; (b) learn to read the tax columns and add them up.
- **Built:** (a). The same applies where the bill has tax lines that are not read.
- **With (b):** a real overcharge on such a bill would be shown as a point.
- **To change:** (b) needs the reader to keep several tax figures on a row: `device-reading/columns.ts`, `rows.ts`, the saved page and `checks/cal-01.ts`. Medium.

## Q22. What is shown when the points are about totals only?

Points about totals are never added into "Amount in question", so it would read ₹0.00 above a point of ₹500.00.

- **Options:** (a) leave the line out; (b) show ₹0.00; (c) add totals to the amount.
- **Built:** (a).
- **With (c):** one mistake could be counted twice.
- **To change:** `components/check/bill-check.tsx` for (b); `checks/run.ts` for (c). Small.

## Q23. What about a charge that the bill itself takes back?

- **Options:** (a) ask nothing about it, and list it under "could not check"; (b) ask anyway.
- **Built:** (a), for a charge outside the stay (LOS-03) and for a rate above the MRP (RX-01, CON-04). A row counts as taken back if a row with a minus amount or quantity has a name that holds this name, or is held in it. So one "Syringe Return" covers every row with "Syringe" in its name.
- **With (b):** a family would be asked about money that was already given back.
- **To change:** `returnedOn` in `checks/shared.ts`. Small.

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

Paper to ask for: the 14 fixed sentences of `02-code-and-types.md` (approved). Who to ask: "Ask the hospital." (approved) and "Complex: consider professional advice. You can also ask the hospital about this charge." (shortened from the mockup, which says "about how this charge was dated").

### Names with "no detail" (Q8)

Miscellaneous, Miscellaneous Charges, Misc Charges, Misc, Sundry, Sundries, Sundry Items, Sundry Charges, Other, Others, Other Charges, Other Expenses, Hospital Charges, Hospital Service Charge, Service Charge, Service Charges, General Charges, Additional Charges, Extra Charges, Miscellaneous Expenses.

### Billing words (Q9)

Copied from `packages/core/src/data/terms.json`.

- **MRP:** The highest price printed on a pack, taxes included.
- **Advance, Deposit:** Money paid to the hospital before the final bill.
- **Discount, Concession:** An amount taken off the price.
- **Gross total, Gross amount:** The full amount before any discount or advance is taken off.
- **Net amount, Net total, Net payable:** The amount to pay after discounts and taxes.
- **Balance:** What is still to be paid after the advance.
- **Subtotal, Sub total:** The total of one part of the bill.
- **Round off, Round-off:** A few paise added or taken off to make a whole figure.
- **GST:** A tax that is added to some charges.
- **HSN, SAC:** A code used for tax on an item or a service.
- **Interim bill:** A bill for part of the stay, given before the final one.
- **Final bill:** The bill for the whole stay, given at the end.
- **Itemised bill:** A bill that lists every charge on its own line, with quantity and rate.
- **Qty:** Quantity: how many, or how many times.
- **Batch:** The number that shows which lot of a product a pack came from.
- **Expiry:** The date after which a product should not be used.
- **Consumables:** Items used once during care, such as gloves, syringes and dressings.
- **Disposable, Disposables:** An item that is used once and then thrown away.
- **Pharmacy:** The hospital's medicine counter, or what was supplied from it.
- **ICU:** Intensive care unit: a ward with closer watch and more staff.
- **ICCU, CCU:** Intensive care unit for heart patients.
- **NICU:** Intensive care unit for newborn babies.
- **PICU:** Intensive care unit for children.
- **HDU:** High dependency unit: more care than a ward, less than intensive care.
- **OT, Operation theatre:** The room where operations are done.
- **General ward:** A room that many patients share.
- **Semi private, Semi-private:** A room shared by a small number of patients, often two.
- **Deluxe:** The hospital's name for a costlier room.
- **Attendant:** A person who stays with the patient.
- **Consultation, Consultant:** A doctor seeing and advising a patient, or the doctor who does so.
- **Professional fee, Professional fees, Professional charges:** The fee for a doctor's own work.
- **Visit charges, Doctor visit:** A charge for a doctor coming to see the patient.
- **Anaesthetist, Anaesthesia:** The doctor or charge for anaesthesia during a procedure.
- **Nursing:** Care given by nurses.
- **Investigation, Investigations:** A test or a scan.
- **Radiology:** The department that does scans and X-rays.
- **Implant, Implants:** A part that is placed inside the body and stays there.
- **Procedure, Procedures:** Something a doctor or nurse does as treatment or testing.
- **Package:** One fixed price for a set of charges.
- **Registration, Admission fee, Admission charges:** A one-time charge for opening the hospital record.
- **MRD, Medical records:** The hospital's records department.
- **Sundries, Sundry, Miscellaneous, Misc:** Small charges grouped under one name.
- **Day care:** Treatment that does not need a night in hospital.
