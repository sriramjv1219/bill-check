import { say, wording, secondLook } from "@bill-check/core";
import type { MadeUp } from "./made-up-files";
import {
  atFirstLook,
  billFile,
  change,
  force,
  openLines,
  goodPhotos,
  label,
  pagesNow,
  pass,
  readBill,
  readingsOf,
  takeSent,
} from "./bills";
import { button, expect, test } from "./support";

// S26: whatever happens to AI help, the family gets what the phone could read.

const { firstLook, reading } = wording;
const [good, bad, third] = goodPhotos(3) as [MadeUp, MadeUp, MadeUp];
const nothing = { words: [], shape: 0.7 };
/** The phone reads the first photo, and nothing of any other. */
const readings = {
  ...readingsOf([good]),
  "?": { paddle: nothing, tesseract: nothing, ink: null },
};

for (const [code, sentence] of [
  ["DAILY_LIMIT", firstLook.notChecked.day],
  ["MONTHLY_LIMIT", null],
  ["COST_LIMIT", null],
] as const)
  test(`S26.1 ${code}: the phone's result, why, and what was not read`, async ({
    page,
    watch,
    baseURL,
  }) => {
    await force(page, { readings, say: code });
    await readBill(page, [good, bad]);
    await atFirstLook(page);
    await expect(
      page.getByRole("heading", { name: firstLook.notChecked.heading }),
    ).toBeVisible();
    if (sentence) await expect(page.getByText(sentence)).toBeVisible();
    // The day comes from the server.
    else
      await expect(
        page.getByText(
          /limit for this month\. It is available again from \d+ [A-Z][a-z]+\. We have/,
        ),
      ).toBeVisible();
    await expect(page.getByText(say.couldNotRead(2))).toBeVisible();
    // Trying again before that day would give the same answer.
    await expect(button(page, firstLook.notChecked.again)).toHaveCount(0);
    expect(takeSent(watch, baseURL!)).toEqual(["sessions"]);
    await openLines(page);
    await expect(page.getByText(firstLook.pageNotRead)).toHaveCount(1);
  });

test("S26.2 busy: tried three times in 8 seconds, then the result with Try again, which works", async ({
  page,
  watch,
  baseURL,
}) => {
  await page.clock.install();
  await force(page, { readings, say: { 2: "BUSY" } });
  await readBill(page, [good, bad]);
  await expect(label(page, 2)).toHaveText(reading.page.helping);
  await pass(page, 10);
  await atFirstLook(page);
  expect(takeSent(watch, baseURL!)).toEqual([
    "sessions",
    "allowance",
    "read",
    "read",
    "read",
  ]);
  await expect(page.getByText(firstLook.notChecked.busy)).toBeVisible();
  const lines = await page.getByRole("listitem").count();

  await change(page, { say: undefined });
  await button(page, firstLook.notChecked.again).click();
  await expect(page.getByText(firstLook.notChecked.heading)).toBeHidden();
  await atFirstLook(page);
  await expect(page.getByText(firstLook.pageNotRead)).toBeHidden();
  expect(await page.getByRole("listitem").count()).toBeGreaterThan(lines);
  expect(takeSent(watch, baseURL!)).toEqual(["read"]);
});

test("S26.3 without a signal the phone reads on, and nothing is said", async ({
  page,
  context,
}) => {
  await page.clock.install();
  await force(page, { readings: readingsOf([good, bad]), readerTakes: 10_000 });
  await readBill(page, [good, bad]);
  await expect(label(page, 1)).toHaveText(reading.page.reading);
  await context.setOffline(true);
  await pass(page, 11);
  await expect(label(page, 2)).toHaveText(reading.page.reading);
  await expect(page.getByText(reading.signal.heading)).toBeHidden();
  await pass(page, 11);
  await atFirstLook(page);
  await expect(page.getByText(firstLook.notChecked.heading)).toBeHidden();
});

test("S26.4 S28.4 the signal drops while AI is asked: only that page is sent again", async ({
  page,
  context,
  watch,
  baseURL,
}) => {
  await force(page, { readings });
  let first = true;
  await page.route("**/api/v1/read", async (route) => {
    const { page: number } = JSON.parse(
      route.request().headers()["x-made-up"]!,
    );
    expect(number).toBe(1);
    if (!first && (await page.getByText(say.sentAgain(3)).count()) === 0) {
      // The second page of the two is lost.
      await context.setOffline(true);
      return route.abort();
    }
    first = false;
    return route.continue();
  });
  await readBill(page, [good, bad, third]);
  await expect(page.getByText(reading.signal.heading)).toBeVisible();
  await expect(page.getByText(say.sentAgain(3))).toBeVisible();
  await expect(label(page, 2)).toHaveText(reading.page.read);
  await expect(label(page, 3)).toHaveText(reading.page.noSignal);
  takeSent(watch, baseURL!);

  await page.unroute("**/api/v1/read");
  // It goes on by itself once the signal is back.
  await context.setOffline(false);
  await atFirstLook(page);
  expect(takeSent(watch, baseURL!)).toEqual(["read"]);
  await expect(page.getByText(firstLook.notChecked.heading)).toBeHidden();
});

test('S26.4 "Continue without it" ends the wait for a signal', async ({
  page,
  context,
  watch,
  baseURL,
}) => {
  await force(page, { readings });
  await page.route("**/api/v1/sessions", async (route) => {
    await context.setOffline(true);
    return route.abort();
  });
  await readBill(page, [good, bad]);
  await button(page, reading.signal.without).click();
  await atFirstLook(page);
  await expect(page.getByText(say.couldNotRead(2))).toBeVisible();
  takeSent(watch, baseURL!);
  watch.errors.length = 0; // the browser reports the lost request
});

test("S26.5 a limit in the middle of a bill: what was answered is used", async ({
  page,
  watch,
  baseURL,
}) => {
  await force(page, { readings, say: { 3: "COST_LIMIT" } });
  await readBill(page, [good, bad, third]);
  await atFirstLook(page);
  expect(await pagesNow(page)).toMatchObject([
    { results: { O1: { ok: true } } },
    { results: { O3: { ok: true } } },
    { results: { O1: { ok: false } } },
  ]);
  await expect(page.getByText(say.couldNotRead(3))).toBeVisible();
  takeSent(watch, baseURL!);
});

test("S26.7 an old session is replaced once, and the bill stays", async ({
  page,
  watch,
  baseURL,
}) => {
  await force(page, { readings });
  let times = 0;
  await page.route("**/api/v1/read", (route) =>
    ++times === 1
      ? route.continue({
          headers: { ...route.request().headers(), authorization: "Bearer x" },
        })
      : route.continue(),
  );
  await readBill(page, [good, bad]);
  await atFirstLook(page);
  await expect(page.getByText(firstLook.notChecked.heading)).toBeHidden();
  expect(takeSent(watch, baseURL!)).toEqual([
    "sessions",
    "allowance",
    "read",
    "sessions",
    "allowance",
    "read",
  ]);
});

test("S26.8 no answer within the limit: asked once more, then the phone's result", async ({
  page,
  watch,
  baseURL,
}) => {
  test.setTimeout(30_000);
  await page.clock.install();
  await force(page, { readings });
  await page.route("**/api/v1/read", () => new Promise(() => {}));
  await readBill(page, [good, bad]);
  await expect(label(page, 2)).toHaveText(reading.page.helping);
  await pass(page, 97);
  await pass(page, 97);
  await atFirstLook(page);
  await expect(page.getByText(say.couldNotRead(2))).toBeVisible();
  expect(takeSent(watch, baseURL!)).toEqual([
    "sessions",
    "allowance",
    "read",
    "read",
  ]);
});

test("S26.9 a long page is sent as two halves, and each row is kept once", async ({
  page,
  watch,
  baseURL,
}) => {
  await force(page, { lacks: "no_wasm" });
  const looks: string[] = [];
  await page.route("**/api/v1/read", (route) => {
    const { look, jpeg } = route.request().postDataJSON();
    looks.push(`${look} ${Math.round(jpeg.length / 1e5) > 0}`);
    return look === "half"
      ? route.continue()
      : route.fulfill({
          status: 422,
          json: { error: { code: "PAGE_CUT_OFF" } },
        });
  });
  await readBill(page, [good]);
  await atFirstLook(page);
  expect(looks).toEqual(["first true", "half true", "half true"]);
  const rows = await page.evaluate(() =>
    window
      .testTools!.check.getState()
      .reading!.pages[0]!.ai!.rows.map(({ serial }) => serial),
  );
  expect(rows.length).toBeGreaterThan(5);
  expect(rows).toEqual([...new Set(rows)].sort((a, b) => a! - b!));
  takeSent(watch, baseURL!);
});

test("S26.10 AI is off: a PDF, a good and a poor photo each reach a result", async ({
  page,
  watch,
  baseURL,
}) => {
  await force(page, {
    readings: readingsOf([good, billFile("bill-012-page-01.jpg")]),
    say: "DAILY_LIMIT",
  });
  await readBill(page, [
    good,
    billFile("bill-012-page-01.jpg"),
    billFile("bill-011.pdf"),
  ]);
  await atFirstLook(page);
  const pages = await pagesNow(page);
  expect(pages[0]!.results.O1).toEqual({ ok: true, why: null });
  for (const { results } of pages.slice(2)) expect(results.P1!.ok).toBe(true);
  // Nobody could look at the doubtful rows of the poor photo again.
  await expect(page.getByText(secondLook.part)).toBeVisible();
  takeSent(watch, baseURL!);
});
