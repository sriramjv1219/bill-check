import type { Page } from "@playwright/test";
import { say, wording } from "@bill-check/core";
import { pdf, png } from "./made-up-files";
import { addPages, button, expect, heading, openUpload, test } from "./support";

const { upload } = wording;

const rows = (page: Page) => page.getByRole("listitem");
const message = (page: Page) => page.getByRole("main").getByRole("alert");

test("S14.1 S14.2 S17.1 PDFs and photos stay in the order they were added", async ({
  page,
}) => {
  await openUpload(page);
  await addPages(page, upload.choosePdf, [pdf("ward bill.pdf", 3)]);
  await expect(page.getByText(say.pdfAdded(3))).toBeVisible();
  await addPages(page, upload.choosePhotos, [png("a.png")]);
  await addPages(page, upload.choosePdf, [
    pdf("pharmacy.pdf"),
    pdf("lab.pdf", 2),
  ]);
  const all = [
    `ward bill.pdf${say.pages(3)}`,
    say.page(4),
    `pharmacy.pdf${say.pages(1)}`,
    `lab.pdf${say.pages(2)}`,
  ];
  await expect(rows(page).locator("div")).toHaveText(all);
  await expect(page.getByText(say.pagesAdded(7))).toBeVisible();
  await page.reload();
  await expect(rows(page).locator("div")).toHaveText(all);
});

test("S14.3 S34.1 nothing inside a PDF runs or opens", async ({
  page,
  context,
}) => {
  await openUpload(page);
  const dialogs: string[] = [];
  page.on("dialog", (dialog) => {
    dialogs.push(dialog.message());
    void dialog.dismiss();
  });
  const script = (text: string) => `<</S/JavaScript/JS(${text})>>`;
  const link = "<</S/URI/URI(https://example.com/from-the-pdf)>>";
  await addPages(page, upload.choosePdf, [
    pdf("busy.pdf", 1, {
      more: `/OpenAction 4 0 R/Names<</JavaScript<</Names[(a) 4 0 R]>>/EmbeddedFiles<</Names[(b) 7 0 R]>>>>/AcroForm<</Fields[6 0 R]>>`,
      others: [
        script("app.alert('ran'); app.launchURL('https://example.com');"),
        `<</Type/Annot/Subtype/Link/Rect[0 0 595 842]/A${link}>>`,
        `<</Type/Annot/Subtype/Widget/FT/Tx/T(name)/Rect[0 0 99 99]/AA<</F ${script("app.alert(1)")}>>>>`,
        "<</Type/Filespec/F(attached.html)/UF(attached.html)/EF<</F 8 0 R>>>>",
        "<</Type/EmbeddedFile/Length 9>>\nstream\n<b>hi</b>\nendstream",
      ],
      page: `/Annots[5 0 R 6 0 R]/AA<</O${link}>>`,
    }),
  ]);
  await expect(rows(page)).toHaveCount(1);
  expect(dialogs).toEqual([]);
  expect(context.pages()).toHaveLength(1);
  await expect(page).toHaveURL("/check");
  await expect(page.locator("form, iframe, embed, object")).toHaveCount(0);
  // Every test also fails on a request to another website.
});

test("S14.4 S15.7 a damaged PDF is refused, and the pages before it stay", async ({
  page,
}) => {
  await openUpload(page);
  await addPages(page, upload.choosePhotos, [png("a.png")]);
  await expect(rows(page)).toHaveCount(1);
  const empty = pdf("empty.pdf", 0);
  const noise = pdf("noise.pdf");
  noise.buffer.fill(1, 20);
  await addPages(page, upload.choosePdf, [empty, noise, pdf("good.pdf")]);
  await expect(message(page)).toHaveText(
    `empty.pdf, noise.pdf${upload.refused.open}`,
  );
  await expect(rows(page)).toHaveCount(2);
  for (const label of [upload.takePhotos, upload.choosePdf])
    await expect(button(page, label)).toBeEnabled();
});

test("S15.3 page 60 is added, and a PDF that passes the limit is refused", async ({
  page,
}) => {
  await openUpload(page);
  await addPages(page, upload.choosePdf, [
    pdf("40.pdf", 40),
    pdf("21.pdf", 21),
    pdf("20.pdf", 20),
  ]);
  await expect(message(page)).toHaveText(`21.pdf${upload.refused.pages}`);
  await expect(page.getByText(say.pagesAdded(60))).toBeVisible();
  await addPages(page, upload.choosePhotos, [png("61.png")]);
  await expect(message(page)).toHaveText(`61.png${upload.refused.pages}`);
  await expect(page.getByText(say.pagesAdded(60))).toBeVisible();
});

test("S17.7 S34.3 one worker opens one PDF at a time, and none is left", async ({
  page,
}) => {
  await openUpload(page);
  await expect.poll(() => page.workers().length).toBe(0);
  let most = 0;
  let started = 0;
  page.on("worker", () => {
    started++;
    most = Math.max(most, page.workers().length);
  });
  const files = Array.from({ length: 5 }, (_, i) => pdf(`${i}.pdf`));
  await addPages(page, upload.choosePdf, files);
  await expect(rows(page)).toHaveCount(5);
  expect({ started, most }).toEqual({ started: 5, most: 1 });
  await expect.poll(() => page.workers().length).toBe(0);
});

test.describe("S17.8 after a new version was published", () => {
  // What is missing is an error of the browser, so these tests do not use the usual watch on errors.
  test("the family is told, and the pages are kept", async ({
    page,
    watch,
  }) => {
    await page.route("**/_next/static/**", async (route) => {
      const gone = await page.evaluate(() => "gone" in window).catch(() => 0);
      return gone ? route.fulfill({ status: 404 }) : route.continue();
    });
    await openUpload(page);
    await addPages(page, upload.choosePhotos, [png("a.png")]);
    await expect(rows(page)).toHaveCount(1);
    await page.evaluate(() => Object.assign(window, { gone: true }));
    await addPages(page, upload.choosePdf, [pdf("bill.pdf")]);
    await button(page, wording.updated).click();
    await expect(heading(page)).toHaveText(upload.heading);
    await expect(rows(page)).toHaveCount(1);
    await addPages(page, upload.choosePdf, [pdf("bill.pdf")]);
    await expect(rows(page)).toHaveCount(2);
    watch.errors.length = 0;
  });
});
