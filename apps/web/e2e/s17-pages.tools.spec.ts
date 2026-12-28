import type { Page } from "@playwright/test";
import { say, wording } from "@bill-check/core";
import { button, expect, heading, openUpload, stored, test } from "./support";

const { back, consent, moment, upload } = wording;

/** Puts made-up files in the locked storage, then opens the screen again. */
async function withFiles(page: Page, names: string[]) {
  await openUpload(page);
  await page.waitForFunction(() => window.testTools);
  await page.evaluate(async (names) => {
    for (const name of names)
      await window.testTools!.vault.addFile(
        {
          name,
          type: "application/pdf",
          pages: 2,
          password: false,
          small: null,
        },
        new TextEncoder().encode(`text of ${name}`),
      );
  }, names);
  await page.reload();
}

const names = (page: Page) =>
  page.getByRole("listitem").locator("p:first-child");

test("S17.1 S17.2 S17.4 pages can be seen and removed, and the rest stays after Back and a reload", async ({
  page,
}) => {
  const all = ["one.pdf", "two.pdf", "three.pdf"];
  await withFiles(page, all);
  await expect(names(page)).toHaveText(all);
  await expect(page.getByText(say.pagesAdded(6))).toBeVisible();

  await button(page, `${upload.remove} two.pdf`).click();
  await expect(names(page)).toHaveText(["one.pdf", "three.pdf"]);
  const count = page.getByRole("heading", { name: say.pagesAdded(4) });
  await expect(count).toBeFocused();
  const left = await stored(page);
  expect(left["bill-check files"]).toHaveLength(2);
  expect(left["bill-check pages"]).toHaveLength(2);

  await button(page, back).click();
  await expect(heading(page)).toHaveText(moment.heading);
  await button(page, moment.choices.paid).click();
  await expect(names(page)).toHaveText(["one.pdf", "three.pdf"]);
  await page.reload();
  await expect(names(page)).toHaveText(["one.pdf", "three.pdf"]);

  for (const name of ["one.pdf", "three.pdf"])
    await button(page, `${upload.remove} ${name}`).click();
  await expect(page.getByText(upload.none)).toBeVisible();
  await expect(heading(page)).toBeFocused();
});

test("S17.5 nothing about an added file can be read in the storage", async ({
  page,
}) => {
  await withFiles(page, ["ward-charges.pdf"]);
  await expect(names(page)).toHaveText(["ward-charges.pdf"]);
  const text = JSON.stringify(await stored(page));
  for (const word of ["ward-charges", "text of", "application/pdf"])
    expect(text).not.toContain(word);
});

test("S17.6 when the phone closed the page and lost the key, the family is told and nothing is left", async ({
  page,
}) => {
  await withFiles(page, ["one.pdf"]);
  await expect(names(page)).toHaveCount(1);
  await page.evaluate(() => sessionStorage.clear());
  await page.reload();
  await expect(heading(page)).toHaveText(consent.heading);
  await expect(page.getByText(wording.closed)).toBeInViewport({ ratio: 1 });
  expect(await stored(page)).toMatchObject({
    "bill-check checks": [],
    "bill-check files": [],
    "bill-check pages": [],
  });
  await page.reload();
  await expect(heading(page)).toHaveText(consent.heading);
  await expect(page.getByText(wording.closed)).toHaveCount(0);
});

test("S10.1 S17.6 a new tab is not told about a check of another tab", async ({
  page,
  context,
}) => {
  await withFiles(page, ["one.pdf"]);
  const other = await context.newPage();
  await other.goto("/check");
  await expect(heading(other)).toHaveText(consent.heading);
  await expect(other.getByRole("main").getByRole("alert")).toHaveCount(0);
  expect((await stored(other))["bill-check files"]).toHaveLength(1);
});
