import { expect, test } from "vitest";
import { nameAndDates, toDate, toDates, toPaise, toQuantity } from "./figures";

test("S19.2 money becomes whole paise, or nothing", () => {
  for (const [text, paise] of [
    ["1,25,000.00", 12500000],
    ["125,000", 12500000],
    ["Rs. 450/-", 45000],
    ["₹ 45.50", 4550],
    ["(450.00)", -45000],
    ["450.00-", -45000],
    ["0.00", 0],
    ["1,2,500.00", null],
    ["12.5", null],
    ["(45.00", null],
    ["12a", null],
    ["", null],
  ] as const)
    expect(toPaise(text), text).toBe(paise);
  expect(toPaise(null)).toBeNull();
});

test("S19.2 a quantity becomes whole thousandths, with its unit", () => {
  expect(toQuantity("2.5")).toEqual({ milli: 2500, unit: null });
  expect(toQuantity("2 days")).toEqual({ milli: 2000, unit: "days" });
  expect(toQuantity("0.125 L")).toEqual({ milli: 125, unit: "L" });
  expect(toQuantity("1.2345")).toBeNull();
  expect(toQuantity(null)).toBeNull();
});

test("S19.2 the day comes first, and a day that cannot exist is empty", () => {
  for (const [text, day] of [
    ["07-10-26", "2026-10-07"],
    ["07/10/2026", "2026-10-07"],
    ["07.10.26", "2026-10-07"],
    ["7-Oct-26 14:30", "2026-10-07"],
    ["2026-10-07", "2026-10-07"],
    ["29-02-28", "2028-02-29"],
    ["29-02-26", null],
    ["13-25-26", null],
    ["07 Foo 2026", null],
    ["12", null],
  ] as const)
    expect(toDate(text), text).toBe(day);
  expect(toDates("07-10-26 - 09-10-26")).toEqual({
    from: "2026-10-07",
    to: "2026-10-09",
  });
  expect(toDates("Tablet")).toBeNull();
});

test("S19.2 a name that begins like a broken date keeps its first word", () => {
  for (const name of [
    "T3 T4 TSH",
    "T3, T4, TSH",
    "T12 Spine X-Ray",
    "- 2D Echo",
  ])
    expect(nameAndDates(name, "12-09-26"), name).toEqual({
      name,
      from: "2026-09-12",
      to: "2026-09-12",
    });
});

test("S19.2 what is left of a second day that cannot be read is not part of the name", () => {
  expect(nameAndDates("to 31-11-26 Private Ward", "12-09-26")).toEqual({
    name: "Private Ward",
    from: "2026-09-12",
    to: null,
  });
});

test("S19.2 only the name of a month makes a date of a number and a word", () => {
  for (const name of [
    "3 Way 10 cm Extension Line",
    "3 Way 100 cm Extension Line",
    "2 Vicryl 2347 Suture",
  ])
    expect(nameAndDates(name, null)).toEqual({ name, from: null, to: null });
  for (const text of ["07 Oct 2026", "7-October-26", "07 Sept. 26"])
    expect(toDates(text)?.from, text).toMatch(/^2026-(09|10)-07$/);
});

test("S19.2 a second day with a misread digit, a month's name or lost marks stays empty", () => {
  for (const day of [
    "2O-09-26",
    "20-O9-26",
    "31-Nov-26",
    "20 09 26",
    "20-09-2O26",
  ])
    expect(nameAndDates(`to ${day} Private Ward`, "12-09-26"), day).toEqual({
      name: "Private Ward",
      from: "2026-09-12",
      to: null,
    });
});

test("S22 a date with one misread letter in its month is still a date, whose day is not known", () => {
  for (const day of ["07-Oet-2026", "07-0ct-26", "12-Ju1-2026"]) {
    expect(toDates(day), day).toEqual({ from: null, to: null });
    expect(nameAndDates(`${day} Gloves`, null), day).toEqual({
      name: "Gloves",
      from: null,
      to: null,
    });
  }
  for (const name of ["3-Way-10 cm Extension", "10-Fr-2000 Catheter"])
    expect(nameAndDates(name, null).name).toBe(name);
});

test("S19.2 a quantity of a thousand or more can have commas", () => {
  expect(toQuantity("1,000")?.milli).toBe(1_000_000);
  expect(toQuantity("1,00,000.5 ml")).toEqual({
    milli: 100_000_500,
    unit: "ml",
  });
  // Commas that no number is printed with.
  for (const text of ["12,50", "1,0000"]) expect(toQuantity(text)).toBeNull();
});
