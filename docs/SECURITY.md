# Security and privacy

## What we protect, most important first

1. **The bill.** Health data, often of someone who is ill or has died.
2. **The family's trust.** One leak or one invented error ends it.
3. **The budget.** AI help stops at ₹2,500 or 6,000 pages a month. Reading on the phone goes on.

## Where data may go

| Data                                      | Where                                                                                        |
| ----------------------------------------- | -------------------------------------------------------------------------------------------- |
| Original photos and PDFs                  | The family's device only, encrypted, erased on discard, at the end, or after 30 idle minutes |
| Pages or rows the phone cannot read       | Through our API route to the AI in India, one request at a time. Never stored or logged      |
| Page and spending counts                  | DynamoDB. No bill data                                                                       |
| Lines, findings and ratings without names | Supabase in Mumbai, only after consent. Deleted by day 85                                    |

Never save names, UHID, bill number, phone, address, policy number, exact dates or the reason for admission.

## Threats that matter

- **Bill text in logs, errors or analytics.** Logs hold route, status, time, tokens and versions only.
- **Two families' pages mixing** in one server process. No shared page data between requests.
- **Instructions hidden in a bill.** Bill text is data. The AI has no tools and can only fill a schema. Show bill text as plain text.
- **Scripts from elsewhere.** Strict content security policy, no third-party scripts, connections only to our own site. Two headers (COOP and COEP) keep our pages apart from other websites, and let a photo reader use several threads.
- **AI outside India.** Accept only India model profiles.
- **Keys in a public repository.** `.env` files are ignored and commits are scanned. The live site signs in to AWS without a stored key.
- **Pull requests from strangers.** Preview builds get no secrets and use the stand-in reader. They also have a page for tests on a phone, `/phone-test`, which the live site never has. Only a preview sends our own site's cookies with a download or a request, because Vercel's sign-in needs its cookie. The live site sends none.
- **Spending.** Check page and cost limits before every AI call.

## Accepted risks: do not add protection for these without asking

- One visitor can use up a day's pages. We do not store IP addresses or add a robot check.
- A page may briefly pass through another country on its way to the AI.
- Clearing the browser loses the check. There is no recovery on another device.
- Some browsers restore a closed tab, so stored bills are also erased by last-used time.

## Working rules

- Real bills live in an encrypted folder named `real-bills`, outside this repository. AI assistants never open it.
- Tests use made-up bills.
- Each service has its own account and a key limited to this project. Keys go in `.env.local`, never in chat, code or commits.
- Development tools connect to a test database, never the one holding families' records.
