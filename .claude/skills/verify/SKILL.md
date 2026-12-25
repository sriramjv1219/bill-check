---
name: verify
description: Proves a change to Bill Check works, by running every check and using the app in a browser. Use after changing code and before saying work is finished or committing.
---

# Verify a change

Goal: evidence that the change works for a family on a phone, and that nothing else broke. Passing types is not enough.

1. Run `npm run check`. It covers formatting, lint, types, tests and build.
2. If anything a family can see or do changed:
   - Run `npm run e2e`.
   - Start the site and use the changed flow yourself at 390 pixels wide, then on desktop. Prefer the built-in browser. Include a wrong turn: empty input, going back, reloading halfway.
   - Look at a screenshot. Compare it with `docs/DESIGN.md`.
   - Confirm there are no console errors and no requests to other websites.
3. If a check or a misread rule changed:
   - Test a bill with the error, a correct bill, and a bill where the figures are missing.
   - Confirm that no correct test bill gains a finding.
4. If wording changed, read it against `docs/PRODUCT.md`.
5. If data, AI, storage or logs changed, read the change against `docs/SECURITY.md`.

New behaviour needs a new automated test. See it fail without the change at least once.

Report what you ran, what you saw and what you could not check. If something fails, say so and fix the cause. Never weaken a test to make it pass.
