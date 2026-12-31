import { say, wording } from "@bill-check/core";
import {
  atFirstLook,
  billFile,
  force,
  goodPhotos,
  label,
  pass,
  readBill,
  readingsOf,
  takeSent,
} from "./bills";
import { button, expect, heading, test } from "./support";

const { reading } = wording;
const photos = goodPhotos(3);
const readings = readingsOf(photos);

test("S24.1 S24.2 each page has its state in words, and is announced once when it is read", async ({
  page,
}) => {
  await page.clock.install();
  await force(page, { readings, readerTakes: 10_000 });
  await readBill(page, photos);
  await expect(heading(page)).toHaveText(reading.heading);
  await expect(heading(page)).toBeFocused();
  const status = page.getByRole("status").first();
  await expect(status).toHaveText(say.readingPage(1, 3));
  await expect(page.getByText(reading.long)).toBeVisible();
  await expect(label(page, 1)).toHaveText(reading.page.reading);
  await expect(label(page, 2)).toHaveText(reading.page.waiting);

  // What a screen reader would say.
  await page.evaluate(() => {
    const said: string[] = [];
    Object.assign(window, { said });
    const status = document.querySelector("main [role=status]")!;
    new MutationObserver(() => {
      const text = status.textContent!;
      if (text !== said.at(-1)) said.push(text);
    }).observe(status, { childList: true, characterData: true, subtree: true });
  });
  await pass(page, 11);
  await expect(label(page, 1)).toHaveText(reading.page.read);
  await expect(label(page, 2)).toHaveText(reading.page.reading);
  await pass(page, 11);
  await expect(label(page, 2)).toHaveText(reading.page.read);
  const said = await page.evaluate(
    () => (window as unknown as { said: string[] }).said,
  );
  expect(said).toHaveLength(2);
  for (const [i, text] of said.entries()) {
    expect(text).toContain(`${say.page(i + 1)}: ${reading.page.read}`);
    expect(text).toContain(say.readingPage(i + 2, 3));
  }
  await pass(page, 11);
  await atFirstLook(page);
  await expect(heading(page)).toBeFocused();
});

test("S24.3 the family is told which pages AI helps with, and each page's state", async ({
  page,
  watch,
  baseURL,
}) => {
  const [first, second, third] = photos;
  const some = readingsOf([first!]);
  let go = () => {};
  const held = new Promise<void>((done) => (go = done));
  await page.route("**/api/v1/read", async (route) => {
    await held;
    await route.continue();
  });
  // Nothing is seen on the other two.
  const nothing = { words: [], shape: 0.7 };
  await force(page, {
    readings: {
      ...some,
      "?": { paddle: nothing, tesseract: nothing, ink: null },
    },
  });
  await readBill(page, [first!, second!, third!]);
  await expect(page.getByRole("status").first()).toContainText(
    say.helpNeeded(1, 3, 2),
  );
  await expect(page.getByText(say.helpingWith(2, 3))).toBeVisible();
  await expect(label(page, 1)).toHaveText(reading.page.read);
  await expect(label(page, 2)).toHaveText(reading.page.helping);
  go();
  await atFirstLook(page);
  expect(takeSent(watch, baseURL!)).toEqual([
    "sessions",
    "allowance",
    "read",
    "read",
  ]);
});

test("S24.4 the screen is asked to stay on, and a refusal changes nothing", async ({
  page,
}) => {
  await page.addInitScript(() => {
    const asked: string[] = [];
    Object.assign(window, { asked });
    Object.defineProperty(navigator, "wakeLock", {
      value: {
        request: async (what: string) => {
          asked.push(what);
          throw new DOMException("no", "NotAllowedError");
        },
      },
    });
  });
  await force(page, { readings });
  await readBill(page, photos);
  await atFirstLook(page);
  expect(
    await page.evaluate(() => (window as unknown as { asked: string[] }).asked),
  ).toContain("screen");
});

test("S24.5 S20.3 a scan inside a PDF is read as a photo, and nobody is disturbed with it", async ({
  page,
  watch,
  baseURL,
}) => {
  const seen: string[] = [];
  await page.exposeFunction("saw", (text: string) => void seen.push(text));
  await force(page, {
    readings: { "?": Object.values(readingsOf(goodPhotos(1)))[0]! },
  });
  await page.addInitScript(() => {
    addEventListener("DOMContentLoaded", () =>
      new MutationObserver(() =>
        (window as unknown as { saw: (text: string) => void }).saw(
          document.querySelector("main")?.innerText ?? "",
        ),
      ).observe(document, { subtree: true, childList: true }),
    );
  });
  await readBill(page, [billFile("digital-and-scanned.pdf")]);
  await atFirstLook(page);
  const texts = seen.filter((text) => text.includes(reading.heading)).join();
  expect(texts).not.toMatch(/scan|photo|error|failed/i);
  await expect(button(page, wording.menu.title)).toBeVisible();
  takeSent(watch, baseURL!);
});
