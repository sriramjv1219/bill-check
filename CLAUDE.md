# Bill Check

A free, anonymous web app that helps families in India check a hospital bill. One builder. The repository is public.

The design is version 4, in `../design-v4/` (outside this repository). It is the source of truth for design. Anything else marked v4 (for example `mockup-v4.html`) is also a source of truth. Start with its `README.md`, then open only the part you need. Do not build from `low-level-design.html` or `architecture-review.html`: they are old.

Read the file that fits the task before you start:

- `docs/PRODUCT.md`: what the app does and never does. Read before changing behaviour or wording.
- `docs/DESIGN.md`: screens, tone and accessibility. Read before changing UI.
- `docs/SECURITY.md`: what we protect, accepted risks and data rules. Read before touching data, AI, network, storage or logs.

## Commands

Use Node 24.19.0 (`nvm use`), from the repository root.

- `npm run dev`: website on http://localhost:3000
- `npm run check`: formatting, lint, types, tests and build
- `npm run e2e`: opens the built site in Chrome at phone and desktop size
- `npm run check:fresh`: like `check`, but ignores Turborepo's saved results. Use before a release

Work is finished only when `/verify` passes. Report failures as they are.

## Layout

- `packages/core`: the bill checks. The same bill always gives the same findings, so no network, clock, randomness, React or Next.js. Runs in the browser.
- `packages/server`: AI reading, limits and saved records. Plain TypeScript with no Next.js or Vercel code. Never keep page data in variables that outlive a request.
- `apps/web`: screens and API routes. Only `app/api` may import `@bill-check/server`.

Lint enforces these borders. Fix the design, not the lint rule.

## Conventions

- Money is whole paise and quantity is whole thousandths, never floating point. Dates are `YYYY-MM-DD`; bills are read day first.
- The phone reads the bill first (pdf.js, PaddleOCR, tesseract.js). AI only reads what the phone could not. Every check, comparison and sentence shown to a family is ordinary code.
- Each check has tests for bills with the error and for correct bills. A wrong finding on a correct bill is the worst kind of bug.
- Add shadcn/ui components with its CLI, only when a screen needs them.
- Ask before adding a dependency, a paid service or anything that sends data to a new place.

## Boundaries

- Never open, copy or commit real bills, `.env` files or saved records. Test only with made-up bills.
- Credentials and connectors for this project stay in this project: no global logins, user-wide MCP servers or default AWS profile.
- Commit or push only when asked.
