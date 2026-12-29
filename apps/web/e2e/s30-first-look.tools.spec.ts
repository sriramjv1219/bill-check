import type { Page } from "@playwright/test";
import { day, rupees, say, wording, checkScreen } from "@bill-check/core";
import {
  answer,
  atFirstLook,
  billFile,
  force,
  readBill,
  readingsOf,
} from "./bills";
import { button, expect, heading, stored, test } from "./support";

// S30 to S33 as a family sees them, for a PDF and for photos. The words and figures of all made-up bills are compared
// with their answer keys in whole-bills.test.ts.

const { firstLook, stay, terms } = wording;

/** What stands beside a label. */
const beside = (page: Page, label: string) =>
  page
    .getByText(label, { exact: true })
    .locator("xpath=ancestor::div[1]")
    .first();

const sectionOf = (page: Page, title: string) =>
  page.locator("section").filter({
    has: page.getByRole("heading", { name: title, exact: true }),
  });

async function expectBill(page: Page, name: string) {
  const { header, totals, lines } = answer(name);
  const { hospital, admitted, discharged, nights } = header;
  await expect(
    page.getByRole("heading", { name: hospital, exact: true }),
  ).toBeVisible();
  await expect(
    page.getByText(say.stay(day(admitted), day(discharged), nights)),
  ).toBeVisible();
  await expect(beside(page, firstLook.total)).toContainText(
    rupees(totals.gross!),
  );
  // S33.2, as the family can add it up. Some made-up bills have a total that is wrong on purpose.
  const sum = lines.reduce((sum, { amount }) => sum + amount, 0);
  const money = page.locator("section").filter({
    has: page.getByRole("heading", { name: firstLook.money.heading }),
  });
  const toPaise = (text: string) => Number(text.replace(/[₹,.]/g, ""));
  const amounts = (await money.getByRole("listitem").allInnerTexts()).map(
    (text) => toPaise(/₹[\d,.]+/.exec(text)![0]),
  );
  expect(amounts.length).toBeGreaterThan(5);
  expect(amounts).toEqual(amounts.toSorted((a, b) => b - a));
  expect(amounts.reduce((a, b) => a + b, 0)).toBe(sum);
  const gap = totals.gross! - sum;
  if (gap > 0)
    await expect(beside(page, firstLook.money.notItemised)).toContainText(
      rupees(gap),
    );
  else await expect(money).not.toContainText(firstLook.money.notItemised);
  await expect(beside(page, firstLook.money.balance)).toContainText(
    rupees(totals.balance!),
  );
  // Every line, under its page. "Bill check" has them on their own screen.
  const see = button(page, checkScreen.seeLines);
  if (await see.isVisible()) await see.click();
  for (let number = 1; number <= answer(name).pages; number++) {
    const own = lines.filter((line) => line.page === number);
    const part = sectionOf(page, say.page(number)).last();
    if (!own.length) await expect(part).toContainText(say.totalsOnly(number));
    for (const { no } of own)
      await expect(
        part.getByText(new RegExp(`^${no}\\. `)),
        `line ${no}`,
      ).toHaveCount(1);
  }
}

test("S30.1 S31.1 S33.1 S33.3 S33.6 a PDF bill: the hospital, the money and every line", async ({
  page,
}) => {
  await readBill(page, [billFile("bill-001.pdf")]);
  await atFirstLook(page);
  await expectBill(page, "bill-001");
});

test("S30.1 S31.1 S33.1 S33.5 a photo bill: the same, and that it is not checked", async ({
  page,
}) => {
  const photos = answer("bill-004").files.map(billFile);
  await force(page, { readings: readingsOf(photos) });
  await readBill(page, photos);
  await atFirstLook(page);
  await expectBill(page, "bill-004");
  await expect(page.getByText(firstLook.photos)).toBeVisible();
});

test("S31.3 S33.2 two lines in Hindi are named in their place, and their amount is not itemised", async ({
  page,
}) => {
  await readBill(page, [billFile("hindi-rows.pdf")]);
  await atFirstLook(page);
  await expect(beside(page, firstLook.money.notItemised)).toContainText(
    rupees(107_000),
  );
  await button(page, checkScreen.seeLines).click();
  await expect(page.getByText(say.regionalAfter(4))).toBeVisible();
  await expect(page.getByText(say.regionalAfter(7))).toBeVisible();
});

test("S30.2 S30.3 the hospital and dates can be changed, and stay changed after a reload", async ({
  page,
}) => {
  await readBill(page, [billFile("hindi-rows.pdf")]);
  await atFirstLook(page);
  const { hospital, admitted } = answer("hindi-rows").header;
  await page.setViewportSize({ width: 360, height: 640 });
  await button(page, firstLook.change).click();
  await expect(heading(page)).toHaveText(stay.heading);
  await expect(page.getByText(stay.text)).toBeVisible();
  const field = (name: string) => page.getByLabel(name, { exact: true });
  await expect(field(stay.hospital)).toHaveValue(hospital);
  await expect(field(stay.admitted)).toHaveValue(admitted);

  /** The message is not behind the buttons at the bottom, also on a small phone. */
  const seen = (problem: string) =>
    expect
      .poll(() =>
        page.getByText(problem).evaluate((message) => {
          const { left, top, bottom } = message.getBoundingClientRect();
          return [top + 2, bottom - 2].every((y) =>
            message.contains(document.elementFromPoint(left + 2, y)),
          );
        }),
      )
      .toBe(true);

  // Wrong turns: nothing in it, the days turned around, and going back.
  await field(stay.hospital).fill("  ");
  await button(page, stay.save).click();
  await expect(field(stay.hospital)).toBeFocused();
  await seen(stay.problems.hospital);
  await field(stay.hospital).fill("Somewhere Else");
  await field(stay.admitted).fill("2026-12-10");
  await field(stay.discharged).fill("2026-12-09");
  await button(page, stay.save).click();
  await expect(field(stay.discharged)).toBeFocused();
  await seen(stay.problems.order);
  await field(stay.discharged).fill("2999-01-01");
  await button(page, stay.save).click();
  await expect(field(stay.discharged)).toBeFocused();
  await seen(stay.problems.future);
  await button(page, stay.cancel).click();
  await atFirstLook(page);
  await expect(
    page.getByRole("heading", { name: hospital, exact: true }),
  ).toBeVisible();

  await button(page, firstLook.change).click();
  await field(stay.hospital).fill("Somewhere Else");
  await field(stay.admitted).fill("2026-12-10");
  await field(stay.discharged).fill("2026-12-14");
  await field(stay.discharged).press("Enter");
  await atFirstLook(page);
  const expected = async () => {
    await expect(
      page.getByRole("heading", { name: "Somewhere Else", exact: true }),
    ).toBeVisible();
    await expect(
      page.getByText("10 Dec 2026 to 14 Dec 2026, 4 nights"),
    ).toBeVisible();
  };
  await expected();
  await page.reload();
  await atFirstLook(page);
  await expected();
  // It is locked with the rest of the check.
  expect(JSON.stringify(await stored(page))).not.toContain("Somewhere");
});

test("a billing word in the breakdown is explained with a tap", async ({
  page,
}) => {
  await readBill(page, [billFile("bill-001.pdf")]);
  await atFirstLook(page);
  for (const { name, meaning } of [
    terms.consumables,
    terms.grossTotal,
    terms.advance,
  ]) {
    await page.getByRole("button", { name, exact: true }).click();
    await expect(page.getByText(meaning)).toBeVisible();
    await button(page, wording.close).click();
  }
});
