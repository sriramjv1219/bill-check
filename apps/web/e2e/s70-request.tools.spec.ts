import { paperWords } from "@bill-check/core/papers";
import { readFile } from "node:fs/promises";
import { wording } from "@bill-check/core";

import { pageProblems } from "@bill-check/core/pages";
import { holds, readBack } from "../lib/papers/read-back";
import {
  billFile,
  force,
  goodPhotos,
  readBill,
  readingsOf,
  takeSent,
} from "./bills";
import type { MadeUp } from "./made-up-files";
import { button, expect, heading, test } from "./support";

// F6 S70: the request for an itemised bill, where there are no points to speak of.

const { letter, names, papers, text } = paperWords;

test("S70.2 S70.4 from a summary bill, and back to its question", async ({
  page,
}) => {
  await readBill(page, [billFile("summary.pdf")]);
  await expect(heading(page)).toHaveText(pageProblems.summaryHeading, {
    timeout: 15_000,
  });
  await expect(page.getByText(pageProblems.askForItemised)).toBeVisible();
  await button(page, letter.request).click();
  await expect(heading(page)).toHaveText(names.item);
  const [file] = await Promise.all([
    page.waitForEvent("download"),
    button(page, papers.download).click(),
  ]);
  const made = await readBack(
    new Uint8Array(await readFile(await file.path())),
  );
  expect(holds(made, text.greeting)).toBe(true);
  expect(holds(made, paperWords.disclaimers.item)).toBe(true);
  await page.getByRole("button", { name: wording.back }).click();
  await expect(heading(page)).toHaveText(pageProblems.summaryHeading);
});

test("S70.2 S70.3 when nothing could be read, with blank lines", async ({
  page,
  watch,
  baseURL,
}) => {
  const [bad] = goodPhotos(1) as [MadeUp];
  const nothing = { words: [], shape: 0.7 };
  await force(page, {
    readings: {
      ...readingsOf([]),
      "?": { paddle: nothing, tesseract: nothing, ink: null },
    },
    say: "DAILY_LIMIT",
  });
  await readBill(page, [bad]);
  await expect(heading(page)).toHaveText(wording.nothingRead.heading);
  await button(page, letter.request).click();
  const words = page.getByRole("textbox", { name: letter.label });
  await expect(words).toHaveValue(/Hospital: _+\n/);
  await expect(words).toHaveValue(/Stay: _+\n/);
  await page.getByRole("button", { name: wording.back }).click();
  await expect(heading(page)).toHaveText(wording.nothingRead.heading);
  takeSent(watch, baseURL!);
});

test("S75.2 a screen whose file does not load without a signal says so, and can be tried again", async ({
  page,
  watch,
}) => {
  let offline = true;
  // The file with the screens that come later, and the small file that says whether our site can be reached.
  await page.route("**/_next/static/chunks/*.js", async (route) => {
    if (!offline) return route.continue();
    const response = await route.fetch();
    const isLater = (await response.text()).includes(papers.heading);
    return isLater ? route.abort() : route.fulfill({ response });
  });
  await page.route("**/icon.svg", (route) =>
    offline ? route.abort() : route.continue(),
  );
  await readBill(page, [billFile("summary.pdf")]);
  await button(page, letter.request).click();
  await expect(heading(page)).toHaveText(wording.failed.heading, {
    timeout: 15_000,
  });
  offline = false;
  await button(page, wording.reading.signal.again).click();
  await expect(heading(page)).toHaveText(names.item);
  // The browser writes the aborted files in its console. Those are the ones that the test asked for.
  expect(watch.errors.every((error) => error.includes("Failed"))).toBe(true);
  watch.errors.length = 0;
});
