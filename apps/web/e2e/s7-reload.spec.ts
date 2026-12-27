import type { Page } from "@playwright/test";
import { wording } from "@bill-check/core";
import {
  answerConsent,
  button,
  expect,
  heading,
  openMoment,
  openUpload,
  reload,
  stored,
  test,
} from "./support";

const { back, consent, ended, moment, start, upload } = wording;
const noon = new Date("2026-12-28T12:00:00+05:30").getTime();
const at = (page: Page, minutes: number, seconds = 0) =>
  page.clock.setFixedTime(noon + (minutes * 60 + seconds) * 1000);

test.beforeEach(({ page }) => at(page, 0));

test("S7.1 S7.6 each screen comes back after a reload at 29:59, with the answers", async ({
  page,
}) => {
  await openUpload(page, "minor");
  await at(page, 29, 59);
  await page.reload();
  await expect(heading(page)).toHaveText(upload.heading);
  await expect(heading(page)).toBeFocused();

  await button(page, back).click();
  await expect(heading(page)).toHaveText(moment.heading);
  await at(page, 59, 58);
  await page.reload();
  await expect(heading(page)).toHaveText(moment.heading);
  await expect(page).toHaveTitle(`${moment.heading} | Bill Check`);
  await expect(button(page, moment.choices.discharge)).toHaveAttribute(
    "aria-pressed",
    "true",
  );

  await button(page, back).click();
  await expect(heading(page)).toHaveText(consent.heading);
  await at(page, 89, 57);
  await page.reload();
  await expect(heading(page)).toHaveText(consent.heading);
  await expect(
    page.getByRole("radio", { name: consent.relationships.minor }),
  ).toBeChecked();
  await expect(page.getByRole("checkbox", { checked: true })).toHaveCount(2);
});

test("S7.1 a reload at 30:00 does not bring the check back", async ({
  page,
}) => {
  await openUpload(page);
  await at(page, 30);
  await reload(page);
  await expect(heading(page)).toHaveText(ended.heading);
  await expect(page.getByText(ended.idle)).toBeVisible();
  const all = await stored(page);
  expect(all["bill-check checks"]).toEqual([]);
  // Only the reason stays, until the family starts again. It holds no answers and no key.
  expect(all.sessionStorage).toEqual({
    "bill-check-leaving": '{"why":"idle","done":true,"shown":true}',
  });
  await button(page, ended.again).click();
  await expect(heading(page)).toHaveText(start.heading);
});

for (const [name, leave] of Object.entries({
  "the browser's Back button": (page: Page) => page.goBack(),
  "the address": (page: Page) => page.goto("/"),
}))
  test(`S7.3 after going to Start with ${name}, the check goes on`, async ({
    page,
  }) => {
    await page.goto("/");
    await openMoment(page);
    await leave(page);
    await expect(heading(page)).toHaveText(start.heading);
    await at(page, 24, 59);
    await page.getByRole("link", { name: start.begin }).click();
    await expect(heading(page)).toHaveText(moment.heading);
  });

test("S7.4 a reload before agreeing opens Consent with nothing chosen", async ({
  page,
}) => {
  await answerConsent(page, "minor");
  await page.reload();
  await expect(heading(page)).toHaveText(consent.heading);
  await expect(page.getByRole("radio")).toHaveCount(4);
  await expect(page.getByRole("radio", { checked: true })).toHaveCount(0);
  await expect(page.getByRole("checkbox", { checked: true })).toHaveCount(0);
});

test("S7.5 no other screen appears before the right one", async ({ page }) => {
  // Notes every heading the page ever shows, from its first moment.
  await page.addInitScript(() => {
    const seen: string[] = ((window as { seen?: string[] }).seen = []);
    const look = () => {
      const text = document.querySelector("h1")?.textContent;
      if (text && seen.at(-1) !== text) seen.push(text);
      requestAnimationFrame(look);
    };
    look();
    new MutationObserver(look).observe(document, {
      childList: true,
      subtree: true,
    });
  });
  const seen = () => page.evaluate(() => (window as { seen?: string[] }).seen);
  await openMoment(page);
  await page.reload();
  await expect(heading(page)).toHaveText(moment.heading);
  expect(await seen()).toEqual([moment.heading]);

  await button(page, moment.choices.paid).click();
  await expect(heading(page)).toHaveText(upload.heading);
  await at(page, 30);
  await reload(page);
  await expect(heading(page)).toHaveText(ended.heading);
  expect(await seen()).toEqual([ended.heading]);
});
