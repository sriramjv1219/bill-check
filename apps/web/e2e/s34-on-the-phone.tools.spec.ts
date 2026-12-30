import { readFileSync } from "node:fs";
import { join } from "node:path";
import { deflateSync } from "node:zlib";
import { say, wording } from "@bill-check/core";
import { repository } from "../lib/test-tools/bills";
import {
  anyPage,
  atFirstLook,
  billFile,
  force,
  goodPhotos,
  label,
  pagesNow,
  pass,
  readBill,
  readingsOf,
  takeSent,
} from "./bills";
import { pdf, type MadeUp } from "./made-up-files";
import {
  addPages,
  button,
  expect,
  heading,
  openUpload,
  stored,
  test,
} from "./support";

// The parts of S14, S16, S19 and S34 that need a bill to be read. That nothing goes to another website, and nothing to
// our own server either, is checked in every test: see "watch" in support.ts.

const { password, reading, upload } = wording;

test("S19.5 S34.1 S34.2 a PDF bill with text is read without the reading tools, and nothing is sent", async ({
  page,
}) => {
  const asked: string[] = [];
  page.on("request", (request) => asked.push(request.url()));
  await force(page, {});
  await readBill(page, [billFile("bill-001.pdf")]);
  await atFirstLook(page);
  for (const { handledAs, results } of await pagesNow(page)) {
    expect(handledAs).toBe("pdf");
    expect(results).toEqual({ P1: { ok: true, why: null } });
  }
  expect(
    asked.filter((url) => /\/readers\/(?!pdf-)|\/api\//.test(url)),
  ).toEqual([]);
});

test("S34.2 a good photo bill that needs no AI is not sent", async ({
  page,
}) => {
  const photos = goodPhotos(3);
  await force(page, { readings: readingsOf(photos) });
  await readBill(page, photos);
  await atFirstLook(page);
  expect((await pagesNow(page)).some(({ asked }) => asked)).toBe(false);
});

test("S14.5 S25.4 a page with a picture of more than 40 million pixels never counts as read", async ({
  page,
  watch,
  baseURL,
}) => {
  const [width, height] = [8000, 6000];
  const data = deflateSync(Buffer.alloc((width / 8) * height, 255));
  const file = pdf("large.pdf", 1, {
    others: [
      `<</Type/XObject/Subtype/Image/Width ${width}/Height ${height}/BitsPerComponent 1/ColorSpace/DeviceGray/Filter/FlateDecode/Length ${data.length}>>\nstream\n${data.toString("latin1")}\nendstream`,
      "<</Length 30>>\nstream\nq 595 0 0 842 0 0 cm /I Do Q  \nendstream",
    ],
    page: "/Resources<</XObject<</I 4 0 R>>>>/Contents 5 0 R",
  });
  await force(page, { readings: anyPage("bill-004-page-01.jpg") });
  await readBill(page, [file]);
  await expect(heading(page)).toHaveText(wording.nothingRead.heading);
  expect(takeSent(watch, baseURL!)).toEqual([]);
});

test("S16.5 after a reload, the password is asked again for the pages that are not read yet", async ({
  page,
  watch,
  baseURL,
}) => {
  // The password of this made-up PDF, as the program that makes it has it.
  const secret = /^PASSWORD = "(.+)"$/m.exec(
    readFileSync(join(repository, "test-bills", "more.py"), "utf8"),
  )![1]!;
  const [photo] = goodPhotos(1) as [MadeUp];
  await page.clock.install();
  await force(page, {
    readings: readingsOf([photo]),
    readerTakes: { paddle: 5000, tesseract: 10_000 },
  });
  await openUpload(page);
  await addPages(page, upload.choosePhotos, [photo]);
  await expect(page.getByText(say.pagesAdded(1))).toBeVisible();
  await addPages(page, upload.choosePdf, [billFile("protected.pdf")]);
  const give = async () => {
    await expect(heading(page)).toHaveText(password.heading);
    await page.getByLabel(password.label).fill(secret);
    await button(page, password.open).click();
  };
  await give();
  await button(page, upload.read).click();

  // The first page is a photo, so there is time to load the page again.
  await expect(label(page, 1)).toHaveText(reading.page.reading);
  await pass(page, 6);
  await page.reload();
  await expect(heading(page)).toHaveText(reading.heading);
  await pass(page, 11);
  await give();
  await atFirstLook(page);
  const pages = await pagesNow(page);
  expect(pages[0]!.results.O1!.ok).toBe(true);
  for (const { results } of pages.slice(1)) expect(results.P1!.ok).toBe(true);
  expect(JSON.stringify(await stored(page))).not.toContain(secret);
  // The stay dates of the photo and of the PDF differ, so they are looked at again. No page is sent whole.
  expect(takeSent(watch, baseURL!)).toEqual(["sessions", "allowance"]);
});
