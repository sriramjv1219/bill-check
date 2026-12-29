import type { Page } from "@playwright/test";
import { say, wording } from "@bill-check/core";
import { blue, green, look, png, red, sidewaysPhoto } from "./made-up-files";
import { addPages, button, expect, openUpload, test } from "./support";

const { upload } = wording;

const names = (page: Page) =>
  page.getByRole("listitem").locator("p:first-child");
const pictures = (page: Page) => page.getByRole("list").locator("img");

test("S13.1 S13.2 every way to add pages is there, with the limits and the advice", async ({
  page,
}) => {
  await openUpload(page);
  for (const [name, camera] of [
    [upload.takePhotos, true],
    [upload.choosePhotos, false],
    [upload.choosePdf, false],
  ] as const) {
    const opened = page.waitForEvent("filechooser");
    await button(page, name).click();
    const chooser = await opened;
    expect(chooser.isMultiple()).toBe(!camera);
    expect(await chooser.element().getAttribute("capture")).toBe(
      camera ? "environment" : null,
    );
  }
  await expect(page.getByText(upload.limits)).toBeVisible();

  const [tip] = upload.tips.list;
  await expect(page.getByText(tip)).toBeHidden();
  await page.getByText(upload.tips.title).click();
  await expect(page.getByText(tip)).toBeVisible();
  await page.getByText(upload.whatsApp.title).press("Enter");
  await expect(page.getByText(upload.whatsApp.text)).toBeVisible();
});

test("S13.3 S17.4 20 photos added one after another are all there, in order, after a reload", async ({
  page,
}) => {
  test.slow();
  await openUpload(page);
  const colors = [red, green, blue];
  for (let i = 0; i < 20; i++) {
    await addPages(page, upload.takePhotos, [
      png("image.png", colors[i % 3], 300, 400),
    ]);
    await expect(names(page)).toHaveCount(i + 1);
  }
  await page.reload();
  await expect(names(page)).toHaveText(
    Array.from({ length: 20 }, (_, i) => say.page(i + 1)),
  );
  for (const [i, picture] of (await pictures(page).all()).entries())
    expect((await picture.evaluate(look)).top).toBe(
      ["red", "green", "blue"][i % 3],
    );
});

test("S13.4 a photo is locked and saved before the camera can be opened again", async ({
  page,
}) => {
  await openUpload(page);
  await page.waitForFunction(() => window.testTools);
  // Locking waits until the test lets it go on.
  await page.evaluate(() => {
    const ready = new Promise((done) => addEventListener("go on", done));
    const { encrypt } = SubtleCrypto.prototype;
    SubtleCrypto.prototype.encrypt = async function (...all) {
      await ready;
      return encrypt.apply(this, all);
    };
  });
  await addPages(page, upload.takePhotos, [png("image.png")]);
  await expect(page.getByRole("status")).toHaveText(upload.adding);
  const camera = button(page, upload.takePhotos);
  await expect(camera).toBeDisabled();
  await expect(names(page)).toHaveCount(0);
  await page.evaluate(() => dispatchEvent(new Event("go on")));
  await expect(names(page)).toHaveCount(1);
  await expect(camera).toBeEnabled();
  await page.reload();
  await expect(names(page)).toHaveCount(1);
});

test("S13.5 a photo taken sideways is shown the right way up", async ({
  page,
}) => {
  await openUpload(page);
  await addPages(page, upload.choosePhotos, [await sidewaysPhoto(page)]);
  await expect(pictures(page)).toHaveCount(1);
  const seen = await pictures(page).evaluate(look);
  expect(seen).toMatchObject({ top: "red", bottom: "blue" });
  expect(seen.height).toBeGreaterThan(seen.width);
});

test("S13.6 a picture made to be sent has no location or other hidden data", async ({
  page,
}) => {
  await openUpload(page);
  await page.waitForFunction(() => window.testTools);
  const photo = await sidewaysPhoto(page, 2400, 1800);
  for (const word of ["Exif", "MadeUpPhone"])
    expect(photo.buffer.toString("latin1")).toContain(word);
  const [text, seen] = await page.evaluate(
    async (bytes) => {
      const picture = new Blob([new Uint8Array(bytes)]);
      const made = await window.testTools!.redraw(picture, 2000);
      const image = new Image();
      image.src = URL.createObjectURL(new Blob([made]));
      await image.decode();
      return [
        new TextDecoder("latin1").decode(made),
        { width: image.naturalWidth, height: image.naturalHeight },
      ] as const;
    },
    [...photo.buffer],
  );
  expect(seen).toEqual({ width: 1500, height: 2000 });
  for (const word of ["Exif", "MadeUpPhone", "http://ns.adobe.com"])
    expect(text).not.toContain(word);
});

test("S14.4 S15.7 a damaged photo is named and refused, and the others are added", async ({
  page,
}) => {
  await openUpload(page);
  const damaged = png("damaged.png");
  damaged.buffer.fill(0, 20);
  // Its start is fine, so the browser says that it opened, and then draws nothing.
  const blank = png("blank.png", undefined, 600, 800);
  blank.buffer.fill(7, 60, 100);
  await addPages(page, upload.choosePhotos, [
    png("one.png"),
    damaged,
    blank,
    png("two.png"),
  ]);
  await expect(names(page)).toHaveCount(2);
  const message = page.getByRole("main").getByRole("alert");
  await expect(message).toContainText("damaged.png, blank.png");
  await expect(message).toContainText(upload.refused.open);
});
