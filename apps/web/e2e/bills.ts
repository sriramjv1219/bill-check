import { readFileSync } from "node:fs";
import type { Page } from "@playwright/test";
import { checkScreen, secondLook, wording } from "@bill-check/core";
import { pageProblems } from "@bill-check/core/pages";
import { answer, billPath } from "../lib/test-tools/bills";
import type { Forced, MadeUpReading } from "../lib/test-tools/forced";
import { loadReadings } from "../lib/test-tools/readings";
import type { MadeUp } from "./made-up-files";
import { addPages, button, expect, heading, openUpload } from "./support";

// The made-up bills of test-bills/, for the tests that read them.

export { answer };

export const billFile = (name: string): MadeUp => ({
  name,
  mimeType: name.endsWith(".pdf") ? "application/pdf" : "image/jpeg",
  buffer: readFileSync(billPath(name)),
});

/** Up to 8 photos that the made-up readers know. The first three need no AI: nothing on them is doubtful. */
export const goodPhotos = (count: number) =>
  Array.from({ length: count }, (_, i) =>
    billFile(`bill-050-page-0${i + 1}.jpg`),
  );

let saved: ReturnType<typeof loadReadings>["pages"] | undefined;
const readingOf = (name: string): MadeUpReading => {
  saved ??= loadReadings().pages;
  const { paddle, tesseract, ink } = saved.get(name)!;
  return { paddle, tesseract, ink };
};

/** What the real readers saw on these photos, for the made-up ones. */
export const readingsOf = (files: MadeUp[]) =>
  Object.fromEntries(
    files.map(({ name, buffer }) => [buffer.length, readingOf(name)]),
  );
/** The same for a page that is drawn from a PDF, whose size nobody knows before. */
export const anyPage = (name: string) => ({ "?": readingOf(name) });

/** Sets what fails, for this page and for every reload. Everything that is asked of the phone is noted. */
export async function force(page: Page, forced: Forced) {
  await page.addInitScript(
    (forced) => void (window.forced = { log: [], ...forced }),
    forced,
  );
}
export const change = (page: Page, forced: Forced) =>
  page.evaluate((forced) => {
    // A new list of answers begins with its first.
    for (const name of Object.keys(forced))
      sessionStorage.removeItem(`forced ${name}`);
    Object.assign(window.forced!, forced);
  }, forced);
export const logOf = (page: Page) =>
  page.evaluate(() => window.forced!.log ?? []);

/** Adds the files of one kind, and starts reading. */
export async function readBill(page: Page, files: MadeUp[]) {
  await openUpload(page);
  const photos = files.filter(({ mimeType }) => mimeType.startsWith("image"));
  const pdfs = files.filter((file) => !photos.includes(file));
  if (photos.length) await addPages(page, wording.upload.choosePhotos, photos);
  if (pdfs.length) await addPages(page, wording.upload.choosePdf, pdfs);
  await expect(
    page.getByRole("listitem").filter({ hasText: wording.upload.remove }),
  ).toHaveCount(files.length);
  await button(page, wording.upload.read).click();
}

/**
 * The heading of a result. A bill from a PDF opens "Bill check", whose heading says what was found. A bill with a photo
 * opens the first look.
 */
export const resultHeading = new RegExp(
  `^(${wording.firstLook.heading}|${secondLook.finished}|${secondLook.notFinished}|\\d+ points? you may want to ask about|${checkScreen.none}|${checkScreen.nonePart})$`,
);
/** The result is shown, and the doubtful rows were looked at again. */
export async function atFirstLook(page: Page, timeout = 10_000) {
  await expect(heading(page)).toHaveText(resultHeading, { timeout });
  const busy = () =>
    page.evaluate(() => window.testTools?.check.getState().busy ?? false);
  await expect.poll(busy, { timeout }).toBe(false);
}

/**
 * For tests that add one photo twice, or photos of different bills: every page question about that is answered so
 * that all pages stay. The question itself has to come. Then the result is shown.
 */
export async function keepAllPages(
  page: Page,
  question: "two_bills" | "same_page",
  timeout = 10_000,
  /**
   * For a test that holds the clock: it is run once the last question is answered, so that AI can be asked, and only
   * until the result is on the screen. The second looks go on, and such a test does not wait for them: on a long
   * bill they block the page again and again, and what the test checks is known before them.
   */
  heldClock = false,
) {
  const { asks, answer } = {
    two_bills: {
      asks: pageProblems.twoBills,
      answer: pageProblems.oneBill,
    },
    same_page: { asks: "look the same", answer: pageProblems.different },
  }[question];
  await expect(heading(page)).toContainText(asks, { timeout });
  for (let i = 0; i < 20; i++) {
    const now = (await heading(page).textContent()) ?? "";
    if (!now.includes(asks)) break;
    await button(page, answer).click();
    await expect(heading(page)).not.toHaveText(now, { timeout });
  }
  if (!heldClock) return atFirstLook(page, timeout);
  for (let i = 0; i < 60; i++) {
    if (resultHeading.test((await heading(page).textContent()) ?? "")) break;
    await pass(page, 1);
  }
  await expect(heading(page)).toHaveText(resultHeading, { timeout });
}

/** From the first look, "Bill check". From there, every line. */
export async function openCheck(page: Page) {
  const go = button(page, secondLook.open);
  if (await go.isVisible()) await go.click();
  await expect(go).toBeHidden();
}
export async function openLines(page: Page) {
  await openCheck(page);
  await button(page, checkScreen.seeLines).click();
  await expect(heading(page)).toHaveText(wording.firstLook.lines.heading);
}

/**
 * What was asked of our own server. A test that expects it calls this, and any other call still fails the test. The
 * second looks are left out: s53-first-look.tools.spec.ts has the tests for those.
 */
export function takeSent(
  watch: { sent: string[]; errors: string[] },
  baseURL: string,
) {
  const sent = watch.sent.splice(0).filter((line) => !line.endsWith(" again"));
  // The browser reports each refusal of the made-up server as an error.
  const errors = watch.errors.filter(
    (error) =>
      !/Failed to load resource.*(status of [45]\d\d|net::ERR_)/.test(error),
  );
  watch.errors.splice(0, watch.errors.length, ...errors);
  return sent.map((line) => line.replace(`POST ${baseURL}/api/v1/`, ""));
}

/** How each page was read, as the check keeps it. */
export const pagesNow = (page: Page) =>
  page.evaluate(() =>
    window.testTools!.check.getState().reading!.pages.map((one) => ({
      handledAs: one.handledAs,
      results: one.results,
      aiWhy: one.aiWhy,
      leftOut: one.leftOut,
      asked: one.asked,
    })),
  );

export const label = (page: Page, number: number) =>
  page
    .getByRole("listitem")
    .filter({ hasText: new RegExp(`^Page ${number}(?!\\d)`) })
    .locator("span")
    .last();

/**
 * Lets time pass in the page, once page.clock is installed. Second by second, because saving on the phone takes real
 * time, and would seem to be stuck otherwise. On a busy computer, 5 ms for each second was too little.
 */
export async function pass(page: Page, seconds: number) {
  for (let i = 0; i < seconds; i++) {
    await page.clock.runFor(1000);
    await page.waitForTimeout(20);
  }
}
