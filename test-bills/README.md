# Made-up bills

Every name, hospital and price here is invented. Nothing comes from a real bill.

- `generate.py` makes 60 bills: 30 PDFs, 20 good photos and 10 poor photos.
- `more.py` makes harder cases: scans with hidden text, Hindi rows, a protected PDF, other layouts, faint and dot-matrix print, turned pages.
- `verify.py` works out every known error again, without sharing code with `generate.py`.
- `answers/` and `more-answers/` say what each bill holds. They are in Git. Never change one to make a test pass.

The pictures and PDFs are not in Git. Make them with:

```
npm run test-bills
```

It needs [uv](https://docs.astral.sh/uv/) and takes about 20 seconds. The same bills come out every time.
