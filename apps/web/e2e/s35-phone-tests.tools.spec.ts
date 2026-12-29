import { readFileSync } from "node:fs";
import { wording } from "@bill-check/core";
import type { Page } from "@playwright/test";
import type { Results } from "@/lib/phone-tests/storage";
import { addPages, button, expect, heading, test } from "./support";
import { billFile } from "./bills";
import { png } from "./made-up-files";

// The page for the tests on a real phone. Here it only has to work: the figures that count come from phones.

const { consent, moment, upload, firstLook } = wording;
const bar = "#phone-test-bar";

test.use({ actionTimeout: 10_000 });

const results = (page: Page) =>
  page.evaluate(
    () => JSON.parse(localStorage.getItem("phone-tests") ?? "{}") as Results,
  );

/** Taps Start on the test page, then goes through the app up to "Add every page of the bill". */
async function begin(page: Page, name: string) {
  await page.goto("/phone-test");
  await button(page, `Start: ${name}`).click();
  await expect(heading(page)).toHaveText(wording.start.heading);
  await page.getByRole("link", { name: wording.start.begin }).click();
  await page.getByText(consent.relationships.self).click();
  await page.getByText(consent.agreement).click();
  await button(page, consent.agree).click();
  await button(page, moment.choices.discharge).click();
  await expect(heading(page)).toHaveText(upload.heading);
}

const finish = async (page: Page) => {
  await page.locator(bar).getByRole("button", { name: "Finish" }).click();
  await expect(heading(page)).toHaveText("Phone tests");
};

test("S35.1 five made-up pages are read with 1 thread and with 4", async ({
  page,
}, { project }) => {
  test.skip(project.name.startsWith("desktop"), "once in a run is enough");
  test.setTimeout(120_000);
  await page.goto("/phone-test");
  await expect(page.getByText("Nothing was measured yet.")).toBeVisible();
  await button(page, "Start: Speed").click();
  await expect(
    page.getByRole("heading", { name: "Speed, 4 threads" }),
  ).toBeVisible({ timeout: 110_000 });
  const { speed } = await results(page);
  expect(speed.map(({ threads, problem }) => [threads, problem])).toEqual([
    [1, null],
    [4, null],
  ]);
  for (const { threads, pages, memory } of speed) {
    expect(pages).toHaveLength(5);
    // How well they are read is measured elsewhere. This only shows that both readers ran.
    for (const { right } of pages) expect(right).toBeGreaterThan(20);
    if (threads === 1) expect(memory).toBeGreaterThan(0);
  }
});

test("S35.1 a photo is read in each of the 4 ways, with the same result", async ({
  page,
}, { project }) => {
  test.skip(project.name.startsWith("desktop"), "once in a run is enough");
  test.setTimeout(90_000);
  await page.goto("/phone-test");
  await page
    .getByLabel("Photos for: Faster ways")
    .setInputFiles([billFile("bill-004-page-01.jpg")]);
  await expect(button(page, "Start: Speed")).toBeDisabled();
  await expect(
    page.getByRole("heading", {
      name: "Faster ways, 4 threads, both readers at once",
    }),
  ).toBeVisible({ timeout: 80_000 });
  const { speed } = await results(page);
  expect(
    speed.map(({ threads, together, problem }) => [threads, together, problem]),
  ).toEqual([
    [1, false, null],
    [4, false, null],
    [1, true, null],
    [4, true, null],
  ]);
  const found = speed.map(({ pages }) => pages.map(({ right }) => right));
  expect(found[0]![0]).toBeGreaterThan(5);
  for (const one of found) expect(one).toEqual(found[0]);
});

for (const [name, pages, asPhoto] of [
  ["PDF bill", 10, 0],
  ["Scanned PDF", 3, 3],
] as const)
  test(`S35 a made-up PDF is made, read and timed: ${name}`, async ({ page }, {
    project,
  }) => {
    test.skip(project.name.startsWith("desktop"), "once in a run is enough");
    test.setTimeout(90_000);
    await begin(page, name);
    await button(page, "Add made-up PDF").click();
    await expect(button(page, "Add made-up PDF")).toBeHidden({
      timeout: 30_000,
    });
    await button(page, upload.read).click();
    await expect(heading(page)).toHaveText(firstLook.heading, {
      timeout: 60_000,
    });
    await expect(page.getByText("Made-up Test Hospital")).toBeVisible();
    await finish(page);
    for (const line of [
      `Pages with something read: ${pages} of ${pages}`,
      `Read as a photo: ${asPhoto},`,
      "Opening and saving the PDF: ",
    ])
      await expect(page.locator("p", { hasText: line })).toBeVisible();
  });

test("S35.2 a reload is counted, and the photos are still there", async ({
  page,
}) => {
  await begin(page, "Camera, 10 times");
  for (let i = 1; i <= 10; i++) {
    await addPages(page, upload.takePhotos, [png(`photo-${i}.png`)]);
    await expect(page.getByRole("listitem").locator("img")).toHaveCount(i);
  }
  await page.reload();
  await expect(page.getByRole("listitem").locator("img")).toHaveCount(10);
  await finish(page);
  await expect(page.getByText("PASSED").first()).toBeVisible();
  await expect(page.getByText("NOT PASSED")).toHaveCount(0);
  await expect(
    page.getByText("Times the page was opened again: 1", { exact: true }),
  ).toBeVisible();
});

test("S35.6 on a slow connection, made-up pages are read and the wait is measured", async ({
  page,
}, { project }) => {
  test.skip(project.name.startsWith("desktop"), "once in a run is enough");
  test.setTimeout(90_000);
  await page.goto("/phone-test");
  await page.evaluate(() =>
    localStorage.setItem("phone-tests", JSON.stringify({ faster: 10 })),
  );
  await begin(page, "Slow connection");
  await button(page, "Add made-up pages").click();
  await expect(page.getByRole("listitem").locator("img")).toHaveCount(2, {
    timeout: 30_000,
  });
  await button(page, upload.read).click();
  await expect(heading(page)).toHaveText(firstLook.heading, {
    timeout: 60_000,
  });
  await expect(page.getByText("Made-up Test Hospital")).toBeVisible();
  await finish(page);
  const { done } = await results(page);
  const run = done[0]!;
  expect(run.madeUp).toBe(true);
  const [from, to] = run.events.filter(({ is }) => is === "tools");
  // About 100 seconds on 3G, so 10 here. A part arrives before "Read my bill".
  expect(to!.at - from!.at).toBeGreaterThan(4000);
  expect(run.quiet.tools).toBeGreaterThan(0);
  expect(run.events.filter(({ is }) => is === "page")).toHaveLength(2);
  expect(run.memory).toBeGreaterThan(0);
});

test("S35 nothing of a bill is in the results, and none are sent", async ({
  page,
}) => {
  await begin(page, "10 pages");
  await addPages(page, upload.choosePhotos, [png("my-private-name.png")]);
  await expect(page.getByRole("listitem").locator("img")).toHaveCount(1);
  await finish(page);
  const text = JSON.stringify(await results(page));
  expect(text).not.toContain("my-private-name");
  // The usual watch of every test makes sure that nothing went to another website, and that nothing was sent.
  await button(page, "Erase these results").click();
  await expect(page.getByText("Nothing was measured yet.")).toBeVisible();
});

test("S35 a finished test stays finished, and its bill is gone", async ({
  page,
}) => {
  await begin(page, "20 pages");
  await addPages(page, upload.choosePhotos, [png("one.png")]);
  await expect(page.getByRole("listitem").locator("img")).toHaveCount(1);
  await finish(page);
  expect(await results(page)).toMatchObject({ current: null, done: [{}] });
  await page.goto("/check");
  await expect(heading(page)).toHaveText(consent.heading);
  await expect(page.locator(bar)).toHaveCount(0);
  expect((await results(page)).current).toBeNull();
});

test("S35 a test that was not finished is shown, and can go on or be ended", async ({
  page,
}) => {
  await begin(page, "Camera, 10 times");
  await addPages(page, upload.takePhotos, [png("one.png")]);
  await expect(page.getByRole("listitem").locator("img")).toHaveCount(1);
  await page.goto("/phone-test");
  await expect(page.getByText("Still on: Camera, 10 times")).toBeVisible();
  await expect(button(page, "Start: Speed")).toBeDisabled();
  await button(page, "Go on with it").click();
  await expect(page.getByRole("listitem").locator("img")).toHaveCount(1);
  await page.goto("/phone-test");
  await button(page, "End it and show its result").click();
  await expect(
    page.getByRole("heading", { name: "Camera, 10 times" }),
  ).toHaveCount(2); // the card, and the result
  await expect(page.getByText("Still on:")).toHaveCount(0);
});

test("S35 made-up pages go on from where the phone stopped", async ({ page }, {
  project,
}) => {
  test.skip(project.name.startsWith("desktop"), "once in a run is enough");
  test.setTimeout(60_000);
  await begin(page, "Slow connection");
  const photos = page.getByRole("listitem").locator("img");
  await page.evaluate(() => {
    const draw = HTMLCanvasElement.prototype.toBlob;
    let large = 0;
    HTMLCanvasElement.prototype.toBlob = function (done, ...rest) {
      // The phone has no memory left for the second page.
      if (this.height === 4000 && ++large === 2) return done(null);
      return draw.call(this, done, ...rest);
    };
  });
  await button(page, "Add made-up pages").click();
  await expect(page.getByText("Page 2 failed. Try again")).toBeVisible({
    timeout: 20_000,
  });
  await page.reload();
  await expect(photos).toHaveCount(1);
  await button(page, "Add made-up pages").click();
  await expect(photos).toHaveCount(2, { timeout: 20_000 });
  await expect(button(page, "Add made-up pages")).toBeHidden();
});

test("S35 the helper file for threads is only used by the phone tests", () => {
  const live = readFileSync(".next/routes-manifest.json", "utf8");
  expect(live).not.toMatch(/Cross-Origin|phone-test/);
});
