import type { Page } from "@playwright/test";
import { say, wording } from "@bill-check/core";
import {
  anyPage,
  atFirstLook,
  billFile,
  change,
  force,
  keepAllPages,
  goodPhotos,
  pagesNow,
  readBill,
  readingsOf,
  takeSent,
} from "./bills";
import {
  addPages,
  button,
  discard,
  expect,
  heading,
  openUpload,
  test,
} from "./support";

// S21 with the real files and the real download. The readers themselves are made up here, so that they answer at once.

const [photo] = goodPhotos(1) as [ReturnType<typeof billFile>];
const madeUp = { readings: readingsOf([photo]), download: true };
const { upload, reading } = wording;

/** The reader files that are asked for, by name. */
function filesOf(page: Page) {
  const asked: string[] = [];
  page.context().on("request", (request) => {
    const file = /\/readers\/(?!pdf-)[^/]+\/(.+)/.exec(request.url())?.[1];
    if (file) asked.push(file);
  });
  return asked;
}

test("S21.1 the download starts with the first photo, never before, and pages can still be added", async ({
  page,
}) => {
  const asked = filesOf(page);
  let go = () => {};
  const held = new Promise<void>((done) => (go = done));
  await page.route("**/readers/*/ort.wasm", async (route) => {
    await held;
    await route.continue();
  });
  await force(page, madeUp);
  await page.goto("/");
  await openUpload(page);
  await addPages(page, upload.choosePdf, [billFile("bill-001.pdf")]);
  await expect(page.getByText(say.pdfAdded(7))).toBeVisible();
  expect(asked).toEqual([]);

  await addPages(page, upload.choosePhotos, [photo]);
  await expect.poll(() => asked.length).toBe(1);
  await addPages(page, upload.choosePhotos, [goodPhotos(2)[1]!]);
  await expect(page.getByText(say.pagesAdded(9))).toBeVisible();
  go();
  await expect.poll(() => asked.length).toBeGreaterThan(5);
});

test("S21.2 the real progress is shown, as a percentage", async ({ page }) => {
  let go = () => {};
  const held = new Promise<void>((done) => (go = done));
  await page.route("**/readers/*/read-text.onnx", async (route) => {
    await held;
    await route.continue();
  });
  await force(page, madeUp);
  await readBill(page, [photo]);
  const meter = page.getByRole("progressbar", { name: reading.tools });
  // The two files before this one are 57% of all.
  await expect(meter).toHaveAttribute("aria-valuenow", "57");
  await expect(page.getByText(say.gettingTools(57))).toBeVisible();
  await expect(page.getByText(reading.page.waiting)).toBeVisible();
  go();
  await atFirstLook(page);
});

for (const [name, spoil] of [
  ["is damaged", { status: 200, body: "not the file" }],
  ["is missing", { status: 404, body: "" }],
] as const) {
  test(`S21.3 a tool file that ${name} once is asked for again, and used`, async ({
    page,
    watch,
  }) => {
    const asked = filesOf(page);
    let times = 0;
    await page.route("**/readers/*/letters.txt", (route) =>
      ++times === 1 ? route.fulfill(spoil) : route.continue(),
    );
    await force(page, madeUp);
    await readBill(page, [photo]);
    await atFirstLook(page);
    expect(asked.filter((file) => file === "letters.txt")).toHaveLength(2);
    expect((await pagesNow(page))[0]!.results).toEqual({
      O1: { ok: true, why: null },
    });
    watch.errors.length = 0; // the browser reports the missing file
  });

  test(`S21.3 S25.4 a tool file that ${name} twice: AI helps with the whole bill`, async ({
    page,
    watch,
    baseURL,
  }) => {
    await page.route("**/readers/*/letters.txt", (route) =>
      route.fulfill(spoil),
    );
    await page.route("**/api/v1/read", async (route) => {
      // The second look comes after it.
      if (!route.request().postDataJSON().want)
        await expect(page.getByRole("status")).toContainText(reading.helps);
      await route.continue();
    });
    await force(page, madeUp);
    await readBill(page, [photo]);
    await atFirstLook(page);
    expect(await pagesNow(page)).toMatchObject([
      { results: { O3: { ok: true } }, aiWhy: ["device_unfit"] },
    ]);
    expect(takeSent(watch, baseURL!)).toEqual([
      "sessions",
      "allowance",
      "read",
    ]);
  });
}

test("S21.4 S21.5 with data-saver nothing is downloaded until the family agrees", async ({
  page,
  watch,
  baseURL,
}) => {
  const asked = filesOf(page);
  await force(page, { ...madeUp, saves: "data_saver", say: "DAILY_LIMIT" });
  await readBill(page, [photo]);
  await expect(page.getByText(reading.download.text)).toBeVisible();
  expect(asked).toEqual([]);
  await button(page, reading.download.agree).click();
  await atFirstLook(page);
  expect(asked.length).toBeGreaterThan(5);
  await expect(
    page.getByText(wording.firstLook.notChecked.heading),
  ).toBeHidden();
  expect(takeSent(watch, baseURL!)).toEqual(["sessions"]);
});

test("S21.5 the download is offered for a scanned PDF too, and reads it", async ({
  page,
  watch,
  baseURL,
}) => {
  await force(page, {
    readings: anyPage(photo.name),
    download: true,
    saves: "data_saver",
    say: "DAILY_LIMIT",
  });
  await readBill(page, [billFile("scan-with-hidden-text.pdf")]);
  await expect(page.getByText(reading.download.text)).toBeVisible();
  await button(page, reading.download.agree).click();
  // The made-up readers see the same on both pages.
  await keepAllPages(page, "same_page");
  expect((await pagesNow(page))[0]!.results.O1).toBeDefined();
  takeSent(watch, baseURL!);
});

test('S21.5 "Continue without it" shows the rest of the bill', async ({
  page,
  watch,
  baseURL,
}) => {
  const asked = filesOf(page);
  await force(page, { ...madeUp, saves: "slow_network", say: "DAILY_LIMIT" });
  await readBill(page, [photo, billFile("bill-001.pdf")]);
  await button(page, reading.download.without).click();
  await atFirstLook(page);
  await expect(page.getByText(say.couldNotRead(1))).toBeVisible();
  await expect(page.getByText(wording.firstLook.notChecked.day)).toBeVisible();
  expect(asked).toEqual([]);
  takeSent(watch, baseURL!);
});

test("S21.6 a second visit downloads nothing, also after a discard and with data-saver", async ({
  page,
}) => {
  const asked = filesOf(page);
  await force(page, madeUp);
  await readBill(page, [photo]);
  await atFirstLook(page);
  expect(asked.length).toBeGreaterThan(5);
  await discard(page);
  await expect(heading(page)).toHaveText(wording.start.heading);

  // Asking the browser's own cache is no download.
  const downloaded: string[] = [];
  const session = await page.context().newCDPSession(page);
  await session.send("Network.enable");
  session.on("Network.responseReceived", ({ response }) => {
    const { url, status, fromDiskCache } = response;
    if (/\/readers\/(?!pdf-)/.test(url) && !(status === 200 && fromDiskCache))
      downloaded.push(`${status} ${url}`);
  });
  await change(page, { saves: "data_saver" });
  await readBill(page, [photo]);
  await atFirstLook(page);
  expect(downloaded).toEqual([]);
});

for (const lacks of ["no_wasm", "low_memory"] as const)
  test(`S21.7 S25.4 ${lacks}: the tools are not downloaded, and AI helps`, async ({
    page,
    watch,
    baseURL,
  }) => {
    const asked = filesOf(page);
    await force(page, { ...madeUp, lacks });
    await readBill(page, [photo]);
    await atFirstLook(page);
    expect(asked).toEqual([]);
    expect(await pagesNow(page)).toMatchObject([
      { results: { O3: { ok: true } }, aiWhy: ["device_unfit"] },
    ]);
    expect(takeSent(watch, baseURL!)).toEqual([
      "sessions",
      "allowance",
      "read",
    ]);
  });

test("S27.3 after a reload during the download, finished files are not asked for again", async ({
  page,
  watch,
}) => {
  const asked = filesOf(page);
  let go = () => {};
  const held = new Promise<void>((done) => (go = done));
  await page.route("**/readers/*/read-text.onnx", async (route) => {
    await held;
    await route.continue().catch(() => {});
  });
  await force(page, madeUp);
  await readBill(page, [photo]);
  await expect.poll(() => asked.at(-1)).toBe("read-text.onnx");
  await page.reload();
  go();
  await atFirstLook(page);
  expect(asked.filter((file) => file === "ort.wasm")).toHaveLength(1);
  expect(asked.filter((file) => file === "find-text.onnx")).toHaveLength(1);
  // Holding a request back switches the browser's own cache off. So the file that is asked for there seems to be gone.
  const other = watch.errors.filter((text) => !text.includes("CACHE_MISS"));
  expect(other).toEqual([]);
  watch.errors.length = 0;
});
