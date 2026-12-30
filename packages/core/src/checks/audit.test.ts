import { describe, expect, test, vi } from "vitest";
import { pageOf } from "../device-reading/made-up-page";
import { readPdfPage } from "../device-reading/read-pdf";
import { firstPage } from "../device-reading/rows";
import { papers } from "../wording/points";
import { rulesFile } from "./rules";
import { amountInQuestion, runChecks } from "./run";
import { emptyBill, line } from "./test-bill";
import type { CheckBill, CheckId, CheckLine } from "./types";

// What the audit of F3 against its criteria found.

const run = (changes: Partial<CheckBill>) =>
  runChecks(emptyBill(changes), rulesFile);
const reasons = (id: CheckId, changes: Partial<CheckBill>) =>
  run(changes)
    .notRun.filter(({ checkId }) => checkId === id)
    .map(({ reason }) => reason);
const room = (at: number, itemId: string, days: number, ratePaise: number) =>
  line({
    at,
    section: "Room charges",
    category: itemId === "icu-bed" ? "icu" : "room",
    itemId,
    perDay: true,
    text: itemId === "room-rent" ? "Room Rent" : itemId,
    from: "2026-03-01",
    to: "2026-03-03",
    qtyMilli: days * 1000,
    ratePaise,
    amountPaise: days * ratePaise,
  });

describe("S41.6 no check is silent", () => {
  test("a subtotal that belongs to no section of the rows lists CAL-02", () => {
    expect(
      reasons("CAL-02", {
        lines: [line()],
        subtotals: [{ section: null, paise: 1000, page: 1 }],
      }),
    ).toEqual(["not_printed"]);
  });

  test("a bill with no subtotals lists CAL-02", () => {
    expect(reasons("CAL-02", { lines: [line()] })).toEqual(["not_printed"]);
  });

  test("a bill with no date on any charge lists LOS-03", () => {
    expect(
      reasons("LOS-03", { lines: [line({ from: null, to: null })] }),
    ).toEqual(["not_printed"]);
  });

  test("rooms that do not say which room, at two rates, are listed", () => {
    const lines = [
      room(1, "room-rent", 2, 300_000),
      room(2, "room-rent", 3, 500_000),
    ];
    expect(reasons("RM-02", { lines })).toContain("room_not_named");
    expect(reasons("ROOM-OVERLAP", { lines })).toContain("room_not_named");
    // At one rate there is nothing to compare.
    const same = lines.map((one) => ({ ...one, ratePaise: 300_000 }));
    expect(reasons("RM-02", { lines: same })).toEqual([]);
  });
});

test("S39.5 a bill headed Interim Bill is an interim bill", () => {
  const read = (title: string) =>
    readPdfPage(
      pageOf([
        title,
        { no: "#", name: "Particulars", amount: "Amount" },
        { no: "1", name: "Dressing", amount: "500.00" },
      ]),
      firstPage,
    ).page.header?.billType ?? null;
  expect(read("Interim Bill")).toBe("interim");
  expect(read("IP INTERIM BILL")).toBe("interim");
  for (const other of [
    "Final Bill",
    "Previous interim bill paid",
    "Interim Bill:",
  ])
    expect(read(other), other).not.toBe("interim");
  // A cell of the table, and a title beside "Final Bill", make no interim bill.
  const typed = (...lines: (string | Record<string, string>)[]) =>
    readPdfPage(
      pageOf([...lines, { no: "1", name: "Dressing", amount: "500.00" }]),
      firstPage,
    ).page.header?.billType ?? null;
  const heading = { no: "#", name: "Particulars", amount: "Amount" };
  expect(typed("Final Bill", "Interim Bill", heading)).toBe("final");
  expect(typed(heading, "Interim Bill")).not.toBe("interim");
  expect(typed(heading, { name: "Interim Bill", amount: "20.00" })).not.toBe(
    "interim",
  );
});

const vague = (at: number, text: string, changes: Partial<CheckLine> = {}) =>
  line({
    at,
    category: "admin_other",
    text,
    qtyMilli: 1000,
    ratePaise: 5000,
    amountPaise: 5000,
    ...changes,
  });

test("S41.3 Misc and Misc. are one point", () => {
  const { findings } = run({ lines: [vague(1, "Misc"), vague(2, "Misc.")] });
  expect(
    findings.filter(({ checkId }) => checkId === "UNEXPLAINED"),
  ).toHaveLength(1);
});

test("S41.4 an ICU charge in another group says Complex", () => {
  const [point] = run({
    lines: [vague(1, "ICU Sundries", { category: "nursing" })],
  }).findings;
  expect(point!.complex).toBe(true);
});

test("S41.2 the two checks on room nights share their nights", () => {
  const lines = [
    { ...room(1, "private-ward-bed", 5, 500_000), to: "2026-03-06" },
    { ...room(2, "icu-bed", 2, 900_000), from: "2026-03-02", to: "2026-03-04" },
  ];
  const { findings } = run({ lines, discharged: "2026-03-06" });
  const of = (checkId: CheckId) =>
    findings.filter((one) => one.checkId === checkId);
  const both = [...of("LOS-01"), ...of("ROOM-OVERLAP")];
  expect(both).toHaveLength(2);
  expect(amountInQuestion(both, lines)).toBe(
    Math.max(...both.map((one) => amountInQuestion([one], lines))),
  );
});

test("S41.1 a point about a total has its amount, class, paper and rules version", () => {
  const [point] = run({
    lines: [line()],
    totals: { gross: 500_000 },
  }).findings;
  expect(point).toMatchObject({
    checkId: "CAL-03",
    class: "likely_error",
    atStakePaise: 499_000,
    rulesVersion: rulesFile.version,
    places: [],
  });
  expect(papers[point!.checkId]).toBeTruthy();
});

test("S41.7 the checks use no clock and no chance", () => {
  const bill = { lines: [line(), line({ at: 2 })] };
  const first = run(bill);
  vi.useFakeTimers({ now: new Date("2031-07-09") });
  vi.spyOn(Math, "random").mockImplementation(() => {
    throw new Error("chance");
  });
  expect(run(bill)).toEqual(first);
  vi.restoreAllMocks();
  vi.useRealTimers();
});
