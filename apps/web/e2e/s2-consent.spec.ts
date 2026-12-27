import type { Page } from "@playwright/test";
import AxeBuilder from "@axe-core/playwright";
import { wording } from "@bill-check/core";
import { expect, test } from "./support";

const { consent, moment, start } = wording;
const { relationships, problems } = consent;

const heading = (page: Page) => page.getByRole("heading", { level: 1 });
const agree = (page: Page) =>
  page.getByRole("button", { name: consent.agree }).click();
const guardian = (page: Page) =>
  page.getByRole("checkbox", { name: consent.guardian });
const agreement = (page: Page) =>
  page.getByRole("checkbox", { name: consent.agreement });

/** Only this message is shown, and the field it is about is selected and described by it. */
async function expectProblem(page: Page, message: string) {
  await expect(heading(page)).toHaveText(consent.heading);
  // Next.js keeps an empty alert of its own on every page.
  const alert = page.getByRole("main").getByRole("alert");
  await expect(alert).toHaveText(message);
  await expect(alert).toBeInViewport({ ratio: 1 });
  const selected = page.locator(":focus");
  await expect(selected).toBeInViewport({ ratio: 1 });
  const describedBy = await alert.getAttribute("id");
  await expect(
    page.locator(`[aria-describedby~="${describedBy}"][aria-invalid=true]`),
  ).toHaveCount(1);
}

test.beforeEach(async ({ page }) => {
  await page.goto("/check");
  await expect(heading(page)).toHaveText(consent.heading);
});

test("S2.1 S2.2 everything is said before the agreement box", async ({
  page,
}) => {
  await expect(page.getByRole("listitem")).toHaveText([...consent.handling]);
  await expect(page.getByText(consent.limits)).toBeVisible();
  const notice = await page.getByText(consent.handling.at(-1)!).boundingBox();
  const limits = await page.getByText(consent.limits).boundingBox();
  const box = await agreement(page).boundingBox();
  expect(notice!.y).toBeLessThan(box!.y);
  expect(limits!.y).toBeLessThan(box!.y);
});

test("S2.3 nothing is chosen or ticked at first", async ({ page }) => {
  await expect(page.getByRole("radio")).toHaveCount(4);
  await expect(page.getByRole("radio", { checked: true })).toHaveCount(0);
  await expect(page.getByRole("checkbox")).toHaveCount(1);
  await expect(agreement(page)).not.toBeChecked();
});

test("S2.4 without a relationship, the family stays and is told why", async ({
  page,
}) => {
  await agree(page);
  await expectProblem(page, problems.relationship);
  await expect(page.locator(":focus")).toHaveRole("radio");
  await page.getByText(relationships.self).click();
  await expect(page.getByRole("main").getByRole("alert")).toHaveCount(0);
});

test("S2.5 S2.6 a child's bill needs the parent or guardian, each time it is chosen", async ({
  page,
}) => {
  await page.getByText(relationships.minor).click();
  await agreement(page).click();
  await agree(page);
  await expectProblem(page, problems.guardian);
  await expect(guardian(page)).toBeFocused();

  await guardian(page).click();
  await expect(guardian(page)).toBeChecked();
  await page.getByText(relationships.adult).click();
  await expect(guardian(page)).toHaveCount(0);
  await page.getByText(relationships.minor).click();
  await expect(guardian(page)).not.toBeChecked();
  await expect(agreement(page)).toBeChecked();
});

test("S2.7 without the agreement, the family stays and is told what to do", async ({
  page,
}) => {
  await page.getByText(relationships.self).click();
  await agree(page);
  await expectProblem(page, problems.agreement);
  await expect(agreement(page)).toBeFocused();

  // Pressing again without a change moves back to the box.
  await agree(page);
  await expect(agreement(page)).toBeFocused();
});

test("S2.4 the screen with a message is accessible", async ({ page }) => {
  await page.getByText(relationships.minor).click();
  await agree(page);
  await expectProblem(page, problems.guardian);
  const { violations } = await new AxeBuilder({ page }).analyze();
  expect(violations).toEqual([]);
});

for (const [key, label] of Object.entries(relationships))
  test(`S2.8 "${key}" can be completed, and opens Moment at its top`, async ({
    page,
  }) => {
    await page.getByText(label).click();
    await agreement(page).click();
    if (key === "minor") await guardian(page).click();
    await agree(page);
    await expect(heading(page)).toHaveText(moment.heading);
    await expect(heading(page)).toBeFocused();
    expect(await page.evaluate(() => scrollY)).toBe(0);
  });

test("S2.8 Consent can be completed with the keyboard alone", async ({
  page,
}) => {
  await page.getByRole("radio").first().focus();
  await page.keyboard.press("ArrowDown");
  await expect(
    page.getByRole("radio", { name: relationships.minor }),
  ).toBeChecked();
  await page.keyboard.press("Tab");
  await page.keyboard.press("Space");
  await page.keyboard.press("Tab");
  await page.keyboard.press("Space");
  await expect(agreement(page)).toBeChecked();
  await page.keyboard.press("Tab");
  await page.keyboard.press("Enter");
  await expect(heading(page)).toHaveText(moment.heading);
});

test("S2.9 Moment cannot be reached without agreeing", async ({ page }) => {
  for (const address of ["/check#moment", "/check?screen=moment"]) {
    await page.goto(address);
    await expect(heading(page)).toHaveText(consent.heading);
  }
  await page.goto("/");
  await page.getByRole("link", { name: start.begin }).click();
  await expect(heading(page)).toHaveText(consent.heading);
  await page.goBack();
  await expect(heading(page)).toHaveText(start.heading);
  await page.goForward();
  await expect(heading(page)).toHaveText(consent.heading);
});
