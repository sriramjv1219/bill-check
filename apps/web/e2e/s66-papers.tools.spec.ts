import { readFile } from "node:fs/promises";
import type { Page } from "@playwright/test";
import {
  checkScreen,
  paperWords,
  runChecks,
  sayPapers,
  wording,
} from "@bill-check/core";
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

test("S66 S72 the four papers are made on the phone, and nothing is sent", async ({
  page,
}) => {
  test.setTimeout(60_000);
  await toChoose(page);
  // Nothing is chosen in advance.
  await expect(page.getByText(sayPapers.willAsk(0))).toBeVisible();
  await expect(page.locator("[aria-pressed=true]")).toHaveCount(0);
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

test("S71 an edited letter survives a reload, and the family is told when the points change", async ({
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

test("S69.2 with no point chosen there is no query letter", async ({
  page,
}) => {
  await toPapers(page, 0);
  await open(page, names.query);
  await expect(heading(page)).toHaveText(letter.none.heading);
  await checkScreenOf(page);
  await button(page, choose.open).click();
  await expect(heading(page)).toHaveText(choose.heading);
});

test("S74 before you go: the reminder, then the bill is erased", async ({
  page,
}) => {
  await toPapers(page);
  await button(page, papers.finish).click();
  await expect(heading(page)).toHaveText(leaving.heading);
  await expect(page.getByText(leaving.nothing)).toBeVisible();
  await checkScreenOf(page);
  await button(page, leaving.go).click();
  await download(page, `${papers.download} ${names.summary}`);
  await button(page, papers.finish).click();
  await expect(page.getByText(leaving.downloaded)).toBeVisible();
  await button(page, leaving.finish).click();
  await expect(heading(page)).toHaveText(finished.heading);
  await expect(page.getByText(finished.hope)).toBeVisible();
  await checkScreenOf(page);
  await page.reload();
  await expect(heading(page)).not.toHaveText(papers.heading);
});
