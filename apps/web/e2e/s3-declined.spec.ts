import type { Page } from "@playwright/test";
import { wording } from "@bill-check/core";
import {
  answerConsent,
  button,
  expect,
  heading,
  nothingStored,
  stored,
  test,
} from "./support";

const { consent, declined, start, terms } = wording;

const decline = async (page: Page) => {
  await button(page, consent.decline).click();
  await expect(heading(page)).toHaveText(declined.heading);
};

const expectFreshConsent = async (page: Page) => {
  await expect(heading(page)).toHaveText(consent.heading);
  await expect(page.getByRole("radio")).toHaveCount(4);
  await expect(page.getByRole("radio", { checked: true })).toHaveCount(0);
  await expect(page.getByRole("checkbox", { checked: true })).toHaveCount(0);
};

test("S3.1 S3.2 saying no keeps nothing, even after filling in answers", async ({
  page,
  watch,
}) => {
  await answerConsent(page, "minor");
  await decline(page);
  await expect(page.getByText(declined.stopped)).toBeVisible();
  expect(await stored(page)).toEqual(nothingStored);
  expect(watch.sent).toEqual([]);
});

test("S3.1 a family can say no without answering", async ({ page }) => {
  await page.goto("/check");
  await decline(page);
});

test("S3.3 the family is told about an itemised bill, and what it is", async ({
  page,
}) => {
  await page.goto("/check");
  await decline(page);
  const { name, meaning } = terms.itemisedBill;
  await expect(page.getByRole("main")).toContainText(
    `${declined.ask.before}${name}${declined.ask.after}`,
  );
  const word = button(page, name);
  for (const close of [
    () => button(page, wording.close).click(),
    () => page.keyboard.press("Escape"),
  ]) {
    await word.press("Enter");
    await expect(page.getByRole("dialog", { name })).toContainText(meaning);
    await close();
    await expect(page.getByRole("dialog")).toHaveCount(0);
    await expect(word).toBeFocused();
  }
});

test("S3.4 the notice opens again with nothing chosen", async ({ page }) => {
  await answerConsent(page, "minor");
  await decline(page);
  await button(page, declined.readAgain).click();
  await expectFreshConsent(page);
});

test("S3.5 Back to start works, and the next check is fresh", async ({
  page,
}) => {
  await answerConsent(page, "adult");
  await decline(page);
  await page.getByRole("link", { name: declined.back }).click();
  await expect(page).toHaveURL("/");
  await expect(heading(page)).toHaveText(start.heading);
  await page.getByRole("link", { name: start.begin }).click();
  await expectFreshConsent(page);
});

test("S3.4 no answer returns with the browser's Back and Forward buttons", async ({
  page,
}) => {
  await page.goto("/");
  await page.getByRole("link", { name: start.begin }).click();
  await page.getByText(consent.relationships.self).click();
  await decline(page);
  await page.goBack();
  await expect(heading(page)).toHaveText(start.heading);
  await page.goForward();
  await expect(heading(page)).toHaveText(declined.heading);
});
