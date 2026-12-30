import { expect, test, vi } from "vitest";
import { items } from "@bill-check/core/items";
import { judge } from "@bill-check/core";
import { pageOf } from "@bill-check/core/made-up-page";
import { openAgain, readingCheck, wholePhoto } from "./made-up-check";
import { says } from "./made-up-reading";

// What the review of the whole branch of F5 found on the way from "Read my bill" to the bill check.

test("F5 Q18: a corrected date that makes most of a page doubtful sends nothing, also after a reload", async () => {
  // Each reader has another letter of two names wrong. That matters once there is a point about them.
  const page = (bed: string, nursing: string) =>
    pageOf([
      "Admission Date: 01-03-2026",
      "Discharge Date: 07-03-2026",
      {
        no: "#",
        name: "Particulars",
        qty: "Qty",
        rate: "Rate",
        amount: "Amount",
      },
      "ROOM CHARGES",
      { no: "1", name: bed, qty: "6", rate: "5000.00", amount: "30000.00" },
      "NURSING",
      { no: "2", name: nursing, qty: "6", rate: "500.00", amount: "3000.00" },
    ] as Parameters<typeof pageOf>[0]);
  const opened = await readingCheck([wholePhoto("a.jpg")], {
    sees: (reader) =>
      reader === "tesseract"
        ? page("Private Ward Bcd", "Nursing Chorges")
        : page("Private Ward Bed", "Nursing Charges"),
    replies: says(["UNREADABLE"]),
  });
  await opened.check.read();
  await opened.check.leaveFirstLook();
  expect(opened.sent).toEqual([]);

  opened.check.beginCorrection();
  const stay = { admitted: "2026-03-01", discharged: "2026-03-04" };
  await opened.check.correct(
    { hospital: "Hill Hospital", ...stay },
    {
      discharged: stay.discharged,
    },
  );
  const { bill, pages } = opened.state().reading!;
  const doubts = judge(bill, pages, items)!.evidence.pages.get(1)!;
  expect(doubts.doubtful / doubts.rows).toBeGreaterThan(0.4);
  expect(opened.sent).toEqual([]);

  const { check, state } = await openAgain(opened);
  await vi.waitFor(() => expect(state().busy).toBe(false));
  expect(state().screen).toBe("first_look");
  expect(opened.sent).toEqual([]);

  // Only "Try again" asks.
  await check.tryAgain();
  expect(opened.sent.length).toBeGreaterThan(0);
});
