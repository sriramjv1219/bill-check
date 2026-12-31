import type { Page } from "@playwright/test";
import { checkScreen, secondLook, settings, wording } from "@bill-check/core";
import {
  answer,
  atFirstLook,
  billFile,
  change,
  force,
  openCheck,
  readBill,
  readingsOf,
  takeSent,
} from "./bills";
import { fitsAndIsAccessible, isLargeEnough } from "./screen-checks";
import { button, expect, heading, test } from "./support";

// S52 and S53 as a family sees them, on a made-up photo bill as the real readers of the phone saw it. The made-up AI
// answers its second looks.

const { firstLook } = wording;
/** Points that hold, others that can still change, and rows that are read again on two pages. */
const bill = "bill-013";
const photos = answer(bill).files.map(billFile);
const readings = readingsOf(photos);
const points = /^\d+ points? you may want to ask about$/;

/** Keeps every request to read waiting, until it is let go. */
async function hold(page: Page) {
  let go = () => {};
  const held = new Promise<void>((done) => (go = done));
  await page.route("**/api/v1/read", async (route) => {
    await held;
    await route.continue().catch(() => {});
  });
  return go;
}
const box = (page: Page) => page.locator("section[role=status]");
const looked = (page: Page) =>
  expect(page.getByText(secondLook.reading)).toBeVisible({ timeout: 15_000 });
async function expectGoodScreen(page: Page) {
  await fitsAndIsAccessible(page);
  await isLargeEnough(page);
}
/** No amount stands under "What we could not confirm". */
const unconfirmed = (page: Page) =>
  page.locator("details").filter({ hasText: /^What we could not confirm/ });

test("S53.1 S53.3 S53.5 the first look while rows are read again, over a reload, and the way on", async ({
  page,
  watch,
  baseURL,
}) => {
  const go = await hold(page);
  await force(page, { readings });
  await readBill(page, photos);
  await looked(page);
  await expect(heading(page)).toHaveText(firstLook.heading);
  await expect(box(page)).toContainText(/\d+ of \d+ done\. This may change\./);
  await expect(page.getByText(secondLook.tag, { exact: true })).toHaveCount(
    settings.firstLookPoints,
  );
  await expect(page.getByText(secondLook.still)).toBeVisible();
  await expect(button(page, secondLook.open)).toBeHidden();
  await expect(page.getByText(firstLook.change)).toBeHidden();
  await expectGoodScreen(page);

  await page.reload();
  await looked(page);
  await expect(button(page, secondLook.open)).toBeHidden();
  go();
  await atFirstLook(page);
  // It does not move on by itself.
  await expect(heading(page)).toHaveText(secondLook.finished);
  await expect(box(page)).toContainText(secondLook.again);
  await expect(page.getByText(secondLook.possible)).toBeHidden();
  await expectGoodScreen(page);
  await openCheck(page);
  await expect(heading(page)).toHaveText(points);
  await expect(page.getByText(secondLook.fromPhotos)).toBeVisible();
  await expect(
    page.getByText(checkScreen.classes.likely_error, { exact: true }),
  ).toHaveCount(0);

  await page.reload();
  await expect(heading(page)).toHaveText(points, { timeout: 15_000 });
  await atFirstLook(page);
  await expect(heading(page)).toHaveText(points);
  takeSent(watch, baseURL!);
});

test("S52.1 S52.3 S53.2 AI is blocked from the start: the points that hold, and what could not be confirmed", async ({
  page,
  watch,
  baseURL,
}) => {
  await force(page, { readings, say: "DAILY_LIMIT" });
  await readBill(page, photos);
  await atFirstLook(page);
  await expect(heading(page)).toHaveText(firstLook.heading);
  await expect(page.getByText(secondLook.part)).toBeVisible();
  await expect(page.getByText(firstLook.notChecked.day)).toBeVisible();
  await expectGoodScreen(page);
  await openCheck(page);
  await expect(heading(page)).toHaveText(points);
  const list = unconfirmed(page);
  await list.locator("summary").click();
  await expect(list.getByRole("listitem").first()).toContainText(/page \d/);
  await expect(list).toContainText(secondLook.leftOut);
  await expect(list).not.toContainText("₹");
  await expectGoodScreen(page);
  takeSent(watch, baseURL!);
});

test("S53.6 S53.7 AI fails halfway: the approved box, and Try again brings the rest", async ({
  page,
  watch,
  baseURL,
}) => {
  await force(page, { readings, sayOfLooks: "UNREADABLE" });
  await readBill(page, photos);
  await atFirstLook(page);
  await expect(page.getByText(secondLook.failed.heading)).toBeVisible();
  await expect(page.getByText(secondLook.failed.points)).toBeVisible();
  await expectGoodScreen(page);
  await openCheck(page);
  await expect(heading(page)).toHaveText(points);
  await expect(page.getByText(secondLook.failed.heading)).toBeVisible();

  await change(page, { sayOfLooks: undefined });
  await button(page, checkScreen.tryAgain).click();
  // The first look opens again.
  await expect(button(page, secondLook.open)).toBeVisible({ timeout: 15_000 });
  await atFirstLook(page);
  await expect(page.getByText(secondLook.failed.heading)).toBeHidden();
  await openCheck(page);
  await expect(heading(page)).toHaveText(points);
  takeSent(watch, baseURL!);
});

test("S53.8 the photo screens at 360 pixels and with text twice as large", async ({
  page,
  watch,
  baseURL,
}) => {
  await force(page, { readings, say: "DAILY_LIMIT" });
  await page.setViewportSize({ width: 360, height: 640 });
  await readBill(page, photos);
  await atFirstLook(page);
  await expectGoodScreen(page);
  await openCheck(page);
  await unconfirmed(page).locator("summary").click();
  await expectGoodScreen(page);
  await page.evaluate(() => {
    document.documentElement.style.fontSize = "32px";
  });
  await expectGoodScreen(page);
  takeSent(watch, baseURL!);
});
