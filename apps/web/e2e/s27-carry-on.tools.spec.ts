import type { Page } from "@playwright/test";
import { say, wording, checkScreen } from "@bill-check/core";
import type { MadeUp } from "./made-up-files";
import {
  atFirstLook,
  billFile,
  force,
  keepAllPages,
  goodPhotos,
  label,
  logOf,
  pagesNow,
  pass,
  readBill,
  readingsOf,
  takeSent,
} from "./bills";
import { expect, heading, test, button } from "./support";

// S27: the page is loaded again at each moment of the design's table, as a phone does when it closes a tab.

const { reading } = wording;
const photos = goodPhotos(3) as [MadeUp, MadeUp, MadeUp];
const readings = readingsOf(photos);
const sizes = photos.map(({ buffer }) => buffer.length);
const readsOf = async (page: Page) =>
  (await logOf(page)).filter((line) => /^(paddle|tesseract)/.test(line));

test("S27.1 while a page is read: finished pages stay, and the family is told where it goes on", async ({
  page,
}) => {
  await page.clock.install();
  await force(page, { readings, readerTakes: 10_000 });
  await readBill(page, photos);
  await pass(page, 12);
  await expect(label(page, 2)).toHaveText(reading.page.reading);
  await page.reload();
  await expect(heading(page)).toHaveText(reading.heading);
  await expect(page.getByText(say.carriedOn(2))).toBeVisible();
  await expect(label(page, 1)).toHaveText(reading.page.read);
  await pass(page, 25);
  await atFirstLook(page);
  expect(await readsOf(page)).toEqual([
    `paddle ${sizes[1]}`,
    `tesseract ${sizes[1]}`,
    `paddle ${sizes[2]}`,
    `tesseract ${sizes[2]}`,
  ]);
});

test("S27.2 between the two readers: only the second one runs", async ({
  page,
}) => {
  await page.clock.install();
  await force(page, {
    readings,
    readerTakes: { paddle: 5000, tesseract: 10_000 },
  });
  await readBill(page, [photos[0]]);
  await expect.poll(async () => (await readsOf(page)).length).toBe(2);
  await pass(page, 6);
  await page.waitForFunction(
    () => window.testTools!.check.getState().reading!.pages[0]!.paddle,
  );
  await page.reload();
  await expect(heading(page)).toHaveText(reading.heading);
  await pass(page, 11);
  await atFirstLook(page);
  expect(await readsOf(page)).toEqual([`tesseract ${sizes[0]}`]);
});

test("S27.4 twice on the same page: that page goes to AI, and the phone reads no more photos", async ({
  page,
  watch,
  baseURL,
}) => {
  await force(page, { readings, readers: { paddle: "hang" } });
  await readBill(page, [photos[0], photos[1]]);
  await expect.poll(async () => (await readsOf(page)).length).toBe(2);
  await page.reload();
  await expect.poll(async () => (await readsOf(page)).length).toBe(2);
  await page.reload();
  await atFirstLook(page);
  expect(await readsOf(page)).toEqual([]);
  expect((await pagesNow(page)).map(({ aiWhy }) => aiWhy)).toEqual([
    ["reader_failed"],
    ["device_unfit"],
  ]);
  expect(takeSent(watch, baseURL!)).toEqual([
    "sessions",
    "allowance",
    "read",
    "read",
  ]);
});

test("S27.5 while AI reads a page: only that page is sent again, as an extra look", async ({
  page,
  watch,
  baseURL,
}) => {
  await force(page, { lacks: "no_wasm" });
  let reads = 0;
  await page.route("**/api/v1/read", (route) =>
    ++reads === 2 ? undefined : route.continue(),
  );
  await readBill(page, [photos[0], photos[1]]);
  await expect.poll(() => reads).toBe(2);
  takeSent(watch, baseURL!);
  const again = page.waitForRequest(
    (request) => request.url().endsWith("/read") && reads > 1,
  );
  await page.reload();
  expect((await again).postDataJSON()).toMatchObject({
    look: "retake",
    firstForPage: false,
  });
  await atFirstLook(page);
  expect(takeSent(watch, baseURL!)).toEqual(["read"]);
});

test("S27.1 while a PDF is read, and on the first look", async ({ page }) => {
  await force(page, { pdf: "no answer" });
  await readBill(page, [billFile("bill-001.pdf")]);
  await expect(page.getByText(say.readingPage(1, 7))).toBeVisible();
  await page.addInitScript(() => delete window.forced!.pdf);
  await page.reload();
  await atFirstLook(page);
  await page.reload();
  await atFirstLook(page);
  await button(page, checkScreen.seeLines).click();
  await expect(page.getByRole("heading", { name: say.page(7) })).toBeVisible();
});

test("S27.6 the 4 minutes go on from the time that was used", async ({
  page,
  watch,
  baseURL,
}) => {
  test.setTimeout(60_000);
  await page.clock.install();
  await force(page, { readings, readerTakes: 38_000 });
  await readBill(page, [...photos, ...photos, ...photos]);
  // In the middle of page 3. Around 120 it ends, and its result can be saved while its time is not yet.
  await pass(page, 100);
  await page.reload();
  await expect(heading(page)).toHaveText(reading.heading);
  await pass(page, 170);
  // F4: the pages are asked about before AI is asked about what is doubtful.
  await keepAllPages(page, "same_page", 10_000, true);
  const byPhone = (await pagesNow(page)).filter(({ results }) => results.O1);
  expect(byPhone.length).toBeLessThanOrEqual(6);
  // Closed first, so that a second look cannot be sent after the requests are taken.
  await page.close();
  expect(takeSent(watch, baseURL!).length).toBeGreaterThanOrEqual(2 + 3);
});

test("S27.7 a check of another version is erased, and the family is asked to start again", async ({
  page,
}) => {
  await force(page, { readings });
  await readBill(page, [photos[0]]);
  await atFirstLook(page);
  await page.evaluate(() =>
    window.testTools!.vault.save({ version: 1, screen: "upload" } as never),
  );
  await page.reload();
  await expect(page.getByText(wording.notOpened)).toBeVisible();
});
