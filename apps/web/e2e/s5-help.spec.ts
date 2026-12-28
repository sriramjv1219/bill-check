import type { Page } from "@playwright/test";
import { wording } from "@bill-check/core";
import {
  answerConsent,
  button,
  discard as discardEverything,
  expect,
  heading,
  openMoment,
  openUpload,
  screens,
  stored,
  storedWithoutTime,
  test,
} from "./support";

const { back, close, consent, declined, discard, menu, moment, start, upload } =
  wording;
const progress = wording.progress;

const steps: [string, string][] = [
  ["Consent", progress.before],
  ["Declined", progress.before],
  ["Moment", progress.before],
  ["Add the bill", progress.upload],
];
for (const [screen, sentence] of steps)
  test(`S5.1 S5.2 ${screen} says "${sentence}"`, async ({ page }) => {
    await screens[screen]!(page);
    await expect(page.getByText(sentence, { exact: true })).toBeInViewport({
      ratio: 1,
    });
  });

const plain = Object.keys(screens).filter(
  (name) => !/Menu|How|question|warning/.test(name),
);
for (const name of plain)
  test(`S5.3 S5.5 the Menu works on ${name}, by touch and by keyboard`, async ({
    page,
  }) => {
    await screens[name]!(page);
    const before = await heading(page).innerText();
    const opener = button(page, menu.title);
    for (const how of ["touch", "keyboard"]) {
      if (how === "touch") await opener.click();
      else await opener.press("Enter");
      const box = page.getByRole("dialog", { name: menu.title });
      await expect(box.getByRole("button")).toHaveText([
        menu.howThisWorks.title,
        discard.action,
        close,
      ]);
      if (how === "touch") await button(page, close).click();
      else await page.keyboard.press("Escape");
      await expect(page.getByRole("dialog")).toHaveCount(0);
      await expect(opener).toBeFocused();
      await expect(heading(page)).toHaveText(before);
    }
  });

test("S5.4 How this works can be read, and is announced", async ({ page }) => {
  await page.goto("/");
  await button(page, menu.title).press("Enter");
  await button(page, menu.howThisWorks.title).press("Enter");
  const box = page.getByRole("dialog", { name: menu.howThisWorks.title });
  await expect(box).toContainText(menu.howThisWorks.text);
  await expect(
    box.getByRole("heading", { name: menu.howThisWorks.title }),
  ).toBeFocused();
  await page.keyboard.press("Tab");
  await expect(button(page, close)).toBeFocused();
  await page.keyboard.press("Enter");
  await expect(button(page, menu.title)).toBeFocused();
});

test("S5.5 answers are unchanged after opening and closing the Menu", async ({
  page,
}) => {
  await answerConsent(page, "minor");
  for (const inside of [null, menu.howThisWorks.title, discard.action]) {
    await button(page, menu.title).click();
    if (inside) await button(page, inside).click();
    await page.keyboard.press("Escape");
    await expect(page.getByRole("dialog")).toHaveCount(0);
    await expect(page.getByRole("radio", { checked: true })).toHaveCount(1);
    await expect(page.getByRole("checkbox", { checked: true })).toHaveCount(2);
  }
});

test("S5.5 S8.2 Keep going closes the question and changes nothing", async ({
  page,
}) => {
  await openUpload(page);
  const before = await storedWithoutTime(page);
  await button(page, menu.title).click();
  await button(page, discard.action).click();
  await button(page, discard.keep).click();
  await expect(page.getByRole("dialog")).toHaveCount(0);
  await expect(heading(page)).toHaveText(upload.heading);
  expect(await storedWithoutTime(page)).toEqual(before);
});

/** The new heading is selected, so a screen reader reads it, and the page's title says the same. */
const expectAnnounced = async (page: Page, text: string) => {
  await expect(heading(page)).toHaveText(text);
  await expect(heading(page)).toBeFocused();
  await expect(page).toHaveTitle(
    text === start.heading ? "Bill Check" : `${text} | Bill Check`,
  );
  expect(await page.evaluate(() => scrollY)).toBe(0);
};

test("S5.6 every new screen is announced", async ({ page }) => {
  await page.goto("/");
  await page.getByRole("link", { name: start.begin }).click();
  await expectAnnounced(page, consent.heading);
  await button(page, consent.decline).click();
  await expectAnnounced(page, declined.heading);
  await page.getByRole("link", { name: declined.back }).click();
  await expectAnnounced(page, start.heading);
  await answerConsent(page);
  await button(page, consent.agree).click();
  await expectAnnounced(page, moment.heading);
  await button(page, moment.choices.paid).click();
  await expectAnnounced(page, upload.heading);
  await button(page, back).click();
  await expectAnnounced(page, moment.heading);

  // Leaving with the browser's Back button, and returning.
  await page.goto("/");
  await page.getByRole("link", { name: start.begin }).click();
  await expectAnnounced(page, moment.heading);
  await page.goBack();
  await expectAnnounced(page, start.heading);
  await page.getByRole("link", { name: start.begin }).click();
  await expectAnnounced(page, moment.heading);
  await expect(page.locator("next-route-announcer [aria-live]")).not.toHaveText(
    /Before you add/,
  );
});

test("S5.7 Back keeps the answers, all the way to Consent and forward again", async ({
  page,
}) => {
  await openUpload(page, "minor");
  await button(page, back).click();
  await expect(heading(page)).toHaveText(moment.heading);
  const chosen = button(page, moment.choices.discharge);
  await expect(chosen).toHaveAttribute("aria-pressed", "true");
  await expect(chosen.locator("svg")).toBeVisible(); // not by colour alone
  await button(page, back).click();
  await expect(heading(page)).toHaveText(consent.heading);
  await expect(
    page.getByRole("radio", { name: consent.relationships.minor }),
  ).toBeChecked();
  await expect(page.getByRole("checkbox", { checked: true })).toHaveCount(2);
  await button(page, consent.agree).click();
  await expect(chosen).toHaveAttribute("aria-pressed", "true");
});

test("S5.8 saying no after agreeing erases everything saved", async ({
  page,
}) => {
  await openMoment(page, "adult");
  await button(page, back).click();
  await button(page, consent.decline).click();
  await expect(heading(page)).toHaveText(declined.heading);
  const all = await stored(page);
  expect(all["bill-check checks"]).toEqual([]);
  expect(all.sessionStorage).toEqual({});
  await button(page, declined.readAgain).click();
  await expect(page.getByRole("radio", { checked: true })).toHaveCount(0);
});

test("S5.7 when the saved check is gone, agreeing again opens Start, which says so in view", async ({
  page,
}) => {
  await openMoment(page);
  await button(page, back).click();
  await expect(heading(page)).toHaveText(consent.heading);
  await page.evaluate(async () => {
    await new Promise((done) => {
      indexedDB.deleteDatabase("bill-check").onsuccess = done;
    });
    scrollTo(0, document.body.scrollHeight);
  });
  await button(page, consent.agree).click();
  await expect(page).toHaveURL("/");
  await expect(page.getByText(wording.erased)).toBeInViewport({ ratio: 1 });
});

test("S5.3 the page for an unexpected failure has the Menu, and discarding works there", async ({
  page,
  watch,
}) => {
  // Makes the Moment screen fail while it is drawn.
  await page.addInitScript(() => {
    const real = Object.entries;
    Object.entries = ((value: object) => {
      if (
        localStorage.getItem("crash") &&
        value &&
        "discharge" in Object(value)
      )
        throw new Error("made-up failure");
      return real(value);
    }) as typeof Object.entries;
  });
  await openMoment(page);
  await page.evaluate(() => localStorage.setItem("crash", "yes"));
  await page.reload();
  await expect(heading(page)).toHaveText(wording.failed.heading);
  await expect(button(page, wording.failed.again)).toBeVisible();
  await discardEverything(page);
  await expect(page).toHaveURL("/");
  await expect(page.getByText(wording.erased)).toBeVisible();
  expect((await stored(page))["bill-check checks"]).toEqual([]);
  // The made-up failure is reported in the console, and nothing else is.
  expect(
    watch.errors.filter((text) => !text.includes("made-up failure")),
  ).toEqual([]);
  watch.errors.length = 0;
});
