import type { Page } from "@playwright/test";
import { say, wording, checkScreen } from "@bill-check/core";
import type { MadeUp } from "./made-up-files";
import {
  atFirstLook,
  billFile,
  force,
  goodPhotos,
  label,
  pass,
  readBill,
  readingsOf,
  takeSent,
} from "./bills";
import { fitsAndIsAccessible, isLargeEnough } from "./screen-checks";
import { button, expect, heading, test } from "./support";

// The new screens of F2, each in the states a family can meet, with the checks that every F1 screen passes.

const { firstLook, nothingRead, reading } = wording;
const [good, second, third] = goodPhotos(3) as [MadeUp, MadeUp, MadeUp];
const nothing = { words: [], shape: 0.7 };
const readings = {
  ...readingsOf([good]),
  "?": { paddle: nothing, tesseract: nothing, ink: null },
};
const never = () => new Promise<void>(() => {});

const screens: Record<string, (page: Page) => Promise<unknown>> = {
  "Reading: the tools arrive": async (page) => {
    await force(page, { readings, download: true });
    await page.route("**/readers/*/read-text.onnx", never);
    await readBill(page, [good]);
    await expect(page.getByRole("progressbar")).toHaveAttribute(
      "aria-valuenow",
      "57",
    );
  },
  "Reading: on the phone": async (page) => {
    await force(page, { readings, readers: { tesseract: "hang" } });
    await readBill(page, [good, second, third]);
    await expect(label(page, 1)).toHaveText(reading.page.reading);
  },
  "Reading: AI helps": async (page) => {
    await force(page, { readings });
    await page.route("**/api/v1/read", never);
    await readBill(page, [good, second, third]);
    await expect(label(page, 3)).toHaveText(reading.page.helping);
  },
  "Reading: the signal dropped": async (page) => {
    await force(page, { readings });
    await page.route("**/api/v1/sessions", async (route) => {
      await page.context().setOffline(true);
      return route.abort();
    });
    await readBill(page, [good, second]);
    await expect(page.getByText(reading.signal.heading)).toBeVisible();
    await page
      .context()
      .setOffline(false)
      .catch(() => {});
  },
  "Reading: the download question": async (page) => {
    await force(page, {
      readings,
      download: true,
      saves: "data_saver",
      say: "DAILY_LIMIT",
    });
    await readBill(page, [good]);
    await expect(page.getByText(reading.download.text)).toBeVisible();
  },
  "Reading: longer than usual": async (page) => {
    await page.clock.install();
    await force(page, {
      readings,
      readers: { paddle: "hang" },
      say: "DAILY_LIMIT",
    });
    await readBill(page, [good, second, third]);
    await expect(label(page, 1)).toHaveText(reading.page.reading);
    await pass(page, 95);
    await expect(page.getByText(reading.longer)).toBeVisible();
  },
  "a page that is hard to read": async (page) => {
    await force(page, { readings, say: { 2: "UNREADABLE" } });
    await readBill(page, [good, second]);
    await expect(heading(page)).toHaveText(say.hardToRead(2));
  },
  "nothing could be read": async (page) => {
    await force(page, { readings, say: "DAILY_LIMIT" });
    await readBill(page, [second]);
    await expect(heading(page)).toHaveText(nothingRead.heading);
  },
  "First look: a part was not read": async (page) => {
    await force(page, { readings, say: "DAILY_LIMIT" });
    await readBill(page, [good, second, third]);
    await atFirstLook(page);
    await expect(page.getByText(firstLook.notChecked.heading)).toBeVisible();
  },
  "Bill check: a PDF bill": async (page) => {
    await readBill(page, [billFile("bill-011.pdf")]);
    await atFirstLook(page);
  },
  "Bill check: what could not be checked, open": async (page) => {
    await readBill(page, [billFile("hindi-rows.pdf")]);
    await atFirstLook(page);
    await page.locator("summary").click();
  },
  "Bill check: a point": async (page) => {
    await readBill(page, [billFile("bill-011.pdf")]);
    await atFirstLook(page);
    await page.locator("li > button").first().click();
    await button(page, checkScreen.willAsk).click();
  },
  "Every line, in Hindi too": async (page) => {
    await readBill(page, [billFile("hindi-rows.pdf")]);
    await atFirstLook(page);
    await button(page, checkScreen.seeLines).click();
  },
  "Correct a line": async (page) => {
    await readBill(page, [billFile("hindi-rows.pdf")]);
    await atFirstLook(page);
    await button(page, checkScreen.seeLines).click();
    await page
      .getByRole("button", { name: checkScreen.correctShort })
      .first()
      .click();
    await page.getByLabel(checkScreen.fields.amount).fill("x");
    await button(page, checkScreen.save).click();
    await expect(page.getByText(checkScreen.problems.amount)).toBeVisible();
  },
  "Change the hospital or dates": async (page) => {
    await readBill(page, [billFile("hindi-rows.pdf")]);
    await atFirstLook(page);
    await button(page, firstLook.change).click();
    await page.getByLabel(wording.stay.hospital).fill("");
    await button(page, wording.stay.save).click();
    await expect(page.getByText(wording.stay.problems.hospital)).toBeVisible();
  },
};

for (const [name, open] of Object.entries(screens))
  test(`S24 S34 ${name}: fits the screen, is accessible and large enough`, async ({
    page,
    watch,
    baseURL,
  }, { project }) => {
    await open(page);
    await fitsAndIsAccessible(page);
    await isLargeEnough(page);
    if (process.env.PICTURES)
      await page.screenshot({
        path: `${process.env.PICTURES}/${name.replace(/\W+/g, "-")}-${project.name.split(",")[0]}.png`,
      });
    takeSent(watch, baseURL!);
  });
