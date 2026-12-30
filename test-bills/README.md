# Made-up bills

Every name, hospital and price here is invented. Nothing comes from a real bill.

- `generate.py` makes 60 bills: 30 PDFs, 20 good photos and 10 poor photos.
- `more.py` makes harder cases: scans with hidden text, Hindi rows, a protected PDF, other layouts, faint and dot-matrix print, turned pages.
- `checks.py` makes small PDF bills in `checks/`, one for each rule of the 16 checks. `why` in a key says what the bill tests.
- `verify.py` works out every known error of `answers/` and `checks-answers/` again, without sharing code with the generators.
- `answers/`, `more-answers/` and `checks-answers/` say what each bill holds. They are in Git. Never change one to make a test pass.

- `readings.json.gz` holds what the two photo readers saw on every photo, so the photo rules can be tested in seconds. After a reader, a model or the tidying of pictures changed, make it again with `npm run read-photos`. It opens Chrome and takes about 4 minutes.

The pictures and PDFs are not in Git. Make them with:

```
npm run test-bills
```

It needs [uv](https://docs.astral.sh/uv/) and takes about 20 seconds. The same bills come out every time.
