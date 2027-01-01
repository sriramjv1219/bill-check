import { paperWords, sayPapers } from "@bill-check/core/papers";
import { readFile } from "node:fs/promises";
import type { Page } from "@playwright/test";
import { checkScreen, runChecks, wording } from "@bill-check/core";
import { savingWords } from "@bill-check/core/saving-words";

import { holds, readBack } from "../lib/papers/read-back";
import { billOfKey } from "../lib/test-tools/check-bills";
import { answers } from "../lib/test-tools/bills";
import { billFile, readBill } from "./bills";
import { fitsAndIsAccessible, isLargeEnough } from "./screen-checks";
import { button, expect, heading, stored, test } from "./support";

// F6: from the bill check to the papers, in the browser, with the made-up bills of test-bills/.

// A made-up PDF bill with more than one point.
const key = answers("60").find(
  (one) => one.kind === "pdf" && runChecks(billOfKey(one)).findings.length > 1,
)!;

const { choose, papers, letter, names, leaving, finished } = paperWords;

async function toChoose(page: Page) {
  await readBill(page, [billFile(key.files[0]!)]);
  await button(page, choose.open).click({ timeout: 15_000 });
  await expect(heading(page)).toHaveText(choose.heading);
}

async function toPapers(page: Page, asked = 1) {
  await toChoose(page);
  const willAsk = page.getByRole("button", { name: checkScreen.willAsk });
  for (let i = 0; i < asked; i++) await willAsk.nth(i).click();
  await expect(page.getByText(sayPapers.willAsk(asked))).toBeVisible();
  await button(page, choose.done).click();
  await expect(heading(page)).toHaveText(papers.heading);
}

const open = (page: Page, name: string) =>
  button(page, `${papers.open} ${name}`).click();

async function download(page: Page, name: string) {
  const [file] = await Promise.all([
    page.waitForEvent("download"),
    button(page, name).click(),
  ]);
  const bytes = await readFile(await file.path());
  return {
    name: file.suggestedFilename(),
    pages: await readBack(new Uint8Array(bytes)),
  };
}

async function checkScreenOf(page: Page) {
  await fitsAndIsAccessible(page);
  await isLargeEnough(page);
}

const box = (page: Page) => page.getByRole("textbox", { name: letter.label });

test("S66.1 S66.2 S72.5 S75.1 S75.3 the four papers are made on the phone, and nothing is sent", async ({
  page,
}) => {
  test.setTimeout(60_000);
  await toChoose(page);
  // Nothing is chosen in advance.
  await expect(page.getByText(sayPapers.willAsk(0))).toBeVisible();
  // Each button is described by its own point.
  const described = await page
    .getByRole("button", { name: checkScreen.willAsk })
    .first()
    .evaluate((button) => {
      const id = button.getAttribute("aria-describedby")!;
      return document.getElementById(id)?.textContent ?? "";
    });
  expect(described).not.toBe("");
  await expect(page.locator("[aria-pressed=true]")).toHaveCount(0);
  await expect(page.getByText(wording.progress.ask)).toBeVisible();
  await checkScreenOf(page);
  await page.getByRole("button", { name: checkScreen.willAsk }).first().click();
  await button(page, choose.done).click();
  await checkScreenOf(page);

  for (const [kind, name] of [
    ["summary", "billing-desk-summary.pdf"],
    ["query", "query-letter.pdf"],
    ["item", "itemised-bill-request.pdf"],
    ["report", "bill-check-report.pdf"],
  ] as const) {
    const made = await download(page, `${papers.download} ${names[kind]}`);
    expect(made.name).toBe(name);
    expect(made.pages.length, kind).toBeGreaterThan(0);
    if (kind === "summary") expect(made.pages).toHaveLength(1);
    if (kind === "query" || kind === "item")
      expect(holds(made.pages, paperWords.disclaimers[kind])).toBe(true);
  }
  for (const kind of ["summary", "report", "query", "item"] as const) {
    await open(page, names[kind]);
    await expect(heading(page)).toHaveText(names[kind]);
    await checkScreenOf(page);
    await page.getByRole("button", { name: wording.back }).click();
    await expect(heading(page)).toHaveText(papers.heading);
  }
});

test("S66.3 S71.1 S71.3 S71.4 S73.1 an edited letter survives a reload, and the family is told when the points change", async ({
  page,
}) => {
  test.setTimeout(60_000);
  await toPapers(page);
  await open(page, names.query);
  await box(page).fill("My own words. This looks like fraud.");
  await expect(page.getByText(sayPapers.word("fraud"))).toBeVisible();
  await page.reload();
  await expect(box(page)).toHaveValue("My own words. This looks like fraud.");
  const made = await download(page, papers.download);
  expect(holds(made.pages, "My own words. This looks like fraud.")).toBe(true);
  expect(holds(made.pages, paperWords.disclaimers.query)).toBe(true);
  expect(JSON.stringify(await stored(page))).not.toContain("My own words");

  await page.getByRole("button", { name: wording.back }).click();
  await page.getByRole("button", { name: wording.back }).click();
  await button(page, choose.open).click();
  await page.getByRole("button", { name: checkScreen.willAsk }).nth(1).click();
  await button(page, choose.done).click();
  await open(page, names.query);
  await expect(page.getByText(letter.changed.query.heading)).toBeVisible();
  await expect(box(page)).toHaveValue("My own words. This looks like fraud.");
  await checkScreenOf(page);
  await button(page, letter.fresh).click();
  await expect(box(page)).not.toHaveValue(/My own words/);
});

test("S69.2 S66.4 with no point chosen there is no query letter", async ({
  page,
}) => {
  await toPapers(page, 0);
  await open(page, names.query);
  await expect(heading(page)).toHaveText(letter.none.heading);
  await checkScreenOf(page);
  await button(page, choose.open).click();
  await expect(heading(page)).toHaveText(choose.heading);
});

test("S74.1 S74.2 before you go: the reminder, then the bill is erased", async ({
  page,
}) => {
  await toPapers(page);
  await button(page, papers.finish).click();
  await expect(heading(page)).toHaveText(leaving.heading);
  await expect(page.getByText(wording.progress.finish)).toBeVisible();
  await expect(page.getByText(leaving.nothing)).toBeVisible();
  await checkScreenOf(page);
  await button(page, leaving.go).click();
  await download(page, `${papers.download} ${names.summary}`);
  await button(page, papers.finish).click();
  await expect(page.getByText(leaving.downloaded)).toBeVisible();
  // F7: where a copy can be saved, "Continue" leads to that question, and "Do not save, finish" erases.
  await button(page, savingWords.leaving.next).click();
  await button(page, savingWords.save.skip).click();
  await expect(heading(page)).toHaveText(finished.heading);
  await expect(page.getByText(finished.hope)).toBeVisible();
  await checkScreenOf(page);
  await page.reload();
  await expect(heading(page)).not.toHaveText(papers.heading);
});

test("S66.5 S66.3 the next step, and a mark that is the one of the point", async ({
  page,
}) => {
  await toPapers(page);
  await expect(page.getByText(papers.next.discharge)).toBeVisible();
  await page.getByRole("button", { name: wording.back }).click();
  await page.locator("li > button").first().click();
  await expect(button(page, checkScreen.willAsk)).toHaveAttribute(
    "aria-pressed",
    "true",
  );
});

test("S73.1 S73.4 a corrected hospital is in the papers, and the family is told", async ({
  page,
}) => {
  test.setTimeout(60_000);
  await toPapers(page);
  await open(page, names.item);
  await box(page).fill("My own request.");
  await page.getByRole("button", { name: wording.back }).click();
  await page.getByRole("button", { name: wording.back }).click();
  await button(page, wording.firstLook.change).click();
  await expect(page.getByText(wording.stay.text)).toBeVisible();
  await page.getByLabel(wording.stay.hospital).fill("Lakeside Test Clinic");
  await button(page, wording.stay.save).click();
  await button(page, choose.open).click();
  // The mark stays.
  await expect(page.getByText(sayPapers.willAsk(1))).toBeVisible();
  await button(page, choose.done).click();
  for (const name of [names.summary, names.query, names.report]) {
    const made = await download(page, `${papers.download} ${name}`);
    expect(holds(made.pages, "Lakeside Test Clinic"), name).toBe(true);
  }
  // S72.6: the changed letter is opened first, and no file is made from it unasked.
  await button(page, `${papers.download} ${names.item}`).click();
  await expect(page.getByText(letter.changed.item.heading)).toBeVisible();
  await expect(box(page)).toHaveValue("My own request.");
});

test("S72.6 S72.3 letters that cannot be shown are said before the download", async ({
  page,
}) => {
  await toPapers(page);
  await open(page, names.query);
  await box(page).fill("कृपया बताइए");
  await expect(page.getByText(paperWords.pdf.characters)).toBeVisible();
  await page.getByRole("button", { name: wording.back }).click();
  await button(page, `${papers.download} ${names.query}`).click();
  await expect(heading(page)).toHaveText(names.query);
  await expect(page.getByText(paperWords.pdf.characters)).toBeVisible();
  // A paper that does not print them is downloaded at once.
  await page.getByRole("button", { name: wording.back }).click();
  const made = await download(page, `${papers.download} ${names.item}`);
  expect(made.name).toBe("itemised-bill-request.pdf");
});

test("S74.3 the idle warning offers the papers from the bill check onwards", async ({
  page,
}) => {
  await page.clock.install();
  await toChoose(page);
  await page.clock.fastForward("25:10");
  const warning = page.getByRole("dialog", { name: wording.idle.heading });
  await warning.getByRole("button", { name: leaving.go }).click();
  await expect(warning).toBeHidden();
  await expect(heading(page)).toHaveText(papers.heading);
});

test("S72.4 a PDF that cannot be made says so, and can be tried again", async ({
  page,
  watch,
}) => {
  let fails = true;
  await page.route("**/papers/*.ttf", (route) =>
    fails ? route.fulfill({ status: 500 }) : route.continue(),
  );
  await toPapers(page);
  await button(page, `${papers.download} ${names.item}`).click();
  await expect(page.getByText(paperWords.pdf.failed)).toBeVisible();
  fails = false;
  const made = await download(page, `${papers.download} ${names.item}`);
  expect(made.pages.length).toBeGreaterThan(0);
  // The browser writes the failed answers in its console. Those are the ones that the test asked for.
  expect(watch.errors.every((error) => error.includes("500"))).toBe(true);
  watch.errors.length = 0;
});

test("S74.3 the idle warning offers the papers also on Start", async ({
  page,
}) => {
  await page.clock.install();
  await toPapers(page);
  // The family goes to Start, where the check is still open.
  await page.goto("/");
  await expect(page.getByText(wording.start.begin)).toBeVisible();
  // The check comes back a moment after the page. The clock is moved only then.
  await page.waitForFunction(
    () => !!window.testTools?.check.getState().reading,
  );
  await page.clock.fastForward("25:10");
  const warning = page.getByRole("dialog", { name: wording.idle.heading });
  await warning.getByRole("button", { name: leaving.go }).click();
  await expect(heading(page)).toHaveText(papers.heading);
  await expect(page).toHaveURL(/\/check$/);
});
