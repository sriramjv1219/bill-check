# Bill Check

A free web app that helps families in India check a hospital bill. It is being built: a family can add a bill, and the phone reads it.

## Run it

You need Node 24.19.0. With nvm:

```bash
nvm install
npm install
npm run dev
```

Then open http://localhost:3000.

## Layout

| Folder            | What it holds                                                            |
| ----------------- | ------------------------------------------------------------------------ |
| `apps/web`        | The Next.js website and its API routes                                   |
| `packages/core`   | The bill checks. Plain code with no network, clock or randomness         |
| `packages/server` | AI reading, page and cost limits, saved records. Used by API routes only |

## Commands

| Command               | What it does                                             |
| --------------------- | -------------------------------------------------------- |
| `npm run dev`         | Runs the website on your computer                        |
| `npm run check`       | Formatting, lint, types, tests and build                 |
| `npm run check:fresh` | The same, ignoring saved results. Use before a release   |
| `npm run e2e`         | Opens the built site in Chrome at phone and desktop size |
| `npm run format`      | Tidies all files                                         |

Commits are scanned for keys and bills, which needs [gitleaks](https://github.com/gitleaks/gitleaks) (`brew install gitleaks`).

Never commit real bills, keys or saved records. This repository is meant to be public.
