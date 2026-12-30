import { say, wording, checkScreen } from "@bill-check/core";
import type { MadeUp } from "./made-up-files";
import {
  atFirstLook,
  billFile,
  change,
  force,
  openLines,
  goodPhotos,
  logOf,
  pass,
  readBill,
  readingsOf,
  takeSent,
} from "./bills";
import { addPages, button, expect, heading, test } from "./support";

const { firstLook, nothingRead, upload } = wording;
// The clearer photo is the page that really comes after the first one.
const [good, better, bad] = goodPhotos(3) as [MadeUp, MadeUp, MadeUp];
const nothing = { words: [], shape: 0.7 };
const readings = {
  ...readingsOf([good, better]),
  "?": { paddle: nothing, tesseract: nothing, ink: null },
};

test("S29.1 a page that is hard to read can be left out", async ({
  page,
  watch,
  baseURL,
}) => {
  await force(page, { readings, say: { 2: "UNREADABLE" } });
  await readBill(page, [good, bad]);
  await expect(heading(page)).toHaveText(say.hardToRead(2));
  await expect(heading(page)).toBeFocused();
  await expect(page.getByText(say.clearerHelps(2, true))).toBeVisible();
  // It is asked again after a reload.
  await page.reload();
  await expect(heading(page)).toHaveText(say.hardToRead(2));
  await button(page, say.withoutPage(2)).click();
  await atFirstLook(page);
  await expect(page.getByText(say.couldNotRead(2))).toBeVisible();
  takeSent(watch, baseURL!);
});

test("S29.1 S29.3 a page that is taken again is read alone, on the phone first", async ({
  page,
  watch,
  baseURL,
}) => {
  await force(page, { readings, say: { 2: "UNREADABLE" } });
  await readBill(page, [good, bad]);
  await expect(heading(page)).toHaveText(say.hardToRead(2));
  takeSent(watch, baseURL!);
  await change(page, { log: [] });
  await addPages(page, say.takeAgain(2), [better]);
  await atFirstLook(page);
  expect(await logOf(page)).toEqual([
    "start paddle",
    "start tesseract",
    `paddle ${better.buffer.length}`,
    `tesseract ${better.buffer.length}`,
    "stop paddle",
    "stop tesseract",
  ]);
  await expect(page.getByText(firstLook.notChecked.heading)).toBeHidden();
  await openLines(page);
  await expect(page.getByRole("heading", { name: say.page(2) })).toBeVisible();
  await expect(page.getByRole("heading", { name: say.page(3) })).toBeHidden();
});

test("S29.2 S29.3 everything was tried: the page is named, and a clearer photo is offered", async ({
  page,
  watch,
  baseURL,
}) => {
  await page.clock.install();
  await force(page, { readings, say: { 2: "BAD_READING" }, readerTakes: 0 });
  await readBill(page, [good, bad]);
  await page.clock.runFor(1000);
  await atFirstLook(page);
  await expect(page.getByText(say.couldNotRead(2))).toBeVisible();
  takeSent(watch, baseURL!);

  await change(page, { readerTakes: 5000 });
  await addPages(page, say.clearerPhoto(2), [better]);
  // The result stays while the page is read.
  await expect(page.getByText(say.readingPage(2, 2))).toBeVisible();
  await expect(heading(page)).toHaveText(firstLook.heading);
  await expect(
    page.getByRole("heading", { name: say.page(1), exact: true }),
  ).toBeVisible();
  await page.clock.runFor(6000);
  await page.waitForTimeout(100);
  await page.clock.runFor(6000);
  await expect(page.getByText(firstLook.notChecked.heading)).toBeHidden();
  await expect(page.getByText(firstLook.pageNotRead)).toBeHidden();
});

test("S29.4 nothing could be read: the family can go back to its pages", async ({
  page,
  watch,
  baseURL,
}) => {
  await force(page, { readings, say: "DAILY_LIMIT" });
  await readBill(page, [bad]);
  await expect(heading(page)).toHaveText(nothingRead.heading);
  await expect(page.getByText(nothingRead.calm)).toBeVisible();
  await button(page, nothingRead.back).click();
  await expect(heading(page)).toHaveText(upload.heading);
  await expect(page.getByText(say.pagesAdded(1))).toBeVisible();
  takeSent(watch, baseURL!);
});

test("S23.4 S23.5 the family can stop, and read the rest later", async ({
  page,
  watch,
  baseURL,
}) => {
  await page.clock.install();
  await force(page, {
    readings: readingsOf([good, better, bad]),
    readerTakes: 1000,
    say: "DAILY_LIMIT",
    readers: { tesseract: "hang" },
  });
  // Two pages that take too long, so the phone is slow. AI cannot help, so the phone goes on.
  await readBill(page, [good, better, bad]);
  await expect(page.getByText(say.readingPage(1, 3))).toBeVisible();
  await pass(page, 98);
  await expect(page.getByText(wording.reading.longer)).toBeVisible();
  await button(page, wording.reading.stop).click();
  await atFirstLook(page);
  await expect(page.getByText(say.notRead(3))).toBeVisible();
  takeSent(watch, baseURL!);

  await change(page, { readers: {}, readerTakes: 0 });
  await button(page, firstLook.notChecked.rest).click();
  await expect(page.getByText(say.notRead(3))).toBeHidden();
  await atFirstLook(page);
  takeSent(watch, baseURL!);
});

test("S29.2 S42.1 a PDF bill says what was found, and not that photos are unchecked", async ({
  page,
}) => {
  await readBill(page, [billFile("bill-011.pdf")]);
  await atFirstLook(page);
  // Since F3 a bill from a PDF is checked, and the screen shows what was found.
  await expect(page.getByText(checkScreen.totalAtStake)).toBeVisible();
  await expect(page.getByText(firstLook.photos)).toBeHidden();
});
