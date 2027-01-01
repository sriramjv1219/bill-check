# F7 open questions

Written while the founder was away. Each one says at its end whether the founder has answered it. All were answered on 1 January 2027. A comment "F7 Q3: assumed" in the code points to its question here. The ones that matter most to families come first, so the numbers are not in order. "Size" is how much work another choice is.

## Q1. What do we say when a save was sent and no answer came?

The copy may or may not have reached us. "We did not keep a copy" could then be untrue.

- **Built:** "We could not save a copy" also shows the code, with "We could not tell whether a copy reached us. If it did, this code deletes it." Finishing then says "We could not tell whether a copy was saved. If it was, it is deleted within 3 months."
- **Option:** the mockup's screen as it is. A family would be told "We did not keep a copy" although one may be kept, with no code to delete it.
- **Also:** "Discard everything?" then says "We could not tell whether a copy reached us. Only this code can delete it:" with the code (S83.3), because discarding erases it.
- **Option:** delete automatically on finishing. It usually fails for the same reason the save did, and deletes a copy the family agreed to.

- **The same when our database fails**, because it may have stored the copy first. "Finish" and "Discard" then say that we could not tell.
- **Deleting has the same doubt.** If no answer comes, the screen says "nothing was deleted", although the copy may be gone; a second try then says that the code did not match. That sentence is what S81.5 asks for. Another is: "We could not reach our server. Please try again." Small.

**To change:** `copyOf` in `apps/web/lib/check/saving.ts`, `save-copy.tsx`, the wording and the S83.2 tests. Small.

**The founder's answer, 1 January 2027:** "For now, we should show Mockup's screen as it is."

So a save with no answer is treated as not saved: "We could not save a copy" as in the mockup, with no code, and no "we could not tell" sentence on "Finished" or "Discard everything?". Known and accepted with it: a copy may have reached us, and the family then has no code for it. It is deleted within 3 months.

Status: answered and built.

## Q18. What if "Discard everything" is pressed in another tab?

The code of a copy is kept, locked, in the tab that saved it. Another tab cannot read it.

- **Built:** "Discard everything?" speaks of a saved copy only in the tab that saved it. Pressed in another tab, it erases that code too, with no word about it. The copy is still deleted within 3 months.
- **Option:** every discard says "A copy that you saved stays with us until you delete it with your code." also where nothing was saved. One sentence, shown to every family. Small.
- **Option:** tabs tell each other that a copy exists, without the code. Medium.

**The founder's answer, 1 January 2027:** "Leave it as built".

Status: answered; nothing to change.

## Q2. Which hospital name is saved?

- **Built:** only the name as it was read for certain, and only if it holds hospital, clinic, nursing home, medical centre, medical college, medical institute, institute, medicity or health care. "Medical" alone is not enough. It is cut at the first comma or line, set in small letters, without "Pvt Ltd" or punctuation. It is left empty if it holds any digit, or a word such as patient, Pt, Smt, Kumari, UHID, doctor, consultant, ward, date, age, bill, phone or address. If the family changed the name, it is left empty.
- **What is still possible:** a person's name printed on the same line as a real hospital name, with none of those words, is kept with it. No rule can tell them apart.
- **Option:** only hospitals from a list we keep. Nothing else could get in, but most hospitals would be empty until the list is long. Medium.
- **Option:** never save the hospital. Small.

**To change:** `tidyHospital` in `packages/core/src/record/place.ts`. Small.

**The founder's answer, 1 January 2027:** "Keep as built".

Status: answered; nothing to change.

## Q4. What does the site do while there is no database to save to?

- **Built:** saving is offered only where the server has somewhere to save: the test build and `npm run dev`. The published site shows "Before you go" as F6 left it, and has no "Delete my saved data". So no family is asked to save something that cannot be saved.
- **Option:** show the screens everywhere. "Save a copy" on the published site would always fail.

**To change:** `SAVING` in `apps/web/next.config.ts`, one line, and the live server in `apps/web/app/api/v1/server.ts`. Small.

**The founder's answer, 1 January 2027:** "Keep them hidden".

Status: answered; nothing to change.

## Q16. What about a number that the reader took for a charge?

A phone, UHID or policy number that stands under the amount column can be read as money. It would then be saved as an amount.

- **Built:** a row whose text names a person's number (UHID, phone, mobile, policy, account, Aadhaar, claim and the like) is left out of the record, with any point about it. The bill check on the phone is not changed.
- **Not covered:** such a number under a text that names none of these.
- **Option:** also leave out any amount over a ceiling, such as ₹1 crore. Small.

**To change:** `namesAPerson` in `packages/core/src/record/place.ts`. Small.

**The founder's answer, 1 January 2027:** "Keep as built". No ceiling on amounts.

Status: answered; nothing to change.

## Q3. Where does the city come from?

The phone's own readers do not read a city. Only the reading by AI can name one.

- **Built:** the city is saved only if a page that AI read names one that is in our list, `packages/core/src/data/cities.json`. A bill read only on the phone has no city. The list is mine: 100 or so large cities. It should be checked.
- **Option:** teach the phone's readers to read a city from the address. Then a city is saved more often, and more of the address is looked at.

**A family would see:** nothing different.

- **For F8:** the AI must be asked for the hospital's city only, never the patient's.

**To change:** the list: small. Reading it on the phone: medium, with new tests for the readers.

**The founder's answer, 1 January 2027:** "Keep as built".

Status: answered; nothing to change.

## Q8. "Nothing from that bill remains with us": is that true enough?

Monthly totals of items, made only from groups of 10 or more bills, stay after a record is deleted. They name no bill.

- **Built:** the sentence of the mockup, as it is.
- **Option:** "Your saved copy is deleted. Totals of 10 or more bills stay." For the legal check.

**To change:** one sentence. Small.

**The founder's answer, 1 January 2027:** "Keep the mockup's sentence". The totals are a point for the legal check.

Status: answered; nothing to change.

## Q5. What happens to the code if the family leaves the code screen idle?

After 30 idle minutes the bill is erased, and the code with it. "Your session has ended" does not mention the copy.

- **Built:** as the design says. The copy is deleted within 3 months.
- **Option:** add a sentence to "Your session has ended" that the saved copy stays. It cannot give the code back.

**To change:** one field in what the next page is told, and one sentence. Small.

**The founder's answer, 1 January 2027:** "Keep as built".

Status: answered; nothing to change.

## Q9. Who can save or ask to save again?

- **Built:** a bill that has "I am done with this bill" can be saved: one that could be checked. A bill that could not be checked, or a summary bill, has no such button (F6 Q8), and is not saved.
- **Option:** offer saving there too. It would keep a record with no points.

**To change:** medium: those screens would need a way to "Before you go".

**The founder's answer, 1 January 2027:** "Keep as built".

Status: answered; nothing to change.

## Q6. Month, nights and total: what if the family changed the dates?

- **Built:** as shown on the bill check, which includes dates the family set right, and only if clear. Only the month and the number of nights go, never a date. The total is saved as shown, as the design says for amounts.
- **Option:** only dates that were read, never typed ones. Fewer records would have a month.

**A family would see:** nothing different.

**To change:** `toRecord` in `packages/core/src/record/build.ts`. Small.

**The founder's answer, 1 January 2027:** "The corrected dates".

Status: answered; nothing to change.

## Q7. Is the tick for saving remembered after a reload?

- **Built:** no. It is ticked again by the family. Ratings and the other answers are remembered.
- **Option:** remember it.

**To change:** one field in `save-copy.tsx`. Small.

**The founder's answer, 1 January 2027:** "Tick again".

Status: answered; nothing to change.

## Q15. Are these new sentences right?

Sentences of the approved mockup and of the design are used as they are and are not listed.

| Where                                      | Sentence                                                                              |
| ------------------------------------------ | ------------------------------------------------------------------------------------- |
| "We could not save a copy", no answer (Q1) | We could not tell whether a copy reached us. If it did, this code deletes it.         |
| "Discard everything?", no answer (Q1)      | We could not tell whether a copy reached us. Only this code can delete it:            |
| "Finished", no answer (Q1)                 | We could not tell whether a copy was saved. If it was, it is deleted within 3 months. |
| While a copy is saved                      | Saving your copy                                                                      |
| While a copy is deleted                    | Deleting your copy                                                                    |
| "Delete my saved data", server not reached | We could not reach our server, so nothing was deleted. Please try again.              |
| The name of the code, above it             | Your deletion code                                                                    |

**To change:** `packages/core/src/wording/saving.ts` and the tests that quote it. Small.

**The founder's answer, 1 January 2027:** "Approve all four": "Saving your copy", "Deleting your copy", "Your deletion code" and "We could not reach our server, so nothing was deleted. Please try again." The three "we could not tell" sentences go with the answer to Q1.

Status: answered; nothing more to change than Q1.

## Q10. How are attempts limited without remembering who asks?

- **Built:** 60 saves and 30 deletions a minute in each copy of the server, shared by everyone, counted without anything about who asks. Only a well-formed record or code hash counts.
- **What this does not do:** someone who sends well-formed requests without pause can use up the minute, so that families get "busy" for as long as it lasts. A code of 130 random bits cannot be guessed, so the deletion limit only protects the database.
- **Option:** limit per network address at the host's firewall. It uses addresses, which is for you to decide. Small to set up on the host.
- **Option:** no deletion limit. Deleting can then never be blocked this way. Small.

**To change:** `packages/server/src/limits.json`. Small.

**The founder's answer, 1 January 2027:** "Keep as built".

Status: answered; nothing to change.

## Q13. What is needed for Supabase on the live site?

Not built, because it needs an account, keys and a way to call it.

- A Supabase project in Mumbai, and the migration in `supabase/migrations` run on it.
- A class with the three functions of `RecordStore` (`packages/server/src/records.ts`), calling `save_bill`, `delete_bill` and `daily_job`. Either the Supabase library (a new package, your yes needed) or a plain request to its REST address (no package, but a new place that data is sent to, your yes needed).
- Protected settings for the live site only: the project's address, its service key, a secret for sessions and `CRON_SECRET` for the daily job.
- `SAVING` switched on for the live site (Q4), and the database test run against Supabase itself.

**The founder's answer, 1 January 2027:** Supabase is to be used on the live site. Whether through its library or by plain requests is still to be decided, before it is built.

Status: partly answered; nothing of it is built in F7.

## Q14. Is the schedule of the daily job set in the repository?

- **Built:** `apps/web/vercel.json` asks Vercel to call the job once a day at 20:00 UTC, which is 1:30 am in India. It takes effect only when the site is published with it. Without the secret, the job refuses.
- **Option:** set the schedule by hand in Vercel.

- **Two missed runs in a row** would keep a record past day 85. Nothing tells us that a run was missed, see Q13.

**To change:** one file. Small.

**The founder's answer, 1 January 2027:** "Switch to schedules". Use Vercel's newer `schedules` setting, kept in the repository. It is untried until the site is deployed.

Status: answered and built.

## Q11. What is counted, once the counts are on?

- **Built:** the names of the design's table, at the design's three moments: when reading ends, when the rows have been looked at again, and when the report opens. "Letters downloaded" and "report downloaded" happen after both, so they are not counted.
- **Option:** a fourth moment when the family finishes. It sends one more request.

**To change:** `packages/core/src/record/counts.ts`, the events route and the phone. Small.

**The founder's answer, 1 January 2027:** "Keep three moments".

Status: answered; nothing to change.

## Q17. What are the counts called that the design does not name?

The design names the counts of routes, reasons, times and reader problems, and only describes the others.

- **Built:** `pages_read`, `pages_failed`, `lines_read`, `lines_corrected`, `rows_agreed`, `rows_differed`, `rows_settled`, `issues_not_confirmed`, `every_page_yes`, `every_page_not_sure`, `every_page_added`, `will_ask`, `two_bills`, and `found_` with the check and its class. Whether pages were read, and the time and troubles of the phone, are counted when reading ends; how each page was read, why AI was asked, and the rows after the second look; a page read in part counts as read; lines, findings and answers when the report opens, which is also when a paper is downloaded. "Rows settled" is the number of rows that a second look read.
- **Not counted:** letters downloaded and report downloaded (Q11).
- **Not built for the live site:** the store that adds the counts up. It comes with the store of F8. Development and tests add them up in memory.

**To change:** `packages/core/src/record/counts.ts`. Small.

**The founder's answer, 1 January 2027:** "Keep them".

Status: answered; nothing to change.

## Q12. Which test database package?

- **Built:** PGlite (`@electric-sql/pglite`), Postgres that runs inside Node, which the F7 instruction of 1 January 2027 allows for tests and local development. It is for tests and `npm run dev` only, and no part of the published site. Records made with `npm run dev` are in memory and are gone when it stops.

- **Facts:** version 0.6.4, licence Apache-2.0, 27 MB unpacked, no packages of its own (from the npm registry on 1 January 2027).

**To change:** `apps/web/app/api/v1/local-records.ts` and the test helper. Small.

**The founder's answer, 1 January 2027:** "Keep PGlite".

Status: answered; nothing to change.
