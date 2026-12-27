import { wording } from "@bill-check/core";
import {
  button,
  expect,
  heading,
  openMoment,
  openUpload,
  stored,
  test,
  type Relationship,
} from "./support";

const { consent, moment, upload, failed } = wording;

test("S4.1 S4.2 three choices, and what they change", async ({ page }) => {
  await openMoment(page);
  for (const choice of Object.values(moment.choices))
    await expect(button(page, choice)).toBeVisible();
  await expect(page.getByText(moment.effect)).toBeVisible();
});

for (const relationship of Object.keys(consent.relationships) as Relationship[])
  test(`S4.3 the heading is right for "${relationship}"`, async ({ page }) => {
    await openMoment(page, relationship);
    await expect(heading(page)).toHaveText(
      relationship === "passed"
        ? "We are sorry for your loss. Where are things with the bill?"
        : "Where are things with the bill?",
    );
  });

for (const choice of Object.values(moment.choices))
  test(`S4.4 "${choice}" opens Add the bill in one tap, and is saved locked`, async ({
    page,
  }) => {
    await openMoment(page);
    const before = await stored(page);
    await button(page, choice).click();
    await expect(heading(page)).toHaveText(upload.heading);
    await expect(heading(page)).toBeFocused();
    const after = await stored(page);
    expect(after).not.toEqual(before);
    expect(JSON.stringify(after)).not.toMatch(/"(stay|discharge|paid)|moment/);
  });

test("S4.4 the choice works with the keyboard alone", async ({ page }) => {
  await openMoment(page);
  await page.keyboard.press("Tab");
  await page.keyboard.press("Tab");
  await expect(button(page, moment.choices.discharge)).toBeFocused();
  await page.keyboard.press("Enter");
  await expect(heading(page)).toHaveText(upload.heading);
});

test("S4.4 a choice that cannot be saved is not lost in silence", async ({
  page,
}) => {
  await openMoment(page);
  await page.evaluate(() => {
    const { put } = IDBObjectStore.prototype;
    IDBObjectStore.prototype.put = function (...all) {
      if (document.title !== "full") return put.apply(this, all);
      throw new DOMException("full", "QuotaExceededError");
    };
    document.title = "full";
  });
  await button(page, moment.choices.paid).click();
  await expect(page.getByRole("main").getByRole("alert")).toHaveText(
    failed.heading,
  );
  await page.evaluate(() => (document.title = "free again"));
  await button(page, moment.choices.paid).click();
  await expect(heading(page)).toHaveText(upload.heading);
});

test("S4.4 when the saved check is gone, the family starts again and is told why", async ({
  page,
}) => {
  await openMoment(page);
  await page.evaluate(
    () =>
      new Promise((done) => {
        indexedDB.deleteDatabase("bill-check").onsuccess = done;
      }),
  );
  await button(page, moment.choices.paid).click();
  await expect(heading(page)).toHaveText(consent.heading);
  await expect(page.getByText(wording.notOpened)).toBeInViewport({ ratio: 1 });
  await expect(page.getByRole("radio", { checked: true })).toHaveCount(0);
});

test("S4.5 Add the bill says it is not ready, and offers nothing that does nothing", async ({
  page,
}) => {
  await openUpload(page);
  await expect(page.getByText(upload.notReady)).toBeVisible();
  await expect(page.getByRole("main").locator("button, a, input")).toHaveText([
    /Back$/,
  ]);
});
