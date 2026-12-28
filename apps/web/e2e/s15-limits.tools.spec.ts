import type { Page } from "@playwright/test";
import { wording } from "@bill-check/core";
import { padded, png, type MadeUp } from "./made-up-files";
import { addPages, expect, openUpload, test } from "./support";

const { upload } = wording;
const { refused } = upload;

const rows = (page: Page) => page.getByRole("listitem").locator("img");
const message = (page: Page) => page.getByRole("main").getByRole("alert");
const add = (page: Page, files: MadeUp[]) =>
  addPages(page, upload.choosePhotos, files);

/** Whether every added page is still there after a reload. */
const kept = async (page: Page, count: number) => {
  await expect(rows(page)).toHaveCount(count);
  await page.reload();
  await expect(rows(page)).toHaveCount(count);
  await expect(message(page)).toHaveCount(0);
};

test("S15.1 S15.7 file 20 is added, and file 21 is refused", async ({
  page,
}) => {
  await openUpload(page);
  await add(
    page,
    Array.from({ length: 19 }, (_, i) => png(`${i}.png`)),
  );
  await expect(rows(page)).toHaveCount(19);
  await add(page, [png("a.png"), png("b.png")]);
  await expect(message(page)).toHaveText(refused.files);
  await kept(page, 20);
});

test("S15.2 a file of 25 MB is added, and one byte more is refused", async ({
  page,
}) => {
  const most = 25 * 1024 * 1024;
  await openUpload(page);
  await add(page, [padded(png("just right.png"), most)]);
  await expect(rows(page)).toHaveCount(1);
  await add(page, [padded(png("large.png"), most + 1)]);
  await expect(message(page)).toHaveText(`large.png${refused.size}`);
  await kept(page, 1);
});

test("S15.4 a photo of 60 million pixels is added, and a larger one is refused", async ({
  page,
}) => {
  test.slow();
  await openUpload(page);
  await add(page, [
    png("large.png", undefined, 10_001, 6_000),
    png("just right.png", undefined, 10_000, 6_000),
  ]);
  await expect(message(page)).toHaveText(`large.png${refused.pixels}`, {
    timeout: 20_000,
  });
  await kept(page, 1);
});

test("S15.5 the first bytes decide what a file is, not its name", async ({
  page,
}) => {
  await openUpload(page);
  const text = { ...png("bill.png"), buffer: Buffer.from("only text") };
  const photo = { ...png("photo.txt"), mimeType: "text/plain" };
  await add(page, [text, photo]);
  await expect(message(page)).toHaveText(`bill.png${refused.kind}`);
  await kept(page, 1);
});

test("S15.6 when the phone is full, the family is told and keeps what was added", async ({
  page,
  baseURL,
}) => {
  // Before the first save, because Chrome remembers for a while how much room there is.
  const chrome = await page.context().newCDPSession(page);
  await chrome.send("Storage.overrideQuotaForOrigin", {
    origin: baseURL!,
    quotaSize: 1_000_000,
  });
  await openUpload(page);
  await add(page, [png("one.png")]);
  await expect(rows(page)).toHaveCount(1);
  await add(page, [padded(png("two.png"), 5_000_000)]);
  await expect(message(page)).toHaveText(`two.png${refused.space}`);
  await kept(page, 1);
});
