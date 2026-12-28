import type { Page } from "@playwright/test";
import { wording } from "@bill-check/core";
import {
  answerConsent,
  button,
  expect,
  heading,
  laterReload,
  openMoment,
  openUpload,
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
  await laterReload(page);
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
  await laterReload(page);
  await expect(heading(page)).toHaveText(ended.heading);
  expect(await seen()).toEqual([ended.heading]);
});

test("S7.6 a changed answer and a removed agreement stay after a reload", async ({
  page,
}) => {
  await openMoment(page, "minor");
  await button(page, back).click();
  await page.getByText(consent.relationships.adult).click();
  await page.getByText(consent.agreement).click();
  // Saving takes a moment. The test tools of the test build are not here, so the lock is opened by hand.
  await expect
    .poll(() =>
      page.evaluate(async () => {
        const { id, key } = JSON.parse(sessionStorage.getItem("bill-check")!);
        const open = indexedDB.open("bill-check");
        await new Promise((done) => (open.onsuccess = done));
        const read = open.result
          .transaction("checks")
          .objectStore("checks")
          .get(id);
        await new Promise((done) => (read.onsuccess = done));
        open.result.close();
        const { iv, data } = read.result;
        const jwk = { kty: "oct", k: key };
        const opened = await crypto.subtle.decrypt(
          { name: "AES-GCM", iv },
          await crypto.subtle.importKey("jwk", jwk, "AES-GCM", false, [
            "decrypt",
          ]),
          data,
        );
        return JSON.parse(new TextDecoder().decode(opened)).answers;
      }),
    )
    .toMatchObject({ relationship: "adult", agreement: false });
  await page.reload();
  await expect(heading(page)).toHaveText(consent.heading);
  await expect(
    page.getByRole("radio", { name: consent.relationships.adult }),
  ).toBeChecked();
  await expect(page.getByRole("checkbox", { checked: true })).toHaveCount(0);
});

test("storage that never answers is said, on Consent and after a reload", async ({
  page,
  context,
  watch,
}) => {
  await page.clock.install();
  await openMoment(page);
  // Another page of the site keeps the storage busy.
  const busy = await context.newPage();
  await busy.goto("/icon.svg");
  await busy.evaluate(async () => {
    const open = indexedDB.open("bill-check");
    await new Promise((done) => (open.onsuccess = done));
    const checks = open.result
      .transaction(["checks", "pages"], "readwrite")
      .objectStore("checks");
    const again = () => void (checks.count().onsuccess = again);
    again();
  });
  await button(page, moment.choices.paid).click();
  await page.clock.fastForward(5000);
  const alert = page.getByRole("main").getByRole("alert");
  await expect(alert).toHaveText(wording.failed.heading);

  await page.reload();
  await page.waitForFunction(() => sessionStorage.length === 1);
  // Opening is given up after 10 seconds, and then erasing after 5.
  await expect(async () => {
    await page.clock.fastForward(5000);
    await expect(alert).toHaveText(wording.notErased, { timeout: 200 });
  }).toPass();
  await expect(heading(page)).toHaveText(consent.heading);

  await page.getByText(consent.relationships.self).click();
  await page.getByText(consent.agreement).click();
  await button(page, consent.agree).click();
  await page.clock.fastForward(5000);
  await expect(page.getByText(consent.problems.lock)).toBeVisible();
  await busy.close();
  // Chrome asks for an icon for a page that is only a picture.
  expect(watch.errors.filter((text) => !/status of 404/.test(text))).toEqual(
    [],
  );
  watch.errors.length = 0;
});

test("an answer can be saved again after the browser drops the storage connection", async ({
  page,
}) => {
  // The connection that is used next after "drop" is set stops working for good.
  await page.addInitScript(() => {
    const dropped = new WeakSet<IDBDatabase>();
    const real = IDBDatabase.prototype.transaction;
    IDBDatabase.prototype.transaction = function (...args) {
      const wanted = window as unknown as { drop?: boolean };
      if (wanted.drop) {
        dropped.add(this);
        wanted.drop = false;
      }
      if (dropped.has(this)) throw new DOMException("dropped", "UnknownError");
      return real.apply(this, args);
    };
  });
  await openMoment(page);
  // The last use is noted at most once a second, and the time stands still here. Noting it now keeps that
  // note away from the dropped connection, so the answer is what meets it.
  await page.keyboard.press("Shift");
  await page.evaluate(
    () => ((window as unknown as { drop: boolean }).drop = true),
  );
  await button(page, moment.choices.paid).click();
  await expect(page.getByRole("main").getByRole("alert")).toHaveText(
    wording.failed.heading,
  );
  await button(page, moment.choices.paid).click();
  await expect(heading(page)).toHaveText(upload.heading);
});
