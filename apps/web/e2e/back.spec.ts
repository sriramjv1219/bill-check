import { wording } from "@bill-check/core";
import {
  button,
  discard,
  expect,
  heading,
  laterReload,
  openUpload,
  test,
} from "./support";

// Playwright normally turns off the browser's memory of whole pages. Families have it on.
test.use({
  launchOptions: [
    async ({ launchOptions }, use) =>
      use({
        ...launchOptions,
        ignoreDefaultArgs: ["--disable-back-forward-cache"],
      }),
    { scope: "worker" },
  ],
});

const { consent, ended, start, upload } = wording;

test("S8.4 S10.4 Back to a page the browser kept whole shows nothing of an erased check", async ({
  page,
}) => {
  // Chrome drops a kept page that gets a message from another page. Other browsers may not.
  await page.addInitScript(() => {
    BroadcastChannel.prototype.postMessage = () => {};
  });
  await openUpload(page);
  await page.goto("/");
  await discard(page);
  await expect(page.getByText(wording.erased)).toBeVisible();
  // The page of the check is one step back, with its answers still in its memory.
  await page.goBack({ waitUntil: "commit" });
  await expect(heading(page)).toHaveText(consent.heading);
  await expect(page.getByRole("radio", { checked: true })).toHaveCount(0);
  await expect(page.getByRole("checkbox", { checked: true })).toHaveCount(0);
});

test("Back from another page brings the check back", async ({ page }) => {
  await openUpload(page);
  await page.goto("/no-such-page");
  await expect(heading(page)).toHaveText(wording.notFound.heading);
  await page.goBack({ waitUntil: "commit" });
  await expect(heading(page)).toHaveText(upload.heading);
});

test("S10.4 Back after the session ended leads to a new check, never the old one", async ({
  page,
}) => {
  await page.goto("/");
  await openUpload(page);
  await laterReload(page);
  await expect(heading(page)).toHaveText(ended.heading);
  await page.goBack({ waitUntil: "commit" });
  await expect(heading(page)).toHaveText(start.heading);
  await page.getByRole("link", { name: start.begin }).click();
  await expect(heading(page)).toHaveText(consent.heading);
  await expect(page.getByRole("radio", { checked: true })).toHaveCount(0);
});

test("leaving a page at once does not block the storage of the next one", async ({
  page,
}) => {
  await openUpload(page);
  for (let i = 0; i < 10; i++)
    for (const address of ["/", "/no-such-page", "/check"])
      await page.goto(address, { waitUntil: "domcontentloaded" });
  await expect(heading(page)).toHaveText(upload.heading);
  await button(page, wording.back).click();
  await expect(heading(page)).toHaveText(wording.moment.heading);
});
