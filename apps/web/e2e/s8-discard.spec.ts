import type { Page } from "@playwright/test";
import { wording } from "@bill-check/core";
import {
  button,
  discard,
  expect,
  heading,
  nothingStored,
  openMoment,
  openUpload,
  screens,
  stored,
  storedWithoutTime,
  test,
} from "./support";

const { consent, discard: words, menu, moment, start, upload } = wording;

/**
 * Makes erasing fail until allowed again, also on the pages that open next. The first try empties the
 * storage, and a later one deletes check by check, so both have to fail.
 */
const breakErasing = () => {
  const { clear, delete: remove } = IDBObjectStore.prototype;
  const refuseUnlessAllowed = () => {
    if (!localStorage.getItem("allow")) throw new Error("made-up failure");
  };
  IDBObjectStore.prototype.clear = function () {
    refuseUnlessAllowed();
    return clear.call(this);
  };
  IDBObjectStore.prototype.delete = function (key) {
    refuseUnlessAllowed();
    return remove.call(this, key);
  };
};

const boxes = [
  "the idle warning",
  "the open Menu",
  "How this works",
  "the question before discarding",
];
/** Nothing is saved on these screens yet, so discarding there must not create any storage. */
const beforeAgreeing = [
  "Start",
  "Consent",
  "Consent with a message",
  "Consent in a browser that cannot lock",
  "Declined",
];
for (const [name, open] of Object.entries(screens))
  if (!boxes.includes(name) && name !== "the unknown page")
    test(`S8.1 S8.3 ${name}: discarding takes 3 taps and leaves nothing`, async ({
      page,
    }) => {
      await open(page);
      await button(page, menu.title).click();
      await button(page, words.action).click();
      const question = page.getByRole("dialog", { name: words.question });
      await expect(question).toContainText(words.warning);
      await question.getByRole("button", { name: words.action }).click();
      await expect(page).toHaveURL("/");
      await expect(heading(page)).toHaveText(start.heading);
      await expect(page.getByText(wording.erased)).toBeInViewport();
      await expect(page.getByRole("dialog")).toHaveCount(0);
      const { caches, ...left } = await stored(page);
      // The reading tools stay for the next visit, because they hold nothing about the bill (S21.6). Only a photo
      // brings them.
      const tools = name.includes("with pages") ? ["bill-check-readers"] : [];
      expect(caches).toEqual(tools);
      expect({ ...left, caches: [] }).toEqual({
        ...nothingStored,
        ...(!beforeAgreeing.includes(name) && {
          "bill-check checks": [],
          "bill-check files": [],
          "bill-check pages": [],
          "bill-check readings": [],
        }),
      });
    });

test("S8.2 Keep going erases nothing and stays on the screen", async ({
  page,
}) => {
  await openUpload(page);
  const before = await storedWithoutTime(page);
  await button(page, menu.title).click();
  await button(page, words.action).click();
  await button(page, words.keep).click();
  await expect(page.getByRole("dialog")).toHaveCount(0);
  await expect(heading(page)).toHaveText(upload.heading);
  expect(await storedWithoutTime(page)).toEqual(before);
});

test("S8.4 after discarding, a reload and Back show no answers", async ({
  page,
}) => {
  await page.goto("/");
  await page.getByRole("link", { name: start.begin }).click();
  await page.getByText(consent.relationships.passed).click();
  await page.getByText(consent.agreement).click();
  await button(page, consent.agree).click();
  await expect(heading(page)).toHaveText(moment.headingAfterDeath);
  await discard(page);
  await expect(page.getByText(wording.erased)).toBeVisible();

  await page.reload();
  await expect(heading(page)).toHaveText(start.heading);
  await expect(page.getByText(wording.erased)).toHaveCount(0);
  await page.goBack();
  await expect(heading(page)).toHaveText(start.heading);
  await page.getByRole("link", { name: start.begin }).click();
  await expect(heading(page)).toHaveText(consent.heading);
  await expect(page.getByRole("radio", { checked: true })).toHaveCount(0);
  await expect(page.getByRole("checkbox", { checked: true })).toHaveCount(0);
});

test("S8.5 a check in another tab is erased too, and that tab returns to Start", async ({
  page,
  context,
}) => {
  await openUpload(page);
  const other = await context.newPage();
  await openMoment(other);
  await discard(page);
  for (const tab of [page, other]) {
    await expect(heading(tab)).toHaveText(start.heading);
    await expect(tab.getByText(wording.erased)).toBeVisible();
    expect(await stored(tab)).toMatchObject({
      sessionStorage: {},
      "bill-check checks": [],
      "bill-check files": [],
      "bill-check pages": [],
    });
  }
});

test("S8.6 when erasing fails, Start says so, and trying again works", async ({
  page,
}) => {
  await page.addInitScript(breakErasing);
  await openUpload(page);
  await discard(page);
  await expect(heading(page)).toHaveText(start.heading);
  await expect(page.getByText(wording.notErased)).toBeInViewport();
  await expect(page.getByText(wording.erased)).toHaveCount(0);
  const all = await stored(page);
  // The bill cannot be read any more, because its key went first.
  expect(Object.keys(all.sessionStorage as object)).toEqual([
    "bill-check-leaving",
  ]);

  await discard(page);
  await expect(page.getByText(wording.notErased)).toBeVisible();
  await page.evaluate(() => localStorage.setItem("allow", "yes"));
  await discard(page);
  await expect(page.getByText(wording.erased)).toBeVisible();
  expect((await stored(page))["bill-check checks"]).toEqual([]);
});

test("S3.2 S8.6 after a failed discard, saying no does not claim that nothing was kept", async ({
  page,
}) => {
  await page.addInitScript(breakErasing);
  await openUpload(page);
  await discard(page);
  await expect(page.getByText(wording.notErased)).toBeVisible();
  await page.getByRole("link", { name: start.begin }).click();
  await button(page, consent.decline).click();
  await expect(page.getByRole("main").getByRole("alert")).toHaveText(
    wording.notErased,
  );
  await expect(heading(page)).toHaveText(consent.heading);
  await page.evaluate(() => localStorage.setItem("allow", "yes"));
  await button(page, consent.decline).click();
  await expect(heading(page)).toHaveText(wording.declined.heading);
  expect((await stored(page))["bill-check checks"]).toEqual([]);
});

test("S8.5 S12.4 a tab that hears of it late does not erase a newer check, and says so", async ({
  page,
  context,
}) => {
  // A sleeping tab gets its messages when it wakes.
  await page.addInitScript(() => {
    Object.defineProperty(BroadcastChannel.prototype, "onmessage", {
      set(this: BroadcastChannel, hear: (event: MessageEvent) => void) {
        this.addEventListener("message", (event) =>
          Object.assign(window, { wake: () => hear(event) }),
        );
      },
    });
  });
  await openUpload(page);
  const other = await context.newPage();
  await other.goto("/");
  await discard(other);
  await expect(other.getByText(wording.erased)).toBeVisible();
  await openMoment(other);
  await page.waitForFunction(() => "wake" in window);
  await page.evaluate(() => (window as unknown as { wake(): void }).wake());
  await expect(page.getByText(wording.checkErased)).toBeVisible();
  expect((await stored(other))["bill-check checks"]).toHaveLength(1);
  await button(other, moment.choices.paid).click();
  await expect(heading(other)).toHaveText(upload.heading);
});

test("S8.5 S12.4 trying again after a failed discard leaves a newer check alone, and says so", async ({
  page,
  context,
}) => {
  await page.addInitScript(breakErasing);
  await openUpload(page);
  await discard(page);
  await expect(page.getByText(wording.notErased)).toBeVisible();
  const other = await context.newPage();
  await openMoment(other);
  await page.evaluate(() => localStorage.setItem("allow", "yes"));
  await page.reload();
  await expect(page.getByText(wording.checkErased)).toBeVisible();
  expect((await stored(other))["bill-check checks"]).toHaveLength(1);
  await button(other, moment.choices.paid).click();
  await expect(heading(other)).toHaveText(upload.heading);
});

/** As when the browser had unloaded or frozen the tab: no message reaches it. */
const hearNothing = () => {
  Object.defineProperty(BroadcastChannel.prototype, "onmessage", { set() {} });
};

for (const [name, meet] of [
  ["after a reload", (page: Page) => page.reload()],
  [
    "at the next tap",
    (page: Page) => button(page, moment.choices.paid).click(),
  ],
] as const)
  test(`S8.5 a tab that did not hear of a discard says ${name} that it was erased`, async ({
    page,
    context,
  }) => {
    await page.addInitScript(hearNothing);
    await openMoment(page);
    const other = await context.newPage();
    await other.goto("/");
    await discard(other);
    await expect(other.getByText(wording.erased)).toBeVisible();
    await meet(page);
    await expect(page).toHaveURL("/");
    await expect(heading(page)).toHaveText(start.heading);
    await expect(page.getByText(wording.erased)).toBeVisible();
    expect((await stored(page)).sessionStorage).toEqual({});
  });

test("S8.5 S8.6 trying again after a failed discard erases a check from before it, although used since", async ({
  page,
  context,
}) => {
  await page.addInitScript(hearNothing);
  await openMoment(page);
  const other = await context.newPage();
  await other.addInitScript(breakErasing);
  await openUpload(other);
  await discard(other);
  await expect(other.getByText(wording.notErased)).toBeVisible();
  await button(page, moment.choices.paid).click();
  await expect(heading(page)).toHaveText(upload.heading);
  await page.evaluate(() => localStorage.setItem("allow", "yes"));
  await other.reload();
  await expect(other.getByText(wording.erased)).toBeVisible();
  expect((await stored(other))["bill-check checks"]).toEqual([]);
});
