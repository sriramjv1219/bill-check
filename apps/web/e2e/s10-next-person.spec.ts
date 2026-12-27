import type { BrowserContext, Page } from "@playwright/test";
import { wording } from "@bill-check/core";
import {
  button,
  expect,
  heading,
  openUpload,
  pages,
  stored,
  test,
} from "./support";

const { consent, ended, start, upload } = wording;

/** Every page that opens from now on sees a later time, or an earlier one. */
const later = (context: BrowserContext, minutes: number) =>
  context.addInitScript((time) => {
    const now = Date.now;
    Date.now = () => now() + time;
  }, minutes * 60_000);

/** A tab that opens with a copy of the first tab's key, as when a browser brings back a closed tab. */
async function restored(page: Page, address: string) {
  const [copy] = await Promise.all([
    page.context().waitForEvent("page"),
    page.evaluate((to) => void window.open(to), address),
  ]);
  await page.close();
  return copy;
}

test("S10.1 after closing the tab, a new tab starts fresh", async ({
  page,
  context,
}) => {
  await openUpload(page, "passed");
  await page.close();
  const next = await context.newPage();
  await next.goto("/");
  await expect(heading(next)).toHaveText(start.heading);
  await next.getByRole("link", { name: start.begin }).click();
  await expect(heading(next)).toHaveText(consent.heading);
  await expect(next.getByRole("radio", { checked: true })).toHaveCount(0);
  await expect(next.getByRole("checkbox", { checked: true })).toHaveCount(0);
  // What the closed tab left is locked, and its key is gone.
  const all = await stored(next);
  expect(all.sessionStorage).toEqual({});
  expect(all["bill-check checks"]).toHaveLength(1);
  expect(JSON.stringify(all)).not.toContain("passed");
});

for (const address of pages)
  test(`S10.2 a tab brought back at ${address} after 30 minutes is erased, and says so`, async ({
    page,
    context,
  }) => {
    await openUpload(page);
    await later(context, 30);
    const tab = await restored(page, address);
    await expect(heading(tab)).toHaveText(ended.heading);
    await expect(tab.getByText(ended.idle)).toBeVisible();
    const all = await stored(tab);
    expect(all["bill-check checks"]).toEqual([]);
    expect(Object.keys(all.sessionStorage as object)).toEqual([
      "bill-check-leaving",
    ]);
    await button(tab, ended.again).click();
    await expect(heading(tab)).toHaveText(start.heading);
  });

test("a tab brought back within 30 minutes returns to the check, as the design accepts", async ({
  page,
  context,
}) => {
  await openUpload(page);
  await later(context, 29);
  const tab = await restored(page, "/check");
  await expect(heading(tab)).toHaveText(upload.heading);
});

for (const address of pages)
  for (const [age, minutes] of [
    ["30 minutes old", 30],
    ["from the future", -1],
  ] as const)
    test(`S10.3 opening ${address} erases what a closed tab left, ${age}`, async ({
      page,
      context,
    }) => {
      await openUpload(page);
      await page.close();
      await later(context, minutes);
      const next = await context.newPage();
      await next.goto(address);
      await expect
        .poll(async () => (await stored(next))["bill-check checks"])
        .toEqual([]);
      await expect(next.getByText(ended.heading)).toHaveCount(0);
    });

test("S10.3 opening a page leaves the check of another open tab alone", async ({
  page,
  context,
}) => {
  await openUpload(page);
  await later(context, 29);
  const other = await context.newPage();
  await other.goto("/");
  await expect(heading(other)).toHaveText(start.heading);
  await page.reload();
  await expect(heading(page)).toHaveText(upload.heading);
});
