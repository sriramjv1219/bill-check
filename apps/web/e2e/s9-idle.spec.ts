import type { Page } from "@playwright/test";
import { wording } from "@bill-check/core";
import {
  answerConsent,
  button,
  expect,
  heading,
  openMoment,
  openUpload,
  stored,
  test,
} from "./support";

const { consent, ended, idle, menu, moment, start, upload } = wording;
const noon = new Date("2026-12-28T12:00:00+05:30");
const warning = (page: Page) =>
  page.getByRole("dialog", { name: idle.heading });

// The clock goes on by itself too, so the exact second is tested in lib/check/check.test.ts.
test.beforeEach(async ({ page }) => {
  await page.clock.install({ time: noon });
});

/** Moves the clock and its timers. */
async function pass(page: Page, minutes: number, seconds = 0) {
  await page.clock.fastForward((minutes * 60 + seconds) * 1000);
}

test("S9.1 S9.2 the warning opens at 25 minutes, and Keep going starts again", async ({
  page,
}) => {
  await openUpload(page);
  await pass(page, 24, 50);
  await expect(warning(page)).toHaveCount(0);
  await pass(page, 0, 10);
  await expect(warning(page)).toContainText(idle.text);
  await expect(button(page, idle.keep)).toBeFocused();

  await button(page, idle.keep).click();
  await expect(warning(page)).toHaveCount(0);
  await expect(heading(page)).toHaveText(upload.heading);
  await pass(page, 24, 50);
  await expect(warning(page)).toHaveCount(0);
  await pass(page, 0, 10);
  await page.keyboard.press("Escape");
  await expect(warning(page)).toHaveCount(0);
  await pass(page, 24, 50);
  await expect(heading(page)).toHaveText(upload.heading);
});

test("S9.3 at 30 minutes everything is erased and the reason is said", async ({
  page,
}) => {
  await openUpload(page, "passed");
  await pass(page, 25);
  await expect(warning(page)).toBeVisible();
  await pass(page, 4, 50);
  await expect(warning(page)).toBeVisible();
  expect((await stored(page))["bill-check checks"]).toHaveLength(1);
  await pass(page, 0, 10);
  await expect(heading(page)).toHaveText(ended.heading);
  await expect(page.getByText(ended.idle)).toBeVisible();
  await expect(warning(page)).toHaveCount(0);
  const all = await stored(page);
  expect(all["bill-check checks"]).toEqual([]);
  expect(all["bill-check pages"]).toEqual([]);
  expect(Object.keys(all.sessionStorage as object)).toEqual([
    "bill-check-leaving",
  ]);
  await button(page, ended.again).click();
  await expect(heading(page)).toHaveText(start.heading);
});

for (const [name, use] of Object.entries({
  "a tap": (page: Page) => page.getByText(upload.notReady).click(),
  typing: (page: Page) => page.keyboard.press("Shift"),
  scrolling: async (page: Page) => {
    await page.evaluate(() => {
      document.querySelector("main")!.style.minHeight = "300vh";
      scrollBy(0, 100);
    });
  },
}))
  test(`S9.4 ${name} before the warning starts the 30 minutes again`, async ({
    page,
  }) => {
    await openUpload(page);
    await pass(page, 20);
    const seen = () =>
      page.evaluate(
        () => JSON.parse(sessionStorage.getItem("bill-check")!).seen as number,
      );
    const before = await seen();
    await use(page);
    await expect.poll(seen).toBeGreaterThan(before + 19 * 60_000);
    await pass(page, 24, 50);
    await expect(heading(page)).toHaveText(upload.heading);
    await expect(warning(page)).toHaveCount(0);
  });

test("S9.4 a tap beside the warning does not close it", async ({ page }) => {
  await openUpload(page);
  await pass(page, 25);
  await expect(warning(page)).toBeVisible();
  await page.mouse.click(5, 5);
  await pass(page, 0, 1);
  await expect(warning(page)).toBeVisible();
  await pass(page, 5);
  await expect(heading(page)).toHaveText(ended.heading);
});

test("S9.6 after a long sleep, the first tap finds the check erased", async ({
  page,
}) => {
  await openMoment(page);
  const place = await button(page, moment.choices.paid).boundingBox();
  // Only the clock moves: timers do not run while a phone sleeps.
  await page.clock.setFixedTime(noon.getTime() + 31 * 60_000);
  await page.mouse.click(place!.x + 20, place!.y + 20);
  await expect(heading(page)).toHaveText(ended.heading);
  expect((await stored(page))["bill-check checks"]).toEqual([]);
});

test("S9.7 a clock moved back erases the check and says why", async ({
  page,
}) => {
  await openMoment(page);
  await page.clock.setFixedTime(noon.getTime() - 60 * 60_000);
  await page.evaluate(() =>
    document.dispatchEvent(new Event("visibilitychange")),
  );
  await expect(heading(page)).toHaveText(ended.heading);
  await expect(page.getByText(ended.clock)).toBeVisible();
  expect((await stored(page))["bill-check checks"]).toEqual([]);
});

test("S9.8 before agreeing, no warning appears and the answers stay", async ({
  page,
}) => {
  await answerConsent(page);
  await pass(page, 26);
  await pass(page, 10);
  await expect(warning(page)).toHaveCount(0);
  await expect(page.getByRole("checkbox", { checked: true })).toHaveCount(1);
  await button(page, consent.agree).click();
  await expect(heading(page)).toHaveText(moment.heading);
});

test("the warning takes the place of the open Menu, then gives it back", async ({
  page,
}) => {
  await openUpload(page);
  await button(page, menu.title).click();
  await button(page, menu.howThisWorks.title).click();
  await pass(page, 25);
  await expect(warning(page)).toBeVisible();
  await expect(page.getByRole("dialog")).toHaveCount(1);
  await expect(button(page, idle.keep)).toBeFocused();
  await button(page, idle.keep).click();
  await expect(
    page.getByRole("dialog", { name: menu.howThisWorks.title }),
  ).toBeVisible();
});

test("S9.1 the warning also opens on Start while a check is unfinished", async ({
  page,
}) => {
  await openMoment(page);
  await page.goto("/");
  await expect(heading(page)).toHaveText(start.heading);
  await expect
    .poll(() => page.evaluate(() => window.sessionStorage.length))
    .toBe(1);
  await pass(page, 25);
  await expect(warning(page)).toBeVisible();
  await button(page, idle.keep).click();
  await expect(heading(page)).toHaveText(start.heading);
});
